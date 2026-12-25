// Erzeugt von web-bauen.js – nicht von Hand ändern.

const el = (tag, attrs = {}, ...kinder) => {
  const e = Object.assign(document.createElement(tag), attrs);
  e.append(...kinder.filter(k => k !== null && k !== ''));
  return e;
};
const euro = c => c === null ? '' : (c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const centAus = s => {
  const t = s.replace(/[€\s]/g, '');
  if (!t) return null;
  // 1.234,56 · 1234,5 · 12.50 – alles andere wird abgelehnt statt geraten.
  let n;
  if (/^-?(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t)) n = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d+\.\d{1,2}$/.test(t)) n = t;
  else throw new Error(`Zahl nicht verstanden: ${s} (Beispiel: 1.234,56)`);
  return Math.round(Number(n) * 100);
};
const zahlText = c => c === null ? '' : (c / 100).toFixed(2).replace('.', ',');
const pdfAdresse = d => Web.pdfAdresse('/pdf?datei=' + encodeURIComponent(d));
const pdfLink = d => el('span', {}, el('a', { href: '/pdf?datei=' + encodeURIComponent(d), target: '_blank', textContent: d }), ' ',
  dateiKnoepfe('/pdf?datei=' + encodeURIComponent(d), d.split('/').pop()));
const pdfVorschau = d => dateiVorschau('/pdf?datei=' + encodeURIComponent(d), d.split('/').pop());

