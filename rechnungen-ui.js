// Erzeugt von web-bauen.js – nicht von Hand ändern.
// Oberfläche für Rechnungen und Auftraggeber (nutzt el, api, tun, euro, feld aus index.html).
const heute = () => new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const monatName = m => /^\d{4}-\d{2}$/.test(m) ? `${MONATE[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}` : m;
const titel = t => { document.getElementById('titel').textContent = t; meldung.textContent = ''; };
const beschriftet = (name, e) => el('label', {}, name, e);
const auswahl = (werte, wert, name) => {
  const s = el('select', { ariaLabel: name }, ...werte.map(([v, t]) => el('option', { value: v, textContent: t })));
  s.value = wert;
  return s;
};
const projektWahl = document.getElementById('projekt');
const projektFilter = () => projektWahl.value;
let aktuell = () => zeigeNummern();
let ungespeichert = false;
addEventListener('beforeunload', e => { if (ungespeichert) e.preventDefault(); });
// Aktiven Reiter markieren; bei ungespeicherten Eingaben erst nachfragen.
const nav = document.querySelector('nav');
nav.addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return;
  if (ungespeichert && !confirm('Ungespeicherte Eingaben verwerfen?')) return e.stopPropagation();
  ungespeichert = false;
  inhalt.oninput = null;
  for (const b of nav.querySelectorAll('button')) b.classList.toggle('aktiv', b === e.target);
}, true);
// Ausgaben und betriebliche Fahrten, die auf eine Rechnung übernommen werden können.
const weiterberechenbar = async () => [...(await api('/api/ausgaben')).ausgaben,
  ...(await api('/api/fahrten')).fahrten.filter(f => f.art === 'betrieblich' && !f.storniert)];
const HAUPT = /^(Neue Rechnung|Neuer Kosten|Abschließen|Speichern \+|Ausgabe speichern|Fahrt speichern|Abrechnung|Paket|Im Ordner speichern)/;
const knopf = (text, aktion) => el('button', { type: 'button', className: HAUPT.test(text) ? 'haupt' : '', textContent: text, onclick: e => tun(e.target, aktion) });

// Löscht und zeigt die Liste neu. Eine PDF, die sich nicht in den Papierkorb legen ließ, wird genannt.
async function loeschenMitPdf(pfad, id) {
  const { pdfGeblieben = [] } = await api(pfad, { id });
  await zeigeRechnungen();
  if (pdfGeblieben.length) meldung.textContent = `Gelöscht. Diese PDF liegt aber noch im Ordner: ${pdfGeblieben.join(', ')}`;
}
// Fertige Rechnung als PDF, ohne sie im Rechnungsordner abzulegen (nur am Mac).
async function pdfOhneAblage(id) {
  const res = await fetch('/rechnung.pdf?id=' + encodeURIComponent(id));
  if (!res.ok) throw new Error((await res.json()).fehler);
  const adresse = URL.createObjectURL(await res.blob());
  speichernAls(adresse, decodeURIComponent(res.headers.get('Content-Disposition').split("UTF-8''")[1]));
  setTimeout(() => URL.revokeObjectURL(adresse), 60000);
}

