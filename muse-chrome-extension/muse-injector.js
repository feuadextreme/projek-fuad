// Content Script di muse.ai: otomatis upload semua foto referensi + tempel prompt 40 detik ke kotak chat Muse AI
(function () {
  function dataUrlToFile(dataUrl, fileName) {
    const parts = String(dataUrl || '').split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(parts[1] || '');
    const u8 = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) u8[i] = bstr.charCodeAt(i);
    return new File([u8], fileName || 'image.png', { type: mime });
  }

  function showMuseStatusBanner(text, showRetry = false) {
    let el = document.getElementById('fuad-muse-status-banner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fuad-muse-status-banner';
      el.style.cssText = [
        'position:fixed',
        'top:16px',
        'right:16px',
        'z-index:2147483647',
        'background:#0f172a',
        'color:#e2e8f0',
        'border:1px solid #22d3ee',
        'border-radius:14px',
        'padding:12px 16px',
        'font-family:system-ui,-apple-system,sans-serif',
        'font-size:12px',
        'font-weight:600',
        'box-shadow:0 12px 32px rgba(0,0,0,0.45)',
        'max-width:360px',
        'display:flex',
        'align-items:center',
        'gap:10px'
      ].join(';');
      document.body.appendChild(el);
    }
    el.innerHTML = '';
    const msgSpan = document.createElement('span');
    msgSpan.textContent = text;
    msgSpan.style.flex = '1';
    el.appendChild(msgSpan);

    if (showRetry) {
      const retryBtn = document.createElement('button');
      retryBtn.textContent = 'Isi Ulang';
      retryBtn.style.cssText = 'background:#06b6d4;color:#020617;border:none;border-radius:8px;padding:5px 10px;font-size:11px;font-weight:800;cursor:pointer;';
      retryBtn.onclick = () => runInjectionFromStorage(true);
      el.appendChild(retryBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'background:transparent;color:#94a3b8;border:none;font-size:16px;font-weight:700;cursor:pointer;padding:0 4px;';
    closeBtn.onclick = () => el.remove();
    el.appendChild(closeBtn);
  }

  function findChatInput() {
    const candidates = [
      ...document.querySelectorAll('textarea'),
      ...document.querySelectorAll('[contenteditable="true"][role="textbox"]'),
      ...document.querySelectorAll('[contenteditable="true"]')
    ];
    return candidates.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 80 && rect.height > 16;
    }) || null;
  }

  function findFileInput() {
    const inputs = Array.from(document.querySelectorAll('input[type="file"]'));
    return inputs.find((i) => !i.disabled) || null;
  }

  function setReactTextareaValue(el, value) {
    if (!el) return false;
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, value);
      else el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    // ContentEditable (ProseMirror / Lexical / Slate / standard)
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      if (!document.execCommand('insertText', false, value)) {
        el.textContent = value;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }));
      }
      return true;
    } catch (e) {
      el.textContent = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
  }

  async function attachFilesToMuse(files, chatInput) {
    if (!files || files.length === 0) return true;

    // Cara 1: langsung injeksi ke <input type="file"> (paling bersih & langsung muncul thumbnail)
    let fileInput = findFileInput();
    if (fileInput) {
      const dt = new DataTransfer();
      files.forEach((f) => dt.items.add(f));
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('input', { bubbles: true }));
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }

    // Cara 2: simulasi Paste / Drop file ke kotak chat Muse AI
    const target = chatInput || document.body;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    try {
      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt
      });
      target.focus();
      target.dispatchEvent(pasteEvent);
    } catch (e) {
      // Fallback Drag & Drop
      const dropEvent = new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer: dt
      });
      target.dispatchEvent(dropEvent);
    }
    return true;
  }

  async function executeJob(job) {
    if (!job || (!job.prompt && (!job.images || job.images.length === 0))) return;
    showMuseStatusBanner(`🚀 Mengirim ${job.images.length} foto + Prompt (${job.clipLabel}) ke Muse AI...`);

    // Tunggu sampai kotak chat Muse AI siap di layar (maks 15 detik)
    let chatInput = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      chatInput = findChatInput();
      if (chatInput) break;
      await new Promise((r) => setTimeout(r, 500));
    }

    if (!chatInput) {
      showMuseStatusBanner('⚠️ Kotak chat Muse belum siap (pastikan sudah login), lalu klik Isi Ulang.', true);
      return;
    }

    try {
      const files = (job.images || []).map((img, i) =>
        dataUrlToFile(img.dataUrl, img.fileName || `ref_${i + 1}.png`)
      );
      if (files.length > 0) {
        await attachFilesToMuse(files, chatInput);
        await new Promise((r) => setTimeout(r, 700));
      }
      if (job.prompt) {
        setReactTextareaValue(chatInput, job.prompt);
      }
      chrome.storage.local.remove('pendingMuseJob');
      showMuseStatusBanner(
        `✅ Berhasil! ${files.length} foto + Prompt (${job.clipLabel}) sudah masuk. Cek sebentar lalu klik Kirim!`,
        true
      );
    } catch (err) {
      console.error('Fuad Muse Injector error:', err);
      showMuseStatusBanner('⚠️ Gagal mengisi otomatis: ' + err.message, true);
    }
  }

  let cachedLastJob = null;

  function runInjectionFromStorage(useLast = false) {
    if (useLast && cachedLastJob) {
      executeJob(cachedLastJob);
      return;
    }
    chrome.storage.local.get(['pendingMuseJob'], (res) => {
      const job = res?.pendingMuseJob;
      if (!job) return;
      // Abaikan job lama (> 10 menit) kecuali klik Isi Ulang manual
      if (!useLast && Date.now() - (job.createdAt || 0) > 10 * 60 * 1000) {
        chrome.storage.local.remove('pendingMuseJob');
        return;
      }
      cachedLastJob = job;
      executeJob(job);
    });
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'RUN_MUSE_INJECT') {
      runInjectionFromStorage(false);
    }
  });

  // Otomatis jalankan saat halaman muse.ai baru dibuka
  setTimeout(() => runInjectionFromStorage(false), 1200);
})();
