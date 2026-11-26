// Service Worker Lifecycle: Ensure immediate update & activation
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "MDTV-API-KEY",
  authDomain: "mdtv-2a8d9.firebaseapp.com",
  projectId: "mdtv-2a8d9",
  storageBucket: "mdtv-2a8d9.appspot.com",
  messagingSenderId: "234734326464",
  appId: "1:234734326464:web:00000000000000000"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message', payload);
  const notificationTitle = payload.notification?.title || payload.data?.title || 'Notifikasi MDTV';
  
  // Extract drama poster / image from all possible FCM payload structures
  let imgUrl = payload.notification?.image || 
               payload.notification?.imageUrl || 
               payload.data?.image || 
               payload.data?.imageUrl || 
               payload.webpush?.notification?.image || 
               null;

  // If BunnyCDN image without proxy, route through og-proxy to bypass 403 Forbidden
  if (imgUrl && imgUrl.includes('b-cdn.net') && !imgUrl.includes('/api/og-proxy')) {
    imgUrl = self.location.origin + '/api/og-proxy?url=' + encodeURIComponent(imgUrl);
  } else if (imgUrl && imgUrl.startsWith('/')) {
    imgUrl = self.location.origin + imgUrl;
  }

  let targetUrl = payload.fcmOptions?.link || 
                  payload.data?.click_action || 
                  payload.data?.url || 
                  payload.data?.link || 
                  payload.notification?.click_action || 
                  '/';

  let dramaId = payload.data?.dramaId || '';
  let ep = payload.data?.ep || payload.data?.episode || '';

  if (!dramaId && targetUrl.includes('dramaId=')) {
    try {
      const sp = new URLSearchParams(targetUrl.includes('?') ? targetUrl.substring(targetUrl.indexOf('?')) : targetUrl);
      dramaId = sp.get('dramaId') || sp.get('drama') || sp.get('id');
      if (!ep) ep = sp.get('ep') || sp.get('episode');
    } catch(e) {}
  }

  if (!targetUrl && dramaId) {
    targetUrl = self.location.origin + '/?dramaId=' + encodeURIComponent(dramaId) + (ep ? '&ep=' + encodeURIComponent(ep) : '');
  }

  if (targetUrl.startsWith('/')) {
    targetUrl = self.location.origin + targetUrl;
  }

  const notificationOptions = {
    body: payload.notification?.body || payload.data?.body || '',
    icon: self.location.origin + '/logo-mdtv.png',
    badge: self.location.origin + '/favicon.png',
    ...(imgUrl ? { image: imgUrl } : {}),
    data: { 
      url: targetUrl,
      dramaId: dramaId,
      ep: ep
    },
    actions: [
      {
        action: 'watch',
        title: '▶ Tonton Sekarang'
      }
    ],
    vibrate: [200, 100, 200],
    requireInteraction: true
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();

  const notifData = event.notification.data || {};
  const fcmMsg = notifData.FCM_MSG || {};
  const fcmData = fcmMsg.data || {};
  const fcmOptions = fcmMsg.fcmOptions || {};

  let targetUrl = notifData.url || 
                  notifData.link || 
                  notifData.click_action || 
                  fcmData.url || 
                  fcmData.click_action || 
                  fcmData.link || 
                  fcmOptions.link || 
                  fcmMsg.notification?.click_action || 
                  '';

  let dramaId = notifData.dramaId || fcmData.dramaId || '';
  let ep = notifData.ep || fcmData.ep || fcmData.episode || '';

  if (!dramaId && targetUrl && targetUrl.includes('dramaId=')) {
    try {
      const sp = new URLSearchParams(targetUrl.includes('?') ? targetUrl.substring(targetUrl.indexOf('?')) : targetUrl);
      dramaId = sp.get('dramaId') || sp.get('drama') || sp.get('id');
      if (!ep) ep = sp.get('ep') || sp.get('episode');
    } catch(e) {}
  }

  if (!targetUrl && dramaId) {
    targetUrl = self.location.origin + '/?dramaId=' + encodeURIComponent(dramaId) + (ep ? '&ep=' + encodeURIComponent(ep) : '');
  }

  if (!targetUrl) {
    targetUrl = self.location.origin + '/';
  } else if (targetUrl.startsWith('/')) {
    targetUrl = self.location.origin + targetUrl;
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async windowClients => {
      for (var i = 0; i < windowClients.length; i++) {
        var client = windowClients[i];
        if (client.url && client.url.startsWith(self.location.origin)) {
          // Kirim pesan ke halaman yang sedang aktif agar langsung membuka detail drama
          client.postMessage({
            type: 'NOTIFICATION_CLICK',
            url: targetUrl,
            dramaId: dramaId,
            ep: ep
          });
          if ('navigate' in client) {
            try {
              const c = await client.navigate(targetUrl);
              if (c) return c.focus();
            } catch(e) {}
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