let bearbeitenNeu = () => {};
async function zeigeRechnungen() {
  ungespeichert = false;
  titel('Rechnungen');
  const d = await api('/api/rechnungen');
  // Importierte Rechnungen stehen nur im Nummernregister, gehören aber auch in diese Liste.
  const register = (await api('/api/stand')).eintraege || [];
  const imProgramm = new Set(d.rechnungen.flatMap(r => [r.nummer, r.behaeltNummer].filter(Boolean)));
  const alte = register.filter(e => e.status !== 'begründet' && !imProgramm.has(e.nummer) && (!projektFilter() || kundenProjekt.get(e.auftraggeber) === projektFilter()));
  const alteZeile = e => el('tr', {}, el('td', { textContent: e.nummer }), el('td', { textContent: e.auftraggeber }), el('td', { textContent: e.datum }),
    el('td', { textContent: euro(e.betragCent) }),
    el('td', {}, e.bezahlt ? `bezahlt am ${e.bezahlt}` : e.versendet ? `offen, versendet ${e.versendet}` : 'offen',
      ...e.dateien.map(f => el('div', { className: 'klein' }, pdfLink(f)))));
  const ausVorlage = async v => bearbeiten(d, { kunde: v.kunde, layout: v.layout, farbe: v.farbe, zusatz: v.zusatz, datum: heute(), anrede: v.anrede, einleitung: v.einleitung,
    positionen: v.positionen.map(p => ({ ...p, datum: '' })) }, await weiterberechenbar());
  bearbeitenNeu = async () => bearbeiten(d, { kunde: d.kunden[0].id, datum: heute(), positionen: [] }, await weiterberechenbar());
  const name = r => (r.kundeStand || d.kunden.find(k => k.id === r.kunde) || {}).name;
  inhalt.replaceChildren(
    el('div', { className: 'schnell' }, knopf('Neue Rechnung', async () => bearbeitenNeu()),
      ...dokuKnopf(d),
      ...(typeof Web === 'undefined' && d.rechnungen.some(r => r.status !== 'entwurf' && !r.pdf)
        ? [knopf('Alle fertigen Rechnungen im Ordner speichern', async () => {
            const offen = d.rechnungen.filter(r => r.status !== 'entwurf' && !r.pdf);
            if (!confirm(`Diese Rechnungen als PDF im Ordner speichern? Nr. ${offen.map(r => r.nummer).join(', ')}`)) return;
            for (const r of offen) await api('/api/pdf', { id: r.id });
            await zeigeRechnungen();
          })]
        : [])),
    el('section', { className: 'box' }, el('h2', { textContent: 'Meine Vorlagen' }),
      ...d.vorlagen.map(v => el('span', { className: 'schnell', style: 'display:inline-flex;margin:0 14px 8px 0' },
        knopf(v.name, async () => ausVorlage(v)),
        knopf('✕', async () => { if (confirm(`Vorlage „${v.name}“ löschen?`)) { await api('/api/vorlage-loeschen', { id: v.id }); await zeigeRechnungen(); } }))),
      el('p', { className: 'klein', textContent: 'Neue Vorlage: eine Rechnung ausfüllen und unten „Als Vorlage speichern“ wählen.' })),
    el('table', {},
      el('tr', {}, ...['Nr.', 'Auftraggeber', 'Datum', 'Betrag', ''].map(t => el('th', { textContent: t }))),
      ...[...[...d.rechnungen].reverse().filter(r => !projektFilter() || d.kunden.find(k => k.id === r.kunde)?.projekt === projektFilter()).map(r => [r.nummer ?? Infinity, el('tr', {},
        el('td', { textContent: r.nummer ?? 'Entwurf' }),
        el('td', { textContent: name(r) }),
        el('td', { textContent: r.datum }),
        el('td', { textContent: euro(r.positionen.reduce((s, p) => s + Math.round(p.satzCent * p.anzahl), 0)) }),
        el('td', {},
          bildKnopf('auge', 'Ansehen', async () => r.pdf ? dateiVorschau('/pdf?datei=' + encodeURIComponent(r.pdf), r.pdf.split('/').pop())
            : typeof Web !== 'undefined' ? Web.oeffnen('/vorschau?id=' + r.id) : window.open('/vorschau?id=' + r.id, '_blank')),
          r.status !== 'entwurf' ? bildKnopf('laden', 'Herunterladen', async () => {
            // Noch nicht im Ordner: Die PDF entsteht nur zum Herunterladen.
            if (!r.pdf) return typeof Web !== 'undefined' ? Web.pdfLaden(r.id) : pdfOhneAblage(r.id);
            speichernAls((await dateiHolen('/pdf?datei=' + encodeURIComponent(r.pdf), r.pdf.split('/').pop())).adresse, r.pdf.split('/').pop());
          }) : null,
          typeof Web === 'undefined' && r.status !== 'entwurf' && !r.pdf
            ? knopf('Im Ordner speichern', async () => { await api('/api/pdf', { id: r.id }); await zeigeRechnungen(); }) : null,
          r.status === 'entwurf'
            ? knopf('Bearbeiten', async () => bearbeiten(d, r, await weiterberechenbar()))
            : (!r.stornoVon ? knopf('Bearbeiten', async () => {
                await api('/api/rechnung-oeffnen', { id: r.id });
                bearbeiten(d, { ...r, status: 'entwurf', nummer: null, pdf: '' }, await weiterberechenbar());
              }) : null),
          r.status !== 'entwurf' ? knopf(r.unterschrift ? 'Unterschrift entfernen' : 'Unterschrift hinzufügen', async () => {
            await api('/api/rechnung-unterschrift', { id: r.id, mit: !r.unterschrift }); await zeigeRechnungen();
          }) : null,
          r.status === 'entwurf'
            ? knopf('Löschen', async () => {
                if (confirm(r.pdfAlt?.length ? 'Diesen Entwurf löschen? Die gespeicherte PDF kommt mit in den Papierkorb.' : 'Diesen Entwurf (ohne Nummer) löschen?')) await loeschenMitPdf('/api/entwurf-loeschen', r.id);
              })
            : (!r.stornoVon ? knopf('Löschen', async () => {
                if (confirm(`Rechnung Nr. ${r.nummer} wirklich löschen? Die Nummer wird wieder frei. Ist die PDF im Ordner gespeichert, kommt sie mit in den Papierkorb.`)) await loeschenMitPdf('/api/rechnung-loeschen', r.id);
              }) : null),
          r.stornoVon ? null : knopf('Kopieren', async () => bearbeiten(d, { kunde: r.kunde, datum: heute(), anrede: r.anrede, einleitung: r.einleitung,
            positionen: r.positionen.map(({ ausgabeId, ...p }) => ({ ...p, datum: '' })) }, await weiterberechenbar()))))]),
        ...alte.map(e => [e.nummer, alteZeile(e)])].sort((a, b) => b[0] - a[0]).map(z => z[1])));
}

