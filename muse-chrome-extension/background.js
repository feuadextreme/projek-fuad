// Background Service Worker: buka popup pilih akun Gmail (jika ada daftar akun) atau langsung ke muse.ai & auto-resume setelah login manual!
function focusOrOpenMuseAndInject() {
  chrome.tabs.query({ url: ['https://muse.ai/*', 'https://www.muse.ai/*', 'https://*.muse.ai/*'] }, (tabs) => {
    if (tabs && tabs.length > 0) {
      const targetTab = tabs[0];
      chrome.tabs.update(targetTab.id, { active: true }, () => {
        if (targetTab.windowId) {
          chrome.windows.update(targetTab.windowId, { focused: true });
        }
        setTimeout(() => {
          chrome.tabs.sendMessage(targetTab.id, { type: 'RUN_MUSE_INJECT' }).catch(() => {
            chrome.scripting.executeScript({
              target: { tabId: targetTab.id },
              files: ['muse-injector.js']
            }).then(() => {
              setTimeout(() => {
                chrome.tabs.sendMessage(targetTab.id, { type: 'RUN_MUSE_INJECT' }).catch(() => {});
              }, 400);
            }).catch((err) => console.warn('executeScript error:', err));
          });
        }, 400);
      });
    } else {
      chrome.tabs.create({ url: 'https://muse.ai/thread/new', active: true });
    }
  });
}

function openPickerOrMuse() {
  chrome.storage.local.get(['museGmailList'], (res) => {
    const list = Array.isArray(res?.museGmailList) ? res.museGmailList : [];
    if (list.length > 0) {
      // User punya daftar Gmail tersimpan -> buka jendela popup untuk memilih akun
      chrome.windows.create({
        url: chrome.runtime.getURL('picker.html?from=studio'),
        type: 'popup',
        width: 430,
        height: 610
      });
    } else {
      // Belum ada daftar Gmail -> langsung loncat ke tab Muse AI dan upload otomatis!
      focusOrOpenMuseAndInject();
    }
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;

  if (msg.type === 'OPEN_MUSE_AFTER_SAVE') {
    openPickerOrMuse();
    sendResponse({ ok: true });
    return true;
  }

  // Backward compatibility jika ada caller lama
  if (msg.type === 'OPEN_AND_FILL_MUSE') {
    const job = {
      clipLabel: msg.payload?.clipLabel || 'Klip 40 Detik',
      prompt: msg.payload?.prompt || '',
      images: Array.isArray(msg.payload?.images) ? msg.payload.images : [],
      chosenEmail: '',
      createdAt: Date.now()
    };
    chrome.storage.local.set({ pendingMuseJob: job }, () => {
      openPickerOrMuse();
      sendResponse({ ok: true, count: job.images.length });
    });
    return true;
  }

  if (msg.type === 'PROCEED_TO_MUSE') {
    const chosenEmail = msg.chosenEmail || '';
    chrome.storage.local.get(['pendingMuseJob'], (res) => {
      const job = res?.pendingMuseJob;
      if (job) {
        job.chosenEmail = chosenEmail;
        job.createdAt = Date.now();
        chrome.storage.local.set({ pendingMuseJob: job }, () => {
          focusOrOpenMuseAndInject();
          sendResponse({ ok: true });
        });
      } else {
        focusOrOpenMuseAndInject();
        sendResponse({ ok: true });
      }
    });
    return true;
  }
});

// Auto-resume setelah user selesai login manual & Muse redirect balik ke muse.ai/thread/...
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete') return;
  if (!tab?.url || !/^https:\/\/([^/]+\.)?muse\.ai\//i.test(tab.url)) return;

  chrome.storage.local.get(['pendingMuseJob'], (res) => {
    const job = res?.pendingMuseJob;
    if (!job) return;
    if (Date.now() - (job.createdAt || 0) > 30 * 60 * 1000) {
      chrome.storage.local.remove('pendingMuseJob');
      return;
    }
    setTimeout(() => {
      chrome.tabs.sendMessage(tabId, { type: 'RUN_MUSE_INJECT' }).catch(() => {
        chrome.scripting.executeScript({
          target: { tabId },
          files: ['muse-injector.js']
        }).then(() => {
          setTimeout(() => {
            chrome.tabs.sendMessage(tabId, { type: 'RUN_MUSE_INJECT' }).catch(() => {});
          }, 500);
        }).catch(() => {});
      });
    }, 800);
  });
});
