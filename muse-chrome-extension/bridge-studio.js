// Bridge Content Script: berjalan di halaman utama gemini.google.com & ai-studio.html
// Menangkap pesan dari dalam iframe sandbox Gemini Canvas lewat window.top.postMessage!
(function () {
  if (window !== window.top) return; // Cukup aktif di top-level tab (gemini.google.com / ai-studio) agar tidak dobel & tembus sandbox iframe!
  console.log('[FuadMuseBridge] Top-level aktif di:', location.href);

  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    const replyTarget = event.source || window;

    if (data.type === 'FUAD_MUSE_BRIDGE_PING') {
      try { replyTarget.postMessage({ type: 'FUAD_MUSE_BRIDGE_PONG', version: '1.0.2' }, '*'); } catch (e) {}
      return;
    }

    if (data.type === 'FUAD_SEND_TO_MUSE' && data.payload) {
      // Balas ACK seketika balik ke iframe Gemini Canvas agar tidak fallback download!
      try { replyTarget.postMessage({ type: 'FUAD_SEND_TO_MUSE_ACK', ok: true }, '*'); } catch (e) {}

      try {
        chrome.runtime.sendMessage(
          { type: 'OPEN_AND_FILL_MUSE', payload: data.payload },
          (resp) => {
            if (chrome.runtime.lastError) {
              console.warn('[FuadMuseBridge] sendMessage error:', chrome.runtime.lastError.message);
            } else {
              console.log('[FuadMuseBridge] Terkirim ke background:', resp);
            }
          }
        );
      } catch (e) {
        console.error('[FuadMuseBridge] Exception:', e);
      }
    }
  });
})();