// Monat aus der Doku-App wählen und die Positionen übernehmen (Mac und iPhone).
function dokuKnopf(d) { return [knopf('Rechnung aus der Doku-App', async () => dokuMonat(d))]; }
async function dokuMonat(d) {
  titel('Rechnung aus der Doku-App');
  let u;
  try { u = await api('/api/doku'); }
  catch (e) { meldung.textContent = e.message; inhalt.replaceChildren(knopf('Zurück', zeigeRechnungen)); return; }
  const kunde = d.kunden.find(k => k.id === 'sd') || d.kunden[0];
  inhalt.replaceChildren(
    el('p', { textContent: 'Monat wählen. Die Positionen kommen aus der Doku-App (nur gelesen). Nummer, Prüfung und PDF passieren danach hier im Programm.' }),
    u.monate.some(m => m.offen > 0) ? null : el('p', { className: 'klein', textContent: 'Zurzeit kein Monat mit offenen Terminen.' }),
    ...u.monate.map(m => el('div', { className: 'box' },
      el('b', { textContent: monatName(m.monat) }),
      el('span', { className: 'klein', textContent: `   ${m.offen} offene Termine · ${euro(m.summeCent)}${m.fakturiert ? ' · im Programm schon fakturiert' : ''}` }),
      ' ',
      m.offen > 0 ? knopf('Übernehmen', async () => {
        if (m.fakturiert && !confirm(`Für ${monatName(m.monat)} gibt es im Programm schon eine Rechnung. Trotzdem eine weitere erstellen?`)) return;
        const v = await api('/api/doku-vorschlag?monat=' + m.monat);
        bearbeiten(d, { kunde: kunde.id, layout: 'tabelle', farbe: '', datum: heute(), von: v.von, bis: v.bis, sdMonat: m.monat, positionen: v.positionen }, await weiterberechenbar());
      }) : null)),
    knopf('Zurück', zeigeRechnungen));
}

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
  const anlass = feld('z. B. Workshop „Demokratie vor Ort“ / Sozialcoaching Dezember', r.anlass);
  const anrede = feld('z. B. Sehr geehrte Frau …,', r.anrede);
  const einleitung = el('textarea', { rows: 2, value: r.einleitung || '' });
  const koerper = el('tbody');
  const summe = el('b');
  const zeilen = [];
  const rechnen = () => {
    let s = 0;
    for (const z of zeilen) { try { s += Math.round((centAus(z.satz.value) || 0) * ((centAus(z.anzahl.value) || 0) / 100)); } catch {} }
    summe.textContent = 'Summe: ' + euro(s);
  };
  const zeile = (p = {}) => {
    const k = kunde();
    const z = {
      datum: feld('TT.MM.JJJJ', p.datum || ''), leistung: el('textarea', { rows: 2, value: p.leistung || '', ariaLabel: 'Leistung' }),
      jc: feld('JC-Kd.-Nr.', p.jc || ''), satz: feld('Satz €', zahlText(p.satzCent ?? (k.satzCent || null))),
      anzahl: feld('Anzahl', p.anzahl ? String(p.anzahl).replace('.', ',') : ''),
      einheit: auswahl(d.einheiten.map(e => [e, e]), p.einheit || k.einheit, 'Einheit'),
    };
    const tr = el('tr', {}, el('td', {}, z.datum), el('td', { style: 'width:40%' }, z.leistung), el('td', {}, z.jc), el('td', {}, z.satz), el('td', {}, z.anzahl), el('td', {}, z.einheit),
      el('td', {}, el('button', { type: 'button', textContent: '✕', title: 'Zeile entfernen', onclick: () => { tr.remove(); zeilen.splice(zeilen.indexOf(z), 1); rechnen(); } })));
    tr.oninput = rechnen;
    z.ausgabeId = p.ausgabeId;
    zeilen.push(z); koerper.append(tr); rechnen();
  };
  const werte = () => ({
    id: r.id, sdMonat: r.sdMonat || '', layout: layout.value, farbe: farbe.value, unterschrift: unterschrift.checked, zusatz: zusatz.value, kunde: kundeWahl.value, datum: datum.value, von: von.value, bis: bis.value || von.value, anlass: anlass.value, anrede: anrede.value, einleitung: einleitung.value,
    positionen: zeilen.map(z => ({ datum: z.datum.value, leistung: z.leistung.value, jc: z.jc.value, satzCent: centAus(z.satz.value),
      anzahl: (centAus(z.anzahl.value) || 0) / 100, einheit: z.einheit.value, ausgabeId: z.ausgabeId })),
  });
  const speichern = async () => { const a = await api(kv ? '/api/angebot' : '/api/entwurf', kv ? { ...werte(), gueltig: gueltig.value } : werte()); r.id = a.id; ungespeichert = false; return a.id; };
  inhalt.oninput = () => { ungespeichert = true; };
  const letzteDatum = () => zeilen.at(-1)?.datum.value || '';

  // Weiterberechnen: erfasste Ausgaben dieses Auftraggebers als Position übernehmen.
  const ausgabenWahl = el('div');
  const ausgabenZeigen = () => {
    const frei = ausgaben.filter(a => a.auftraggeber === kunde().name && (!a.rechnung || (r.id && a.rechnung === 'Entwurf' && r.positionen.some(p => p.ausgabeId === a.id))) );
    ausgabenWahl.replaceChildren(...frei.map(a => knopf(`+ Ausgabe ${a.datum}: ${a.km ? a.km + ' km' : a.haendler} ${euro(a.betragCent)}`, async () => {
      if (zeilen.some(z => z.ausgabeId === a.id)) return;
      zeile(a.km ? { datum: a.datum, leistung: `Fahrkosten ${a.start} – ${a.ziel}${a.zurueck ? ' und zurück' : ''}`, satzCent: kunde().kmCent || 30, anzahl: a.km, einheit: 'Km', ausgabeId: a.id }
        : { datum: a.datum, leistung: `Auslage: ${a.haendler || a.kategorie}`, satzCent: a.betragCent, anzahl: 1, einheit: 'Pausch.', ausgabeId: a.id });
    })));
  };
  kundeWahl.onchange = ausgabenZeigen;

  inhalt.replaceChildren(
    el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Auftraggeber', kundeWahl), beschriftet('Rechnungsdatum', datum),
      ...(kv ? [beschriftet('Gültig bis (optional)', gueltig)] : [beschriftet('Leistung von', von), beschriftet('bis (leer = ein Tag)', bis)])),
    beschriftet('Vorlage', layout), beschriftet('Farben', farbe), beschriftet('Weitere Angaben neben der Nummer (optional, eine je Zeile)', zusatz), beschriftet('Mit Unterschrift (sonst nur der Name)', unterschrift), beschriftet('Anlass für die Mail (optional)', anlass), beschriftet('Anrede (optional)', anrede), beschriftet('Einleitung (optional)', einleitung),
    el('table', {}, el('thead', {}, el('tr', {}, ...['Datum', 'Leistung', 'JC-Kd.-Nr.', 'Satz €', 'Anzahl', 'Einheit', ''].map(t => el('th', { textContent: t })))), koerper),
    el('form', { onsubmit: e => e.preventDefault() },
      knopf('+ Zeile', async () => zeile({ datum: letzteDatum() })),
      knopf('+ Fahrzeit und km', async () => {
        const k = kunde(), tag = letzteDatum();
        zeile({ datum: tag, leistung: 'Fahrzeit (Hin- und Rückweg)', satzCent: k.satzCent, anzahl: 4, einheit: 'UE' });
        zeile({ datum: tag, leistung: 'Fahrkosten (Hin- und Rückweg)', satzCent: k.kmCent, anzahl: 180, einheit: 'Km' });
      })),
    el('p', {}, summe),
    ausgabenWahl,
    el('p', {}, knopf('Als Vorlage speichern', async () => {
      const name = prompt('Name der Vorlage:', kunde().name);
      if (!name) return;
      const gleiche = d.vorlagen.find(v => v.name === name.trim());
      if (gleiche && !confirm(`Vorlage „${gleiche.name}“ ersetzen?`)) return;
      d.vorlagen = (await api('/api/vorlage', { ...werte(), name })).vorlagen;
      meldung.textContent = '';
      alert('Vorlage gespeichert.');
    })),
    el('form', { onsubmit: e => e.preventDefault() }, ...(kv ? [
      knopf('Speichern', async () => { await speichern(); await zeigeAngebote(); }),
      knopf('Speichern und ansehen', async () => { const id = await speichern(); Web.oeffnen('/vorschau?id=' + id); }),
      knopf('Speichern + PDF', async () => {
        const id = await speichern();
        try { await api('/api/angebot-pdf', { id }); await zeigeAngebote(); }
        catch (e) { await zeigeAngebote(); throw e; }
      }),
      knopf('Zurück ohne Speichern', zurueck),
    ] : [
      knopf('Entwurf speichern', async () => { await speichern(); await zeigeRechnungen(); }),
      knopf('Speichern und ansehen', async () => { const id = await speichern(); Web.oeffnen('/vorschau?id=' + id); }),
      knopf('Abschließen (Nummer)', async () => {
        const id = await speichern();
        if (!confirm('Abschließen? Die Rechnung bekommt die nächste Nummer und kann danach nicht mehr geändert werden. Die PDF kommt erst in den Ordner, wenn du in der Liste „Im Ordner speichern“ drückst.')) return;
        await api('/api/abschliessen', { id });
        await zeigeRechnungen();
      }),
      knopf('Zurück ohne Speichern', zeigeRechnungen),
    ])));
  (r.positionen.length ? r.positionen : [{}]).forEach(zeile);
  ausgabenZeigen();
}

