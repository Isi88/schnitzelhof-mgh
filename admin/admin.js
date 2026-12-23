/* Redaktion Schnitzelhof – Formulare für site.json, speisekarte.json, getraenke.json */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const csrf = $('meta[name="csrf"]').content;
  const state = { data: null, mtime: {}, dirty: new Set(), view: 'aktuelles', menuTab: null };

  const el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
    return e;
  };

  async function api(action, body) {
    const r = await fetch('?action=' + action, {
      method: body ? 'POST' : 'GET', headers: { 'X-CSRF': csrf, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
    });
    let j = {};
    try { j = await r.json(); } catch (e) { /* keine JSON-Antwort */ }
    if (r.status === 401) { location.reload(); }
    return { status: r.status, ...j };
  }

  function toast(msg, bad = false) {
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, bad ? 7000 : 3000);
  }
  const mark = (f) => { state.dirty.add(f); $('#dirty').hidden = false; syncBar(); };

  /* ---------- Feld-Helfer ---------- */
  const field = (label, input, hint) => el('label', { class: 'fld' }, el('span', {}, label), input, hint && el('small', { class: 'fine' }, hint));
  const txt = (o, k, f, attrs = {}) => el('input', { type: 'text', value: o[k] ?? '', ...attrs, onInput: (e) => { o[k] = e.target.value; mark(f); } });
  const area = (o, k, f, rows = 2) => { const t = el('textarea', { rows, onInput: (e) => { o[k] = e.target.value; mark(f); } }); t.value = o[k] ?? ''; return t; };
  const chk = (o, k, f, label) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: !!o[k], onChange: (e) => { o[k] = e.target.checked; mark(f); } }), el('span', {}, label));
  const linesArea = (o, k, f, rows = 3) => {
    const t = el('textarea', { rows, onInput: (e) => { o[k] = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); mark(f); } });
    t.value = (o[k] || []).join('\n'); return t;
  };
  const priceInp = (o, k, f) => txt(o, k, f, { inputmode: 'decimal', placeholder: '0,00', class: 'price-in', 'aria-label': 'Preis in Euro' });
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  const tools = (arr, i, f, rerender) => el('div', { class: 'tools' },
    el('button', { type: 'button', 'aria-label': 'Nach oben', title: 'Nach oben', onClick: () => { move(arr, i, -1); mark(f); rerender(); } }, '↑'),
    el('button', { type: 'button', 'aria-label': 'Nach unten', title: 'Nach unten', onClick: () => { move(arr, i, 1); mark(f); rerender(); } }, '↓'),
    el('button', { type: 'button', class: 'del', 'aria-label': 'Entfernen', title: 'Entfernen', onClick: () => { if (confirm('Wirklich entfernen?')) { arr.splice(i, 1); mark(f); rerender(); } } }, '✕'));

  /* ---------- Ansichten ---------- */
  const VIEWS = [
    ['aktuelles', 'Aktuelles'], ['karte', 'Speisekarte'], ['getraenke', 'Getränke'], ['zeiten', 'Zeiten & Kontakt'], ['sprueche', 'Sprüche'], ['konto', 'Passwort & Sicherungen'],
  ];

  function viewAktuelles() {
    const s = state.data.site; s.hinweis ||= {}; s.monatsschnitzel ||= {};
    return [
      el('section', { class: 'tile' }, el('h2', {}, 'Hinweis oben auf der Seite'),
        el('p', { class: 'muted' }, 'Zum Beispiel „Heute geschlossen“ oder „Betriebsferien vom … bis …“. Erscheint als orange Leiste ganz oben.'),
        chk(s.hinweis, 'aktiv', 'site', 'Hinweis anzeigen'),
        field('Titel (optional)', txt(s.hinweis, 'titel', 'site', { maxlength: 80 })), field('Text', txt(s.hinweis, 'text', 'site', { maxlength: 300 }))),
      el('section', { class: 'tile' }, el('h2', {}, 'Schnitzel des Monats'),
        chk(s.monatsschnitzel, 'aktiv', 'site', 'Auf der Seite anzeigen'),
        el('div', { class: 'grid2' }, field('Monat', txt(s.monatsschnitzel, 'monat', 'site', { placeholder: 'z. B. Januar 2027' })), field('Preis (€)', priceInp(s.monatsschnitzel, 'preis', 'site'))),
        field('Name', txt(s.monatsschnitzel, 'name', 'site')), field('Beschreibung', area(s.monatsschnitzel, 'beschreibung', 'site', 3)),
        field('Hinweis', txt(s.monatsschnitzel, 'hinweis', 'site'))),
      el('section', { class: 'tile' }, el('h2', {}, 'Startseite'), field('Untertitel unter „Schnitzel geht immer!“', area(s, 'untertitel', 'site', 2))),
    ];
  }

  function viewKarte() {
    const m = state.data.speisekarte;
    if (!state.menuTab || !m.tabs.some((t) => t.id === state.menuTab)) state.menuTab = m.tabs[0]?.id;
    const tab = m.tabs.find((t) => t.id === state.menuTab);
    const rerender = () => render();
    const out = [
      el('section', { class: 'tile' }, el('div', { class: 'grid2' }, field('Stand der Karte', txt(m, 'stand', 'speisekarte', { placeholder: 'z. B. 01/2027' })),
        field('Fußhinweis (Preise, Allergene)', area(m, 'hinweis', 'speisekarte', 3)))),
      el('div', { class: 'chipbar' }, m.tabs.map((t) => el('button', { type: 'button', class: 'fchip', 'aria-pressed': String(t.id === state.menuTab), onClick: () => { state.menuTab = t.id; rerender(); } }, t.titel))),
    ];
    tab.kategorien.forEach((k, ki) => {
      out.push(el('section', { class: 'tile' },
        el('div', { class: 'row-head' }, el('h2', {}, k.titel || 'Neue Kategorie'), tools(tab.kategorien, ki, 'speisekarte', rerender)),
        el('div', { class: 'grid2' }, field('Überschrift', txt(k, 'titel', 'speisekarte')), field('Einleitung (optional)', txt(k, 'intro', 'speisekarte'))),
        chk(k, 'filter', 'speisekarte', 'Filter-Schaltflächen anzeigen (nach „Tags“ der Gerichte)'),
        el('div', { class: 'list' }, (k.gerichte ||= []).map((g, gi) => dishRow(k.gerichte, g, gi, rerender))),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { k.gerichte.push({ name: '', text: '', preis: '' }); mark('speisekarte'); rerender(); } }, '+ Gericht hinzufügen'),
        field('Hinweise unter der Liste (eine Zeile pro Hinweis)', linesArea(k, 'hinweise', 'speisekarte', 3))));
    });
    out.push(el('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { tab.kategorien.push({ titel: 'Neue Kategorie', gerichte: [] }); mark('speisekarte'); rerender(); } }, '+ Kategorie hinzufügen'));
    return out;
  }

  function dishRow(list, g, gi, rerender) {
    const ex = { v: (g.extras || []).map((e) => `${e.text}${e.preis ? ' | ' + e.preis : ''}`).join('\n') };
    const tagsO = { v: (g.tags || []).join(', ') };
    return el('div', { class: 'dish-row' },
      el('div', { class: 'dish-main' },
        field('Name', txt(g, 'name', 'speisekarte')), field('Preis (€)', priceInp(g, 'preis', 'speisekarte')), tools(list, gi, 'speisekarte', rerender)),
      field('Beschreibung', txt(g, 'text', 'speisekarte')),
      el('details', {}, el('summary', {}, 'Mehr Optionen'),
        el('div', { class: 'grid2' },
          field('Zusatz am Preis', txt(g, 'zusatz', 'speisekarte', { placeholder: 'z. B. pro Person' })), field('Kleiner Titel über dem Namen', txt(g, 'kicker', 'speisekarte', { placeholder: 'z. B. ab 2 Personen' }))),
        field('Tags für Filter (Komma getrennt)', el('input', { type: 'text', value: tagsO.v, placeholder: 'klassisch, kaese, herzhaft, fruchtig, burger', onInput: (e) => { g.tags = e.target.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean); mark('speisekarte'); } })),
        field('Aufpreise / Extras (eine Zeile: Text | Preis)', (() => {
          const t = el('textarea', { rows: 3, placeholder: 'mit Sahne | 0,30', onInput: (e) => {
            g.extras = e.target.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.lastIndexOf('|'); return i < 0 ? { text: l, preis: '' } : { text: l.slice(0, i).trim(), preis: l.slice(i + 1).trim() }; });
            mark('speisekarte');
          } }); t.value = ex.v; return t;
        })()),
        field('Titel über den Extras', txt(g, 'extrasTitel', 'speisekarte', { placeholder: 'z. B. Dazu' }))));
  }

  const parsePreise = (v) => v.split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.lastIndexOf('='); return i < 0 ? ['', x] : [x.slice(0, i).trim(), x.slice(i + 1).trim()]; });
  const showPreise = (p) => (p || []).map((x) => (x[0] ? `${x[0]} = ${x[1]}` : x[1])).join('; ');

  function viewGetraenke() {
    const d = state.data.getraenke; d.gruppen ||= [];
    const rerender = () => render();
    const out = [el('section', { class: 'tile' }, field('Überschrift', txt(d, 'titel', 'getraenke')))];
    d.gruppen.forEach((g, gi) => {
      out.push(el('section', { class: 'tile' },
        el('div', { class: 'row-head' }, el('h2', {}, g.titel || 'Neue Gruppe'), tools(d.gruppen, gi, 'getraenke', rerender)),
        field('Name der Gruppe', txt(g, 'titel', 'getraenke')),
        el('div', { class: 'list' }, (g.zeilen ||= []).map((z, zi) => el('div', { class: 'dish-row' },
          el('div', { class: 'dish-main wide' }, field('Getränk', txt(z, 'name', 'getraenke')),
            field('Preise (Menge = Preis; mehrere mit Semikolon)', el('input', { type: 'text', value: showPreise(z.preise), placeholder: '0,3 l = 2,30; 0,5 l = 3,10', onInput: (e) => { z.preise = parsePreise(e.target.value); mark('getraenke'); } })),
            tools(g.zeilen, zi, 'getraenke', rerender)),
          field('Beschreibung (optional)', txt(z, 'text', 'getraenke'))))),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { g.zeilen.push({ name: '', preise: [['', '']] }); mark('getraenke'); rerender(); } }, '+ Getränk hinzufügen')));
    });
    out.push(el('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { d.gruppen.push({ titel: 'Neue Gruppe', zeilen: [] }); mark('getraenke'); rerender(); } }, '+ Gruppe hinzufügen'));
    return out;
  }

  const WD = [[1, 'Mo'], [2, 'Di'], [3, 'Mi'], [4, 'Do'], [5, 'Fr'], [6, 'Sa'], [0, 'So']];
  function viewZeiten() {
    const s = state.data.site; s.adresse ||= {}; s.plaetze ||= {}; s.zeiten ||= [];
    const rerender = () => render();
    const num = (o, k) => el('input', { type: 'number', min: 0, max: 9999, value: o[k] ?? 0, onInput: (e) => { o[k] = parseInt(e.target.value || '0', 10); mark('site'); } });
    return [
      el('section', { class: 'tile' }, el('h2', {}, 'Kontakt'),
        el('div', { class: 'grid2' }, field('Name', txt(s, 'name', 'site')), field('Straße', txt(s.adresse, 'strasse', 'site'))),
        el('div', { class: 'grid2' }, field('PLZ', txt(s.adresse, 'plz', 'site')), field('Ort', txt(s.adresse, 'ort', 'site'))),
        el('div', { class: 'grid2' }, field('Telefon (wie angezeigt)', el('input', { type: 'text', value: s.telefon ?? '', onInput: (e) => { s.telefon = e.target.value; s.telefonLink = ''; mark('site'); } }), 'Die Wählnummer wird automatisch erzeugt.'), field('E-Mail', txt(s, 'email', 'site', { type: 'email' }))),
        el('div', { class: 'grid2' }, field('WhatsApp-Nummer (optional)', txt(s, 'whatsapp', 'site', { placeholder: '+49 …' }), 'Mit Nummer erscheint ein WhatsApp-Knopf im Reservierungsformular.'), field('Instagram-Link', txt(s, 'instagram', 'site', { placeholder: 'https://…' }))),
        field('Facebook-Link', txt(s, 'facebook', 'site', { placeholder: 'https://…' }))),
      el('section', { class: 'tile' }, el('h2', {}, 'Sitzplätze'),
        el('div', { class: 'grid3' }, field('Gaststube', num(s.plaetze, 'innen')), field('Nebenzimmer', num(s.plaetze, 'nebenzimmer')), field('Biergarten', num(s.plaetze, 'biergarten')))),
      el('section', { class: 'tile' }, el('h2', {}, 'Öffnungszeiten'),
        el('p', { class: 'muted' }, 'Die Uhrzeiten steuern „Jetzt geöffnet“ und das Reservierungsformular. Der Anzeigetext erscheint in der Tabelle.'),
        el('div', { class: 'list' }, s.zeiten.map((z, i) => el('div', { class: 'dish-row' },
          el('div', { class: 'dish-main wide' }, field('Tage', txt(z, 'tage', 'site', { placeholder: 'z. B. Mittwoch bis Freitag' })), field('Anzeigetext', txt(z, 'zeit', 'site', { placeholder: 'z. B. ab 17:30 Uhr' })), tools(s.zeiten, i, 'site', rerender)),
          el('div', { class: 'wd' }, WD.map(([n, l]) => el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: (z.wochentage || []).includes(n), onChange: (e) => { const set = new Set(z.wochentage || []); e.target.checked ? set.add(n) : set.delete(n); z.wochentage = [...set].sort(); mark('site'); } }), el('span', {}, l)))),
          el('div', { class: 'grid3' }, chk(z, 'ruhetag', 'site', 'Ruhetag (geschlossen)'), field('Öffnet', txt(z, 'von', 'site', { placeholder: '17:30', maxlength: 5 })), field('Küche bis', txt(z, 'bis', 'site', { placeholder: '21:00', maxlength: 5 })))))),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { s.zeiten.push({ tage: '', zeit: '', wochentage: [], von: '', bis: '' }); mark('site'); rerender(); } }, '+ Zeile hinzufügen'),
        field('Hinweis unter den Zeiten', txt(s, 'zeitenHinweis', 'site'))),
    ];
  }

  function viewSprueche() {
    const s = state.data.site;
    return [el('section', { class: 'tile' }, el('h2', {}, 'Sprüche'), el('p', { class: 'muted' }, 'Werden auf der Startseite abwechselnd gezeigt. Eine Zeile pro Spruch.'), linesArea(s, 'sprueche', 'site', 16))];
  }

  function viewKonto() {
    const cur = el('input', { type: 'password', autocomplete: 'current-password' });
    const nw = el('input', { type: 'password', autocomplete: 'new-password', minlength: 10 });
    const sel = el('select', {}, ['site', 'speisekarte', 'getraenke'].map((f) => el('option', { value: f }, { site: 'Zeiten, Kontakt, Aktuelles, Sprüche', speisekarte: 'Speisekarte', getraenke: 'Getränke' }[f])));
    const box = el('div', { class: 'list' });
    const loadList = async () => {
      const r = await api('backups', { file: sel.value });
      box.replaceChildren(...((r.list || []).map((n) => {
        const d = n.match(/(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/);
        const label = d ? `${d[3]}.${d[2]}.${d[1]}, ${d[4]}:${d[5]} Uhr` : n;
        return el('div', { class: 'bk' }, el('span', {}, label), el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: async () => {
          if (!confirm(`Stand vom ${label} wiederherstellen? Der aktuelle Stand wird vorher gesichert.`)) return;
          const x = await api('restore', { file: sel.value, name: n });
          if (x.ok) { state.data[sel.value === 'site' ? 'site' : sel.value] = x.data; state.mtime[sel.value] = x.mtime; state.dirty.delete(sel.value); toast('Wiederhergestellt.'); loadList(); syncBar(); } else toast(x.error || 'Fehler', true);
        } }, 'Wiederherstellen'));
      })));
      if (!r.list || !r.list.length) box.replaceChildren(el('p', { class: 'muted' }, 'Noch keine früheren Stände.'));
    };
    sel.addEventListener('change', loadList); queueMicrotask(loadList);
    return [
      el('section', { class: 'tile' }, el('h2', {}, 'Passwort ändern'),
        field('Aktuelles Passwort', cur), field('Neues Passwort (mindestens 10 Zeichen)', nw),
        el('button', { type: 'button', class: 'btn btn-primary btn-sm', onClick: async () => {
          const r = await api('password', { current: cur.value, new: nw.value });
          if (r.ok) { toast('Passwort geändert.'); cur.value = ''; nw.value = ''; } else toast(r.error || 'Fehler', true);
        } }, 'Passwort speichern')),
      el('section', { class: 'tile' }, el('h2', {}, 'Frühere Stände'), el('p', { class: 'muted' }, 'Bei jedem Speichern wird der vorherige Stand gesichert (die letzten 40 je Bereich).'), field('Bereich', sel), box),
    ];
  }

  /* ---------- Rahmen ---------- */
  const FILE_OF = { aktuelles: ['site'], zeiten: ['site'], sprueche: ['site'], karte: ['speisekarte'], getraenke: ['getraenke'], konto: [] };
  function syncBar() {
    $('#dirty').hidden = state.dirty.size === 0;
    const b = $('#saveBtn'); if (b) b.disabled = state.dirty.size === 0;
  }

  function render() {
    const tabs = $('#admTabs');
    tabs.replaceChildren(...VIEWS.map(([id, t]) => el('button', { class: 'tab', role: 'tab', type: 'button', 'aria-selected': String(id === state.view), onClick: () => { state.view = id; render(); } }, t, (FILE_OF[id] || []).some((f) => state.dirty.has(f)) ? ' •' : '')));
    const fn = { aktuelles: viewAktuelles, karte: viewKarte, getraenke: viewGetraenke, zeiten: viewZeiten, sprueche: viewSprueche, konto: viewKonto }[state.view];
    const bar = state.view === 'konto' ? null : el('div', { class: 'savebar' }, el('button', { id: 'saveBtn', type: 'button', class: 'btn btn-primary', onClick: saveAll }, 'Änderungen speichern'),
      el('span', { class: 'muted' }, 'Wird sofort auf der Webseite sichtbar.'));
    $('#app').replaceChildren(...[...fn(), bar].filter(Boolean));
    syncBar();
  }

  async function saveAll(force = false) {
    const files = [...state.dirty];
    if (!files.length) return;
    $('#saveBtn').disabled = true;
    for (const f of files) {
      const r = await api('save', { file: f, data: state.data[f], mtime: state.mtime[f], force: force === true });
      if (r.status === 409 && r.conflict) {
        if (confirm(r.error + '\n\nTrotzdem überschreiben? (Der andere Stand wird vorher gesichert.)')) return saveAll(true);
        syncBar(); return;
      }
      if (!r.ok) { toast(r.error || 'Speichern fehlgeschlagen.', true); syncBar(); return; }
      state.data[f] = r.data; state.mtime[f] = r.mtime; state.dirty.delete(f);
    }
    toast('Gespeichert. Die Änderungen sind online.');
    render();
  }

  window.addEventListener('beforeunload', (e) => { if (state.dirty.size) { e.preventDefault(); e.returnValue = ''; } });

  (async () => {
    const r = await api('load');
    if (!r.ok) { $('#app').textContent = r.error || 'Daten konnten nicht geladen werden.'; return; }
    state.data = { site: r.site, speisekarte: r.speisekarte, getraenke: r.getraenke };
    state.mtime = r.mtime;
    render();
  })();
})();
