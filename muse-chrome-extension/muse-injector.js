// Content Script di muse.ai: otomatis upload semua foto referensi + tempel prompt 40 detik ke kotak chat Muse AI
(function () {
  if (window.__fuadMuseInjectorLoaded) return;
  window.__fuadMuseInjectorLoaded = true;

  function queryAllDeep(selector, root = document) {
    const out = [];
    try {
      out.push(...root.querySelectorAll(selector));
    } catch (e) {}
    const all = root.querySelectorAll('*');
    for (const el of all) {
      if (el.shadowRoot) {
        out.push(...queryAllDeep(selector, el.shadowRoot));
      }
    }
    return out;
  }

  function dataUrlToFile(dataUrl, fileName) {
    const parts = String(dataUrl || '').split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(parts[1] || '');
    const u8 = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) u8[i] = bstr.charCodeAt(i);
    return new File([u8], fileName || 'image.png', { type: mime });
  }

  function showMuseStatusBanner(text, opts = {}) {
    const showRetry = typeof opts === 'boolean' ? opts : Boolean(opts.showRetry);
    const onNextBatch = typeof opts === 'object' ? opts.onNextBatch : null;
    const onCancelQueue = typeof opts === 'object' ? opts.onCancelQueue : null;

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
        'padding:12px 14px',
        'font-family:system-ui,-apple-system,sans-serif',
        'font-size:12px',
        'font-weight:600',
        'box-shadow:0 12px 32px rgba(0,0,0,0.5)',
        'max-width:400px',
        'display:flex',
        'flex-direction:column',
        'gap:8px'
      ].join(';');
      document.body.appendChild(el);
    }
    el.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.style.cssText = 'display:flex;align-items:flex-start;gap:8px;';

    const msgSpan = document.createElement('span');
    msgSpan.textContent = text;
    msgSpan.style.cssText = 'flex:1;line-height:1.4;';
    topRow.appendChild(msgSpan);

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'background:transparent;color:#94a3b8;border:none;font-size:16px;font-weight:700;cursor:pointer;padding:0 4px;line-height:1;';
    closeBtn.onclick = () => el.remove();
    topRow.appendChild(closeBtn);
    el.appendChild(topRow);

    if (showRetry || onNextBatch || onCancelQueue) {
      const btnRow = document.createElement('div');
      btnRow.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';

      if (showRetry) {
        const retryBtn = document.createElement('button');
        retryBtn.textContent = '↻ Isi Ulang';
        retryBtn.style.cssText = 'background:#06b6d4;color:#020617;border:none;border-radius:8px;padding:5px 10px;font-size:11px;font-weight:800;cursor:pointer;';
        retryBtn.onclick = () => runInjectionFromStorage(true);
        btnRow.appendChild(retryBtn);
      }

      if (typeof onNextBatch === 'function') {
        const nextBtn = document.createElement('button');
        nextBtn.textContent = '⏭️ Lanjut Tahap Berikutnya';
        nextBtn.style.cssText = 'background:#10b981;color:#022c22;border:none;border-radius:8px;padding:5px 10px;font-size:11px;font-weight:800;cursor:pointer;';
        nextBtn.onclick = onNextBatch;
        btnRow.appendChild(nextBtn);
      }

      if (typeof onCancelQueue === 'function') {
        const cancelBtn = document.createElement('button');
        cancelBtn.textContent = 'Batal Antrean';
        cancelBtn.style.cssText = 'background:#334155;color:#f8fafc;border:none;border-radius:8px;padding:5px 9px;font-size:11px;font-weight:700;cursor:pointer;';
        cancelBtn.onclick = onCancelQueue;
        btnRow.appendChild(cancelBtn);
      }

      el.appendChild(btnRow);
    }
  }

  function getInputTextValue(el) {
    if (!el) return '';
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      return String(el.value || '').trim();
    }
    return String(el.textContent || el.innerText || '').trim();
  }

  function findChatInput() {
    const candidates = [
      ...queryAllDeep('textarea'),
      ...queryAllDeep('[contenteditable="true"][role="textbox"]'),
      ...queryAllDeep('[contenteditable="true"]'),
      ...queryAllDeep('input[type="text"][placeholder*="pesan" i]'),
      ...queryAllDeep('input[type="text"][placeholder*="message" i]'),
      ...queryAllDeep('[aria-label*="pesan" i], [aria-label*="message" i]')
    ];
    return candidates.find((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 60 && rect.height > 14 && rect.bottom > 0;
    }) || null;
  }

  function findFileInput() {
    const inputs = queryAllDeep('input[type="file"]');
    return inputs.find((i) => !i.disabled && (i.accept?.includes('image') || i.multiple)) || inputs.find((i) => !i.disabled) || null;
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

    // Cara 2: simulasi Paste & Drag-Drop file ke kotak chat Muse AI
    const target = chatInput || document.body;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    try {
      target.focus();
      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt
      });
      target.dispatchEvent(pasteEvent);
    } catch (e) {}

    // Juga kirim Drag & Drop ke area form chat (banyak web React menangkap onDrop di wrapper)
    try {
      const dropTarget = target.closest('form') || target.parentElement || document.body;
      const dt2 = new DataTransfer();
      files.forEach((f) => dt2.items.add(f));
      dropTarget.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt2 }));
      dropTarget.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt2 }));
      dropTarget.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt2 }));
    } catch (e) {}
    return true;
  }

  let isWaitingForLogin = false;
  let nextBatchWatchTimer = null;

  function stopNextBatchWatcher() {
    if (nextBatchWatchTimer) {
      clearInterval(nextBatchWatchTimer);
      nextBatchWatchTimer = null;
    }
  }

  function advanceToNextBatch(job) {
    stopNextBatchWatcher();
    if (!job || !Array.isArray(job.batches)) return;
    const nextIdx = (job.batchIndex || 0) + 1;
    if (nextIdx >= job.batches.length) {
      chrome.storage.local.remove('pendingMuseJob');
      showMuseStatusBanner(`🎉 Semua ${job.batches.length} tahap (${job.clipLabel}) sudah selesai dikirim!`, false);
      return;
    }
    job.batchIndex = nextIdx;
    job.createdAt = Date.now();
    cachedLastJob = job;
    chrome.storage.local.set({ pendingMuseJob: job }, () => {
      executeJob(job);
    });
  }

  function startAutoNextBatchWatcher(job) {
    stopNextBatchWatcher();
    let sawNonEmpty = false;
    let emptyTicks = 0;

    nextBatchWatchTimer = setInterval(() => {
      const inp = findChatInput();
      if (!inp) return;
      const val = getInputTextValue(inp);
      if (val.length > 0) {
        sawNonEmpty = true;
        emptyTicks = 0;
        return;
      }
      // Begitu kolom chat kosong setelah sebelumnya terisi (= user sudah klik Kirim!), tunggu 1.5 detik lalu isi tahap berikutnya otomatis!
      if (sawNonEmpty && val.length === 0) {
        emptyTicks++;
        if (emptyTicks >= 3) {
          stopNextBatchWatcher();
          showMuseStatusBanner(`⏳ Pesan terkirim! Otomatis menyiapkan Tahap ${(job.batchIndex || 0) + 2}/${job.batches.length}...`);
          setTimeout(() => advanceToNextBatch(job), 900);
        }
      }
    }, 500);
  }

  async function executeJob(job) {
    stopNextBatchWatcher();
    const isMultiBatch = Array.isArray(job?.batches) && job.batches.length > 0;
    const activeBatch = isMultiBatch ? job.batches[job.batchIndex || 0] : null;
    const stepImages = isMultiBatch ? (activeBatch?.images || []) : (job?.images || []);
    const stepPrompt = isMultiBatch ? (activeBatch?.prompt || '') : (job?.prompt || '');
    const stepLabel = isMultiBatch
      ? `Tahap ${(job.batchIndex || 0) + 1}/${job.batches.length} (${activeBatch?.title || job.clipLabel})`
      : (job?.clipLabel || 'Klip 40 Detik');

    if (!job || (!stepPrompt && stepImages.length === 0)) return;
    const emailHint = job.chosenEmail ? ` (${job.chosenEmail} sudah disalin)` : '';
    showMuseStatusBanner(`🚀 Menyiapkan ${stepImages.length} foto + teks untuk ${stepLabel}...`);

    // Cek apakah kotak chat sudah siap (tunggu singkat 3 detik dulu)
    let chatInput = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      chatInput = findChatInput();
      if (chatInput) break;
      await new Promise((r) => setTimeout(r, 500));
    }

    // Jika belum login / belum di halaman chat, tunggu sabar sampai user selesai login manual!
    if (!chatInput) {
      showMuseStatusBanner(
        `🔐 Silakan login ke Muse AI dulu${emailHint}. Setelah masuk halaman chat, ${stepLabel} akan otomatis terupload!`,
        { showRetry: true }
      );
      if (!isWaitingForLogin) {
        isWaitingForLogin = true;
        const waitInterval = setInterval(() => {
          const found = findChatInput();
          if (found) {
            clearInterval(waitInterval);
            isWaitingForLogin = false;
            runInjectionFromStorage(false);
          }
        }, 1000);
      }
      return;
    }

    try {
      const files = stepImages.map((img, i) =>
        dataUrlToFile(img.dataUrl, img.fileName || `ref_${i + 1}.png`)
      );
      if (files.length > 0) {
        await attachFilesToMuse(files, chatInput);
        await new Promise((r) => setTimeout(r, 900));
      }
      if (stepPrompt) {
        setReactTextareaValue(chatInput, stepPrompt);
      }

      if (isMultiBatch) {
        const curIdx = job.batchIndex || 0;
        const hasMore = curIdx + 1 < job.batches.length;
        if (hasMore) {
          showMuseStatusBanner(
            `✅ ${stepLabel} terisi (${files.length} foto)! Klik KIRIM di Muse AI — begitu chat kosong, Tahap ${curIdx + 2}/${job.batches.length} akan otomatis terisi!`,
            {
              showRetry: true,
              onNextBatch: () => advanceToNextBatch(job),
              onCancelQueue: () => {
                stopNextBatchWatcher();
                chrome.storage.local.remove('pendingMuseJob');
                showMuseStatusBanner('Antrean kirim bertahap dibatalkan.', false);
              }
            }
          );
          startAutoNextBatchWatcher(job);
        } else {
          chrome.storage.local.remove('pendingMuseJob');
          showMuseStatusBanner(
            `🎉 Tahap Terakhir (${curIdx + 1}/${job.batches.length}) — Prompt Lengkap 1 Episode Full sudah masuk! Cek sebentar lalu klik Kirim.`,
            { showRetry: true }
          );
        }
      } else {
        chrome.storage.local.remove('pendingMuseJob');
        showMuseStatusBanner(
          `✅ Berhasil! ${files.length} foto + Prompt (${job.clipLabel}) sudah masuk. Cek sebentar lalu klik Kirim!`,
          { showRetry: true }
        );
      }
    } catch (err) {
      console.error('Fuad Muse Injector error:', err);
      showMuseStatusBanner('⚠️ Gagal mengisi otomatis: ' + err.message, { showRetry: true });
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
      // Berlaku 30 menit agar user leluasa login manual dulu!
      if (!useLast && Date.now() - (job.createdAt || 0) > 30 * 60 * 1000) {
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
