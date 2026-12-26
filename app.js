// Web-Version: ersetzt den Server des Mac-Programms.
// 1) "Ablage": die Dateien aus dem OneDrive, im Arbeitsspeicher. Nichts davon wird auf dem Gerät gespeichert.
// 2) "Web.api": beantwortet die Anfragen der Oberfläche mit derselben Rechenlogik wie am Mac (logik.js).
// Stufe 3: Zahlungsstatus und Nummernvergabe lassen sich ändern; alles andere ist noch gesperrt.
(() => {
  // Stand der Dateien (von web-bauen.js an die Adresse gehängt): damit holt der Browser nach jedem Hochladen die neuen Dateien.
  const STAND = (document.currentScript?.src.split('?')[1] || '');
  const DATEN = '/daten', PDFS = '/pdfs', BELEGE = '/belege';
  const ONEDRIVE = { [DATEN]: CONFIG.ordner, [PDFS]: CONFIG.rechnungen, [BELEGE]: CONFIG.ausgaben };
  const DATEIEN = ['nummern', 'rechnungen', 'stammdaten', 'ausgaben', 'fahrten', 'angebote', 'vorlagen'].map(n => n + '.json');

  const fuerNutzer = text => Object.assign(new Error(text), { fuerNutzer: true });
  const nurLesen = () => fuerNutzer('Das geht in der Web-Version noch nicht. Bitte vorerst am Mac erledigen.');
  const nurAmMac = () => fuerNutzer('Das geht im Moment nur am Mac.');
  const spaeter = () => fuerNutzer('Diese Funktion kommt in einer späteren Stufe der Web-Version.');

  // ---------- Ablage: Ersatz für fs und path ----------

  let eintraege = new Map(); // Pfad -> { ordner, text, id, etag, neu }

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

  // Geschrieben wird nur innerhalb eines Vorgangs (siehe "aendern"): zuerst im Arbeitsspeicher, danach ins OneDrive.
  let vorgang = null; // Liste der geänderten Pfade in der Reihenfolge, in der die Logik sie geschrieben hat
  const merken = p => { if (!vorgang) throw nurLesen(); if (!vorgang.includes(p)) vorgang.push(p); };
  const gesperrt = () => { throw nurLesen(); };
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
    mkdirSync(p) {
      const ordner = norm(p);
      if (eintraege.has(ordner)) return;
      merken(ordner);
      eintraege.set(ordner, { ordner: true, neu: true });
    },
    writeFileSync(p, inhalt) {
      const datei = norm(p), alt = eintraege.get(datei);
      merken(datei);
      const binaer = typeof inhalt !== 'string'; // Bilder (Belege) kommen als Uint8Array
      eintraege.set(datei, { ...alt, ordner: false, text: binaer ? undefined : inhalt, bytes: binaer ? inhalt : undefined, neu: !alt || alt.neu });
    },
    copyFileSync(von, nach) {
      if (eintraege.has(norm(nach))) throw new Error(`Datei gibt es schon: ${nach}`);
      const e = eintraege.get(norm(von));
      if (e && e.bytes != null) { merken(norm(nach)); eintraege.set(norm(nach), { ordner: false, bytes: e.bytes, neu: true }); }
      else fs.writeFileSync(nach, fs.readFileSync(von));
    },
    // Das Programm schreibt erst "name.tmp" und benennt dann um: Im OneDrive wird daraus ein einziges Ersetzen.
    renameSync(von, nach) {
      const quelle = norm(von), ziel = norm(nach), alt = eintraege.get(ziel), q = eintraege.get(quelle);
      merken(ziel);
      eintraege.set(ziel, { ...alt, ordner: false, text: q?.text, bytes: q?.bytes, neu: !alt || alt.neu });
      eintraege.delete(quelle);
      const i = vorgang.indexOf(quelle);
      if (i >= 0) vorgang.splice(i, 1);   // umbenannte Datei, die vorher schon im OneDrive lag: nichts zu streichen
    },
    unlinkSync: gesperrt, rmSync: gesperrt, mkdtempSync: gesperrt,
  };

  window.Ablage = { fs, path, nurLesen, nurAmMac };

  // ---------- Laden aus dem OneDrive ----------

  // Höchstens sechs Anfragen gleichzeitig.
  async function nacheinander(aufgaben, gleichzeitig = 6) {
    const warteschlange = [...aufgaben];
    await Promise.all(Array.from({ length: gleichzeitig }, async () => { while (warteschlange.length) await warteschlange.shift()(); }));
  }

  // Liest einen Ordner (mit Unterordnern) in "ziel". "auslassen": Ordnernamen, deren Inhalt nicht gebraucht wird.
  async function ordnerLaden(ziel, pfad, onedrive, auslassen = []) {
    const liste = await OneDrive.kinder(onedrive);
    if (liste === null) return false;
    ziel.set(norm(pfad), { ordner: true });
    const unterordner = [];
    for (const e of liste) {
      const p = norm(pfad + '/' + e.name);
      ziel.set(p, { ordner: e.ordner, link: e.link, id: e.id, etag: e.etag });
      if (e.ordner && !auslassen.includes(e.name)) unterordner.push(() => ordnerLaden(ziel, p, onedrive + '/' + e.name));
    }
    await nacheinander(unterordner);
    return true;
  }

  // Holt den ganzen Stand neu. Erst wenn alles da ist, ersetzt er den bisherigen (kein halber Stand bei Funkloch).
  async function allesLaden() {
    const ziel = new Map();
    const [daten] = await Promise.all([
      ordnerLaden(ziel, DATEN, ONEDRIVE[DATEN], ['Backups']),
      ordnerLaden(ziel, BELEGE, ONEDRIVE[BELEGE]),
    ]);
    if (!daten) throw fuerNutzer(`Keine Daten gefunden in OneDrive/${ONEDRIVE[DATEN]}.`);
    ziel.set(PDFS, { ordner: true });
    await nacheinander(DATEIEN.map(name => async () => {
      const e = ziel.get(norm(DATEN + '/' + name));
      if (e && !e.ordner) e.text = await OneDrive.text(`${ONEDRIVE[DATEN]}/${name}`, e.link);
    }));
    // Name und Unterschrift liegen als Bilder privat im Datenordner (nie im öffentlichen Web-Code).
    // Sie werden als base64 abgelegt: Die Vorlage ruft darauf .toString('base64') auf und setzt sie genauso ein wie am Mac.
    await nacheinander(['name_allein', 'name_und_unterschrift'].map(n => async () => {
      const e = ziel.get(norm(DATEN + '/Unterschrift/' + n + '.png'));
      if (!e || e.ordner || !e.link) return;
      try {
        const res = await fetch(e.link, { cache: 'no-store' });
        if (!res.ok) return;
        const bytes = new Uint8Array(await res.arrayBuffer());
        let roh = '';
        for (let i = 0; i < bytes.length; i += 32768) roh += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
        e.text = btoa(roh);
      } catch { /* ohne Bild steht der Name als Text da, wie bisher */ }
    }));
    // Fehlt nummern.json, prüft das Programm die Sicherungen (OneDrive vielleicht noch nicht vollständig).
    if (!ziel.has(DATEN + '/nummern.json') && ziel.has(DATEN + '/Backups')) await ordnerLaden(ziel, DATEN + '/Backups', ONEDRIVE[DATEN] + '/Backups');
    eintraege = ziel;
    try { L('vorlage').bilderOrdner(DATEN); } catch { /* Vorlage noch nicht geladen: beim nächsten Aufruf */ }
  }

  // ---------- Ändern ----------

  const onedrivePfad = p => { const wurzel = [DATEN, PDFS, BELEGE].find(w => p === w || p.startsWith(w + '/')); return ONEDRIVE[wurzel] + p.slice(wurzel.length); };
  let schlange = Promise.resolve(); // immer nur eine Änderung gleichzeitig

  // Führt eine Änderung aus: Die Logik rechnet im Arbeitsspeicher, dann geht das Ergebnis ins OneDrive.
  // Neue Dateien (Sicherungen) zuerst; vorhandene nur, wenn sie seit dem Laden unverändert sind.
  // Geht etwas schief, wird der Stand neu aus dem OneDrive geholt – nie bleibt ein halber Stand in der Anzeige.
  function aendern(aktion) {
    const lauf = schlange.then(async () => {
      const vorher = new Map([...eintraege].map(([p, e]) => [p, { ...e }]));
      // Nach einem Fehler: neuesten Stand holen; ohne Verbindung zurück zum Stand vor der Änderung.
      const zurueck = () => allesLaden().catch(() => { eintraege = vorher; });
      vorgang = [];
      let geaendert, ergebnis;
      try { ergebnis = aktion(); }
      catch (fehler) { if (vorgang.length) eintraege = vorher; throw fehler; } // z. B. falsche Eingabe: nichts wird gespeichert
      finally { geaendert = vorgang; vorgang = null; }
      try {
        for (const p of geaendert) {
          const e = eintraege.get(p);
          if (e.ordner) await OneDrive.ordnerAnlegen(onedrivePfad(path.dirname(p)), path.basename(p));
          else if (e.neu) Object.assign(e, await OneDrive.anlegen(onedrivePfad(p), e.text ?? e.bytes));
          else Object.assign(e, await OneDrive.ersetzen(e.id, e.etag, e.text ?? e.bytes));
          e.neu = false;
        }
      } catch (fehler) {
        await zurueck();
        if (fehler.geaendert) throw fuerNutzer('Die Daten wurden inzwischen auf einem anderen Gerät geändert. Der neueste Stand ist jetzt geladen – bitte prüfen und noch einmal ausführen.');
        const grund = ['Failed to fetch', 'Load failed'].includes(fehler.message) ? 'Keine Verbindung zum OneDrive.' : fehler.message;
        throw fuerNutzer(`Das Speichern ist fehlgeschlagen. ${grund} Bitte erst prüfen, ob die Änderung fehlt, bevor du sie wiederholst.`);
      }
      return ergebnis;
    });
    schlange = lauf.catch(() => {});
    return lauf;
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
    '/api/dashboard': q => L('dashboard').dashboard(DATEN, BELEGE, new Date(), q.projekt || ''),
    '/api/rechnungen': rechnungsdaten,
    '/api/fahrten': fahrten,
    '/api/ausgaben': () => L('ausgaben').uebersicht(DATEN, BELEGE),
    '/api/abgabe': angaben => L('abgabe').rechnen(DATEN, BELEGE, jahrPruefen(angaben)),
    '/api/doku': async () => {
      const u = L('doku').uebersicht(await dokuDatei());
      const benutzt = new Set(L('rechnungen').alle(DATEN).rechnungen.filter(r => r.sdMonat && !r.stornoVon).map(r => r.sdMonat));
      return { monate: u.monate.map(m => ({ ...m, fakturiert: benutzt.has(m.monat) })) };
    },
    '/api/doku-vorschlag': async q => L('doku').vorschlag(await dokuDatei(), q.monat || ''),
  };

  // Änderungen, die die Web-Version schon kann. Alle schreiben nur nummern.json (mit Sicherung davor).
  const AENDERN = {
    '/api/vergeben': b => L('register').vergeben(DATEN, b),
    '/api/luecke': b => L('register').lueckeKlaeren(DATEN, b),
    '/api/status': b => L('register').statusSetzen(DATEN, b),
    // Rechnungen und Entwürfe (nur JSON; die PDF entsteht im Browser über die Vorschau).
    '/api/entwurf': b => ({ id: L('rechnungen').entwurfSpeichern(DATEN, b).id }),
    '/api/entwurf-loeschen': b => L('rechnungen').entwurfLoeschen(DATEN, b.id),
    '/api/abschliessen': b => { L('rechnungen').abschliessen(DATEN, b.id); },
    '/api/rechnung-oeffnen': b => ({ id: L('rechnungen').zurueckEntwurf(DATEN, b.id).id }),
    '/api/rechnung-unterschrift': b => { L('rechnungen').unterschriftSetzen(DATEN, b.id, b.mit); },
    '/api/rechnung-loeschen': b => L('rechnungen').abgeschlosseneLoeschen(DATEN, b.id),
    '/api/storno': b => ({ id: L('rechnungen').stornoEntwurf(DATEN, Number(b.nummer), b.heute).id }),
    // Auftraggeber, Projekte, Vorlagen.
    '/api/kunde': b => L('rechnungen').kundeSpeichern(DATEN, b),
    '/api/projekt': b => L('rechnungen').projektNeu(DATEN, b),
    '/api/vorlage': b => ({ vorlagen: L('rechnungen').vorlageSpeichern(DATEN, b) }),
    '/api/vorlage-loeschen': b => L('rechnungen').vorlageLoeschen(DATEN, b.id),
    // Kostenvoranschläge (ohne PDF).
    '/api/angebot': b => ({ id: L('angebote').angebotSpeichern(DATEN, b).id }),
    '/api/angebot-loeschen': b => L('angebote').angebotLoeschen(DATEN, b.id),
    // Fahrtenbuch.
    '/api/fahrt': b => ({ id: L('fahrten').neu(DATEN, b).id }),
    '/api/fahrt-storno': b => L('fahrten').stornieren(DATEN, b),
    '/api/fahrzeug': b => L('fahrten').fahrzeugSpeichern(DATEN, b),
    // Ausgaben (Beleg-Foto wird als Bild ins OneDrive geladen).
    '/api/ausgabe': b => L('ausgaben').ausgabeSpeichern(DATEN, BELEGE, b),
    '/api/ausgabe-loeschen': b => L('ausgaben').ausgabeLoeschen(DATEN, b.id),
    '/api/kategorie': b => L('ausgaben').kategorieNeu(DATEN, b.name),
    '/api/ausgaben-mehrere': b => L('ausgaben').mehrereSpeichern(DATEN, BELEGE, b.posten),
    '/api/eingang-lesen': () => { throw nurAmMac(); },   // Texterkennung läuft nur auf dem Mac
    '/api/beleg-eingang': b => L('ausgaben').belegInEingang(BELEGE, b),

    '/api/mail': () => { throw nurAmMac(); },   // einen Mail-Entwurf mit Anhang kann nur das Mac-Programm anlegen
    '/api/nachweis': b => L('nachweise').hinzufuegen(DATEN, b),
    '/api/nachweis-entfernen': b => L('nachweise').entfernen(DATEN, b),
    // Korrektur einer Rechnung, die nicht im Programm geschrieben wurde (gleiche Regel wie am Mac).
    '/api/korrektur': b => {
      // Eine neue PDF einsetzen heißt: die alte im OneDrive umbenennen. Das kann die Web-Version nicht sicher, also nur am Mac.
      if (b.pdf) throw fuerNutzer('Eine andere PDF-Datei lässt sich nur am Mac einsetzen. Angaben und Notiz gehen hier.');
      const alt = L('register').laden(DATEN)?.nummern[Number(b.nummer)];
      const imProgramm = L('rechnungen').alle(DATEN).rechnungen.some(x => x.nummer === Number(b.nummer));
      if (alt && imProgramm && (b.betragCent !== alt.betragCent || String(b.datum).trim() !== alt.datum || String(b.auftraggeber).trim() !== alt.auftraggeber || b.pdf))
        throw fuerNutzer('Diese Rechnung wurde im Programm geschrieben. Betrag, Datum, Auftraggeber und PDF lassen sich nur über „Stornieren“ und eine neue Rechnung ändern. Die Notiz können Sie hier ändern.');
      L('register').korrigieren(DATEN, PDFS, b);
    },
  };

  // Mit einer Rechnung gehen auch ihre PDFs in den Papierkorb von OneDrive (gleiche Regel wie am Mac).
  // Gesucht wird vor dem Löschen, weggelegt erst danach: Scheitert das Löschen, bleiben die Dateien liegen.
  const MIT_PDFS = ['/api/rechnung-loeschen', '/api/entwurf-loeschen'];
  async function pdfsFinden(id) {
    await schlange;
    const RE = L('rechnungen'), ort = RE.pdfOrdnerVon(RE.finden(RE.alle(DATEN), id));
    const liste = ort ? await OneDrive.kinder(`${ONEDRIVE[PDFS]}/${sicher(ort)}`) : null;
    return RE.pdfsVon(DATEN, id, (liste || []).filter(e => !e.ordner).map(e => e.name));
  }
  async function pdfsLoeschen(pdfs) {
    const geblieben = [];
    for (const d of pdfs) if (!await OneDrive.loeschen(`${ONEDRIVE[PDFS]}/${sicher(d)}`).catch(() => false)) geblieben.push(d);
    return geblieben;
  }

  // Kopie wie nach einer Übertragung vom Server: Die Oberfläche darf das Ergebnis verändern.
  const kopie = wert => JSON.parse(JSON.stringify(wert));

  async function api(pfad, daten) {
    const url = new URL(pfad, location.origin);
    if (daten) {
      if (!AENDERN[url.pathname]) throw nurLesen();
      const pdfs = MIT_PDFS.includes(url.pathname) ? await pdfsFinden(daten.id) : null;
      const ergebnis = await aendern(() => AENDERN[url.pathname](daten)) || {};
      if (pdfs) ergebnis.pdfGeblieben = await pdfsLoeschen(pdfs);
      document.dispatchEvent(new CustomEvent('gespeichert'));
      return kopie({ ...stand(), ...ergebnis });
    }
    if (!LESEN[url.pathname]) throw new Error('Nicht gefunden: ' + url.pathname);
    await schlange; // nie mitten in einer Änderung lesen
    return kopie(await LESEN[url.pathname](Object.fromEntries(url.searchParams)));
  }

  // Die Daten der Doku-App liegen in einem anderen OneDrive-Ordner. Der Pfad steht in den Stammdaten
  // (das Programm trägt ihn am Mac ein), damit er nicht im öffentlichen Code steht. Geholt wird nur beim Aufruf.
  const DOKU = '/doku.json';
  async function dokuDatei() {
    const pfad = L('rechnungen').stammdaten(DATEN).dokuDatei;
    if (!pfad) throw fuerNutzer('Der Ordner der Doku-App ist noch nicht hinterlegt. Dafür das Programm einmal am Mac starten.');
    const text = await OneDrive.text(pfad);
    if (text === null) throw fuerNutzer('Die Daten der Doku-App sind im OneDrive nicht zu finden.');
    eintraege.set(norm(DOKU), { name: 'doku.json', text });
    return DOKU;
  }

  // ---------- Vorschau und Dateien öffnen ----------

  const sicher = datei => { if (!datei || datei.split('/').includes('..')) throw fuerNutzer('Datei nicht gefunden.'); return datei; };
  function seiteZeigen(html) {
    const adresse = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    window.open(adresse, '_blank');
    setTimeout(() => URL.revokeObjectURL(adresse), 60000); // die Seite ist dann längst geladen
  }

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
        return seiteZeigen(L('vorlage').html(r, r.kundeStand || s.kunden.find(k => k.id === r.kunde), RE.absenderVon(r, s)));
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

  // Adresse einer Rechnungs-PDF für die Vorschau im Programm: die Datei kommt aus dem OneDrive und bleibt nur im Arbeitsspeicher.
  // Inhalt einer Datei aus dem OneDrive (Rechnungs-PDF, Beleg oder Fahrtnachweis) für Vorschau und Herunterladen. Sie bleibt nur im Arbeitsspeicher.
  async function dateiBytes(pfad) {
    const url = new URL(pfad, location.origin), q = Object.fromEntries(url.searchParams);
    const ort = url.pathname === '/beleg' ? `${ONEDRIVE[BELEGE]}/${sicher(q.datei)}`
      : url.pathname === '/nachweis' ? `${ONEDRIVE[DATEN]}/Fahrtbelege/${sicher(q.id)}/${sicher(q.datei)}`
      : `${ONEDRIVE[PDFS]}/${sicher(q.datei)}`;
    const link = await OneDrive.downloadUrl(ort);
    if (!link) throw fuerNutzer('Datei nicht gefunden im OneDrive: ' + q.datei);
    const antwort = await fetch(link);
    if (!antwort.ok) throw fuerNutzer('Die Datei ließ sich nicht laden. Bitte noch einmal versuchen.');
    return antwort.arrayBuffer();
  }
  const pdfAdresse = async pfad => URL.createObjectURL(new Blob([await dateiBytes(pfad)], { type: 'application/pdf' }));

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

  // Seite einer Rechnung oder eines Kostenvoranschlags aus den Eingaben des Formulars (für die laufende Vorschau).
  function vorschau(werte, kv) {
    const RE = L('rechnungen'), s = RE.stammdaten(DATEN);
    const r = { ...werte, status: 'entwurf', nummer: werte.nummer ?? null, positionen: RE.positionen(werte.positionen), ...(kv ? { angebot: true } : {}) };
    return L('vorlage').html(r, s.kunden.find(k => k.id === r.kunde), s.absender);
  }

  // Rechnung oder Kostenvoranschlag ohne Mac als PDF-Datei erzeugen und herunterladen (pdf-bauen.js zeichnet dieselbe Vorlage).
  async function pdfLaden(id) {
    const RE = L('rechnungen'), KV = L('angebote'), s = RE.stammdaten(DATEN), kv = id.startsWith('kv');
    const r = kv ? { ...KV.finden(KV.laden(DATEN), id), angebot: true } : RE.finden(RE.alle(DATEN), id);
    const k = r.kundeStand || s.kunden.find(x => x.id === r.kunde);
    if (!window.PdfBauen) await new Promise((ok, nein) => document.head.append(Object.assign(document.createElement('script'), { src: 'pdf-bauen.js', onload: ok, onerror: () => nein(fuerNutzer('Die PDF ließ sich nicht erzeugen. Bitte Seite neu laden.')) })));
    const blob = await PdfBauen.datei(L('vorlage').html(r, k, RE.absenderVon(r, s)));
    const name = kv ? `${r.nummer} – ${k.kurz || k.name}.pdf`.replace(/[/\\:]/g, '-') : RE.dateiname(r, k);
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  window.Web = {
    api, vorschau, pdfAdresse, dateiBytes, pdfLaden,
    zeichen: pfad => zeichen(pfad),
    oeffnen: pfad => { try { return Promise.resolve(oeffnen(pfad)).catch(melden); } catch (e) { melden(e); } },
    holen: async () => { throw spaeter(); },
    absenderName: () => L('rechnungen').stammdaten(DATEN).absender.name,
  };

  // ---------- Start ----------

  const inhalt = document.getElementById('inhalt');
  const neu = (tag, attrs = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), attrs); e.append(...kinder.filter(Boolean)); return e; };
  const knopf = (text, aktion, klasse = '') => neu('button', { type: 'button', className: klasse, textContent: text, onclick: aktion });
  // Zeichen im selben Strich wie die Reiter der Seitenleiste.
  function zeichen(pfad) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const linie = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    linie.setAttribute('d', pfad);
    svg.append(linie);
    return svg;
  }
  const SCHLOSS = 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z', NEU_LADEN = 'M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5', TUER = 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9', MAC = 'M4 5h16v10H4z M9 19h6 M12 15v4';
  const mitZeichen = (pfad, text, aktion) => { const b = neu('button', { type: 'button', onclick: aktion, title: text }, zeichen(pfad), neu('span', { textContent: text })); return b; };

  function karte(titel, text, knoepfe = [], zusatz = null) {
    inhalt.replaceChildren(neu('div', { className: 'anmeldung' },
      neu('img', { src: 'icon.png', alt: '' }), neu('h2', { textContent: titel }), neu('p', { textContent: text }),
      knoepfe.length ? neu('div', { className: 'webknoepfe' }, ...knoepfe) : null, zusatz));
  }
  const skelett = () => neu('div', { className: 'skelett', ariaHidden: 'true' }, neu('i'), neu('i'), neu('i'));
  const skript = src => new Promise((ok, fehler) => document.body.append(neu('script', { src, onload: ok, onerror: () => fehler(new Error(`${src} konnte nicht geladen werden.`)) })));

  // Bewegung beim Seitenwechsel: Sobald die Oberfläche den Inhalt austauscht, kommt er kurz von unten herein.
  function bewegung() {
    const titel = document.getElementById('titel');
    let letzter = titel.textContent;
    new MutationObserver(() => {
      const elemente = titel.textContent === letzter ? [inhalt] : [inhalt, titel];
      letzter = titel.textContent;
      for (const e of elemente) { e.classList.remove('wechsel'); void e.offsetWidth; e.classList.add('wechsel'); }
      clearTimeout(bewegung.aus);
      bewegung.aus = setTimeout(() => { inhalt.classList.remove('wechsel'); titel.classList.remove('wechsel'); }, 700);
    }).observe(inhalt, { childList: true });
    Einstellungen.einbauen();
    leisteBauen();
  }

  // Am Telefon: drei Hauptseiten, in der Mitte ein Plus zum Anlegen, alles Weitere unter „Mehr“ (DESIGN.md, Navigation).
  // Am Mac bleibt die Seitenleiste, wie sie ist; die beiden zusätzlichen Knöpfe sind dort ausgeblendet.
  function leisteBauen() {
    const nav = document.querySelector('aside nav'), tab = id => document.getElementById(id);
    const HAUPT = ['tab-start', 'tab-rechnungen', 'tab-ausgaben'];
    const weitere = [...nav.querySelectorAll('button')].filter(b => !HAUPT.includes(b.id));
    for (const b of weitere) b.classList.add('nur-mac');

    // Blatt, das von unten hereinfährt: eine Liste großer Tippflächen.
    function blatt(ueberschrift, eintraege) {
      const box = neu('dialog', { className: 'blatt', ariaLabel: ueberschrift }, neu('div', { className: 'griff' }), neu('b', { textContent: ueberschrift }),
        ...eintraege.map(([text, bild, aktion]) => neu('button', { type: 'button', onclick: () => { box.close(); Promise.resolve().then(aktion).catch(melden); } }, bild, text)));
      const zu = () => { box.classList.add('geht'); setTimeout(() => box.close(), 200); };
      box.onclick = e => { if (e.target === box) zu(); };   // Tippen neben das Blatt schließt es
      box.oncancel = e => { e.preventDefault(); zu(); };
      box.onclose = () => box.remove();
      // Nach unten ziehen schließt das Blatt (iPhone-Prinzip); auf Knöpfen nicht, damit Tippen bleibt.
      let sy = null;
      box.addEventListener('touchstart', e => { sy = e.target.closest('button') ? null : e.touches[0].clientY; if (sy != null) box.style.transition = 'none'; }, { passive: true });
      box.addEventListener('touchmove', e => { if (sy == null) return; const dy = e.touches[0].clientY - sy; box.style.transform = dy > 0 ? `translateY(${dy}px)` : ''; }, { passive: true });
      box.addEventListener('touchend', e => { if (sy == null) return; const dy = e.changedTouches[0].clientY - sy; sy = null; box.style.transition = ''; box.style.transform = ''; if (dy > 90) zu(); }, { passive: true });
      document.body.append(box);
      box.showModal();
    }
    const plus = neu('button', { type: 'button', className: 'plus nur-telefon', ariaLabel: 'Neu anlegen', onclick: () => blatt('Neu anlegen', [
      ['Neue Rechnung', zeichen('M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7'), async () => { tab('tab-rechnungen').click(); await zeigeRechnungen(); bearbeitenNeu(); }],
      ['Beleg erfassen', zeichen('M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'), () => tab('tab-ausgaben').click()],
      ['Fahrt eintragen', zeichen('M5 17V12l2-5h10l2 5v5zM5 12h14M8 17v2M16 17v2'), () => tab('tab-fahrten').click()],
    ]) }, zeichen('M12 5v14M5 12h14'));
    const mehr = neu('button', { type: 'button', className: 'nur-telefon', onclick: () => blatt('Mehr',
      weitere.map(b => [b.textContent.trim(), b.querySelector('svg').cloneNode(true), () => b.click()])) }, zeichen('M5 12h.01M12 12h.01M19 12h.01'), 'Mehr');
    tab('tab-rechnungen').after(plus);
    nav.append(mehr);
    // „Mehr“ leuchtet, solange eine der Seiten dahinter offen ist.
    new MutationObserver(() => mehr.classList.toggle('aktiv', weitere.some(b => b.classList.contains('aktiv')))).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  // Nach längerer Pause (das iPhone hält die App im Hintergrund offen) den neuesten Stand holen.
  function frischHalten(geladen) {
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - geladen > 5 * 60 * 1000) location.reload(); });
  }

  // Wisch-Gesten am Telefon (iPhone-Prinzip): vom linken Rand nach rechts = zurück, vom rechten Rand nach links = wieder vor.
  // Der Verlauf merkt sich die zuletzt geöffneten Reiter; ist der Rechnungs-Editor offen, führt „zurück" über dessen Zurück-Knopf.
  function gestenEinrichten() {
    if (!matchMedia('(pointer: coarse)').matches) return;          // nur Touch-Geräte
    const nav = document.querySelector('aside nav');
    if (!nav || nav._gesten) return;
    nav._gesten = true;
    let stapel = [], vor = [], sperre = false;
    // Beim Reiterwechsel den bisher aktiven Reiter merken (Erfassungsphase: läuft vor dem eigentlichen Umschalten).
    nav.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || sperre) return;
      const aktiv = nav.querySelector('button.aktiv');
      if (aktiv && aktiv !== b) { stapel.push(aktiv); vor = []; if (stapel.length > 50) stapel.shift(); }
    }, true);
    const klick = b => { sperre = true; b.click(); sperre = false; };
    // Ziel-Aktion je Richtung; null = in diese Richtung gibt es nichts (Anzeiger wird dann „leer").
    const zielZurueck = () => {
      const zk = document.querySelector('.editor .zurueck');       // im Editor: dessen Zurück nehmen (fragt ggf. nach)
      if (zk) return () => zk.click();
      const b = stapel[stapel.length - 1];
      if (b) return () => { stapel.pop(); const a = nav.querySelector('button.aktiv'); if (a) vor.push(a); klick(b); };
      // Kein Verlauf, aber nicht auf der Übersicht → als Rückfall zur Übersicht (wie eine Start-Taste).
      const start = document.getElementById('tab-start'), a = nav.querySelector('button.aktiv');
      if (start && a && a !== start) return () => { vor.push(a); klick(start); };
      return null;
    };
    const zielVor = () => {
      const b = vor[vor.length - 1];
      return b ? () => { vor.pop(); const a = nav.querySelector('button.aktiv'); if (a) stapel.push(a); klick(b); } : null;
    };

    // Anzeiger am Rand (Chevron), der dem Finger folgt – so sieht man, dass gewischt wird.
    const zeiger = document.createElement('div');
    zeiger.className = 'wischzeiger';
    zeiger.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
    document.body.append(zeiger);
    const SCHWELLE = 70;
    const inhalt = document.getElementById('inhalt');
    let x0 = null, y0 = null, seite = null, fest = false, aktion = null;
    const weg = dx => seite === 'links' ? dx : -dx;
    const zeigen = (y, p) => {
      zeiger.style.transition = 'none';
      zeiger.style.top = y + 'px';
      const rein = 8 + p * 40;
      zeiger.style.transform = seite === 'links' ? `translate(${rein}px,-50%)` : `translate(${-rein}px,-50%)`;
      zeiger.style.opacity = String(Math.min(1, 0.3 + p * 0.9));
      zeiger.classList.toggle('bereit', p >= 1 && !!aktion);
    };
    // Inhalt folgt dem Finger (wie bei iOS/Telegram), schnappt zurück oder gleitet weiter.
    const schieben = dx => { if (inhalt) { inhalt.style.transition = 'none'; inhalt.style.transform = `translateX(${dx * 0.5}px)`; } };
    const inhaltLoesen = sanft => { if (!inhalt) return; inhalt.style.transition = sanft ? 'transform .22s ease' : ''; inhalt.style.transform = ''; };
    const wegZeiger = () => { zeiger.style.transition = 'opacity .22s ease, transform .22s ease'; zeiger.style.opacity = '0'; zeiger.style.transform = ''; zeiger.classList.remove('bereit'); };
    addEventListener('touchstart', e => {
      x0 = null; seite = null; fest = false; aktion = null;
      if (e.touches.length !== 1 || document.querySelector('dialog[open]')) return;   // bei offenem Blatt/Dialog nichts
      const t = e.touches[0];
      if (t.clientX < 24 || t.clientX > innerWidth - 24) return;   // äußerste Ränder gehören dem Browser
      x0 = t.clientX; y0 = t.clientY;
    }, { passive: true });
    addEventListener('touchmove', e => {
      if (x0 === null) return;
      const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (!fest) {
        if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 16) { x0 = null; return; }   // klar senkrecht → scrollen lassen
        if (Math.abs(dx) < 16 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;            // noch unklar → auf ein klares Zeichen warten
        fest = true;
        seite = dx > 0 ? 'links' : 'rechts';
        aktion = seite === 'links' ? zielZurueck() : zielVor();
        zeiger.classList.toggle('rechts', seite === 'rechts');
        zeiger.classList.toggle('leer', !aktion);
      }
      zeigen(t.clientY, Math.min(1, Math.max(0, weg(dx)) / SCHWELLE));
      if (aktion) schieben(dx);                                     // nur wenn es in die Richtung ein Ziel gibt
    }, { passive: true });
    addEventListener('touchend', e => {
      if (x0 === null || !fest) { x0 = null; return; }
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      const ausgeloest = weg(dx) >= SCHWELLE && !!aktion;
      if (ausgeloest) { aktion(); inhaltLoesen(false); } else inhaltLoesen(true);
      wegZeiger();
    }, { passive: true });
    addEventListener('touchcancel', () => { x0 = null; fest = false; inhaltLoesen(true); wegZeiger(); }, { passive: true });
  }

  async function start() {
    document.body.classList.add('gesperrt');
    try {
      if (!CONFIG.clientId) return karte('Buchhaltung', 'Noch nicht eingerichtet: Die Anwendungs-ID fehlt in config.js.');
      await Auth.rueckkehr();
      if (!await Auth.token()) return karte('Buchhaltung', 'Rechnungen, Ausgaben und Fahrten – auf dem Mac und dem iPhone.',
        [knopf('Mit Microsoft anmelden', Auth.anmelden, 'haupt')], neu('small', { textContent: 'Die Daten liegen in deinem OneDrive. Auf diesem Gerät wird nichts davon gespeichert.' }));
      karte('Buchhaltung', 'Lade aus OneDrive …', [], skelett());
      await allesLaden();
      const geladen = Date.now();

      const absender = Web.absenderName();
      globalThis.NAMENSZUSATZ = absender.split(' ').slice(1).join(' ') || absender;
      const meldung = document.getElementById('meldung');
      const fehlt = [];
      if (!eintraege.has(DATEN + '/stammdaten.json')) fehlt.push('Im OneDrive fehlt stammdaten.json: Absender und Auftraggeber sind hier leer, bis am Mac einmal ein Auftraggeber gespeichert wurde.');
      if (!eintraege.has(BELEGE)) fehlt.push(`Der Ordner OneDrive/${ONEDRIVE[BELEGE]} wurde nicht gefunden: Belege lassen sich hier nicht öffnen.`);
      if (fehlt.length) meldung.before(neu('p', { className: 'webhinweis', textContent: fehlt.join(' ') }));
      document.querySelector('aside').append(neu('div', { className: 'webknoepfe' }, mitZeichen(MAC, 'Mac-Programm', () => window.open('http://localhost:4750', '_blank')), mitZeichen(NEU_LADEN, 'Neu laden', () => location.reload()), mitZeichen(TUER, 'Abmelden', Auth.abmelden)),
        neu('time', { className: 'webstand', textContent: 'Stand ' + new Date(geladen).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' · ' + (STAND || 'lokal') }));

      inhalt.replaceChildren();
      document.body.classList.remove('gesperrt');
      bewegung();
      frischHalten(geladen);
      for (const s of ['haupt-ui.js', 'rechnungen-ui.js', 'editor.js', 'ausgaben-ui.js', 'fahrten-ui.js', 'abgabe-ui.js', 'dashboard-ui.js', 'leben.js']) await skript(STAND ? `${s}?${STAND}` : s);
      gestenEinrichten();
      Einstellungen.startseite();
    } catch (e) {
      document.body.classList.add('gesperrt');
      karte('Das hat nicht geklappt', e.message, [knopf('Erneut versuchen', () => location.reload(), 'haupt'), knopf('Neu anmelden', Auth.anmelden)]);
    }
  }
  start();
})();