async function zeigeAngebote() {
  ungespeichert = false;
  titel('Kostenvoranschläge');
  const d = await api('/api/rechnungen');
  const kunde = a => d.kunden.find(k => k.id === a.kunde) || {};
  const neu = async vorlage => bearbeiten(d, { kv: true, kunde: d.kunden[0].id, datum: heute(), positionen: [], ...vorlage }, await weiterberechenbar());
  inhalt.replaceChildren(
    knopf('Neuer Kostenvoranschlag', async () => neu({})),
    el('table', {},
      el('tr', {}, ...['Nummer', 'Auftraggeber', 'Datum', 'Betrag', ''].map(t => el('th', { textContent: t }))),
      ...[...d.angebote].reverse().filter(a => !projektFilter() || kunde(a).projekt === projektFilter()).map(a => el('tr', {},
        el('td', { textContent: a.nummer }),
        el('td', { textContent: kunde(a).name }),
        el('td', { textContent: a.datum }),
        el('td', { textContent: euro(a.positionen.reduce((s, p) => s + Math.round(p.satzCent * p.anzahl), 0)) }),
        el('td', {},
          bildKnopf('auge', 'Ansehen', async () => a.pdf ? dateiVorschau('/pdf?datei=' + encodeURIComponent(a.pdf), a.pdf.split('/').pop())
            : typeof Web !== 'undefined' ? Web.oeffnen('/vorschau?id=' + a.id) : window.open('/vorschau?id=' + a.id, '_blank')),
          bildKnopf('laden', 'Herunterladen', async () => {
            if (!a.pdf && typeof Web !== 'undefined') return Web.pdfLaden(a.id);
            if (!a.pdf) { await api('/api/angebot-pdf', { id: a.id }); return zeigeAngebote(); }   // am Mac: Datei anlegen, danach ist sie hier abrufbar
            speichernAls((await dateiHolen('/pdf?datei=' + encodeURIComponent(a.pdf), a.pdf.split('/').pop())).adresse, a.pdf.split('/').pop());
          }),
          knopf('Bearbeiten', async () => neu(a)),
          knopf('In Rechnung umwandeln', async () => bearbeiten(d, { kunde: a.kunde, datum: heute(), anrede: a.anrede, einleitung: a.einleitung, positionen: a.positionen }, await weiterberechenbar())),
          knopf('Löschen', async () => {
            if (confirm(`${a.nummer} löschen? Ein schon erzeugtes PDF bleibt im Ordner.`)) { await api('/api/angebot-loeschen', { id: a.id }); await zeigeAngebote(); }
          }))))));
}

