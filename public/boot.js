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
  try {
    var search = window.location.search || '';
    var hasProductParam = /[?&](product|pid)=/.test(search);
    if (hasProductParam && window.__zenovaProductChunk) {
      var mp = document.createElement('link');
      mp.rel = 'modulepreload';
      mp.href = window.__zenovaProductChunk;
      document.head.appendChild(mp);
    } else if (!hasProductParam && (window.location.pathname === '/' || window.location.pathname === '/index.html')) {
      var heroPreload = document.createElement('link');
      heroPreload.rel = 'preload';
      heroPreload.as = 'image';
      heroPreload.href = './assets/hero-banner-studio.webp';
      heroPreload.type = 'image/webp';
      heroPreload.setAttribute('fetchpriority', 'high');
      document.head.appendChild(heroPreload);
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
                optUrl = optUrl.replace(/-400\.webp$/, '-600.webp');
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
