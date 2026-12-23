/* Schnitzelhof Bad Mergentheim – Seitenlogik (ohne Abhängigkeiten, ohne Tracking) */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (p) => (p ? `${esc(p)}&nbsp;€` : '');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const LD_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const TAGS = { klassisch: 'Klassisch', kaese: 'Mit Käse', herzhaft: 'Herzhaft', fruchtig: 'Fruchtig', burger: 'Burger' };

  const state = { site: null, menu: null, drinks: null, tab: 'schnitzel', drinkTab: 0, filter: 'alle', q: '' };

  async function getJSON(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return r.json();
  }

  /* ---------- Design-Schalter ---------- */
  function initTheme() {
    const root = document.documentElement;
    const isLight = () => (root.dataset.theme ? root.dataset.theme === 'light' : matchMedia('(prefers-color-scheme: light)').matches);
    $('#themeBtn').addEventListener('click', () => {
      const next = isLight() ? 'dark' : 'light';
      root.dataset.theme = next;
      try { localStorage.setItem('theme', next); } catch (e) { /* ignorieren */ }
    });
  }

  /* ---------- Reveal ---------- */
  function initReveal() {
    const els = $$('.reveal');
    if (!('IntersectionObserver' in window) || reduced) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach((e) => io.observe(e));
  }

  /* ---------- Öffnungsstatus ---------- */
  function berlinNow() {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    return { wd: DAYS.findIndex((_, i) => LD_DAYS[i] === get('weekday')), min: parseInt(get('hour'), 10) * 60 + parseInt(get('minute'), 10) };
  }
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

  function renderStatus() {
    const site = state.site;
    const { wd, min } = berlinNow();
    const line = $('#statusLine'), sub = $('#statusSub');
    const entryOf = (d) => site.zeiten.find((z) => z.wochentage.includes(d));
    const today = entryOf(wd);
    line.classList.remove('open', 'closed');
    if (today && !today.ruhetag && min >= toMin(today.von) && min < toMin(today.bis)) {
      line.classList.add('open');
      line.innerHTML = '<span class="dot"></span>Jetzt geöffnet';
      sub.textContent = site.zeitenHinweis || `Bis ${today.bis} Uhr`;
      return;
    }
    line.classList.add('closed');
    line.innerHTML = '<span class="dot"></span>Gerade geschlossen';
    for (let d = 0; d < 8; d++) {
      const day = (wd + d) % 7, e = entryOf(day);
      if (!e || e.ruhetag) continue;
      if (d === 0 && min >= toMin(e.von)) continue;
      const when = d === 0 ? 'Heute' : d === 1 ? 'Morgen' : DAYS[day];
      sub.textContent = `${when} wieder ab ${e.von} Uhr`;
      return;
    }
    sub.textContent = 'Bitte telefonisch nachfragen';
  }

  function renderHours() {
    const { wd } = berlinNow();
    $('#zeitenTabelle tbody').innerHTML = state.site.zeiten.map((z) =>
      `<tr class="${z.wochentage.includes(wd) ? 'today' : ''}"><th scope="row">${esc(z.tage)}</th><td>${esc(z.zeit)}</td></tr>`).join('');
    $('#zeitenHinweis').textContent = state.site.zeitenHinweis || '';
  }

  /* ---------- Seite füllen ---------- */
  function renderSite() {
    const s = state.site;
    const a = s.adresse;
    const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${a.strasse}, ${a.plz} ${a.ort}`);
    const tel = 'tel:' + s.telefonLink;
    if (s.hinweis && s.hinweis.aktiv && (s.hinweis.text || s.hinweis.titel)) {
      const b = $('#hinweis');
      b.innerHTML = (s.hinweis.titel ? `<strong>${esc(s.hinweis.titel)}</strong> ` : '') + esc(s.hinweis.text);
      b.hidden = false;
    }
    if (s.claim) { /* Claim steht fest im HTML; Untertitel ist änderbar */ }
    if (s.untertitel) $('#untertitel').textContent = s.untertitel;

    const p = s.plaetze || {};
    const total = (p.innen || 0) + (p.nebenzimmer || 0) + (p.biergarten || 0);
    $('#plaetzeGesamt').textContent = total;
    $('#facts').innerHTML = [
      [p.innen, 'Plätze in der Gaststube'], [p.nebenzimmer, 'Plätze im Nebenzimmer (Gruppen & Feiern)'], [p.biergarten, 'Plätze im Biergarten'],
    ].filter((x) => x[0]).map((x) => `<li><b>${x[0]}</b><span>${esc(x[1])}</span></li>`).join('');

    $('#adresse').innerHTML = `<strong>${esc(s.name)}</strong><br>${esc(a.strasse)}<br>${esc(a.plz)} ${esc(a.ort)}`;
    const links = [
      [tel, 'i-phone', s.telefon, ''], [`mailto:${s.email}`, 'i-mail', s.email, ''], [maps, 'i-pin', 'Route planen (Google Maps)', ' target="_blank" rel="noopener"'],
      s.instagram && [s.instagram, 'i-insta', 'Instagram', ' target="_blank" rel="noopener"'],
      s.facebook && [s.facebook, 'i-fb', 'Facebook', ' target="_blank" rel="noopener"'],
    ].filter(Boolean);
    $('#kontaktLinks').innerHTML = links.map((l) => `<li><a href="${esc(l[0])}"${l[3]}><svg class="ic" aria-hidden="true"><use href="#${l[1]}"/></svg>${esc(l[2])}</a></li>`).join('');
    ['#dockCall', '#callBtn'].forEach((id) => { $(id).href = tel; });
    $('#dockMap').href = maps;
    if (s.whatsapp) $('#waBtn').hidden = false;

    // Strukturierte Daten aus den echten Zeiten
    const ld = $('script[type="application/ld+json"]');
    try {
      const o = JSON.parse(ld.textContent);
      o.name = s.name; o.telephone = s.telefonLink; o.email = s.email;
      o.address = { '@type': 'PostalAddress', streetAddress: a.strasse, postalCode: a.plz, addressLocality: a.ort, addressCountry: 'DE' };
      o.openingHoursSpecification = s.zeiten.filter((z) => !z.ruhetag && z.von).map((z) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: z.wochentage.map((d) => LD_DAYS[d]), opens: z.von, closes: z.bis }));
      o.sameAs = [s.instagram, s.facebook].filter(Boolean);
      ld.textContent = JSON.stringify(o);
    } catch (e) { /* statische Daten bleiben */ }

    renderStatus(); renderHours();
    setInterval(() => { renderStatus(); renderHours(); }, 60000);
    initQuotes(); initMonat(); initForm();
  }

  function initQuotes() {
    const list = state.site.sprueche || [];
    const el = $('#spruch');
    if (!list.length) return;
    let i = Math.floor(Math.random() * list.length);
    const show = () => { el.textContent = '„' + list[i] + '“'; };
    show();
    if (reduced || list.length < 2) return;
    setInterval(() => {
      if (document.hidden) return;
      el.classList.add('swap');
      setTimeout(() => { i = (i + 1) % list.length; show(); el.classList.remove('swap'); }, 350);
    }, 9000);
  }

  function initMonat() {
    const m = state.site.monatsschnitzel;
    if (!m || !m.aktiv || !m.name) return;
    $('#monat').hidden = false;
    $('#monatKicker').textContent = 'Schnitzel des Monats' + (m.monat ? ' · ' + m.monat : '');
    $('#h-monat').textContent = m.name;
    $('#monatText').textContent = m.beschreibung || '';
    $('#monatPreis').innerHTML = eur(m.preis);
    $('#monatHinweis').textContent = m.hinweis || '';
  }

  /* ---------- Karte ---------- */
  const allTabs = () => [...state.menu.tabs.map((t) => ({ id: t.id, titel: t.titel })), { id: 'getraenke', titel: 'Getränke' }];

  function hl(s) {
    const q = state.q;
    if (!q) return esc(s);
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig');
    let out = '', last = 0, m;
    while ((m = re.exec(s ?? ''))) {
      out += esc(s.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
    }
    return out + esc((s ?? '').slice(last));
  }

  function dishCard(g) {
    const price = g.preis ? `<span class="price">${eur(g.preis)}${g.zusatz ? `<small>${esc(g.zusatz)}</small>` : ''}</span>` : '';
    const extras = (g.extras && g.extras.length)
      ? `${g.extrasTitel ? `<p class="extras-t">${esc(g.extrasTitel)}</p>` : ''}<ul class="extras">${g.extras.map((x) => `<li><span>${hl(x.text)}</span>${x.preis ? `<b>+&nbsp;${eur(x.preis)}</b>` : ''}</li>`).join('')}</ul>` : '';
    return `<article class="dish"><div class="dish-top"><div>${g.kicker ? `<span class="kicker">${hl(g.kicker)}</span>` : ''}<h4>${hl(g.name)}</h4></div>${price}</div>${g.text ? `<p>${hl(g.text)}</p>` : ''}${extras}</article>`;
  }

  function dgroup(g, open) {
    const lines = g.zeilen.map((z) => {
      const prices = z.preise.map((p) => `<span>${p[0] ? `<small>${esc(p[0])}</small>` : ''}${eur(p[1])}</span>`).join('');
      return `<div class="dline"><div><strong>${hl(z.name)}</strong>${z.text ? `<p>${hl(z.text)}</p>` : ''}</div><div class="dprices">${prices}</div></div>`;
    }).join('');
    return `<details class="dgroup"${open ? ' open' : ''}><summary>${esc(g.titel)}</summary>${lines}</details>`;
  }

  function renderTabs() {
    const box = $('#tabs');
    box.innerHTML = allTabs().map((t) => `<button class="tab" role="tab" id="tab-${t.id}" aria-selected="${t.id === state.tab}" aria-controls="karte" tabindex="${t.id === state.tab ? 0 : -1}" data-id="${t.id}">${esc(t.titel)}</button>`).join('');
    box.onclick = (e) => { const b = e.target.closest('.tab'); if (b) selectTab(b.dataset.id); };
    box.onkeydown = (e) => {
      const tabs = $$('.tab', box); const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      let n = null;
      if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); tabs[n].focus(); selectTab(tabs[n].dataset.id); }
    };
  }

  function selectTab(id) {
    state.tab = id; state.filter = 'alle';
    if (state.q) { state.q = ''; $('#suche').value = ''; }
    $$('.tab').forEach((b) => { const on = b.dataset.id === id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    renderKarte();
  }

  function selectDrinkTab(i) {
    state.drinkTab = i;
    renderKarte();
  }

  function renderKarte() {
    const box = $('#karte');
    box.setAttribute('role', 'tabpanel');
    box.setAttribute('aria-labelledby', 'tab-' + state.tab);
    if (state.q.length >= 2) return renderSearch(box);
    if (state.tab === 'getraenke') {
      const um = state.drinks.untermenues;
      const sub = `<div class="filters" role="group" aria-label="Getränkearten">${um.map((u, i) => `<button class="fchip" type="button" data-i="${i}" aria-pressed="${i === state.drinkTab}">${esc(u.titel)}</button>`).join('')}</div>`;
      const active = um[state.drinkTab] || um[0];
      box.innerHTML = `<div class="cat-head"><h3>${esc(state.drinks.titel || 'Getränke')}</h3></div>${sub}<div class="drinks">${active.gruppen.map((g, i) => dgroup(g, i === 0)).join('')}</div>`;
      $$('.fchip', box).forEach((b) => b.addEventListener('click', () => selectDrinkTab(+b.dataset.i)));
      return;
    }
    const tab = state.menu.tabs.find((t) => t.id === state.tab);
    box.innerHTML = tab.kategorien.map((k, ki) => {
      const tags = [...new Set(k.gerichte.flatMap((g) => g.tags || []))].filter((t) => TAGS[t]);
      const filters = k.filter && tags.length ? `<div class="filters" role="group" aria-label="Filter">${['alle', ...tags].map((t) => `<button class="fchip" type="button" data-tag="${t}" aria-pressed="${t === state.filter}">${t === 'alle' ? 'Alle' : TAGS[t]}</button>`).join('')}</div>` : '';
      return `<section class="cat" data-k="${ki}"><div class="cat-head"><h3>${esc(k.titel)}</h3>${k.intro ? `<p>${esc(k.intro)}</p>` : ''}</div>${filters}<div class="dishes">${dishList(k)}</div>${k.hinweise ? `<ul class="notes">${k.hinweise.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}</section>`;
    }).join('');
    $$('.fchip', box).forEach((b) => b.addEventListener('click', () => {
      state.filter = b.dataset.tag;
      $$('.fchip', box).forEach((x) => x.setAttribute('aria-pressed', x === b));
      const sec = b.closest('.cat'); const k = tab.kategorien[+sec.dataset.k];
      $('.dishes', sec).innerHTML = dishList(k);
    }));
  }

  function dishList(k) {
    const list = k.gerichte.filter((g) => state.filter === 'alle' || (g.tags || []).includes(state.filter));
    return list.map(dishCard).join('') || '<p class="empty">Dazu gibt es gerade nichts.</p>';
  }

  function renderSearch(box) {
    const q = state.q.toLowerCase();
    const has = (...v) => v.some((x) => String(x || '').toLowerCase().includes(q));
    let html = '', n = 0;
    state.menu.tabs.forEach((t) => t.kategorien.forEach((k) => {
      const hits = k.gerichte.filter((g) => has(g.name, g.text, g.kicker, (g.tags || []).map((x) => TAGS[x] || x).join(' '), (g.extras || []).map((x) => x.text).join(' ')));
      if (hits.length) { n += hits.length; html += `<h3 class="result-h">${esc(t.titel)} · ${esc(k.titel)}</h3><div class="dishes">${hits.map(dishCard).join('')}</div>`; }
    }));
    state.drinks.untermenues.forEach((u) => u.gruppen.forEach((g) => {
      const zeilen = g.zeilen.filter((z) => has(z.name, z.text, g.titel, u.titel));
      if (zeilen.length) { n += zeilen.length; html += `<h3 class="result-h">Getränke · ${esc(u.titel)} · ${esc(g.titel)}</h3><div class="drinks">${dgroup({ titel: g.titel, zeilen }, true)}</div>`; }
    }));
    box.innerHTML = n ? html : `<p class="empty">Nichts gefunden für „${esc(state.q)}“. Versuch es mit einem anderen Begriff.</p>`;
  }

  function initKarte() {
    $('#stand').textContent = state.menu.stand ? 'Stand der Karte: ' + state.menu.stand : '';
    $('#karteHinweis').textContent = state.menu.hinweis || '';
    const sc = state.menu.tabs.find((t) => t.id === 'schnitzel');
    const count = sc ? sc.kategorien[0].gerichte.length : 0;
    if (count) $('#chipCount').textContent = `${count} Schnitzel-Variationen`;
    renderTabs(); renderKarte();
    let t;
    $('#suche').addEventListener('input', (e) => {
      clearTimeout(t);
      t = setTimeout(() => { state.q = e.target.value.trim(); renderKarte(); }, 120);
    });
  }

  /* ---------- Orakel ---------- */
  function initOrakel() {
    const dlg = $('#orakel');
    const sc = state.menu.tabs.find((t) => t.id === 'schnitzel');
    const list = sc ? sc.kategorien[0].gerichte : [];
    if (!list.length) { $('#orakelBtn').hidden = true; return; }
    let timer;
    const roll = () => {
      clearInterval(timer);
      const out = $('#oName');
      const final = list[Math.floor(Math.random() * list.length)];
      const done = () => { out.classList.remove('roll'); out.textContent = final.name; $('#oText').textContent = final.text || ''; $('#oPreis').innerHTML = eur(final.preis); };
      if (reduced) return done();
      let n = 0; out.classList.add('roll'); $('#oText').textContent = ''; $('#oPreis').textContent = '';
      timer = setInterval(() => { out.textContent = list[Math.floor(Math.random() * list.length)].name; if (++n > 14) { clearInterval(timer); done(); } }, 80);
    };
    $('#orakelBtn').addEventListener('click', () => { dlg.showModal(); roll(); });
    $('#oAgain').addEventListener('click', roll);
    $('#oKarte').addEventListener('click', () => { state.tab = 'schnitzel'; dlg.close(); });
    dlg.addEventListener('close', () => clearInterval(timer));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }

  /* ---------- Galerie ---------- */
  function initGallery() {
    const items = $$('.g');
    const dlg = $('#lightbox');
    let i = 0;
    const show = (n) => {
      i = (n + items.length) % items.length;
      const b = items[i];
      const img = $('#lbImg'); img.src = b.dataset.full; img.alt = b.dataset.alt || '';
      $('#lbCap').textContent = `${$('span', b).textContent} (${i + 1}/${items.length})`;
    };
    items.forEach((b, n) => b.addEventListener('click', () => { show(n); dlg.showModal(); }));
    $('#lbPrev').addEventListener('click', () => show(i - 1));
    $('#lbNext').addEventListener('click', () => show(i + 1));
    dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  }

  /* ---------- Reservierung ---------- */
  function initForm() {
    const s = state.site;
    const f = $('#resForm');
    const date = f.elements.datum, time = f.elements.zeit, err = $('#resErr');
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    date.min = iso(new Date());
    const entryFor = (v) => { if (!v) return null; const d = new Date(v + 'T12:00:00').getDay(); return s.zeiten.find((z) => z.wochentage.includes(d)); };
    const fillTimes = () => {
      const e = entryFor(date.value);
      const prev = time.value;
      time.innerHTML = '';
      if (!e || e.ruhetag || !e.von) { time.innerHTML = '<option value="">–</option>'; return e; }
      for (let m = toMin(e.von); m <= toMin(e.bis) - 90; m += 30) {
        const t = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
        time.insertAdjacentHTML('beforeend', `<option value="${t}">${t} Uhr</option>`);
      }
      if ([...time.options].some((o) => o.value === prev)) time.value = prev;
      return e;
    };
    fillTimes();
    date.addEventListener('change', () => {
      const e = fillTimes();
      err.hidden = !(e && e.ruhetag);
      if (e && e.ruhetag) err.textContent = `${e.tage}: ${e.zeit}. Bitte einen anderen Tag wählen.`;
    });
    let weg = 'email';
    $$('button[data-weg]', f).forEach((b) => b.addEventListener('click', () => { weg = b.dataset.weg; }));
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const v = (k) => String(f.elements[k].value || '').trim();
      const e = entryFor(v('datum'));
      if (!v('datum') || !v('zeit') || !v('name') || !v('telefon') || !v('personen')) { err.textContent = 'Bitte Datum, Uhrzeit, Personenzahl, Name und Telefonnummer ausfüllen.'; err.hidden = false; return; }
      if (e && e.ruhetag) { err.textContent = `${e.tage}: ${e.zeit}. Bitte einen anderen Tag wählen.`; err.hidden = false; return; }
      err.hidden = true;
      const [j, m, t] = v('datum').split('-');
      const text = ['Reservierungsanfrage', '', `Datum: ${t}.${m}.${j}`, `Uhrzeit: ${v('zeit')} Uhr`, `Personen: ${v('personen')}`, `Name: ${v('name')}`, `Telefon: ${v('telefon')}`, v('hinweis') ? `Anmerkung: ${v('hinweis')}` : ''].join('\n').trim();
      if (weg === 'whatsapp' && s.whatsapp) location.href = `https://wa.me/${s.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
      else location.href = `mailto:${s.email}?subject=${encodeURIComponent(`Reservierungsanfrage ${t}.${m}.`)}&body=${encodeURIComponent(text)}`;
    });
  }

  /* ---------- Nach oben ---------- */
  function initToTop() {
    const btn = $('#toTop');
    if (!btn) return;
    const onScroll = () => btn.classList.toggle('show', window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }));
  }

  /* ---------- Start ---------- */
  async function start() {
    initTheme(); initReveal(); initGallery(); initToTop();
    $('#jahr').textContent = new Date().getFullYear();
    try {
      [state.site, state.menu, state.drinks] = await Promise.all([getJSON('data/site.json'), getJSON('data/speisekarte.json'), getJSON('data/getraenke.json')]);
    } catch (e) {
      $('#karte').innerHTML = '<p class="empty">Die Karte konnte gerade nicht geladen werden. Bitte versuch es später noch einmal oder ruf uns an: 01520 5669902.</p>';
      $('#statusLine').textContent = 'Öffnungszeiten nicht verfügbar';
      return;
    }
    renderSite(); initKarte(); initOrakel();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  start();
})();
