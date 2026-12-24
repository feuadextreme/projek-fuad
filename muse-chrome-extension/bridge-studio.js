// Bridge Content Script: berjalan di halaman utama gemini.google.com & ai-studio.html
// Menangkap pesan dari dalam iframe sandbox Gemini Canvas lewat window.top.postMessage!
(function () {
  if (window !== window.top) return;
  console.log('[FuadMuseBridge] Top-level aktif di:', location.href);

  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    const replyTarget = event.source || window;

    if (data.type === 'FUAD_MUSE_BRIDGE_PING') {
      try { replyTarget.postMessage({ type: 'FUAD_MUSE_BRIDGE_PONG', version: '1.0.3' }, '*'); } catch (e) {}
      return;
    }

    if (data.type === 'FUAD_SEND_TO_MUSE' && data.payload) {
      // Pastikan konteks ekstensi masih hidup (tidak mati karena baru di-reload tanpa F5)
      if (!chrome?.runtime?.id) {
        try { replyTarget.postMessage({ type: 'FUAD_SEND_TO_MUSE_ACK', ok: false, error: 'reload_needed' }, '*'); } catch (e) {}
        alert('Ekstensi Fuad Muse baru saja di-reload. Tekan F5 (refresh) tab Gemini Canvas ini 1x lalu klik Kirim Otomatis lagi ya!');
        return;
      }

      // Balas ACK cepat agar AI Studio tidak jatuh ke fallback download
      try { replyTarget.postMessage({ type: 'FUAD_SEND_TO_MUSE_ACK', ok: true }, '*'); } catch (e) {}

      const job = {
        clipLabel: data.payload.clipLabel || 'Klip 40 Detik',
        prompt: data.payload.prompt || '',
        images: Array.isArray(data.payload.images) ? data.payload.images : [],
        batches: Array.isArray(data.payload.batches) && data.payload.batches.length > 0 ? data.payload.batches : null,
        batchIndex: 0,
        chosenEmail: '',
        createdAt: Date.now()
      };

      // Simpan LANGSUNG ke chrome.storage.local (unlimitedStorage — bebas limit 64MB IPC sendMessage!)
      chrome.storage.local.set({ pendingMuseJob: job }, () => {
        if (chrome.runtime.lastError) {
          console.error('[FuadMuseBridge] storage.set error:', chrome.runtime.lastError.message);
          return;
        }
        // Kirim sinyal ringan (<100 byte) ke background agar buka popup pilih Gmail / tab Muse!
        chrome.runtime.sendMessage({ type: 'OPEN_MUSE_AFTER_SAVE' }, (resp) => {
          if (chrome.runtime.lastError) {
            console.warn('[FuadMuseBridge] sendMessage error:', chrome.runtime.lastError.message);
          } else {
            console.log('[FuadMuseBridge] Sinyal terkirim ke background:', resp);
          }
        });
      });
    }
  });
})();
