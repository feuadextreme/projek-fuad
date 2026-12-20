// Background Service Worker: menyimpan paket klip dari AI Studio & membuka/memfokuskan tab muse.ai
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'OPEN_AND_FILL_MUSE') return;

  const job = {
    clipLabel: msg.payload?.clipLabel || 'Klip 40 Detik',
    prompt: msg.payload?.prompt || '',
    images: Array.isArray(msg.payload?.images) ? msg.payload.images : [],
    createdAt: Date.now()
  };

  chrome.storage.local.set({ pendingMuseJob: job }, () => {
    chrome.tabs.query({ url: ['https://*.muse.ai/*'] }, (tabs) => {
      if (tabs && tabs.length > 0) {
        const targetTab = tabs[0];
        chrome.tabs.update(targetTab.id, { active: true }, () => {
          if (targetTab.windowId) {
            chrome.windows.update(targetTab.windowId, { focused: true });
          }
          setTimeout(() => {
            chrome.tabs.sendMessage(targetTab.id, { type: 'RUN_MUSE_INJECT' }).catch(() => {});
          }, 400);
        });
      } else {
        chrome.tabs.create({ url: 'https://muse.ai', active: true });
      }
      sendResponse({ ok: true, count: job.images.length });
    });
  });

  return true; // keep async channel open
});
