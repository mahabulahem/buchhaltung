// Web-Version: Rechnung oder Kostenvoranschlag schreiben – neue Anordnung nach DESIGN.md.
// Ersetzt nur die Darstellung von bearbeiten() aus rechnungen-ui.js. Felder, Texte, Prüfungen und Anfragen sind dieselben.
function bearbeiten(d, r, ausgaben) {
  const kv = !!r.kv;
  titel(kv ? (r.id ? `${r.nummer} bearbeiten` : 'Neuer Kostenvoranschlag') : (r.id ? 'Entwurf bearbeiten' : 'Neue Rechnung'));
  const zurueck = kv ? zeigeAngebote : zeigeRechnungen;
  const gueltig = feld('TT.MM.JJJJ', r.gueltig);
  const kunde = () => d.kunden.find(k => k.id === kundeWahl.value);
  const kundeWahl = auswahl(d.kunden.map(k => [k.id, k.name]), r.kunde, 'Auftraggeber');
  const datum = feld('TT.MM.JJJJ', r.datum), von = feld('TT.MM.JJJJ', r.von), bis = feld('TT.MM.JJJJ', r.bis);
  const layout = auswahl([['', 'wie beim Auftraggeber'], ['tabelle', 'Kurstabelle'], ['frei', 'Freier Auftrag'], ['brief', 'Regelmäßiger Auftrag']], r.layout || '', 'Vorlage');
  const farbe = auswahl([['', 'wie beim Auftraggeber'], ['gold', 'Dunkelgrün und Gold'], ['tiefsee', 'Dunkelblau und Türkis']], r.farbe || '', 'Farben');
  const zusatz = el('textarea', { rows: 2, value: r.zusatz || '', placeholder: 'Uhrzeit: 16:00 – 18:00 Uhr' });
  const unterschrift = el('input', { type: 'checkbox', checked: r.unterschrift === true, ariaLabel: 'Mit Unterschrift' });
  const anrede = feld('z. B. Sehr geehrte Frau …,', r.anrede);
  const einleitung = el('textarea', { rows: 2, value: r.einleitung || '' });
  // Der sichtbare Name des Feldes zählt (nicht der Platzhalter), auch für Vorlese-Programme.
  for (const f of [datum, von, bis, gueltig, anrede]) f.removeAttribute('aria-label');
  const liste = el('div');
  const summe = el('div', { className: 'gross' }), summeUnten = el('b'), anzahlText = el('div', { className: 'leise' });
  const zeilen = [];
  const zeileCent = z => { try { return Math.round((centAus(z.satz.value) || 0) * ((centAus(z.anzahl.value) || 0) / 100)); } catch { return 0; } };

  const werte = () => ({
    id: r.id, sdMonat: r.sdMonat || '', layout: layout.value, farbe: farbe.value, unterschrift: unterschrift.checked, zusatz: zusatz.value, kunde: kundeWahl.value, datum: datum.value, von: von.value, bis: bis.value || von.value, anrede: anrede.value, einleitung: einleitung.value,
    positionen: zeilen.map(z => ({ datum: z.datum.value, leistung: z.leistung.value, jc: z.jc.value, satzCent: centAus(z.satz.value),
      anzahl: (centAus(z.anzahl.value) || 0) / 100, einheit: z.einheit.value, ausgabeId: z.ausgabeId })),
  });

  // Vorschau: dieselbe Seite wie „Speichern und ansehen“, verkleinert und laufend aktualisiert.
  const rahmen = el('iframe', { title: 'Vorschau', tabIndex: -1 }), halter = el('div', { className: 'vorschau-rahmen' }, rahmen);
  const passen = () => { rahmen.style.transform = `scale(${halter.clientWidth / 794})`; };
  new ResizeObserver(passen).observe(halter);
  let warten;
  const vorschau = () => { clearTimeout(warten); warten = setTimeout(() => {
    try { rahmen.srcdoc = Web.vorschau(kv ? { ...werte(), gueltig: gueltig.value, nummer: r.nummer } : werte(), kv); } catch { /* unvollständige Eingabe: letzte Vorschau bleibt stehen */ }
  }, 250); };

  const rechnen = () => {
    let s = 0;
    for (const z of zeilen) {
      const c = zeileCent(z); s += c;
      z.gesamt.textContent = euro(c);
      z.kurz.firstChild.textContent = [z.anzahl.value && `${z.anzahl.value} ${z.einheit.value}`, z.satz.value && `× ${z.satz.value} €`].filter(Boolean).join(' ');
      z.kurz.lastChild.textContent = euro(c);
    }
    summe.textContent = summeUnten.textContent = euro(s);
    anzahlText.textContent = `${zeilen.length} ${zeilen.length === 1 ? 'Position' : 'Positionen'} · keine Umsatzsteuer (§ 19 UStG)`;
    vorschau();
  };

  const zeile = (p = {}) => {
    const k = kunde();
    const z = {
      datum: feld('TT.MM.JJJJ', p.datum || ''), leistung: el('textarea', { rows: 1, value: p.leistung || '', ariaLabel: 'Leistung', placeholder: 'Leistung' }),
      jc: feld('JC-Kd.-Nr.', p.jc || ''), satz: feld('Satz €', zahlText(p.satzCent ?? (k.satzCent || null))),
      anzahl: feld('Anzahl', p.anzahl ? String(p.anzahl).replace('.', ',') : ''),
      einheit: auswahl(d.einheiten.map(e => [e, e]), p.einheit || k.einheit, 'Einheit'),
      gesamt: el('div', { className: 'betrag' }), kurz: el('div', { className: 'pos-kurz' }, el('span'), el('b')),
    };
    z.datum.classList.add('datum'); z.leistung.classList.add('leistung'); z.datum.ariaLabel = 'Datum';
    for (const f of [z.jc, z.satz, z.anzahl]) f.placeholder = '';
    z.satz.inputMode = z.anzahl.inputMode = 'decimal';
    const mit = (name, e, klasse = '') => el('label', { className: klasse }, name, e);
    const weg = el('button', { type: 'button', className: 'weg still', title: 'Zeile entfernen', ariaLabel: 'Zeile entfernen',
      onclick: () => { reihe.remove(); zeilen.splice(zeilen.indexOf(z), 1); rechnen(); } }, Web.zeichen('M6 6l12 12M18 6L6 18'));
    const reihe = el('div', { className: 'pos neu' }, z.datum, z.leistung, z.gesamt, weg,
      el('div', { className: 'zweite' }, mit('Satz €', z.satz), mit('Anzahl', z.anzahl), mit('Einheit', z.einheit), mit('JC-Kd.-Nr.', z.jc, 'jc')), z.kurz);
    reihe.oninput = rechnen;
    z.ausgabeId = p.ausgabeId;
    zeilen.push(z); liste.append(reihe); rechnen();
  };

  const speichern = async () => { const a = await api(kv ? '/api/angebot' : '/api/entwurf', kv ? { ...werte(), gueltig: gueltig.value } : werte()); r.id = a.id; ungespeichert = false; return a.id; };
  inhalt.oninput = () => { ungespeichert = true; vorschau(); };
  const letzteDatum = () => zeilen.at(-1)?.datum.value || '';

  // Weiterberechnen: erfasste Ausgaben dieses Auftraggebers als Position übernehmen.
  const ausgabenWahl = el('div', { className: 'editor-mehr' });
  const ausgabenZeigen = () => {
    const frei = ausgaben.filter(a => a.auftraggeber === kunde().name && (!a.rechnung || (r.id && a.rechnung === 'Entwurf' && r.positionen.some(p => p.ausgabeId === a.id))));
    ausgabenWahl.replaceChildren(...frei.map(a => knopf(`+ Ausgabe ${a.datum}: ${a.km ? a.km + ' km' : a.haendler} ${euro(a.betragCent)}`, async () => {
      if (zeilen.some(z => z.ausgabeId === a.id)) return;
      zeile(a.km ? { datum: a.datum, leistung: `Fahrkosten ${a.start} – ${a.ziel}${a.zurueck ? ' und zurück' : ''}`, satzCent: kunde().kmCent || 30, anzahl: a.km, einheit: 'Km', ausgabeId: a.id }
        : { datum: a.datum, leistung: `Auslage: ${a.haendler || a.kategorie}`, satzCent: a.betragCent, anzahl: 1, einheit: 'Pausch.', ausgabeId: a.id });
    })));
    ausgabenWahl.hidden = !frei.length;
  };
  kundeWahl.onchange = () => { ausgabenZeigen(); vorschau(); };
  layout.onchange = farbe.onchange = vorschau;

  const still = k => { k.classList.add('still'); return k; };
  const vorlageSpeichern = still(knopf('Als Vorlage speichern', async () => {
    const name = prompt('Name der Vorlage:', kunde().name);
    if (!name) return;
    const gleiche = d.vorlagen.find(v => v.name === name.trim());
    if (gleiche && !confirm(`Vorlage „${gleiche.name}“ ersetzen?`)) return;
    d.vorlagen = (await api('/api/vorlage', { ...werte(), name })).vorlagen;
    meldung.textContent = '';
    alert('Vorlage gespeichert.');
  }));
  const ansehen = () => knopf('Speichern und ansehen', async () => { const id = await speichern(); Web.oeffnen('/vorschau?id=' + id); });
  const abschliessen = async () => {
    const id = await speichern();
    if (!confirm('Abschließen? Die Rechnung bekommt die nächste Nummer und kann danach nicht mehr geändert werden.')) return;
    await api('/api/abschliessen', { id });
    await zeigeRechnungen();
    Web.oeffnen('/vorschau?id=' + id);   // im Browser ansehen und als PDF speichern/drucken
  };
  const mitPdf = async () => {
    const id = await speichern();
    await zeigeAngebote();
    Web.oeffnen('/vorschau?id=' + id);
  };
  const hauptText = kv ? 'Speichern und ansehen' : 'Abschließen (Nummer)', hauptAktion = kv ? mitPdf : abschliessen;
  const unten = knopf(hauptText, hauptAktion);
  if (!kv) { unten.textContent = 'Abschließen'; unten.ariaLabel = hauptText; }
  const zurueckKnopf = still(knopf('Zurück ohne Speichern', zurueck));
  zurueckKnopf.classList.add('zurueck');
  zurueckKnopf.prepend(Web.zeichen('M15 6l-6 6 6 6'));
  const mitPlus = k => { k.textContent = k.textContent.replace(/^\+ /, ''); k.prepend(Web.zeichen('M12 5v14M5 12h14')); return k; };

  document.body.classList.add('editor-offen');
  inhalt.replaceChildren(el('div', { className: 'editor' },
    el('div', { className: 'editor-kopf' }, zurueckKnopf,
      el('div', { className: 'editor-mehr', style: 'margin:0' }, vorlageSpeichern, knopf(kv ? 'Speichern' : 'Entwurf speichern', async () => { await speichern(); await zurueck(); }))),
    el('div', { className: 'editor-links' },
      el('section', { className: 'karte' }, el('div', { className: 'editor-felder' }, beschriftet('Auftraggeber', kundeWahl), beschriftet('Rechnungsdatum', datum),
        ...(kv ? [beschriftet('Gültig bis (optional)', gueltig)] : [beschriftet('Leistung von', von), beschriftet('bis (leer = ein Tag)', bis)])),
        kv ? '' : el('label', { style: 'display:flex;flex-direction:row;align-items:center;gap:10px;min-height:44px;margin-top:12px;cursor:pointer' }, unterschrift, el('span', { textContent: 'Mit Unterschrift (sonst nur der Name)' }))),
      el('section', { className: 'karte' }, el('h2', { textContent: 'Leistungen' }), liste,
        el('div', { className: 'editor-mehr' },
          mitPlus(knopf('+ Zeile', async () => zeile({ datum: letzteDatum() }))),
          mitPlus(knopf('+ Fahrzeit und km', async () => {
            const k = kunde(), tag = letzteDatum();
            zeile({ datum: tag, leistung: 'Fahrzeit (Hin- und Rückweg)', satzCent: k.satzCent, anzahl: 4, einheit: 'UE' });
            zeile({ datum: tag, leistung: 'Fahrkosten (Hin- und Rückweg)', satzCent: k.kmCent, anzahl: 180, einheit: 'Km' });
          }))),
        ausgabenWahl),
      el('details', { open: !!(r.anrede || r.einleitung || r.layout || r.farbe || r.zusatz) }, el('summary', {}, el('b', { textContent: 'Vorlage, Farben und Anrede' }), ' (optional)'),
        el('div', { className: 'karte' }, el('div', { className: 'editor-felder' }, beschriftet('Vorlage', layout), beschriftet('Farben', farbe), beschriftet('Anrede (optional)', anrede)),
          el('div', { style: 'margin-top:16px' }, beschriftet('Weitere Angaben neben der Nummer (optional, eine je Zeile)', zusatz)),
          el('div', { style: 'margin-top:16px' }, beschriftet('Einleitung (optional)', einleitung))))),
    el('div', { className: 'editor-rechts' },
      el('section', { className: 'karte summe' }, el('div', { className: 'leise', textContent: 'Summe' }), summe, anzahlText, knopf(hauptText, hauptAktion), ansehen()),
      el('section', { className: 'karte' }, el('div', { className: 'vorschau-kopf' }, el('h2', { textContent: 'Vorschau' })), halter)),
    el('div', { className: 'editor-leiste' }, el('div', {}, el('small', { textContent: 'Summe' }), summeUnten), unten)));
  (r.positionen.length ? r.positionen : [{}]).forEach(zeile);
  for (const p of liste.children) p.classList.remove('neu'); // nur neu hinzugefügte Zeilen gleiten herein
  ausgabenZeigen();
  passen();
}

// Die untere Leiste und der Platz dafür gehören nur zur Schreib-Ansicht.
new MutationObserver(() => { if (!document.querySelector('#inhalt .editor')) document.body.classList.remove('editor-offen'); }).observe(document.getElementById('inhalt'), { childList: true });
