(function () {
  var gf = document.getElementById('zenova-gfonts');
  if (gf) {
    if (gf.sheet) {
      gf.media = 'all';
    } else {
      gf.addEventListener('load', function () {
        gf.media = 'all';
      });
    }
  }

  // Defer Google Tag (G-PT4K8S71DG) until first user interaction or idle after window.load
  // so it does not compete with LCP, Speed Index, or TBT while keeping dataLayer events intact.
  var gtmLoaded = false;
  var gtmTimer = null;
  function loadGoogleTag() {
    if (gtmLoaded) return;
    gtmLoaded = true;
    if (gtmTimer) {
      window.clearTimeout(gtmTimer);
      gtmTimer = null;
    }
    window.removeEventListener('pointerdown', loadGoogleTag);
    window.removeEventListener('touchstart', loadGoogleTag);
    window.removeEventListener('keydown', loadGoogleTag);
    window.removeEventListener('scroll', loadGoogleTag);
    try {
      if (document.querySelector('script[src*="googletagmanager.com/gtm.js?id=G-PT4K8S71DG"]')) {
        return;
      }
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtm.js?id=G-PT4K8S71DG';
      document.head.appendChild(s);
    } catch (e) {}
  }

  try {
    window.addEventListener('pointerdown', loadGoogleTag, { once: true, passive: true });
    window.addEventListener('touchstart', loadGoogleTag, { once: true, passive: true });
    window.addEventListener('keydown', loadGoogleTag, { once: true });
    window.addEventListener('scroll', loadGoogleTag, { once: true, passive: true });

    var scheduleGtmIdle = function () {
      if (gtmLoaded) return;
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(
          function () {
            gtmTimer = window.setTimeout(loadGoogleTag, 1800);
          },
          { timeout: 3500 }
        );
      } else {
        gtmTimer = window.setTimeout(loadGoogleTag, 3500);
      }
    };
    if (document.readyState === 'complete') {
      scheduleGtmIdle();
    } else {
      window.addEventListener('load', scheduleGtmIdle, { once: true });
    }
  } catch (e) {}

  try {
    var search = window.location.search || '';
    var hasProductParam = /[?&](product|pid)=/.test(search);
    if (hasProductParam && window.__zenovaProductChunk) {
      var mp = document.createElement('link');
      mp.rel = 'modulepreload';
      mp.href = window.__zenovaProductChunk;
      document.head.appendChild(mp);
    }

    var hasServerApi = Boolean(document.querySelector('meta[name="zenova-api"][content="1"]'));
    if (hasServerApi) {
      window.__zenovaFastCatalogApiPromise = fetch('/api/public-catalog', { method: 'GET' })
        .then(function (r) {
          var ct = r.headers.get('content-type') || '';
          return r.ok && ct.indexOf('application/json') !== -1 ? r.json() : null;
        })
        .catch(function () {
          return null;
        });
    } else {
      window.__zenovaSnapshotPromise = fetch('./catalog-snapshot.json', {
        method: 'GET',
        mode: 'cors',
        credentials: 'same-origin',
      })
        .then(function (r) {
          var ct = r.headers.get('content-type') || '';
          return r.ok && ct.indexOf('application/json') !== -1 ? r.json() : null;
        })
        .then(function (snap) {
          if (snap && snap.optImages && typeof snap.optImages === 'object') {
            window.__zenovaOptImageMap = snap.optImages;
          }
          if (hasProductParam && snap && Array.isArray(snap.products)) {
            var sp = new URLSearchParams(search);
            var idParam = sp.get('product');
            var pidParam = (sp.get('pid') || '').trim().toLowerCase();
            var match = null;
            for (var i = 0; i < snap.products.length; i++) {
              var item = snap.products[i];
              if (!item) continue;
              if (idParam && item.id === idParam) {
                match = item;
                break;
              }
              if (pidParam && (item.sku || '').trim().toLowerCase() === pidParam) {
                match = item;
                break;
              }
            }
            if (match && match.imageUrl) {
              var optUrl = (snap.optImages && snap.optImages[match.imageUrl]) || match.imageUrl;
              if (optUrl && optUrl.indexOf('/assets/opt/') === 0) {
                optUrl = optUrl.replace(/-(?:240|400)\.webp$/, '-600.webp');
              }
              var imgPreload = document.createElement('link');
              imgPreload.rel = 'preload';
              imgPreload.as = 'image';
              imgPreload.href = optUrl;
              imgPreload.setAttribute('fetchpriority', 'high');
              document.head.appendChild(imgPreload);
            }
          }
          return snap;
        })
        .catch(function () {
          return null;
        });
    }
  } catch (e) {}
})();
