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
    window.__zenovaFastConfigPromise = fetch(
      'https://firestore.googleapis.com/v1/projects/zenova-mart-d7467/databases/ai-studio-f0767b9e-49c8-4714-a221-b16e7c44ffc5/documents/store_config/main',
      { method: 'GET' }
    )
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .catch(function () {
        return null;
      });
  } catch (e) {}
})();