// Knöpfe nur mit Bild: Auge = ansehen, Pfeil = herunterladen. Der Name steht für Vorleser und als Hinweis beim Zeigen dabei.
const BILD = { auge: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', laden: '<path d="M12 3v12m0 0l-5-5m5 5l5-5M4 20h16"/>' };
function bildKnopf(art, titel, aktion) {
  const k = el('button', { type: 'button', className: 'mini nurbild', title: titel, ariaLabel: titel, onclick: () => tun(k, aktion) });
  k.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${BILD[art]}</svg>`;
  return k;
}
// Datei über einen unsichtbaren Link speichern.
function speichernAls(adresse, name) { const a = el('a', { href: adresse, download: name }); document.body.append(a); a.click(); a.remove(); }
// Neben jeder Datei: ansehen (im Programm) und herunterladen.
const dateiTyp = n => /\.pdf$/i.test(n) ? 'application/pdf' : /\.png$/i.test(n) ? 'image/png' : /\.jpe?g$/i.test(n) ? 'image/jpeg' : /\.(gif|webp)$/i.test(n) ? 'image/' + n.split('.').pop().toLowerCase() : 'application/octet-stream';
// Am Mac ist die Adresse der Weg zum eigenen Server. Im Web kommt die Datei aus dem OneDrive und bleibt nur im Arbeitsspeicher.
async function dateiHolen(pfad, name) {
  if (typeof Web === 'undefined') return { adresse: pfad };
  const bytes = await Web.dateiBytes(pfad);
  return { adresse: URL.createObjectURL(new Blob([bytes], { type: dateiTyp(name) })), bytes };
}
function dateiKnoepfe(pfad, name) {
  const laden = async knopf => {
    knopf.disabled = true;
    try { const a = el('a', { href: (await dateiHolen(pfad, name)).adresse, download: name }); document.body.append(a); a.click(); a.remove(); }
    catch (e) { alert(e.message); } finally { knopf.disabled = false; }
  };
  const runter = bildKnopf('laden', name + ' herunterladen', () => laden(runter));
  return el('span', { style: 'white-space:nowrap' }, bildKnopf('auge', name + ' ansehen', () => dateiVorschau(pfad, name)), ' ', runter);
}
function dateiVorschau(pfad, name) {
  const inhalt = el('div', { style: 'overflow:auto;max-height:76vh;-webkit-overflow-scrolling:touch;background:#f2f2f0;border-radius:6px' }), fehler = el('p', { className: 'warn' });
  const holen = el('a', { textContent: 'Herunterladen ⤓', download: name });
  const box = el('dialog', { className: 'box', style: 'width:min(920px,96vw);max-width:96vw;padding:10px' },
    el('p', { style: 'display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:0 0 8px' },
      el('b', { textContent: name, style: 'overflow-wrap:anywhere' }),
      el('span', { style: 'white-space:nowrap' }, holen, ' ', el('button', { type: 'button', textContent: 'Schließen', onclick: () => box.close() }))),
    inhalt, fehler);
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
  inhalt.textContent = 'Wird geladen …';
  dateiHolen(pfad, name).then(async ({ adresse, bytes }) => {
    holen.href = adresse; inhalt.textContent = '';
    if (dateiTyp(name).startsWith('image/')) inhalt.append(el('img', { src: adresse, alt: name, style: 'width:100%;display:block' }));
    else if (bytes && /\.pdf$/i.test(name) && matchMedia('(pointer: coarse)').matches) await pdfSeiten(bytes, inhalt);
    else if (/\.pdf$/i.test(name)) inhalt.append(el('iframe', { src: adresse, title: 'Vorschau ' + name, style: 'width:100%;height:74vh;border:0;background:#fff;display:block' }));
    else inhalt.textContent = 'Für diese Dateiart gibt es keine Vorschau. Bitte herunterladen.';
  }).catch(e => { inhalt.textContent = ''; fehler.textContent = e.message; });
}
// iPhone und iPad zeigen eine PDF im Rahmen nur als erste Seite. Dort wird jede Seite als Bild gezeichnet (pdf.js liegt in web/).
async function pdfSeiten(bytes, ziel) {
  if (!window.pdfjsLib) await new Promise((ok, nein) => document.head.append(el('script', { src: 'pdf.min.js', onload: ok, onerror: () => nein(new Error('Die Vorschau ließ sich nicht laden. Bitte herunterladen.')) })));
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';
  const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
  for (let n = 1; n <= pdf.numPages; n++) {
    const seite = await pdf.getPage(n), sicht = seite.getViewport({ scale: 2 });
    const bild = el('canvas', { width: sicht.width, height: sicht.height, style: 'width:100%;display:block;margin:0 0 8px;background:#fff' });
    ziel.append(bild);
    await seite.render({ canvasContext: bild.getContext('2d'), viewport: sicht }).promise;
  }
}
const feld = (platz, wert = '') => el('input', { type: 'text', placeholder: platz, value: wert, ariaLabel: platz });
const meldung = document.getElementById('meldung');
const inhalt = document.getElementById('inhalt');

const api = (pfad, daten) => Web.api(pfad, daten);
// Führt eine Aktion aus, sperrt den Knopf gegen Doppelklick und zeigt Fehler an.
async function tun(knopf, aktion) {
  meldung.textContent = '';
  knopf.disabled = true;
  try { await aktion(); }
  catch (e) { meldung.textContent = e.message; scrollTo(0, 0); }
  knopf.disabled = false;
}

function start(s) {
  if (!s.importiert) return erstimport(s);
  const ag = feld('Auftraggeber'), datum = feld('Datum TT.MM.JJJJ', new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })),
    betrag = feld('Betrag €'), notiz = feld('Notiz (z. B. Formular des Auftraggebers)');
  const vergeben = el('button', { textContent: `Nummer ${s.naechste} vergeben` });
  vergeben.onclick = () => tun(vergeben, async () => {
    if (!confirm(`Nummer ${s.naechste} an „${ag.value}“ vergeben? Das lässt sich nicht rückgängig machen.`)) return;
    start(await api('/api/vergeben', { auftraggeber: ag.value, datum: datum.value, betragCent: centAus(betrag.value), notiz: notiz.value }));
  });

  inhalt.replaceChildren(
    el('div', { className: 'box' }, el('div', { textContent: 'Nächste freie Nummer' }), el('div', { className: 'gross', textContent: s.naechste }),
      el('form', { onsubmit: e => e.preventDefault() }, ag, datum, betrag, notiz, vergeben)),
    ...s.luecken.map(n => {
      const l_ag = feld('Auftraggeber'), l_datum = feld('Datum'), l_betrag = feld('Betrag €'), l_notiz = feld('Begründung / Notiz');
      const nach = el('button', { textContent: 'Rechnung nachtragen' }), grund = el('button', { textContent: 'Lücke begründen' });
      const senden = (knopf, status) => knopf.onclick = () => tun(knopf, async () =>
        start(await api('/api/luecke', { nummer: n, status, auftraggeber: l_ag.value, datum: l_datum.value, betragCent: centAus(l_betrag.value), notiz: l_notiz.value })));
      senden(nach, 'vergeben'); senden(grund, 'begründet');
      return el('div', { className: 'box' }, el('p', { className: 'warn', textContent: `Lücke: Nummer ${n} ist nicht erklärt.` }),
        el('form', { onsubmit: e => e.preventDefault() }, l_ag, l_datum, l_betrag, l_notiz, nach, grund));
    }),
    ...offenePosten(s),
    el('table', {},
      el('tr', {}, ...['Nr.', 'Auftraggeber', 'Datum', 'Betrag', 'Status', 'Notiz / Dateien'].map(t => el('th', { textContent: t }))),
      ...s.eintraege.filter(e => !projektWahlWert() || kundenProjekt.get(e.auftraggeber) === projektWahlWert()).map(e => el('tr', {},
        el('td', { textContent: e.nummer }),
        el('td', { textContent: e.status === 'begründet' ? '(keine Rechnung)' : e.auftraggeber }),
        el('td', { textContent: e.datum }),
        el('td', { className: 'z', textContent: euro(e.betragCent) }),
        statusZelle(e),
        el('td', {}, e.notiz, ...e.dateien.map(d => el('div', { className: 'klein' }, pdfLink(d))))))),
    el('p', { className: 'klein', textContent: 'Daten: ' + s.datenordner }));
}

let kundenProjekt = new Map();
const projektWahlWert = () => document.getElementById('projekt').value;
const tagHeute = () => new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const istOffen = e => e.status === 'vergeben' && !e.bezahlt && !e.storniertDurch && !e.stornoVon;
const tageSeit = d => { const [t, m, j] = d.split('.'); return Math.floor((Date.now() - new Date(j, m - 1, t)) / 864e5); };

function offenePosten(s) {
  const offen = s.eintraege.filter(e => istOffen(e) && (!projektWahlWert() || kundenProjekt.get(e.auftraggeber) === projektWahlWert()));
  const summe = offen.reduce((a, e) => a + (e.betragCent || 0), 0);
  return [el('p', {}, el('b', { textContent: `Offene Posten: ${offen.length} · ${euro(summe)}` }),
    ' (noch nicht als bezahlt markiert)')];
}

function statusZelle(e) {
  if (e.status === 'begründet') return el('td');
  if (e.stornoVon) return el('td', { textContent: `Storno zu ${e.stornoVon}` });
  const knopf = (text, aktion) => el('button', { className: 'mini', textContent: text, onclick: ev => tun(ev.target, aktion) });
  const setzen = async angaben => start(await api('/api/status', { nummer: e.nummer, ...angaben }));
  const spaet = istOffen(e) && e.versendet && tageSeit(e.versendet) > 14;
  const zeilen = [
    e.storniertDurch ? el('div', { className: 'warn', textContent: `storniert durch ${e.storniertDurch}` }) : null,
    e.versendet ? el('span', { className: 'marke', textContent: `versendet ${e.versendet}` }) : null,
    e.bezahlt ? el('span', { className: 'marke', textContent: `bezahlt ${e.bezahlt}: ${euro(e.bezahltCent)}` }) : null,
    spaet ? el('span', { className: 'marke spaet', textContent: 'überfällig' }) : null,
  ];
  return el('td', {}, ...zeilen,
    knopf('versendet', async () => {
      const d = prompt(`${e.nummer}: Versendet am (leer = zurücksetzen)`, e.versendet || tagHeute());
      if (d !== null) await setzen({ versendet: d });
    }),
    knopf('bezahlt', async () => {
      const d = prompt(`${e.nummer}: Bezahlt am (leer = zurücksetzen)`, e.bezahlt || tagHeute());
      if (d === null) return;
      const b = d.trim() ? prompt(`${e.nummer}: Bezahlter Betrag in €`, zahlText(e.bezahltCent ?? e.betragCent)) : '';
      if (b !== null) await setzen({ bezahlt: d, bezahltCent: centAus(b) });
    }),
    e.storniertDurch ? null : knopf('Stornieren', async () => {
      if (!confirm(`Stornorechnung zu ${e.nummer} als Entwurf anlegen?`)) return;
      await api('/api/storno', { nummer: e.nummer, heute: tagHeute() });
      titel('Rechnungen');
      await zeigeRechnungen();
    }),
    knopf('Mailtext', async () => mailtext(e, 'rechnung', setzen)),
    e.versendet && !e.bezahlt && !e.storniertDurch && !e.stornoVon ? knopf('Erinnerung', async () => mailtext(e, 'erinnerung', setzen)) : null,
    e.stornoVon || e.storniertDurch ? null : knopf('Korrigieren', async () => korrektur(e)),
    e.korrekturen?.length ? el('div', { className: 'klein', textContent: `korrigiert am ${new Date(e.korrekturen.at(-1).am).toLocaleDateString('de-DE')}: ${e.korrekturen.at(-1).grund}` }) : null);
}

// Rechnung nach dem Ausstellen berichtigen. Die Nummer bleibt; der alte Stand und die alte PDF werden aufbewahrt.
function korrektur(e) {
  const mit = (name, f) => el('label', {}, name, f);
  const auftraggeber = feld('Auftraggeber', e.auftraggeber), datum = feld('TT.MM.JJJJ', e.datum), betrag = feld('Betrag €', zahlText(e.betragCent));
  const notiz = el('textarea', { rows: 2, value: e.notiz || '' }), grund = feld('z. B. Betrag laut Stundennachweis');
  const datei = el('input', { type: 'file', accept: 'application/pdf' }), fehler = el('p', { className: 'warn' });
  const speichern = el('button', { className: 'haupt', textContent: 'Korrektur speichern' });
  speichern.onclick = async () => {
    speichern.disabled = true; fehler.textContent = '';
    try {
      await api('/api/korrektur', { nummer: e.nummer, auftraggeber: auftraggeber.value, datum: datum.value, betragCent: centAus(betrag.value), notiz: notiz.value, grund: grund.value,
        ...(datei.files[0] ? { pdf: await dateiLesen(datei.files[0]) } : {}) });
      box.remove();
      await zeigeNummern();
    } catch (x) { fehler.textContent = x.message; speichern.disabled = false; }
  };
  const box = el('dialog', { className: 'box', style: 'width:min(560px,90vw)' }, el('b', { textContent: `Rechnung ${e.nummer} korrigieren` }),
    el('p', { className: 'klein', textContent: 'Die Nummer bleibt gleich. Der bisherige Stand wird aufbewahrt, eine ersetzte PDF bleibt mit „ALT“ vor dem Namen im Ordner.' }),
    el('form', { onsubmit: x => x.preventDefault() }, mit('Auftraggeber', auftraggeber), mit('Rechnungsdatum', datum), mit('Betrag €', betrag), mit('Notiz', notiz),
      mit('Neue PDF (optional)', datei), mit('Grund der Korrektur', grund)),
    fehler, speichern, ' ', el('button', { textContent: 'Abbrechen', onclick: () => box.remove() }));
  document.body.append(box);
  box.showModal();
}

// Nur ein Entwurf zum Kopieren. Das Programm versendet nichts: Es öffnet höchstens eine Mail, die noch dasteht.
async function mailtext(e, art = 'rechnung', setzen = null) {
  const gruss = `Mit freundlichen Grüßen\n${Web.absenderName()}`;
  let k = null, r = null;
  try {
    const d = await api('/api/rechnungen');
    k = d.kunden.find(x => x.name === e.auftraggeber) || null;
    r = (d.rechnungen || []).find(x => x.nummer === e.nummer) || null;
  } catch { /* ohne diese Angaben: allgemeine Anrede und Mail ohne Anlass */ }
  const anrede = k?.ansprechperson ? `Guten Tag ${k.ansprechperson},` : 'Sehr geehrte Damen und Herren,';
  const storno = !!e.stornoVon;
  // Betrag und Zahlungsfrist stehen in der Rechnung und werden hier nicht wiederholt.
  // Anlass: das eigene Feld der Rechnung, sonst die erste Leistungszeile.
  // Ohne eigenes Feld: die erste Leistungszeile, aber ohne die Klammer mit dem Namen – in einer Betreffzeile
  // hat ein Teilnehmername nichts zu suchen.
  const ausZeile = (r?.positionen?.[0]?.leistung || '').replace(/\s*\(.*$/, '').replace(/\s+TN$/, '').trim();
  const anlass = (r?.anlass || '').trim() || ausZeile;
  // Der Zeitraum entfällt, wenn der Anlass das Datum schon nennt.
  const zeitraum = r?.von && !anlass.includes(r.von)
    ? (r.bis && r.bis !== r.von ? `Leistungen vom ${r.von} bis ${r.bis}` : `Leistung am ${r.von}`) : '';
  const bezug = [anlass, zeitraum].filter(Boolean).join(', ');
  const nr = `Nr. ${e.nummer}`;
  const betreff = art === 'erinnerung' ? `Kurze Nachfrage zu Rechnung ${nr}`
    : `${storno ? 'Stornorechnung' : 'Rechnung'} ${nr}${anlass ? ' – ' + anlass : ''}`;
  const text = art === 'erinnerung'
    ? `${anrede}\n\nich hoffe, bei Ihnen läuft alles gut.\n\nMeine Rechnung ${nr}${bezug ? ` (${bezug})` : ''} ist nach meinen Unterlagen noch offen – vermutlich ist sie im Tagesgeschäft einfach untergegangen.\n\nSollte die Zahlung bereits veranlasst sein, betrachten Sie diese Nachricht bitte als gegenstandslos. Falls etwas fehlt oder unklar ist, sagen Sie mir gern kurz Bescheid – ich kümmere mich umgehend darum.\n\nVielen Dank für die gute Zusammenarbeit.\n\n${gruss}`
    : storno
      ? `${anrede}\n\nanbei erhalten Sie die Stornorechnung ${nr} zur Rechnung Nr. ${e.stornoVon}.\n\nBitte entschuldigen Sie die Unannehmlichkeit. Bei Fragen erreichen Sie mich jederzeit.\n\n${gruss}`
      : `${anrede}\n\nherzlichen Dank für die gute Zusammenarbeit.\n\nAnbei meine Rechnung ${nr}${bezug ? ` – ${bezug}` : ''}. Die Zahlungsangaben stehen in der Rechnung selbst.\n\nBei Fragen erreichen Sie mich jederzeit, gern auch telefonisch.\n\n${gruss}`;
  const feldText = el('textarea', { rows: 12, value: text, ariaLabel: 'Mailtext' });
  const adresse = () => `mailto:${encodeURIComponent(k?.email || '')}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(feldText.value)}`;
  const kopieren = el('button', { type: 'button', textContent: 'Text kopieren' });
  kopieren.onclick = async () => { try { await navigator.clipboard.writeText(feldText.value); kopieren.textContent = 'Kopiert'; } catch { feldText.select(); } };
  const oeffnen = el('a', { textContent: 'In Mail-Programm öffnen', href: adresse() });
  feldText.oninput = () => { oeffnen.href = adresse(); };
  // Nach dem Öffnen gleich das Versanddatum eintragen – das wird sonst gern vergessen.
  const merken = art === 'rechnung' && setzen && !e.versendet
    ? el('input', { type: 'checkbox', checked: true, ariaLabel: 'Als heute versendet eintragen' }) : null;
  const fertig = async () => { box.remove(); if (merken?.checked) await setzen({ versendet: tagHeute() }); };
  oeffnen.onclick = () => { if (merken?.checked) setTimeout(fertig, 400); };
  const mitAnhang = typeof Web === 'undefined' && art === 'rechnung'
    ? el('button', { type: 'button', className: 'haupt', textContent: 'In Thunderbird öffnen, mit PDF im Anhang' }) : null;
  if (mitAnhang) mitAnhang.onclick = () => tun(mitAnhang, async () => {
    await api('/api/mail', { nummer: e.nummer, an: k?.email || '', betreff, text: feldText.value });
    await fertig();
  });
  const box = el('dialog', { className: 'box', style: 'width:min(640px,92vw)' },
    el('b', { textContent: 'Betreff: ' + betreff }), feldText,
    el('p', { className: 'klein', textContent: k?.email ? `Empfänger: ${k.email}` : 'Für diesen Auftraggeber ist keine E-Mail-Adresse hinterlegt.' }),
    merken ? el('p', {}, el('label', {}, merken, ' Rechnung als heute versendet eintragen')) : null,
    mitAnhang ? el('p', {}, mitAnhang) : null,
    el('p', {}, oeffnen, mitAnhang ? ' (ohne Anhang)' : art === 'erinnerung' ? '' : ' (PDF selbst anhängen) '),
    el('p', {}, kopieren, ' ', el('button', { type: 'button', textContent: 'Schließen', onclick: () => box.remove() })));
  document.body.append(box);
  box.showModal();
}

function erstimport(s) {
  const knopf = el('button', { textContent: 'PDFs einlesen' });
  knopf.onclick = () => tun(knopf, async () => liste(await api('/api/scan')));
  inhalt.replaceChildren(
    el('p', { textContent: 'Erstimport: Das Programm liest alle Rechnungs-PDFs. Die Dateien werden nur gelesen.' }),
    el('p', { className: 'klein', textContent: 'Ordner: ' + s.rechnungsordner }), knopf);
}

function liste(funde) {
  if (!funde.length) { meldung.textContent = 'Keine PDFs gefunden.'; return; }
  const gruppen = new Map();
  for (const f of funde) if (f.nummer) gruppen.set(f.nummer, [...(gruppen.get(f.nummer) || []), f]);
  const nummern = [...gruppen.keys()].sort((a, b) => a - b);
  const fehlend = [];
  for (let n = 25001; n < nummern.at(-1); n++) if (!gruppen.has(n)) fehlend.push(n);

  const zeilen = nummern.map(n => {
    const alle = gruppen.get(n);
    const einig = new Set(alle.map(f => `${f.auftraggeber}|${f.betragCent}`)).size === 1;
    const haken = el('input', { type: 'checkbox', checked: true, ariaLabel: `${n} übernehmen` });
    const wahl = el('select', { ariaLabel: `Gültige Fassung ${n}` },
      einig ? null : el('option', { value: '', textContent: '— bitte gültige Fassung wählen —' }),
      ...alle.map((f, i) => el('option', { value: i, textContent: `${f.auftraggeber || '?'} · ${euro(f.betragCent)} · ${f.datei.split('/').at(-1)}` })));
    if (einig) wahl.value = 0;
    const ag = feld('Auftraggeber'), datum = feld('Datum'), betrag = feld('Betrag €'), notiz = feld('Notiz');
    const fuellen = () => {
      const f = alle[wahl.value] || {};
      ag.value = wahl.value === '' ? '' : f.auftraggeber;
      datum.value = wahl.value === '' ? '' : f.datum;
      betrag.value = wahl.value === '' ? '' : zahlText(f.betragCent);
    };
    wahl.onchange = fuellen; fuellen();
    return {
      tr: el('tr', {}, el('td', {}, haken), el('td', {}, n, alle.length > 1 ? el('div', { className: 'warn', textContent: 'doppelt' }) : null),
        el('td', {}, ag), el('td', {}, datum), el('td', {}, betrag),
        el('td', {}, alle.length > 1 ? wahl : null, ...alle.map(f => el('div', { className: 'klein' }, pdfLink(f.datei))), notiz)),
      lesen: () => {
        if (!haken.checked) return null;
        if (wahl.value === '') throw new Error(`Nummer ${n}: bitte die gültige Fassung wählen.`);
        return { nummer: n, auftraggeber: ag.value, datum: datum.value, betragCent: centAus(betrag.value), notiz: notiz.value, dateien: alle.map(f => f.datei) };
      },
    };
  });

  const ohne = funde.filter(f => !f.nummer);
  const uebernehmen = el('button', { textContent: 'Geprüfte Liste übernehmen' });
  uebernehmen.onclick = () => tun(uebernehmen, async () => {
    const eintraege = zeilen.map(z => z.lesen()).filter(Boolean);
    if (!confirm(`${eintraege.length} Nummern übernehmen? Der Erstimport ist nur einmal möglich.`)) return;
    start(await api('/api/import', { eintraege }));
  });
  inhalt.replaceChildren(
    el('p', { textContent: `${funde.length} PDFs gelesen, ${nummern.length} Nummern gefunden. Bitte jede Zeile prüfen.` }),
    fehlend.length ? el('p', { className: 'warn', textContent: `Lücken (ohne PDF): ${fehlend.join(', ')} – nach dem Import nachtragen oder begründen.` }) : null,
    el('table', {}, el('tr', {}, ...['', 'Nr.', 'Auftraggeber', 'Datum', 'Betrag €', 'Datei / Notiz'].map(t => el('th', { textContent: t }))), ...zeilen.map(z => z.tr)),
    ohne.length ? el('div', { className: 'box' }, el('p', { textContent: 'PDFs ohne Rechnungsnummer (z. B. Verträge) – werden nicht übernommen:' }),
      ...ohne.map(f => el('div', { className: 'klein' }, pdfLink(f.datei), f.lesbar ? '' : ' (nicht lesbar)'))) : null,
    uebernehmen);
}

const zeigeNummern = () => api('/api/stand').then(start).catch(e => { meldung.textContent = e.message; inhalt.textContent = ''; });
