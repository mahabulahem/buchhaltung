// Web-Version: Zeichen, einheitliche Felder und Bewegung (DESIGN.md, Abschnitte Formulare und Bewegung).
// Ändert nur das Aussehen. Texte der Knöpfe, Abläufe und Daten bleiben, wie sie sind.
(() => {
  const inhalt = document.getElementById('inhalt'), nav = document.querySelector('aside nav');
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = pfad => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', pfad); s.append(p);
    return s;
  };

  // ---------- Zeichen: jede Handlung hat überall dasselbe Bild ----------
  const BILD = {
    blatt: 'M6 3h9l4 4v14H6zM15 3v4h4M12 11v6M9 14h6', beleg: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', auto: 'M5 17V12l2-5h10l2 5v5zM5 12h14M8 17v2M16 17v2',
    auge: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', stift: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    eimer: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', zurueck: 'M4 12a8 8 0 1 0 3-6M4 4v4h4', doppelt: 'M9 9h10v11H9zM5 15V4h10', pdf: 'M6 3h9l4 4v14H6zM15 3v4h4M9 15h6',
    brief: 'M4 6h16v12H4zM4 7l8 6 8-6', flieger: 'M21 3L3 10l7 3 3 7zM10 13l5-5', haken: 'M5 12l5 5 9-10', raute: 'M9 4L7 20M17 4l-2 16M5 9h15M4 15h15',
    rechner: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01', holen: 'M12 4v11M7 11l5 5 5-5M5 20h14', kreuz: 'M6 6l12 12M18 6L6 18',
    plus: 'M12 5v14M5 12h14', klammer: 'M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l7-7', tausch: 'M4 8h13l-3-3M20 16H7l3 3', merk: 'M7 4h10v16l-5-4-5 4z',
    rede: 'M4 5h16v11H9l-5 4z', aufwaerts: 'M4 17l5-5 4 4 7-8M15 8h5v5', muenzen: 'M12 8c4 0 7-1 7-2.5S16 3 12 3 5 4 5 5.5 8 8 12 8zM5 5.5v6c0 1.5 3 2.5 7 2.5s7-1 7-2.5v-6M5 11.5v6c0 1.5 3 2.5 7 2.5s7-1 7-2.5v-6',
    uhr: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', achtung: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  };
  const KNOPF = [
    [/^(Neue Rechnung|Neuer Kostenvoranschlag|Rechnung nachtragen)$/, 'blatt'], [/^Beleg erfassen$/, 'beleg'], [/^Fahrt eintragen$/, 'auto'], [/^Vorschau$|ansehen$/, 'auge'],
    [/^(Bearbeiten|Ändern|Korrigieren)$|^Unterschrift /, 'stift'], [/^Löschen$/, 'eimer'], [/^Stornieren$/, 'zurueck'], [/^Kopieren$/, 'doppelt'], [/^PDF erzeugen$|\+ PDF/, 'pdf'], [/^Mailtext$/, 'brief'],
    [/^versendet$/, 'flieger'], [/^bezahlt$/, 'haken'], [/speichern$|^Speichern$/, 'haken'], [/^Nummer \d+ vergeben$/, 'raute'], [/^Berechnen$/, 'rechner'], [/herunterladen$|^Herunterladen$/i, 'holen'],
    [/^(Schließen|Abbrechen)$/, 'kreuz'], [/^(Erfassen|Neue Kategorie|Projekt anlegen)$/, 'plus'], [/^Nachweise/, 'klammer'], [/^In Rechnung umwandeln$/, 'tausch'], [/^Lücke begründen$/, 'rede'],
    [/^Abschließen/, 'haken'],
  ];
  const KACHEL = ['aufwaerts', 'beleg', 'muenzen', 'uhr'];

  function schmuecken(wurzel) {
    for (const b of wurzel.querySelectorAll('button:not([data-bild]), a.knopf:not([data-bild]), td a:not([data-bild]), dialog a:not([data-bild])')) {
      b.dataset.bild = '';
      if (b.querySelector('svg') || b.closest('aside, .blatt, .editor-leiste')) continue;
      const text = b.textContent.trim(), treffer = KNOPF.find(([muster]) => muster.test(text));
      b.dataset.de = text;
      if (treffer) { b.prepend(svg(BILD[treffer[1]])); b.classList.add('mit-bild'); }
    }
    for (const [i, k] of [...wurzel.querySelectorAll('.kennzahlen > div:not([data-bild])')].entries()) {
      k.dataset.bild = '';
      const marke = document.createElement('i'); marke.className = 'abzeichen'; marke.append(svg(BILD[KACHEL[i % KACHEL.length]])); k.prepend(marke);
    }
    for (const w of wurzel.querySelectorAll('p.warn:not([data-bild]), div.warn:not([data-bild])')) { w.dataset.bild = ''; if (w.textContent.trim()) w.prepend(svg(BILD.achtung)); }
    beschriften(wurzel);
    ordnen(wurzel);
    zaehlen(wurzel);
  }

  // ---------- Felder: jedes Feld hat seinen Namen sichtbar darüber ----------
  function beschriften(wurzel) {
    for (const f of wurzel.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]), select, textarea')) {
      if (f.dataset.name !== undefined || f.closest('label, table, .pos, aside, .webleiste')) continue;
      f.dataset.name = '';
      const name = (f.getAttribute('aria-label') || f.placeholder || '').replace(/\s*\(.*$/, '').replace(/^z\. B\. /, '').replace(/\s*TT\.MM\.JJJJ$/, '').trim() || 'Datum';
      if (!name || name.length > 34) continue;
      const rahmen = document.createElement('label'); rahmen.className = 'von-selbst';
      f.before(rahmen); rahmen.append(name, f);
    }
  }

  // ---------- Listen: höchstens zwei Handlungen je Zeile sichtbar, der Rest unter „…“ ----------
  // Am Telefon wird jede Zeile zu einer Karte; dafür bekommt jede Zelle den Namen ihrer Spalte.
  function blatt(ueberschrift, eintraege) {
    const box = document.createElement('dialog'); box.className = 'blatt'; box.ariaLabel = ueberschrift;
    const griff = document.createElement('div'); griff.className = 'griff';
    const kopf = document.createElement('b'); kopf.textContent = ueberschrift;
    const zu = () => { box.classList.add('geht'); setTimeout(() => box.close(), 200); };
    box.append(griff, kopf, ...eintraege.map(([text, bild, aktion]) => { const k = document.createElement('button'); k.type = 'button'; k.dataset.bild = ''; k.append(bild, text); k.onclick = () => { box.close(); aktion(); }; return k; }));
    box.onclick = e => { if (e.target === box) zu(); };
    box.oncancel = e => { e.preventDefault(); zu(); };
    box.onclose = () => box.remove();
    document.body.append(box); box.showModal();
  }
  function ordnen(wurzel) {
    for (const t of wurzel.querySelectorAll('table:not([data-geordnet])')) {
      t.dataset.geordnet = '';
      // Manche Tabellen haben kein thead/tbody: Kopfzeile ist die Zeile mit th.
      const kopfzeile = [...t.rows].find(r => r.querySelector('th')), zeilen = [...t.rows].filter(r => r !== kopfzeile);
      const kopf = kopfzeile ? [...kopfzeile.cells].map(th => th.textContent.trim()) : [];
      kopfzeile?.classList.add('kopfzeile');
      t.classList.toggle('karten', kopf.length > 4 || zeilen.some(r => r.querySelector('button, a, input, select')));
      for (const zeile of zeilen) { zeile.classList.add('zeile'); zeile.style.setProperty('--z', Math.min(zeilen.indexOf(zeile), 7)); }
      for (const zeile of zeilen) for (const [i, zelle] of [...zeile.cells].entries()) {
        zelle.dataset.th = kopf[i] || '';
        // Zustand als Text („offen, versendet …“, „bezahlt am …“) bekommt dieselbe Marke wie überall sonst.
        for (const k of [...zelle.childNodes]) if (k.nodeType === 3 && /^(offen|bezahlt)/.test(k.textContent.trim())) {
          const marke = document.createElement('span'); marke.className = 'marke' + (k.textContent.trim().startsWith('offen') ? ' offen' : ''); marke.textContent = k.textContent.trim(); k.replaceWith(marke);
        }
        const alle = [...zelle.querySelectorAll(':scope > button, :scope > a')];
        // Ein Zustand, der schon als Marke dasteht („versendet 13.02.2026“), braucht daneben keinen gleichnamigen Knopf.
        const marken = [...zelle.querySelectorAll(':scope > .marke')].map(m => m.textContent.trim().split(/[ :]/)[0]);
        const vorn = alle.filter(k => !marken.includes(k.textContent.trim())).slice(0, 2);
        const rest = alle.filter(k => !vorn.includes(k));
        if (rest.length < 2 && alle.length < 4) continue;
        for (const k of rest) k.classList.add('im-menue');
        const mehr = document.createElement('button'); mehr.type = 'button'; mehr.className = 'mini mehr-knopf'; mehr.dataset.bild = ''; mehr.ariaLabel = 'Weitere Aktionen';
        mehr.append(svg('M5 12h.01M12 12h.01M19 12h.01'));
        mehr.onclick = () => blatt(zeile.children[0]?.textContent.trim() || 'Aktionen', rest.map(k => {
          const text = k.textContent.trim(), treffer = KNOPF.find(([muster]) => muster.test(k.dataset.de || text));
          return [text, svg(BILD[treffer ? treffer[1] : 'plus']), () => k.click()];
        }));
        (vorn.at(-1) || alle[0]).after(mehr);
      }
    }
  }

  // ---------- Große Beträge zählen einmal hoch ----------
  function zaehlen(wurzel) {
    for (const e of wurzel.querySelectorAll('.kennzahlen strong:not([data-gezaehlt]), .gross:not([data-gezaehlt])')) {
      e.dataset.gezaehlt = '';
      const ziel = e.textContent, m = ziel.match(/^(-?[\d.]+),(\d\d)\s?€$/);
      if (!m || ruhig.matches || document.documentElement.dataset.bewegung === 'ruhig' || e.closest('.editor') || e.children.length) continue;
      const wert = Number(m[1].replace(/\./g, '') + '.' + m[2]), beginn = performance.now(), dauer = 900;
      const schritt = jetzt => {
        if (!e.isConnected) return;
        const t = Math.min(1, (jetzt - beginn) / dauer), weich = 1 - Math.pow(1 - t, 4);
        e.textContent = t < 1 ? (wert * weich).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €' : ziel;
        if (t < 1) requestAnimationFrame(schritt);
      };
      requestAnimationFrame(schritt);
    }
  }

  let geplant;
  const beobachten = () => { cancelAnimationFrame(geplant); geplant = requestAnimationFrame(() => { schmuecken(inhalt); for (const d of document.querySelectorAll('dialog')) schmuecken(d); }); };
  new MutationObserver(beobachten).observe(document.body, { childList: true, subtree: true });
  beobachten();

  // ---------- Der Zeiger gleitet zur gewählten Seite ----------
  const zeiger = document.createElement('i'); zeiger.className = 'zeiger'; nav.prepend(zeiger); nav.classList.add('mit-zeiger');
  function zeigen() {
    const ziel = [...nav.querySelectorAll('button.aktiv')].find(b => b.offsetParent);
    zeiger.style.opacity = ziel ? 1 : 0;
    if (ziel) {
      // Lage gegen die Leiste messen: stimmt auch bei Schreibrichtung von rechts nach links.
      const z = ziel.getBoundingClientRect(), n = nav.getBoundingClientRect();
      zeiger.style.width = z.width + 'px'; zeiger.style.height = z.height + 'px'; zeiger.style.translate = `${z.left - n.left - nav.clientLeft + nav.scrollLeft}px ${z.top - n.top - nav.clientTop}px`;
    }
  }
  new MutationObserver(zeigen).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
  addEventListener('resize', zeigen); document.fonts?.ready.then(zeigen); zeigen();

  // ---------- Lichtpunkt folgt dem Zeiger über die Karten (nur mit Maus) ----------
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) document.addEventListener('pointermove', e => {
    const k = e.target.closest?.('main .box, main .karte, main .kennzahlen, main > table, #inhalt > table');
    if (!k) return;
    const r = k.getBoundingClientRect();
    k.style.setProperty('--mx', e.clientX - r.left + 'px'); k.style.setProperty('--my', e.clientY - r.top + 'px');
  }, { passive: true });

  // ---------- Kurze Bestätigung nach dem Speichern ----------
  document.addEventListener('gespeichert', () => {
    document.querySelector('.meldung-unten')?.remove();
    const m = document.createElement('div'); m.className = 'meldung-unten'; m.setAttribute('role', 'status'); m.append(svg(BILD.haken), 'Gespeichert');
    document.body.append(m);
    setTimeout(() => { m.classList.add('geht'); setTimeout(() => m.remove(), 400); }, 1900);
  });
})();