async function zeigeKunden() {
  titel('Auftraggeber');
  const d = await api('/api/rechnungen');
  const block = k => {
    const f = {
      name: feld('Name', k.name), kurz: feld('Kurzname (Dateiname)', k.kurz), anschrift: el('textarea', { rows: 4, value: k.anschrift || '' }),
      ansprechperson: feld('z. B. Ansprechpartnerin: …', k.ansprechperson), email: feld('E-Mail', k.email), kundennummer: feld('Kundennummer', k.kundennummer),
      satz: feld('Satz €', zahlText(k.satzCent || null)), km: feld('€ je km', zahlText(k.kmCent || null)),
      einheit: auswahl(d.einheiten.map(e => [e, e]), k.einheit || 'UE', 'Einheit'),
      ordner: feld('Ablageordner', k.ordner || '04- Weitere Auftraggeber'),
      layout: auswahl([['tabelle', 'Kurstabelle'], ['frei', 'Freier Auftrag'], ['brief', 'Regelmäßiger Auftrag']], k.layout || 'brief', 'Vorlage'),
      farbe: auswahl([['gold', 'Dunkelgrün und Gold'], ['tiefsee', 'Dunkelblau und Türkis']], k.farbe || 'gold', 'Farben'),
      absenderEmail: feld('Meine E-Mail auf der Rechnung', k.absenderEmail),
      projekt: auswahl(d.projekte.map(p => [p.id, p.name]), k.projekt || projektFilter() || 'frei', 'Projekt'),
    };
    const namen = { name: 'Name', kurz: 'Kurzname', anschrift: 'Anschrift', ansprechperson: 'Ansprechperson', email: 'E-Mail', kundennummer: 'Kundennummer', satz: 'Standardsatz', km: 'km-Pauschale', einheit: 'Einheit', ordner: 'Ablageordner', layout: 'Vorlage der Rechnung', farbe: 'Farben der Rechnung', absenderEmail: 'Absender-E-Mail', projekt: 'Projekt' };
    return el('details', { className: 'box' }, el('summary', { textContent: k.name || '+ Neuer Auftraggeber' }),
      el('form', { onsubmit: e => e.preventDefault() }, ...Object.entries(f).map(([n, e]) => beschriftet(namen[n], e)),
        knopf('Speichern', async () => {
          const w = Object.fromEntries(Object.entries(f).map(([n, e]) => [n, e.value]));
          await api('/api/kunde', { ...w, id: k.id, satzCent: centAus(w.satz), kmCent: centAus(w.km) });
          await projekteLaden();
          await zeigeKunden();
        })));
  };
  const pName = feld('Name des Projekts'), pArt = auswahl([['freiberuflich', 'freiberuflich'], ['angestellt', 'angestellt'], ['ehrenamt', 'ehrenamtlich']], 'freiberuflich', 'Art');
  inhalt.replaceChildren(...d.kunden.filter(k => !projektFilter() || k.projekt === projektFilter()).map(block), block({}),
    el('div', { className: 'box' }, el('b', { textContent: 'Neues Projekt' }), el('form', { onsubmit: e => e.preventDefault() }, pName, pArt,
      knopf('Projekt anlegen', async () => { await api('/api/projekt', { name: pName.value, art: pArt.value }); await projekteLaden(); await zeigeKunden(); }))));
}

for (const [id, f] of [['tab-nummern', () => { titel('Rechnungsnummern'); return zeigeNummern(); }], ['tab-rechnungen', zeigeRechnungen], ['tab-kunden', zeigeKunden], ['tab-angebote', zeigeAngebote]])
  document.getElementById(id).onclick = e => { aktuell = f; tun(e.target, f); };

async function projekteLaden() {
  const d = await api('/api/rechnungen');
  const vorher = projektWahl.value;
  projektWahl.replaceChildren(el('option', { value: '', textContent: 'Alle Projekte' }), ...d.projekte.map(p => el('option', { value: p.id, textContent: p.name })));
  projektWahl.value = vorher;
  kundenProjekt = new Map(d.kunden.map(k => [k.name, k.projekt]));
}
let projektVorher = '';
projektWahl.onchange = () => {
  if (ungespeichert && !confirm('Ungespeicherte Eingaben verwerfen?')) { projektWahl.value = projektVorher; return; }
  projektVorher = projektWahl.value;
  ungespeichert = false;
  tun(projektWahl, aktuell);
};
