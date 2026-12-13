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
          return snap;
        })
        .catch(function () {
          return null;
        });
    }
  } catch (e) {}
})();
