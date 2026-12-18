// Web-Version: ersetzt den Server des Mac-Programms.
// 1) "Ablage": die Dateien aus dem OneDrive, im Arbeitsspeicher. Nichts davon wird auf dem Gerät gespeichert.
// 2) "Web.api": beantwortet die Anfragen der Oberfläche mit derselben Rechenlogik wie am Mac (logik.js).
// Stufe 2: nur lesen. Jede Änderung wird abgelehnt.
(() => {
  const DATEN = '/daten', PDFS = '/pdfs', BELEGE = '/belege';
  const ONEDRIVE = { [DATEN]: CONFIG.ordner, [PDFS]: CONFIG.rechnungen, [BELEGE]: CONFIG.ausgaben };
  const DATEIEN = ['nummern', 'rechnungen', 'stammdaten', 'ausgaben', 'fahrten', 'angebote', 'vorlagen'].map(n => n + '.json');

  const fuerNutzer = text => Object.assign(new Error(text), { fuerNutzer: true });
  const nurLesen = () => fuerNutzer('Die Web-Version kann im Moment nur anzeigen. Änderungen bitte am Mac vornehmen.');
  const nurAmMac = () => fuerNutzer('Das geht im Moment nur am Mac.');
  const spaeter = () => fuerNutzer('Diese Funktion kommt in einer späteren Stufe der Web-Version.');

  // ---------- Ablage: Ersatz für fs und path ----------

  const eintraege = new Map(); // Pfad -> { ordner, text }

  // Einheitliche Schreibweise: Umlaute zusammengesetzt (NFC), "." und ".." aufgelöst.
  function norm(p) {
    const teile = [];
    for (const t of String(p).normalize('NFC').split('/')) {
      if (!t || t === '.') continue;
      if (t === '..') teile.pop(); else teile.push(t);
    }
    return '/' + teile.join('/');
  }

  const path = {
    sep: '/',
    join: (...t) => { const p = t.filter(x => x !== '').join('/'); return p.startsWith('/') ? norm(p) : norm(p).slice(1) || '.'; },
    resolve: (...t) => norm(t.reduce((a, b) => (String(b).startsWith('/') ? b : a + '/' + b), '/')),
    isAbsolute: p => String(p).startsWith('/'),
    basename: p => norm(p).split('/').pop(),
    dirname: p => { const d = String(p).split('/').slice(0, -1).join('/'); return d || (String(p).startsWith('/') ? '/' : '.'); },
    extname: p => { const n = String(p).split('/').pop(); const i = n.lastIndexOf('.'); return i > 0 ? n.slice(i) : ''; },
    relative: (von, nach) => {
      const a = norm(von).split('/').filter(Boolean), b = norm(nach).split('/').filter(Boolean);
      let i = 0;
      while (i < a.length && i < b.length && a[i] === b[i]) i++;
      return [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/');
    },
  };

  const schreiben = () => { throw nurLesen(); };
  const fs = {
    constants: { COPYFILE_EXCL: 1 },
    existsSync: p => eintraege.has(norm(p)),
    readFileSync(p) {
      const e = eintraege.get(norm(p));
      if (!e || e.ordner || typeof e.text !== 'string') throw new Error(`Datei nicht geladen: ${p}`);
      return e.text;
    },
    readdirSync(p, optionen = {}) {
      const ordner = norm(p);
      if (!eintraege.get(ordner)?.ordner) throw Object.assign(new Error(`Ordner nicht gefunden: ${p}`), { code: 'ENOENT' });
      const vorn = ordner === '/' ? '/' : ordner + '/';
      const namen = [];
      for (const pfad of eintraege.keys()) {
        if (!pfad.startsWith(vorn)) continue;
        const rest = pfad.slice(vorn.length);
        if (optionen.recursive || !rest.includes('/')) namen.push(rest);
      }
      return namen.sort();
    },
    mkdirSync: schreiben, writeFileSync: schreiben, renameSync: schreiben, copyFileSync: schreiben,
    unlinkSync: schreiben, rmSync: schreiben, mkdtempSync: schreiben,
  };

  window.Ablage = { fs, path, nurLesen, nurAmMac };

  // ---------- Laden aus dem OneDrive ----------

  // Höchstens sechs Anfragen gleichzeitig.
  async function nacheinander(aufgaben, gleichzeitig = 6) {
    const warteschlange = [...aufgaben];
    await Promise.all(Array.from({ length: gleichzeitig }, async () => { while (warteschlange.length) await warteschlange.shift()(); }));
  }

  // Liest einen Ordner (mit Unterordnern) in die Ablage. "auslassen": Ordnernamen, deren Inhalt nicht gebraucht wird.
  async function ordnerLaden(pfad, onedrive, auslassen = []) {
    const liste = await OneDrive.kinder(onedrive);
    if (liste === null) return false;
    eintraege.set(norm(pfad), { ordner: true });
    const unterordner = [];
    for (const e of liste) {
      const p = norm(pfad + '/' + e.name);
      eintraege.set(p, { ordner: e.ordner, link: e.link });
      if (e.ordner && !auslassen.includes(e.name)) unterordner.push(() => ordnerLaden(p, onedrive + '/' + e.name));
    }
    await nacheinander(unterordner);
    return true;
  }

  async function allesLaden() {
    eintraege.clear();
    const [daten] = await Promise.all([
      ordnerLaden(DATEN, ONEDRIVE[DATEN], ['Backups']),
      ordnerLaden(BELEGE, ONEDRIVE[BELEGE]),
    ]);
    if (!daten) throw fuerNutzer(`Keine Daten gefunden in OneDrive/${ONEDRIVE[DATEN]}.`);
    eintraege.set(PDFS, { ordner: true });
    await nacheinander(DATEIEN.map(name => async () => {
      const e = eintraege.get(norm(DATEN + '/' + name));
      if (e && !e.ordner) e.text = await OneDrive.text(`${ONEDRIVE[DATEN]}/${name}`, e.link);
    }));
    // Fehlt nummern.json, prüft das Programm die Sicherungen (OneDrive vielleicht noch nicht vollständig).
    if (!eintraege.has(DATEN + '/nummern.json') && eintraege.has(DATEN + '/Backups')) await ordnerLaden(DATEN + '/Backups', ONEDRIVE[DATEN] + '/Backups');
  }

  // ---------- Anfragen der Oberfläche (wie server.js am Mac) ----------

  const L = name => Logik.require('./' + name);
  const istAlt = d => /(^|\/)_to_delete\/|(^|\/)ALT /.test(d);

  function stand() {
    const R = L('register'), r = R.laden(DATEN);
    const wo = 'OneDrive/' + ONEDRIVE[DATEN];
    if (!r) throw fuerNutzer(`In ${wo} gibt es noch kein Nummernregister. Der Erstimport geht nur am Mac.`);
    return {
      importiert: true,
      datenordner: wo,
      naechste: R.naechste(r),
      luecken: R.luecken(r),
      eintraege: Object.values(r.nummern).map(e => ({ ...e, dateien: e.dateien.filter(d => !istAlt(d)) })).sort((a, b) => b.nummer - a.nummer),
    };
  }

  function rechnungsdaten() {
    const RE = L('rechnungen'), s = RE.stammdaten(DATEN);
    return { projekte: s.projekte, kunden: s.kunden, einheiten: RE.EINHEITEN, rechnungen: RE.alle(DATEN).rechnungen, angebote: L('angebote').laden(DATEN).angebote, vorlagen: RE.vorlagen(DATEN) };
  }

  function fahrten() {
    const d = L('fahrten').liste(DATEN), rechnung = L('ausgaben').abgerechnet(DATEN), N = L('nachweise');
    const heim = L('rechnungen').stammdaten(DATEN).absender;
    return { ...d, heim: `${heim.strasse}, ${heim.ort}`, fahrten: d.fahrten.map(f => ({ ...f, rechnung: rechnung.get(f.id) || null, anlagen: N.liste(DATEN, f.id) })) };
  }

  function jahrPruefen(angaben) {
    if (!/^\d{4}$/.test(angaben.jahr || '')) throw fuerNutzer('Bitte ein Jahr angeben.');
    return angaben;
  }

  const LESEN = {
    '/api/stand': stand,
    '/api/dashboard': () => L('dashboard').dashboard(DATEN, BELEGE),
    '/api/rechnungen': rechnungsdaten,
    '/api/fahrten': fahrten,
    '/api/ausgaben': () => L('ausgaben').uebersicht(DATEN, BELEGE),
    '/api/abgabe': angaben => L('abgabe').rechnen(DATEN, BELEGE, jahrPruefen(angaben)),
  };

  async function api(pfad, daten) {
    const url = new URL(pfad, location.origin);
    if (daten) throw nurLesen();
    if (!LESEN[url.pathname]) throw new Error('Nicht gefunden: ' + url.pathname);
    // Kopie wie nach einer Übertragung vom Server: Die Oberfläche darf das Ergebnis verändern.
    return JSON.parse(JSON.stringify(LESEN[url.pathname](Object.fromEntries(url.searchParams))));
  }

  // ---------- Vorschau und Dateien öffnen ----------

  const sicher = datei => { if (!datei || datei.split('/').includes('..')) throw fuerNutzer('Datei nicht gefunden.'); return datei; };
  const seiteZeigen = html => window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');

  // Das Fenster wird sofort geöffnet (sonst blockiert Safari es), der Link kommt danach.
  async function dateiZeigen(onedrivePfad) {
    const fenster = window.open('', '_blank');
    try {
      const link = await OneDrive.downloadUrl(onedrivePfad);
      if (!link) throw fuerNutzer('Datei nicht gefunden im OneDrive: ' + onedrivePfad);
      if (fenster) fenster.location = link; else location.assign(link);
    } catch (e) { fenster?.close(); throw e; }
  }

  async function oeffnen(pfad) {
    const url = new URL(pfad, location.origin), q = Object.fromEntries(url.searchParams);
    const RE = L('rechnungen'), s = RE.stammdaten(DATEN);
    switch (url.pathname) {
      case '/vorschau': {
        const KV = L('angebote');
        const r = (q.id || '').startsWith('kv') ? { ...KV.finden(KV.laden(DATEN), q.id), angebot: true } : RE.finden(RE.alle(DATEN), q.id || '');
        return seiteZeigen(L('vorlage').html(r, r.kundeStand || s.kunden.find(k => k.id === r.kunde), r.absenderStand || s.absender));
      }
      case '/fahrtenbuch.pdf': // als Seite zum Ansehen und Drucken; die PDF-Datei folgt in einer späteren Stufe
        jahrPruefen(q);
        return seiteZeigen(L('fahrten').html(DATEN, q.jahr, q.projekt || '', s.projekte.find(p => p.id === q.projekt)?.name, !!q.voll, s.absender.name));
      case '/fahrtenbuch.csv': {
        jahrPruefen(q);
        const blob = new Blob([L('fahrten').csv(DATEN, q.jahr, q.projekt || '', !!q.voll)], { type: 'text/csv' });
        return Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `Fahrtenbuch_${q.jahr}.csv` }).click();
      }
      case '/pdf': return dateiZeigen(`${ONEDRIVE[PDFS]}/${sicher(q.datei)}`);
      case '/beleg': return dateiZeigen(`${ONEDRIVE[BELEGE]}/${sicher(q.datei)}`);
      case '/nachweis': return dateiZeigen(`${ONEDRIVE[DATEN]}/Fahrtbelege/${sicher(q.id)}/${sicher(q.datei)}`);
      default: throw spaeter();
    }
  }

  const melden = e => { const m = document.getElementById('meldung'); m.textContent = e.message; scrollTo(0, 0); };

  // Links der Oberfläche wie "/pdf?datei=…" zeigen am Mac auf den Server; hier werden sie abgefangen.
  document.addEventListener('click', ereignis => {
    const a = ereignis.target.closest?.('a[href]');
    const ziel = a?.getAttribute('href') || '';
    if (!/^\/(pdf|beleg|nachweis|vorschau)\?/.test(ziel)) return;
    ereignis.preventDefault();
    document.getElementById('meldung').textContent = '';
    Promise.resolve().then(() => oeffnen(ziel)).catch(melden);
  }, true);

  window.Web = {
    api,
    oeffnen: pfad => { try { return Promise.resolve(oeffnen(pfad)).catch(melden); } catch (e) { melden(e); } },
    holen: async () => { throw spaeter(); },
    absenderName: () => L('rechnungen').stammdaten(DATEN).absender.name,
  };

  // ---------- Start ----------

  const inhalt = document.getElementById('inhalt');
  const neu = (tag, attrs = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), attrs); e.append(...kinder); return e; };
  const knopf = (text, aktion) => neu('button', { type: 'button', textContent: text, onclick: aktion });
  const seite = (text, ...knoepfe) => inhalt.replaceChildren(neu('div', { className: 'anmeldung' }, neu('p', { textContent: text }), neu('div', { className: 'webknoepfe' }, ...knoepfe)));
  const skript = src => new Promise((ok, fehler) => document.body.append(neu('script', { src, onload: ok, onerror: () => fehler(new Error(`${src} konnte nicht geladen werden.`)) })));

  async function start() {
    document.body.classList.add('gesperrt');
    try {
      if (!CONFIG.clientId) return seite('Noch nicht eingerichtet: Die Anwendungs-ID fehlt in config.js.');
      await Auth.rueckkehr();
      if (!await Auth.token()) return seite('Die Daten liegen in deinem OneDrive. Auf diesem Gerät wird nichts davon gespeichert.', knopf('Mit Microsoft anmelden', Auth.anmelden));
      seite('Lade aus OneDrive …');
      await allesLaden();

      const absender = Web.absenderName();
      globalThis.NAMENSZUSATZ = absender.split(' ').slice(1).join(' ') || absender;
      const hinweise = ['Web-Version: im Moment nur ansehen. Änderungen bitte vorerst am Mac.'];
      if (!eintraege.has(DATEN + '/stammdaten.json')) hinweise.push('Im OneDrive fehlt stammdaten.json: Absender und Auftraggeber sind hier leer, bis am Mac einmal ein Auftraggeber gespeichert wurde.');
      document.getElementById('meldung').before(neu('p', { className: 'webleiste', textContent: hinweise.join(' ') }));
      document.querySelector('aside').append(neu('div', { className: 'webknoepfe' }, knopf('Neu laden', () => location.reload()), knopf('Abmelden', Auth.abmelden)));

      document.body.classList.remove('gesperrt');
      for (const s of ['haupt-ui.js', 'rechnungen-ui.js', 'ausgaben-ui.js', 'fahrten-ui.js', 'abgabe-ui.js', 'dashboard-ui.js']) await skript(s);
    } catch (e) {
      seite(e.message, knopf('Erneut versuchen', () => location.reload()), knopf('Neu anmelden', Auth.anmelden));
    }
  }
  start();
})();
