/* Füllt Adresse/Kontakt auf den Rechtstexten aus data/site.json. */
(() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  fetch('data/site.json', { cache: 'no-cache' }).then((r) => r.json()).then((s) => {
    const a = s.adresse;
    document.querySelectorAll('[data-fill]').forEach((el) => {
      const k = el.dataset.fill;
      if (k === 'adresse') el.innerHTML = `${esc(a.strasse)}<br>${esc(a.plz)} ${esc(a.ort)}`;
      if (k === 'telefon') el.textContent = s.telefon;
      if (k === 'email') { el.textContent = s.email; el.href = 'mailto:' + s.email; }
      if (k === 'name') el.textContent = s.name;
    });
  }).catch(() => {});
  document.getElementById('jahr').textContent = new Date().getFullYear();
})();
