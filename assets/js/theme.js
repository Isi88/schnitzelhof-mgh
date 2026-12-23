/* Wird synchron im <head> geladen: verhindert Flackern beim Design-Wechsel. */
(function () {
  var d = document.documentElement;
  d.classList.add('js');
  try {
    var t = localStorage.getItem('theme');
    if (t === 'light' || t === 'dark') d.setAttribute('data-theme', t);
  } catch (e) { /* Speicher nicht verfügbar: Systemeinstellung gilt */ }
})();
