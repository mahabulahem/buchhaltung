// Erzeugt von web-bauen.js – nicht von Hand ändern.
// Rechenlogik des Programms für den Browser. Dateizugriffe gehen an window.Ablage (siehe app.js).
window.Logik = (() => {
  const module = {
  "./stammdaten": function (module, exports, require, __dirname, process, Buffer) {
module.exports = { projekte: [{ id: 'frei', name: 'Freie Aufträge', art: 'freiberuflich' }], absender: { name: '', strasse: '', ort: '', steuernummer: '', mobil: '', bank: '', iban: '', bic: '' }, kunden: [] };
  },
  "./register": function (module, exports, require, __dirname, process, Buffer) {
// Nummernregister und PDF-Auswertung. Regel Nr. 1: Keine Rechnungsnummer wird zweimal vergeben.
const fs = require('fs');
const path = require('path');

const DATEI = 'nummern.json';

// ---------- PDF-Text auswerten ----------

const AUFTRAGGEBER = [];

const cent = s => Math.round(parseFloat(s.replace(/\./g, '').replace(',', '.')) * 100);

function auswerten(text) {
  const nr = text.match(/(?:Rechnung\s*Nr\.?|Rechnungsnummer)[^\d]{0,80}?\b0?(2\d{4})\b/i);
  const datum =
    text.match(/(?:Rechnungsdatum|(?<![a-zäöü])Datum:)\s*(\d{2}\.\d{2}\.\d{4})/i) ||
    text.match(/Kiel,\s*(\d{2}\.\d{2}\.\d{4})/);
  const betraege = [...text.matchAll(/(\d{1,3}(?:\.\d{3})*,\d{2})\s*€/g)].map(m => cent(m[1]));
  const summe = text.match(/Rechnungsbetrag\s*(\d{1,3}(?:\.\d{3})*,\d{2})\s*€/i);
  const ag = AUFTRAGGEBER.find(([re]) => re.test(text));
  return {
    nummer: nr ? Number(nr[1]) : null,
    datum: datum ? datum[1] : '',
    betragCent: summe ? cent(summe[1]) : betraege.length ? Math.max(...betraege) : null,
    auftraggeber: ag ? ag[1] : '',
  };
}

// ---------- Register ----------

// Echtes Kalenderdatum TT.MM.JJJJ (31.02. gibt es nicht).
function istDatum(s) {
  const m = /^(\d{2})\.(\d{2})\.(20\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(m[3], m[2] - 1, m[1]));
  return d.getUTCDate() === Number(m[1]) && d.getUTCMonth() === m[2] - 1;
}

function fehler(text) {
  const e = new Error(text);
  e.fuerNutzer = true;
  return e;
}

// Sicherungskopien von OneDrive ("nummern-MacBook.json", "nummern 2.json") bedeuten: zwei Stände.
function konflikte(ordner) {
  if (!fs.existsSync(ordner)) return [];
  return fs.readdirSync(ordner).filter(f => /^(nummern|rechnungen|stammdaten|ausgaben|fahrten|angebote|vorlagen).+\.json$/i.test(f));
}

function laden(ordner) {
  const k = konflikte(ordner);
  if (k.length) throw fehler(`Konfliktkopie im Datenordner gefunden: ${k.join(', ')}. Bitte erst klären, welcher Stand gilt.`);
  const datei = path.join(ordner, DATEI);
  if (!fs.existsSync(datei)) {
    const backups = path.join(ordner, 'Backups');
    if (fs.existsSync(backups) && fs.readdirSync(backups).some(f => f.startsWith('nummern-')))
      throw fehler('nummern.json fehlt, aber es gibt Sicherungen. Ist OneDrive vollständig synchronisiert?');
    return null;
  }
  try {
    const r = JSON.parse(fs.readFileSync(datei, 'utf8'));
    if (!r.nummern || !Object.keys(r.nummern).length) throw new Error();
    return r;
  } catch {
    throw fehler('nummern.json ist beschädigt. Es wird nichts überschrieben. Bitte eine Sicherung aus "Backups" zurückholen.');
  }
}

// Sicherung der alten Fassung, dann atomar ersetzen. Gilt für alle JSON-Dateien im Datenordner.
function speichern(ordner, inhalt, name = DATEI) {
  const datei = path.join(ordner, name);
  fs.mkdirSync(path.join(ordner, 'Backups'), { recursive: true });
  if (fs.existsSync(datei)) {
    const stempel = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(datei, path.join(ordner, 'Backups', `${name.replace('.json', '')}-${stempel}-${process.hrtime.bigint()}.json`), fs.constants.COPYFILE_EXCL);
  }
  fs.writeFileSync(datei + '.tmp', JSON.stringify(inhalt, null, 2));
  fs.renameSync(datei + '.tmp', datei);
}

const vorhandene = r => Object.keys(r.nummern).map(Number).sort((a, b) => a - b);

// Lücken zählen ab 25001. Wechselt die Jahreskennung (25xxx → 27xxx), zählen nur die letzten drei Ziffern weiter.
function luecken(r) {
  const fehlt = [];
  let vor = 25000;
  for (const x of vorhandene(r)) {
    if (Math.floor(x / 1000) === Math.floor(vor / 1000)) for (let i = vor + 1; i < x; i++) fehlt.push(i);
    else for (let s = vor % 1000 + 1; s < x % 1000; s++) fehlt.push(Math.floor(x / 1000) * 1000 + s);
    vor = x;
  }
  return fehlt;
}

// Ab 2027 stehen die ersten zwei Ziffern für das Jahr der Rechnung (27023, 28041 …).
// Die letzten drei Ziffern laufen über den Jahreswechsel einfach weiter. Bis Ende 2026 bleibt es bei 25xxx.
const jahrVon = d => { const m = String(d || '').match(/(\d{4})\s*$|^(\d{4})-/); return m ? Number(m[1] || m[2]) : new Date().getFullYear(); };
function naechste(r, datum) {
  const letzte = vorhandene(r).at(-1), jahr = jahrVon(datum);
  if (jahr < 2027) return letzte + 1;
  return Math.max(letzte + 1, (jahr % 100) * 1000 + letzte % 1000 + 1);
}

function eintrag(e) {
  const nummer = Number(e.nummer);
  if (!Number.isInteger(nummer) || nummer < 25001 || nummer > 99999) throw fehler(`Ungültige Rechnungsnummer: ${e.nummer}`);
  return {
    nummer,
    auftraggeber: String(e.auftraggeber || '').trim(),
    datum: String(e.datum || '').trim(),
    betragCent: Number.isInteger(e.betragCent) ? e.betragCent : null,
    notiz: String(e.notiz || '').trim(),
    dateien: Array.isArray(e.dateien) ? e.dateien.map(String) : [],
    status: e.status === 'begründet' ? 'begründet' : 'vergeben',
    erfasst: new Date().toISOString(),
  };
}

// Erstimport: nur einmal möglich, jede Nummer höchstens einmal.
function importieren(ordner, eintraege) {
  if (laden(ordner)) throw fehler('Der Erstimport wurde bereits durchgeführt.');
  if (!eintraege?.length) throw fehler('Keine Einträge ausgewählt.');
  const r = { version: 1, nummern: {} };
  for (const e of eintraege) {
    const neu = eintrag(e);
    if (r.nummern[neu.nummer]) throw fehler(`Nummer ${neu.nummer} ist doppelt ausgewählt.`);
    r.nummern[neu.nummer] = neu;
  }
  speichern(ordner, r);
  return r;
}

function geladen(ordner) {
  const r = laden(ordner);
  if (!r) throw fehler('Bitte zuerst den Erstimport durchführen.');
  return r;
}

// Neue Nummer: Die Zahl bestimmt immer das Programm, nie der Aufrufer.
function vergeben(ordner, angaben) {
  const r = geladen(ordner);
  if (!String(angaben.auftraggeber || '').trim()) throw fehler('Bitte den Auftraggeber angeben.');
  const neu = eintrag({ ...angaben, nummer: naechste(r, angaben.datum), status: 'vergeben' });
  r.nummern[neu.nummer] = neu;
  speichern(ordner, r);
  return neu;
}

// Lücke füllen: entweder Rechnung nachtragen oder begründen, warum es keine gibt.
function lueckeKlaeren(ordner, angaben) {
  const r = geladen(ordner);
  const nummer = Number(angaben.nummer);
  if (!luecken(r).includes(nummer)) throw fehler(`${nummer} ist keine offene Lücke.`);
  if (angaben.status === 'begründet' && !String(angaben.notiz || '').trim()) throw fehler('Bitte eine Begründung angeben.');
  r.nummern[nummer] = eintrag(angaben);
  speichern(ordner, r);
}


// Versand und Zahlung. Nummer, Auftraggeber und Betrag bleiben unverändert.
function statusSetzen(ordner, angaben) {
  const r = geladen(ordner);
  const e = r.nummern[Number(angaben.nummer)];
  if (!e || e.status === 'begründet') throw fehler('Zu dieser Nummer gibt es keine Rechnung.');
  for (const f of ['versendet', 'bezahlt']) {
    if (angaben[f] === undefined) continue;
    const wert = String(angaben[f]).trim();
    if (wert && !istDatum(wert)) throw fehler('Datum bitte als TT.MM.JJJJ angeben (leer = zurücksetzen).');
    e[f] = wert;
  }
  if (angaben.bezahlt !== undefined) {
    e.bezahltCent = e.bezahlt ? angaben.bezahltCent : null;
    if (e.bezahlt && !Number.isInteger(e.bezahltCent)) throw fehler('Bitte den bezahlten Betrag angeben.');
  }
  speichern(ordner, r);
}

// Korrektur nach dem Ausstellen. Die Nummer bleibt immer dieselbe; der Stand davor wird im Eintrag aufbewahrt (korrekturen),
// und eine ersetzte PDF bleibt im selben Ordner liegen, mit "ALT " vor dem Namen.
function korrigieren(ordner, pdfOrdner, angaben) {
  const r = geladen(ordner);
  const e = r.nummern[Number(angaben.nummer)];
  if (!e || e.status === 'begründet') throw fehler('Zu dieser Nummer gibt es keine Rechnung.');
  const grund = String(angaben.grund || '').trim(), auftraggeber = String(angaben.auftraggeber || '').trim(), datum = String(angaben.datum || '').trim();
  if (!grund) throw fehler('Bitte kurz angeben, warum korrigiert wird.');
  if (!auftraggeber) throw fehler('Bitte den Auftraggeber angeben.');
  if (!istDatum(datum)) throw fehler('Datum bitte als TT.MM.JJJJ angeben.');
  if (!Number.isInteger(angaben.betragCent) || angaben.betragCent < 0) throw fehler('Bitte den Betrag angeben.');
  const vorher = { auftraggeber: e.auftraggeber, datum: e.datum, betragCent: e.betragCent, notiz: e.notiz, dateien: [...e.dateien] };
  let dateien = e.dateien;
  if (angaben.pdf) {
    const inhalt = Buffer.from(String(angaben.pdf.base64 || ''), 'base64');
    // Buchstabenweise lesen: Am Mac ist das ein Buffer, in der Web-Version ein Uint8Array.
    if (Array.from(inhalt.subarray(0, 5), c => String.fromCharCode(c)).join('') !== '%PDF-') throw fehler('Die neue Datei ist keine PDF.');
    if (!fs.existsSync(pdfOrdner)) throw fehler(`Rechnungsordner nicht gefunden: ${pdfOrdner}`);
    const bisher = e.dateien.find(d => fs.existsSync(path.join(pdfOrdner, d)));
    const ziel = path.join(pdfOrdner, bisher || `Rechnung Nr. ${e.nummer} (korrigiert).pdf`);
    if (bisher) {
      let alt = path.join(path.dirname(ziel), 'ALT ' + path.basename(ziel));
      for (let i = 2; fs.existsSync(alt); i++) alt = path.join(path.dirname(ziel), `ALT ${i} ${path.basename(ziel)}`);
      fs.renameSync(ziel, alt);
      vorher.dateien = [path.relative(pdfOrdner, alt)];
    }
    fs.writeFileSync(ziel, inhalt, { flag: 'wx' });   // überschreibt nie
    dateien = [path.relative(pdfOrdner, ziel)];
  }
  Object.assign(e, { auftraggeber, datum, betragCent: angaben.betragCent, notiz: String(angaben.notiz || '').trim(), dateien });
  (e.korrekturen ||= []).push({ am: new Date().toISOString(), grund, vorher });
  speichern(ordner, r);
  return e;
}

function stornoVermerken(ordner, original, storno) {
  const r = geladen(ordner);
  r.nummern[original].storniertDurch = storno;
  r.nummern[storno].stornoVon = original;
  speichern(ordner, r);
}

// Eine bestehende, vergebene Nummer mit neuen Eckdaten überschreiben (gleiche Nummer, Status bleibt).
// Für das erneute Abschließen einer wieder geöffneten Rechnung.
function nummerAktualisieren(ordner, angaben) {
  const r = geladen(ordner);
  const e = r.nummern[Number(angaben.nummer)];
  if (!e || e.status === 'begründet') throw fehler('Zu dieser Nummer gibt es keine Rechnung.');
  e.auftraggeber = String(angaben.auftraggeber || '').trim();
  e.datum = String(angaben.datum || '').trim();
  e.betragCent = Number.isInteger(angaben.betragCent) ? angaben.betragCent : null;
  speichern(ordner, r);
  return e;
}

// Nummer einer gelöschten Rechnung einfach entfernen (wie in Excel: der Eintrag ist weg).
// Ist es die höchste Nummer, wird sie wieder vergeben; sonst bleibt an der Stelle eine Lücke.
function nummerEntfernen(ordner, nummer) {
  const r = geladen(ordner);
  const n = Number(nummer);
  if (!r.nummern[n]) throw fehler('Diese Nummer gibt es nicht.');
  delete r.nummern[n];
  speichern(ordner, r);
}

module.exports = { istDatum, korrigieren, statusSetzen, stornoVermerken, nummerAktualisieren, nummerEntfernen, fehler, speichern, auswerten, laden, importieren, vergeben, lueckeKlaeren, luecken, naechste, konflikte };

  },
  "./rechnungen": function (module, exports, require, __dirname, process, Buffer) {
// Auftraggeber, Entwürfe und fertige Rechnungen.
const fs = require('fs');
const path = require('path');
const R = require('./register');
const START = require('./stammdaten');

const EINHEITEN = ['UE', 'Std.', 'Pausch.', 'Km'];

function lesen(ordner, name, leer) {
  if (R.konflikte(ordner).length) throw R.fehler(`Konfliktkopie im Datenordner: ${R.konflikte(ordner).join(', ')}`);
  const datei = path.join(ordner, name);
  if (!fs.existsSync(datei)) return leer;
  try { return JSON.parse(fs.readFileSync(datei, 'utf8')); }
  catch { throw R.fehler(`${name} ist beschädigt. Bitte eine Sicherung aus "Backups" zurückholen.`); }
}

// Schreibt den OneDrive-Pfad der Doku-Daten einmal in die stammdaten.json: Nur so findet die Web-Version
// die Datei, ohne dass der Pfad im oeffentlichen Code steht.
function dokuNachtragen(ordner, relativ) {
  const roh = lesen(ordner, 'stammdaten.json', null);
  if (!roh || roh.dokuDatei === relativ) return;
  roh.dokuDatei = relativ;
  R.speichern(ordner, roh, 'stammdaten.json');
}

// Ergänzt Projekte auch in einer schon gespeicherten stammdaten.json.
function stammdaten(o) {
  const s = structuredClone(lesen(o, 'stammdaten.json', START));
  s.projekte ||= structuredClone(START.projekte);
  for (const p of s.projekte) if (p.id === 'tajamu' && p.name === 'Tajamu') p.name = 'SGS-H';
  for (const k of s.kunden) k.projekt ||= ['sd', 'ice'].includes(k.id) ? 'softdoor' : 'frei';
  kundennummernErgaenzen(s.kunden);
  if (s.absender && !s.absender.untertitel && START.absender?.untertitel) s.absender.untertitel = START.absender.untertitel;
  return s;
}
// Die Berufsbezeichnung fehlte in älteren stammdaten.json. Einmal nachtragen, damit sie auch die Web-Version kennt.
function untertitelNachtragen(ordner) {
  const roh = lesen(ordner, 'stammdaten.json', null);
  if (!roh?.absender || roh.absender.untertitel || !START.absender?.untertitel) return false;
  roh.absender.untertitel = START.absender.untertitel;
  R.speichern(ordner, roh, 'stammdaten.json');
  return true;
}
// Absender einer Rechnung: der Stand vom Abschließen; fehlt dort die Berufsbezeichnung, gilt die heutige.
const absenderVon = (r, s) => ({ ...(r.absenderStand || s.absender), untertitel: r.absenderStand?.untertitel || s.absender.untertitel });

// Jeder Auftraggeber hat eine Kundennummer: Fehlt sie, bekommt er die nächste freie ab 1001.
function kundennummernErgaenzen(kunden) {
  let hoechste = Math.max(1000, ...kunden.map(k => Number(k.kundennummer) || 0));
  for (const k of kunden) if (!String(k.kundennummer ?? '').trim()) k.kundennummer = String(++hoechste);
}
const alle = o => lesen(o, 'rechnungen.json', { rechnungen: [] });
const text = v => String(v ?? '').trim();

const zeileCent = p => Math.round(p.satzCent * p.anzahl);
const summeCent = r => r.positionen.reduce((s, p) => s + zeileCent(p), 0);

function kundeSpeichern(ordner, k) {
  const s = stammdaten(ordner);
  if (!text(k.name) || !text(k.anschrift)) throw R.fehler('Name und Anschrift sind Pflicht.');
  const i = s.kunden.findIndex(x => x.id === k.id);
  const felder = ['name', 'kurz', 'anschrift', 'ansprechperson', 'email', 'kundennummer', 'ordner', 'layout', 'farbe', 'absenderEmail', 'projekt'];
  const neu = { ...(s.kunden[i] || { id: 'k' + Date.now() }) };
  for (const f of felder) neu[f] = text(k[f]);
  neu.satzCent = Number.isInteger(k.satzCent) ? k.satzCent : 0;
  neu.kmCent = Number.isInteger(k.kmCent) ? k.kmCent : 0;
  neu.einheit = EINHEITEN.includes(k.einheit) ? k.einheit : 'UE';
  if (neu.ordner.includes('..') || path.isAbsolute(neu.ordner)) throw R.fehler('Ablageordner bitte als Unterordner angeben.');
  if (neu.kundennummer && s.kunden.some((x, j) => j !== i && x.kundennummer === neu.kundennummer)) throw R.fehler(`Die Kundennummer ${neu.kundennummer} hat schon ein anderer Auftraggeber.`);
  if (i < 0) s.kunden.push(neu); else s.kunden[i] = neu;
  kundennummernErgaenzen(s.kunden);
  R.speichern(ordner, s, 'stammdaten.json');
}

function projektNeu(ordner, a) {
  const s = stammdaten(ordner);
  const name = text(a.name);
  if (!name || s.projekte.some(p => p.name === name)) throw R.fehler('Name fehlt oder das Projekt gibt es schon.');
  if (!['freiberuflich', 'angestellt', 'ehrenamt'].includes(a.art)) throw R.fehler('Bitte die Art des Projekts wählen.');
  s.projekte.push({ id: 'p' + Date.now(), name, art: a.art });
  R.speichern(ordner, s, 'stammdaten.json');
}

// Vorlagen: wiederverwendbare Rechnungen ohne Datum und ohne Nummer.
const startVorlagen = () => [];
const vorlagen = o => lesen(o, 'vorlagen.json', null)?.vorlagen ?? startVorlagen();

function vorlageSpeichern(ordner, e) {
  const name = text(e.name);
  if (!name) throw R.fehler('Bitte einen Namen für die Vorlage angeben.');
  const alle_ = vorlagen(ordner).filter(v => v.name !== name);
  alle_.push({ id: 'v' + Date.now(), name, kunde: text(e.kunde), layout: text(e.layout), farbe: text(e.farbe), zusatz: text(e.zusatz), anrede: text(e.anrede), einleitung: text(e.einleitung),
    positionen: positionen(e.positionen).map(({ ausgabeId, ...p }) => ({ ...p, datum: '' })) });
  R.speichern(ordner, { vorlagen: alle_ }, 'vorlagen.json');
  return alle_;
}

function vorlageLoeschen(ordner, id) {
  R.speichern(ordner, { vorlagen: vorlagen(ordner).filter(v => v.id !== id) }, 'vorlagen.json');
}

function finden(db, id) {
  const r = db.rechnungen.find(x => x.id === id);
  if (!r) throw R.fehler('Rechnung nicht gefunden.');
  return r;
}

const positionen = liste => (liste || []).map(p => ({
    datum: text(p.datum), leistung: text(p.leistung), jc: text(p.jc), einheit: EINHEITEN.includes(p.einheit) ? p.einheit : 'UE',
    satzCent: Number.isInteger(p.satzCent) ? p.satzCent : 0, anzahl: Number(p.anzahl) || 0,
    ...(p.ausgabeId ? { ausgabeId: text(p.ausgabeId) } : {}),
}));

function entwurfSpeichern(ordner, e) {
  const db = alle(ordner);
  if (!stammdaten(ordner).kunden.some(k => k.id === e.kunde)) throw R.fehler('Bitte einen Auftraggeber wählen.');
  const r = e.id ? finden(db, e.id) : { id: 'r' + Date.now(), status: 'entwurf', nummer: null };
  if (r.status !== 'entwurf') throw R.fehler('Eine abgeschlossene Rechnung kann nicht mehr geändert werden.');
  for (const f of ['kunde', 'datum', 'von', 'bis', 'anrede', 'einleitung', 'layout', 'farbe', 'zusatz', 'sdMonat', 'anlass']) r[f] = text(e[f]);
  r.unterschrift = e.unterschrift === true;   // mit Unterschrift und Sternnetz; Standard: nur der Name
  r.positionen = positionen(e.positionen);
  if (!e.id) db.rechnungen.push(r);
  R.speichern(ordner, db, 'rechnungen.json');
  return r;
}

function entwurfLoeschen(ordner, id) {
  const db = alle(ordner);
  if (finden(db, id).status !== 'entwurf') throw R.fehler('Nur Entwürfe ohne Nummer können gelöscht werden.');
  db.rechnungen = db.rechnungen.filter(x => x.id !== id);
  R.speichern(ordner, db, 'rechnungen.json');
}

// Stornorechnung: eigene Nummer, gleiche Positionen mit Minusbetrag. Zuerst nur als Entwurf.
function stornoEntwurf(ordner, nummer, heute) {
  const register = R.laden(ordner);
  const e = register?.nummern[nummer];
  if (!e || e.status === 'begründet') throw R.fehler('Zu dieser Nummer gibt es keine Rechnung.');
  if (e.storniertDurch) throw R.fehler(`${nummer} wurde bereits mit ${e.storniertDurch} storniert.`);
  if (e.stornoVon) throw R.fehler('Eine Stornorechnung wird nicht storniert.');
  const db = alle(ordner);
  const offen = db.rechnungen.find(x => x.stornoVon === e.nummer);
  if (offen) return offen;
  const alt = db.rechnungen.find(x => x.nummer === e.nummer);
  const s = stammdaten(ordner);
  const kunde = s.kunden.find(k => k.id === alt?.kunde) || s.kunden.find(k => k.name === e.auftraggeber);
  if (!kunde) throw R.fehler(`Bitte zuerst den Auftraggeber "${e.auftraggeber}" anlegen.`);
  if (!alt && !(e.betragCent > 0)) throw R.fehler('Für diese Nummer ist kein Betrag erfasst.');
  const positionen = alt
    ? alt.positionen.map(p => ({ ...p, satzCent: -p.satzCent }))
    : [{ datum: e.datum, leistung: `Storno der Rechnung Nr. ${e.nummer}`, jc: '', einheit: 'Pausch.', satzCent: -e.betragCent, anzahl: 1 }];
  const r = {
    id: 'r' + Date.now(), status: 'entwurf', nummer: null, stornoVon: e.nummer, kunde: kunde.id, datum: heute,
    von: alt?.von || e.datum, bis: alt?.bis || e.datum, anrede: '',
    einleitung: `Stornorechnung zur Rechnung Nr. ${e.nummer} vom ${e.datum}.`, positionen,
  };
  db.rechnungen.push(r);
  R.speichern(ordner, db, 'rechnungen.json');
  return r;
}

function pruefen(r) {
  if (!R.istDatum(r.datum)) throw R.fehler('Rechnungsdatum bitte als TT.MM.JJJJ angeben.');
  if (!R.istDatum(r.von) || !R.istDatum(r.bis)) throw R.fehler('Leistungsdatum bzw. Zeitraum (von, bis) als TT.MM.JJJJ angeben.');
  const zahl = d => d.split('.').reverse().join('');
  if (zahl(r.von) > zahl(r.bis)) throw R.fehler('Der Leistungszeitraum endet vor seinem Beginn.');
  if (!r.positionen.length) throw R.fehler('Die Rechnung hat keine Position.');
  r.positionen.forEach((p, i) => {
    if (!p.datum || !p.leistung || !(p.anzahl > 0) || !(r.stornoVon ? p.satzCent < 0 : p.satzCent > 0))
      throw R.fehler(`Position ${i + 1}: Datum, Leistung, Satz und Anzahl ausfüllen.`);
  });
}

const sauber = s => s.replace(/[/\\:]/g, '-');

function dateiname(r, k) {
  const [, mm, jjjj] = r.bis.split('.');
  return sauber(`${r.stornoVon ? 'Storno' : 'Re.'} ${r.nummer} – ${k.kurz || k.name} – ${mm}.${jjjj.slice(2)} – ${globalThis.NAMENSZUSATZ}.pdf`);
}

// Nummer vergeben und Inhalt einfrieren. Das PDF folgt in einem zweiten Schritt und kann wiederholt werden.
function abschliessen(ordner, id) {
  const db = alle(ordner);
  const r = finden(db, id);
  if (r.status !== 'entwurf') throw R.fehler('Diese Rechnung ist bereits abgeschlossen.');
  pruefen(r);
  const s = stammdaten(ordner);
  const kunde = s.kunden.find(k => k.id === r.kunde);
  if (r.stornoVon && R.laden(ordner)?.nummern[r.stornoVon]?.storniertDurch) throw R.fehler(`${r.stornoVon} ist bereits storniert.`);
  let nummer;
  if (r.behaeltNummer) { // wieder geöffnete Rechnung: dieselbe Nummer behalten, keine neue vergeben
    nummer = r.behaeltNummer;
    R.nummerAktualisieren(ordner, { nummer, auftraggeber: kunde.name, datum: r.datum, betragCent: summeCent(r) });
  } else {
    nummer = R.vergeben(ordner, { auftraggeber: kunde.name, datum: r.datum, betragCent: summeCent(r) }).nummer;
  }
  Object.assign(r, { status: 'abgeschlossen', nummer, summeCent: summeCent(r), kundeStand: kunde, absenderStand: s.absender });
  delete r.behaeltNummer;
  R.speichern(ordner, db, 'rechnungen.json');
  if (r.stornoVon) R.stornoVermerken(ordner, r.stornoVon, r.nummer);
  return r;
}

// Die abgelegte PDF gilt nicht mehr, liegt aber noch im Ordner: merken, damit sie beim Löschen der Rechnung mitgeht.
function pdfAbloesen(r) {
  if (r.pdf) r.pdfAlt = [...new Set([...(r.pdfAlt || []), r.pdf])];
  r.pdf = '';
}

// Eine abgeschlossene Rechnung wieder zum Entwurf machen (ändern). Die Nummer bleibt reserviert und wird
// beim erneuten Abschließen wiederverwendet – kein Nummernsprung, keine Lücke.
function zurueckEntwurf(ordner, id) {
  const db = alle(ordner);
  const r = finden(db, id);
  if (r.status !== 'abgeschlossen') throw R.fehler('Nur abgeschlossene Rechnungen lassen sich wieder öffnen.');
  if (r.stornoVon) throw R.fehler('Eine Stornorechnung wird nicht wieder geöffnet.');
  if (R.laden(ordner)?.nummern[r.nummer]?.storniertDurch) throw R.fehler('Diese Rechnung wurde storniert; bitte die Stornorechnung nutzen.');
  r.behaeltNummer = r.nummer;
  r.status = 'entwurf';
  r.nummer = null;
  pdfAbloesen(r); // nach dem Ändern gilt die alte PDF nicht mehr
  R.speichern(ordner, db, 'rechnungen.json');
  return r;
}

// Unterschrift nachträglich hinzufügen oder entfernen. Nummer, Inhalt und Betrag bleiben, wie sie sind.
// Eine schon abgelegte PDF bleibt liegen; beim nächsten Speichern entsteht eine neue daneben.
function unterschriftSetzen(ordner, id, mit) {
  const db = alle(ordner);
  const r = finden(db, id);
  if ((r.unterschrift === true) === (mit === true)) return r;
  r.unterschrift = mit === true;
  if (r.status !== 'entwurf') pdfAbloesen(r);
  R.speichern(ordner, db, 'rechnungen.json');
  return r;
}

// Eine abgeschlossene Rechnung einfach löschen (wie in Excel). Die höchste Nummer wird wieder frei.
// Ihre PDFs (siehe pdfsVon) räumt der Aufrufer weg: am Mac in den Papierkorb, im Web in den Papierkorb von OneDrive.
function abgeschlosseneLoeschen(ordner, id) {
  const db = alle(ordner);
  const r = finden(db, id);
  if (r.status !== 'abgeschlossen') throw R.fehler('Nur abgeschlossene Rechnungen.');
  if (r.stornoVon) throw R.fehler('Eine Stornorechnung wird nicht gelöscht.');
  R.nummerEntfernen(ordner, r.nummer);
  db.rechnungen = db.rechnungen.filter(x => x.id !== id);
  R.speichern(ordner, db, 'rechnungen.json');
}

// Alle PDFs, die zu einer Rechnung im Rechnungsordner liegen: die aktuelle, frühere Fassungen und
// Kopien mit genau demselben Namen ("… (2).pdf"). Dateien anderer Rechnungen sind nie dabei.
// "namen": die Dateinamen im Ordner des Auftraggebers.
const pdfOrdnerVon = r => r.kundeStand?.ordner || '';
function pdfsVon(ordner, id, namen) {
  const db = alle(ordner), r = finden(db, id), gleich = s => s.normalize('NFC');
  const fremd = new Set(db.rechnungen.filter(x => x.id !== id).flatMap(x => [x.pdf, ...(x.pdfAlt || [])]).filter(Boolean).map(gleich));
  const dateien = [r.pdf, ...(r.pdfAlt || [])].filter(Boolean);
  if (r.nummer && r.kundeStand) {
    const stamm = gleich(dateiname(r, r.kundeStand).slice(0, -4));
    for (const n of namen) if (gleich(n).startsWith(stamm) && /^( \(\d+\))?\.pdf$/.test(gleich(n).slice(stamm.length))) dateien.push(path.join(pdfOrdnerVon(r), n));
  }
  const gesehen = new Set();
  return dateien.filter(d => !fremd.has(gleich(d)) && !gesehen.has(gleich(d)) && gesehen.add(gleich(d)));
}

// Schreibt das PDF in den Auftraggeber-Ordner. Vorhandene Dateien werden nie überschrieben.
function pdfAblegen(ordner, pdfOrdner, id, erzeugen) {
  const db = alle(ordner);
  const r = finden(db, id);
  if (r.status !== 'abgeschlossen') throw R.fehler('Erst abschließen, dann PDF.');
  if (r.pdf && fs.existsSync(path.join(pdfOrdner, r.pdf))) return r;
  if (!fs.existsSync(pdfOrdner)) throw R.fehler(`Rechnungsordner nicht gefunden: ${pdfOrdner}`);
  const ziel = path.join(pdfOrdner, r.kundeStand.ordner);
  fs.mkdirSync(ziel, { recursive: true });
  const tmp = erzeugen(r);
  const name = dateiname(r, r.kundeStand);
  let datei = path.join(ziel, name);
  for (let i = 2; fs.existsSync(datei); i++) datei = path.join(ziel, name.replace('.pdf', ` (${i}).pdf`));
  fs.copyFileSync(tmp, datei, fs.constants.COPYFILE_EXCL);
  r.pdf = path.relative(pdfOrdner, datei);
  R.speichern(ordner, db, 'rechnungen.json');
  return r;
}

module.exports = { dokuNachtragen, vorlagen, vorlageSpeichern, vorlageLoeschen, positionen, EINHEITEN, stammdaten, alle, finden, kundeSpeichern, entwurfSpeichern, projektNeu, entwurfLoeschen, stornoEntwurf, abschliessen, unterschriftSetzen, zurueckEntwurf, abgeschlosseneLoeschen, pdfsVon, pdfOrdnerVon, pdfAblegen, dateiname, zeileCent, summeCent, untertitelNachtragen, absenderVon };

  },
  "./angebote": function (module, exports, require, __dirname, process, Buffer) {
// Kostenvoranschläge: eigene Nummern (KV-JJJJ-NN), verbrauchen nie eine Rechnungsnummer.
const fs = require('fs');
const path = require('path');
const R = require('./register');
const RE = require('./rechnungen');

const text = v => String(v ?? '').trim();

function laden(ordner) {
  if (R.konflikte(ordner).length) throw R.fehler(`Konfliktkopie im Datenordner: ${R.konflikte(ordner).join(', ')}`);
  const datei = path.join(ordner, 'angebote.json');
  if (!fs.existsSync(datei)) return { zaehler: {}, angebote: [] };
  try { return JSON.parse(fs.readFileSync(datei, 'utf8')); }
  catch { throw R.fehler('angebote.json ist beschädigt. Bitte eine Sicherung aus "Backups" zurückholen.'); }
}
const speichern = (ordner, db) => R.speichern(ordner, db, 'angebote.json');

function finden(db, id) {
  const a = db.angebote.find(x => x.id === id);
  if (!a) throw R.fehler('Kostenvoranschlag nicht gefunden.');
  return a;
}

function angebotSpeichern(ordner, e) {
  const db = laden(ordner);
  if (!RE.stammdaten(ordner).kunden.some(k => k.id === e.kunde)) throw R.fehler('Bitte einen Auftraggeber wählen.');
  if (!R.istDatum(text(e.datum))) throw R.fehler('Datum bitte als TT.MM.JJJJ angeben.');
  if (text(e.gueltig) && !R.istDatum(text(e.gueltig))) throw R.fehler('"Gültig bis" bitte als TT.MM.JJJJ angeben.');
  const a = e.id ? finden(db, e.id) : { id: 'kv' + Date.now() };
  for (const f of ['kunde', 'datum', 'gueltig', 'anrede', 'einleitung']) a[f] = text(e[f]);
  a.positionen = RE.positionen(e.positionen).map(({ ausgabeId, ...p }) => p);
  if (!e.id) {
    // Gelöschte Nummern werden nicht erneut vergeben.
    const jahr = a.datum.slice(6);
    db.zaehler[jahr] = (db.zaehler[jahr] || 0) + 1;
    a.nummer = `KV-${jahr}-${String(db.zaehler[jahr]).padStart(2, '0')}`;
    db.angebote.push(a);
  }
  speichern(ordner, db);
  return a;
}

function angebotLoeschen(ordner, id) {
  const db = laden(ordner);
  finden(db, id);
  db.angebote = db.angebote.filter(x => x.id !== id);
  speichern(ordner, db);
}

// Ablage beim Auftraggeber. Vorhandene Dateien werden nie überschrieben (dann "(2)").
function pdfAblegen(ordner, pdfOrdner, id, erzeugen) {
  const db = laden(ordner);
  const a = finden(db, id);
  if (!a.positionen.length || a.positionen.some(p => !p.leistung || !(p.anzahl > 0) || !(p.satzCent > 0)))
    throw R.fehler('Bitte bei jeder Position Leistung, Satz und Anzahl ausfüllen.');
  if (!fs.existsSync(pdfOrdner)) throw R.fehler(`Rechnungsordner nicht gefunden: ${pdfOrdner}`);
  const s = RE.stammdaten(ordner);
  const k = s.kunden.find(x => x.id === a.kunde);
  const tmp = erzeugen({ ...a, angebot: true }, k, s.absender);
  const ziel = path.join(pdfOrdner, k.ordner);
  fs.mkdirSync(ziel, { recursive: true });
  const name = `${a.nummer} – ${k.kurz || k.name} – ${globalThis.NAMENSZUSATZ}.pdf`.replace(/[/\\:]/g, '-');
  let datei = path.join(ziel, name);
  for (let i = 2; fs.existsSync(datei); i++) datei = path.join(ziel, name.replace('.pdf', ` (${i}).pdf`));
  fs.copyFileSync(tmp, datei, fs.constants.COPYFILE_EXCL);
  a.pdf = path.relative(pdfOrdner, datei);
  speichern(ordner, db);
  return a;
}

module.exports = { laden, finden, angebotSpeichern, angebotLoeschen, pdfAblegen };

  },
  "./ausgaben": function (module, exports, require, __dirname, process, Buffer) {
// Berufliche Ausgaben, Belege und Fahrtenbuch.
const fs = require('fs');
const path = require('path');
const R = require('./register');
const RE = require('./rechnungen');

const KATEGORIEN = ['Fahrtkosten (Bahn, ÖPNV)', 'Kfz und Kilometer', 'Telefon und Internet', 'Büromaterial', 'Software und Abos',
  'Fachliteratur', 'Fortbildung', 'Arbeitsmittel', 'Porto', 'Bewirtung', 'Fremdleistungen', 'Sonstiges', 'Tanken (privates Auto)'];
const BELEG = /\.(pdf|jpe?g|png|heic|xml)$/i; // xml = E-Rechnung eines Lieferanten

function laden(ordner) {
  if (R.konflikte(ordner).length) throw R.fehler(`Konfliktkopie im Datenordner: ${R.konflikte(ordner).join(', ')}`);
  const datei = path.join(ordner, 'ausgaben.json');
  if (!fs.existsSync(datei)) return { kategorien: [...KATEGORIEN], ausgaben: [] };
  try {
    const db = JSON.parse(fs.readFileSync(datei, 'utf8'));
    db.kategorien = [...new Set([...db.kategorien, ...KATEGORIEN])];
    return db;
  }
  catch { throw R.fehler('ausgaben.json ist beschädigt. Bitte eine Sicherung aus "Backups" zurückholen.'); }
}
const speichern = (ordner, db) => R.speichern(ordner, db, 'ausgaben.json');

const text = v => String(v ?? '').trim();
const sauber = s => text(s).replace(/[/\\:*?"<>|]/g, '-').replace(/^\.+/, '');
const inbox = belege => path.join(belege, '_Eingang');

function eingang(belege) {
  if (!fs.existsSync(inbox(belege))) return [];
  return fs.readdirSync(inbox(belege)).filter(f => BELEG.test(f)).sort();
}

// "2026-12-18_DB_12,50.jpg" → Datum, Händler, Betrag zum Vorausfüllen
function ausName(name) {
  const m = name.match(/^(\d{4})-(\d{2})-(\d{2})[_ ](.*?)(?:[_ ](\d+(?:[.,]\d{1,2})?)\s*€?)?\.\w+$/);
  if (!m) return { name };
  return { name, datum: `${m[3]}.${m[2]}.${m[1]}`, haendler: m[4], betragCent: m[5] ? Math.round(Number(m[5].replace(',', '.')) * 100) : null };
}

// Einheitlicher Name und Ablage: <Jahr>/<Kategorie>/JJJJ-MM-TT_Händler_12,50€.ext – nie überschreiben.
function ablegen(belege, a, inhaltOderQuelle, endung) {
  const [t, m, j] = a.datum.split('.');
  const ordner = path.join(belege, j, sauber(a.kategorie));
  fs.mkdirSync(ordner, { recursive: true });
  const stamm = `${j}-${m}-${t}_${sauber(a.haendler) || 'Beleg'}_${(a.betragCent / 100).toFixed(2).replace('.', ',')}€`;
  let ziel = path.join(ordner, stamm + endung);
  for (let i = 2; fs.existsSync(ziel) && ziel !== inhaltOderQuelle; i++) ziel = path.join(ordner, `${stamm} (${i})${endung}`);
  if (ziel !== inhaltOderQuelle) {
    if (Buffer.isBuffer(inhaltOderQuelle)) fs.writeFileSync(ziel, inhaltOderQuelle, { flag: 'wx' });
    else fs.copyFileSync(inhaltOderQuelle, ziel, fs.constants.COPYFILE_EXCL);
  }
  return path.relative(belege, ziel);
}

// Neu (ohne id) oder ändern. Beleg kommt als Upload (beleg.base64) oder aus dem Eingang (eingang).
function ausgabeSpeichern(ordner, belege, e) {
  const db = laden(ordner);
  const alt = e.id ? db.ausgaben.find(x => x.id === e.id) : null;
  if (e.id && !alt) throw R.fehler('Ausgabe nicht gefunden.');
  const a = { id: alt?.id || 'a' + Date.now(), beleg: alt?.beleg || '' };
  for (const f of ['datum', 'haendler', 'kategorie', 'zahlungsart', 'auftraggeber', 'notiz', 'projekt']) a[f] = text(e[f]);
  a.betragCent = e.betragCent;
  if (!R.istDatum(a.datum)) throw R.fehler('Datum bitte als TT.MM.JJJJ angeben.');
  if (!Number.isInteger(a.betragCent) || a.betragCent <= 0) throw R.fehler('Bitte den Betrag angeben.');
  if (!a.kategorie) throw R.fehler('Bitte eine Kategorie wählen oder eingeben.');
  if (!db.kategorien.includes(a.kategorie)) db.kategorien.push(a.kategorie); // neu eingetippte Kategorie merken

  let ausEingang = null;
  if (e.beleg?.base64) {
    const endung = path.extname(text(e.beleg.name)).toLowerCase();
    if (!BELEG.test(endung)) throw R.fehler('Beleg bitte als PDF, JPG, PNG, HEIC oder XML.');
    if (alt?.beleg) throw R.fehler('Zu dieser Ausgabe gibt es schon einen Beleg.');
    a.beleg = ablegen(belege, a, Buffer.from(e.beleg.base64, 'base64'), endung);
  } else if (e.eingang) {
    if (!eingang(belege).includes(e.eingang)) throw R.fehler('Datei ist nicht mehr im Eingang.');
    ausEingang = path.join(inbox(belege), e.eingang);
    a.beleg = ablegen(belege, a, ausEingang, path.extname(e.eingang).toLowerCase());
  }
  // Wurden Angaben geändert, bekommt der eigene Beleg den passenden Namen.
  let vorher = null;
  if (alt?.beleg && fs.existsSync(path.join(belege, alt.beleg))) {
    const quelle = path.join(belege, alt.beleg);
    a.beleg = ablegen(belege, a, quelle, path.extname(quelle));
    if (a.beleg !== alt.beleg) vorher = quelle;
  }
  if (alt) db.ausgaben[db.ausgaben.indexOf(alt)] = a; else db.ausgaben.push(a);
  speichern(ordner, db);
  // Erst nach dem Speichern die alte Kopie entfernen.
  for (const weg of [ausEingang, vorher]) if (weg) fs.unlinkSync(weg);
}

// Entfernt nur den Eintrag. Die Belegdatei bleibt liegen.
// Mehrere Ausgaben auf einmal eintragen (Jahr nacherfassen, Kontoauszug, Belege aus dem Eingang).
// Erst wird alles geprüft; nur wenn jede Zeile in Ordnung ist, wird einmal gespeichert.
function mehrereSpeichern(ordner, belege, posten) {
  if (!Array.isArray(posten) || !posten.length) throw R.fehler('Es ist nichts zum Eintragen da.');
  if (posten.length > 400) throw R.fehler('Bitte höchstens 400 Zeilen auf einmal.');
  const db = laden(ordner);
  const fertig = [], ausEingang = [];
  const vorhandene = eingang(belege);
  posten.forEach((e, i) => {
    const zeile = n => R.fehler(`Zeile ${i + 1}: ${n}`);
    const a = { id: 'a' + Date.now() + '-' + i, beleg: '' };
    for (const feld of ['datum', 'haendler', 'kategorie', 'zahlungsart', 'auftraggeber', 'notiz', 'projekt']) a[feld] = text(e[feld]);
    a.betragCent = e.betragCent;
    if (!R.istDatum(a.datum)) throw zeile('Datum bitte als TT.MM.JJJJ.');
    if (!Number.isInteger(a.betragCent) || a.betragCent <= 0) throw zeile('Betrag fehlt.');
    if (!a.kategorie) throw zeile('Kategorie fehlt.');
    if (e.eingang) {
      if (!vorhandene.includes(e.eingang)) throw zeile(`Die Datei "${e.eingang}" ist nicht mehr im Eingang.`);
      ausEingang.push([a, e.eingang]);
    }
    if (!db.kategorien.includes(a.kategorie)) db.kategorien.push(a.kategorie);
    fertig.push(a);
  });
  // Erst jetzt wird etwas bewegt: Belege aus dem Eingang an ihren Platz, dann einmal speichern.
  for (const [a, name] of ausEingang) a.beleg = ablegen(belege, a, path.join(inbox(belege), name), path.extname(name).toLowerCase());
  db.ausgaben.push(...fertig);
  speichern(ordner, db);
  for (const [, name] of ausEingang) { try { fs.rmSync(path.join(inbox(belege), name)); } catch { /* bleibt liegen, schadet nicht */ } }
  return { eingetragen: fertig.length };
}

function ausgabeLoeschen(ordner, id) {
  const db = laden(ordner);
  if (abgerechnet(ordner).has(id)) throw R.fehler('Diese Ausgabe steht auf einer Rechnung und bleibt erhalten.');
  db.ausgaben = db.ausgaben.filter(x => x.id !== id);
  speichern(ordner, db);
}

// Einen fotografierten Beleg in den Eingang legen (z. B. vom iPhone) – ohne Angaben; ausgelesen wird später am Mac.
function belegInEingang(belege, { name, base64 }) {
  const endung = path.extname(text(name)).toLowerCase();
  if (!BELEG.test(endung)) throw R.fehler('Beleg bitte als PDF, JPG, PNG oder HEIC.');
  fs.mkdirSync(path.join(belege, '_Eingang'), { recursive: true });
  const datei = path.join(belege, '_Eingang', `iPhone ${new Date().toISOString().replace(/[:.]/g, '-')}${endung}`);
  fs.writeFileSync(datei, Buffer.from(String(base64 || ''), 'base64'), { flag: 'wx' });
  return { name: path.basename(datei) };
}

function kategorieNeu(ordner, name) {
  const db = laden(ordner);
  const n = sauber(name);
  if (!n || db.kategorien.includes(n)) throw R.fehler('Name fehlt oder die Kategorie gibt es schon.');
  db.kategorien.push(n);
  speichern(ordner, db);
}

// Ausgaben, die schon auf einer (nicht stornierten) Rechnung oder in einem Entwurf stehen.
function abgerechnet(ordner) {
  const nummern = R.laden(ordner)?.nummern || {};
  const map = new Map();
  for (const r of RE.alle(ordner).rechnungen) {
    if (r.stornoVon || nummern[r.nummer]?.storniertDurch) continue;
    for (const p of r.positionen) if (p.ausgabeId) map.set(p.ausgabeId, r.nummer ?? 'Entwurf');
  }
  return map;
}

function uebersicht(ordner, belege) {
  const db = laden(ordner);
  const rechnung = abgerechnet(ordner);
  return {
    kategorien: db.kategorien,
    eingang: eingang(belege).map(ausName),
    ausgaben: db.ausgaben.map(a => ({ ...a, rechnung: rechnung.get(a.id) || null, belegFehlt: !(a.beleg && fs.existsSync(path.join(belege, a.beleg))) })),
  };
}

module.exports = { abgerechnet, laden, eingang, ausName, ausgabeSpeichern, mehrereSpeichern, ausgabeLoeschen, belegInEingang, kategorieNeu, uebersicht };

  },
  "./fahrten": function (module, exports, require, __dirname, process, Buffer) {
// Fahrtenbuch: fortlaufend, nichts wird geändert oder gelöscht – Fehler werden sichtbar storniert.
const fs = require('fs');
const path = require('path');
const R = require('./register');

const ARTEN = ['betrieblich', 'privat', 'Wohnung–Arbeit'];
const KM_CENT = 30;
const SPAET_TAGE = 7;

function laden(ordner) {
  if (R.konflikte(ordner).length) throw R.fehler(`Konfliktkopie im Datenordner: ${R.konflikte(ordner).join(', ')}`);
  const datei = path.join(ordner, 'fahrten.json');
  if (!fs.existsSync(datei)) return { fahrzeug: { kennzeichen: '', modell: '', name: '' }, fahrten: [] };
  try { return JSON.parse(fs.readFileSync(datei, 'utf8')); }
  catch { throw R.fehler('fahrten.json ist beschädigt. Bitte eine Sicherung aus "Backups" zurückholen.'); }
}
const speichern = (ordner, db) => R.speichern(ordner, db, 'fahrten.json');
const text = v => String(v ?? '').trim();
const iso = d => d.split('.').reverse().join('-');
const gueltige = db => db.fahrten.filter(f => !f.storniert);
// Der Tachostand ist freiwillig: Für die Kilometerpauschale reichen Datum, Strecke, Zweck und Kilometer.
const mitTacho = f => Number.isInteger(f.kmStart) && Number.isInteger(f.kmEnde);
const kmVon = f => mitTacho(f) ? f.kmEnde - f.kmStart : f.km;
const nach = f => f.ziel + (f.zurueck ? ' und zurück' : '');

function fahrzeugSpeichern(ordner, a) {
  const db = laden(ordner);
  const neu = { kennzeichen: text(a.kennzeichen), modell: text(a.modell), name: text(a.name) };
  if (!neu.kennzeichen) throw R.fehler('Bitte das Kennzeichen angeben.');
  if (db.fahrten.length && db.fahrzeug.kennzeichen !== neu.kennzeichen) throw R.fehler('Es gibt schon Fahrten mit diesem Kennzeichen. Für ein zweites Auto bitte Bescheid geben.');
  db.fahrzeug = neu;
  speichern(ordner, db);
}

function neu(ordner, a, jetzt = new Date()) {
  const db = laden(ordner);
  if (!db.fahrzeug.kennzeichen) throw R.fehler('Bitte zuerst das Fahrzeug (Kennzeichen) speichern.');
  const f = {};
  for (const k of ['datum', 'start', 'ziel', 'zweck', 'kontakt', 'umweg', 'art', 'projekt', 'auftraggeber']) f[k] = text(a[k]);
  if (!R.istDatum(f.datum)) throw R.fehler('Datum bitte als TT.MM.JJJJ angeben.');
  const alter = Math.floor((jetzt - new Date(iso(f.datum) + 'T00:00:00')) / 864e5);
  if (!(alter >= 0)) throw R.fehler('Das Datum liegt in der Zukunft oder ist ungültig.');
  if (!ARTEN.includes(f.art)) throw R.fehler('Bitte die Art der Fahrt wählen.');
  f.zurueck = !!a.zurueck; // Hin- und Rückweg sind eine Fahrt: ein Eintrag, einmal Nachweise.
  if (text(a.kmEnde)) {
    f.kmStart = text(a.kmStart) ? Number(a.kmStart) : NaN;
    f.kmEnde = Number(a.kmEnde);
    if (!mitTacho(f) || f.kmEnde <= f.kmStart)
      throw R.fehler('Kilometerstand Beginn und Ende als ganze Zahlen angeben (Ende größer als Beginn).');
  } else {
    // Ohne Tacho: a.km ist die einfache Strecke, z. B. aus Google Maps ("92,4").
    const einfach = /^\d{1,4}([.,]\d{1,2})?$/.test(text(a.km)) ? Number(text(a.km).replace(',', '.')) : 0;
    f.km = Math.round(einfach * (f.zurueck ? 2 : 1));
    if (f.km < 1) throw R.fehler('Bitte die Kilometer der einfachen Strecke angeben, z. B. 92 oder 92,4.');
  }
  if (f.art === 'betrieblich' && !(f.start && f.ziel && f.zweck && f.kontakt))
    throw R.fehler('Betriebliche Fahrt: Start, Ziel, Zweck und besuchte Person/Firma sind Pflicht.');
  const doppelt = gueltige(db).find(x => ['datum', 'start', 'ziel', 'zweck', 'art'].every(k => x[k] === f[k]) && kmVon(x) === kmVon(f));
  if (doppelt && !mitTacho(f)) throw R.fehler(`Diese Fahrt ist schon eingetragen (Nr. ${doppelt.nr}).`);
  const tacho = mitTacho(f) ? gueltige(db).filter(mitTacho) : [];
  const ueber = tacho.find(x => f.kmStart < x.kmEnde && f.kmEnde > x.kmStart);
  if (ueber) throw R.fehler(`Die Kilometer überschneiden sich mit Fahrt ${ueber.nr} (${ueber.datum}, ${ueber.kmStart}–${ueber.kmEnde}).`);
  const falsch = tacho.find(x => (x.kmEnde <= f.kmStart && iso(x.datum) > iso(f.datum)) || (x.kmStart >= f.kmEnde && iso(x.datum) < iso(f.datum)));
  if (falsch) throw R.fehler(`Datum und Kilometerstand passen nicht zu Fahrt ${falsch.nr} (${falsch.datum}).`);
  Object.assign(f, { nr: db.fahrten.length + 1, id: 'f' + jetzt.getTime() + '-' + db.fahrten.length, erfasst: jetzt.toISOString(), spaet: alter > SPAET_TAGE });
  db.fahrten.push(f);
  speichern(ordner, db);
  return f;
}

function stornieren(ordner, a) {
  const db = laden(ordner);
  const f = db.fahrten.find(x => x.id === a.id);
  if (!f || f.storniert) throw R.fehler('Diese Fahrt gibt es nicht oder sie ist schon storniert.');
  if (!text(a.grund)) throw R.fehler('Bitte den Grund angeben.');
  f.storniert = { am: new Date().toISOString(), grund: text(a.grund) };
  speichern(ordner, db);
}

// Nach Datum, am selben Tag nach Tachostand; "luecke" = nicht erfasste Kilometer vor dieser Fahrt.
// Fahrten ohne Tachostand zwischen zwei Ständen zählen als erfasst.
function liste(ordner) {
  const db = laden(ordner);
  let ende = null, ohneStand = 0;
  const reihe = (a, b) => iso(a.datum).localeCompare(iso(b.datum)) || mitTacho(b) - mitTacho(a) || (mitTacho(a) ? a.kmStart - b.kmStart : 0) || a.nr - b.nr;
  const fahrten = [...db.fahrten].sort(reihe).map(f => {
    let luecke = 0;
    if (!f.storniert && mitTacho(f)) {
      if (ende !== null) luecke = Math.max(0, f.kmStart - ende - ohneStand);
      ende = f.kmEnde;
      ohneStand = 0;
    } else if (!f.storniert) ohneStand += f.km;
    const km = kmVon(f);
    return { ...f, km, betragCent: f.art === 'betrieblich' ? km * KM_CENT : 0, luecke };
  });
  return { fahrzeug: db.fahrzeug, arten: ARTEN, kmCent: KM_CENT, letzterStand: ende, fahrten };
}

// ---------- Ausdruck ----------

const h = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const euro = c => (c / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 }) + ' €';
const zeit = s => new Date(s).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

// vollstaendig = Fahrtenbuch mit allen Fahrten; sonst Aufstellung der betrieblichen Fahrten (je Projekt).
function auswahl(ordner, jahr, projekt, vollstaendig) {
  const d = liste(ordner);
  const fahrten = d.fahrten.filter(f => f.datum.endsWith(String(jahr)) && (vollstaendig || (f.art === 'betrieblich' && !f.storniert && (!projekt || f.projekt === projekt))));
  return { ...d, fahrten };
}

const spalten = ['Nr.', 'Datum', 'Art', 'Start', 'Ziel', 'Zweck', 'Besucht', 'km Beginn', 'km Ende', 'km', 'Hinweis'];
const hinweis = f => [f.umweg && 'Umweg: ' + f.umweg, f.luecke && `${f.luecke} km davor nicht erfasst`,
  f.spaet && 'nachträglich erfasst am ' + zeit(f.erfasst), f.storniert && `STORNIERT am ${zeit(f.storniert.am)}: ${f.storniert.grund}`].filter(Boolean).join('; ');
const werte = f => [f.nr, f.datum, f.art, f.start, nach(f), f.zweck, f.kontakt, f.kmStart ?? '', f.kmEnde ?? '', f.km, hinweis(f)];

function csv(ordner, jahr, projekt, vollstaendig) {
  // Führende =,+,-,@ würde Excel als Formel ausführen.
  const zelle = v => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  return '\ufeff' + [spalten, ...auswahl(ordner, jahr, projekt, vollstaendig).fahrten.map(werte)].map(z => z.map(zelle).join(';')).join('\r\n');
}

function html(ordner, jahr, projekt, projektName, vollstaendig, name) {
  const d = auswahl(ordner, jahr, projekt, vollstaendig);
  const km = art => d.fahrten.filter(f => !f.storniert && f.art === art).reduce((s, f) => s + f.km, 0);
  const summen = vollstaendig
    ? d.arten.map(a => `${a}: ${km(a)} km`).join(' · ')
    : `${km('betrieblich')} km × 0,30 € = ${euro(km('betrieblich') * KM_CENT)}`;
  return `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>Fahrtenbuch</title><style>
  @page { size: A4 landscape; margin: 12mm; } body { font: 8.5pt Helvetica, Arial, sans-serif; -webkit-print-color-adjust: exact; }
  table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #999; padding: 1.2mm; text-align: left; vertical-align: top; }
  th { background: #eee; } tr { break-inside: avoid; } .st td { color: #888; text-decoration: line-through; } .st td:last-child { text-decoration: none; }</style>
  <h2>${vollstaendig ? 'Fahrtenbuch' : 'Aufstellung betrieblicher Fahrten'} ${h(jahr)}${projektName ? ' – ' + h(projektName) : ''}</h2>
  <p>${h(name)} · Fahrzeug: ${h(d.fahrzeug.modell)} ${h(d.fahrzeug.kennzeichen)} · Ausdruck vom ${zeit(new Date())}</p>
  <table><thead><tr>${spalten.map(s => `<th>${s}</th>`).join('')}</tr></thead>
  <tbody>${d.fahrten.map(f => `<tr class="${f.storniert ? 'st' : ''}">${werte(f).map(v => `<td>${h(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p><b>${summen}</b></p></html>`;
}

// Antrag auf Erstattung beim Arbeitgeber/Träger: betriebliche Fahrten eines Projekts im Zeitraum.
function abrechnung(ordner, { projekt, von, bis, satzCent }, projektName, absender, anlagen = () => []) {
  if (!R.istDatum(von) || !R.istDatum(bis) || iso(von) > iso(bis)) throw R.fehler('Zeitraum bitte als TT.MM.JJJJ angeben (von – bis).');
  const satz = Number(satzCent);
  if (!Number.isInteger(satz) || satz <= 0 || satz > 100) throw R.fehler('Bitte den Satz je km angeben, z. B. 0,30.');
  const fahrten = liste(ordner).fahrten.filter(f => f.projekt === projekt && f.art === 'betrieblich' && !f.storniert && iso(f.datum) >= iso(von) && iso(f.datum) <= iso(bis))
    .sort((a, b) => iso(a.datum).localeCompare(iso(b.datum)));
  if (!fahrten.length) throw R.fehler('In diesem Zeitraum gibt es für das Projekt keine betrieblichen Fahrten im Fahrtenbuch.');
  const km = fahrten.reduce((s, f) => s + f.km, 0);
  const d = laden(ordner).fahrzeug;
  const belege = f => {
    const d = anlagen(f.id);
    const hat = art => d.some(x => x.startsWith(art));
    return [hat('Route') ? 'Route' : 'Route fehlt', hat('Anlass') ? 'Anlass' : 'Anlass fehlt'].join(', ');
  };
  const html = `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>Fahrtkostenabrechnung</title><style>
  @page { size: A4 landscape; margin: 12mm; } body { font: 9pt Helvetica, Arial, sans-serif; -webkit-print-color-adjust: exact; }
  table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #999; padding: 1.5mm; text-align: left; vertical-align: top; }
  th { background: #eee; } tr { break-inside: avoid; } .z { text-align: right; white-space: nowrap; }
  .fuss { break-inside: avoid; } .unterschriften { display: flex; gap: 20mm; margin-top: 16mm; } .unterschriften div { flex: 1; border-top: 1px solid #000; padding-top: 1mm; }</style>
  <h2>Fahrtkostenabrechnung – ${h(projektName)}</h2>
  <p>Name: <b>${h(absender.name)}</b> · ${h(absender.strasse)}, ${h(absender.ort)}<br>
  Zeitraum: <b>${h(von)} – ${h(bis)}</b> · Privates Fahrzeug: ${h(d.modell)} ${h(d.kennzeichen)}</p>
  <table><thead><tr>${['Datum', 'Von', 'Nach', 'Zweck der Fahrt', 'Besuchte Person / Stelle', 'Nachweise', 'km', 'Betrag'].map(s => `<th>${s}</th>`).join('')}</tr></thead>
  <tbody>${fahrten.map(f => `<tr><td>${h(f.datum)}</td><td>${h(f.start)}</td><td>${h(nach(f))}${f.umweg ? '<br>Umweg: ' + h(f.umweg) : ''}</td><td>${h(f.zweck)}</td><td>${h(f.kontakt)}</td><td>${belege(f)}</td><td class="z">${f.km}</td><td class="z">${euro(f.km * satz)}</td></tr>`).join('')}
  <tr><td colspan="6"><b>Summe (${euro(satz)} je km)</b></td><td class="z"><b>${km}</b></td><td class="z"><b>${euro(km * satz)}</b></td></tr></tbody></table>
  <div class="fuss"><p>${satz === 20 ? 'Abgerechnet wird die Wegstreckenentschädigung nach § 5 BRKG; je Dienstreise sind höchstens 130,00 € erstattungsfähig.' : `Abgerechnet werden Fahrten mit dem privaten Fahrzeug mit ${euro(satz)} je km.`}<br>
  Bitte um Überweisung auf: ${h(absender.bank)}, IBAN ${h(absender.iban)}</p>
  <p>Ich versichere, dass die Angaben richtig und vollständig sind, dass ich für diese Fahrten bei keiner anderen Stelle
  einen Zuschuss beantragt habe oder beantragen werde und dass mir diese Kosten nicht anderweitig erstattet wurden
  oder in Aussicht gestellt sind.</p>
  <div class="unterschriften"><div>Ort, Datum, Unterschrift Antragsteller/in</div><div>Sachlich richtig (Projektleitung)</div></div></div></html>`;
  return { html, fahrten };
}

module.exports = { nach, abrechnung, ARTEN, laden, liste, neu, stornieren, fahrzeugSpeichern, csv, html };

  },
  "./doku": function (module, exports, require, __dirname, process, Buffer) {
// Rechnungen aus der Doku-App: liest die Termine (nur lesen)
// und baut daraus fertige Rechnungspositionen. Die Rechenregeln sind 1:1 aus der Doku-App
// übernommen (ueOf, billable, Fahrzeit/Fahrkosten je Fahrttag, Leistungstexte je Terminart).
// Die Doku-App dient nur der Dokumentation; nummeriert, prüft und stellt wird hier im
// Rechnungsprogramm. Es wird nichts in die Doku-Daten zurückgeschrieben.
const fs = require('fs');
const R = require('./register');

// Leistungstext je Terminart – wörtlich wie in der Doku-App.
const ARTEN_TEXT = {
  coaching: n => `Sozialcoaching TN (${n})`,
  erst: n => `Sozialcoaching TN (${n})`,
  begleitung: n => `Sozialcoaching TN (${n})`,
  abschluss: n => `Sozialcoaching TN (${n})`,
  eg: n => `Eignungsgespräch in Landessprache TN (${n})`,
  empf: n => `Empfehlungsgespräch TN (${n})`,
  schulung: (n, t) => t.titel || 'Schulung',
};

// Lübeck-Standorte = Fahrttage. Deckt auch die alte, umbenannte Kennung "luebeck" ab,
// die in vielen Terminen noch steht und sonst keine Fahrtkosten bekäme.
const LUEBECK = new Set(['luebeck', 'luebeck17', 'aussen']);

const r2 = x => Math.round(x * 100) / 100;
const mins = t => { if (!t) return null; const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const monthOf = s => String(s || '').slice(0, 7);
const sortT = (a, b) => (a.datum + (a.von || '99')).localeCompare(b.datum + (b.von || '99'));
const fDs = iso => /^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '';

// Unterrichtseinheiten eines Termins: Dauer / 45 min, oder manuell gesetzter Wert.
function ueOf(t) {
  if (t.ueManuell != null && t.ueManuell !== '') return Number(t.ueManuell);
  const a = mins(t.von), b = mins(t.bis);
  if (a == null || b == null || b <= a) return 0;
  return r2((b - a) / 45);
}
const billable = t => (t.status === 'durchgefuehrt' || t.status === 'fehl_abr') && !t.nichtAbrechnen;
const fahrttag = (ort, orte) => { const o = (orte || []).find(x => x.id === ort); return o ? !!o.fahrt : LUEBECK.has(ort); };

function laden(datei) {
  if (!fs.existsSync(datei))
    throw R.fehler(`Doku-Daten nicht gefunden: ${datei}. Ist OneDrive synchronisiert? Pfad in config.json prüfen.`);
  try {
    const S = JSON.parse(fs.readFileSync(datei, 'utf8'));
    if (!S || !Array.isArray(S.termine)) throw new Error();
    return S;
  } catch (e) {
    if (e.fuerNutzer) throw e;
    throw R.fehler('Die Daten der Doku-App sind nicht lesbar.');
  }
}

// Rechnungspositionen eines Monats im Format des Rechnungsprogramms.
// offeneNur=true (Standard): nur Termine, die in der Doku noch keine Rechnungsnummer tragen.
function positionen(S, monat, offeneNur = true) {
  const s = S.settings || {};
  const satzCent = Math.round((Number(s.satzUE) || 0) * 100);
  const kmCent = Math.round((Number(s.kmSatz) || 0) * 100);
  const kmTag = Number(s.kmTag) || 0;
  const fahrzeitUE = Number(s.fahrzeitUE) || 0;
  const tnById = id => (S.tn || []).find(x => x.id === id);
  const ts = (S.termine || []).filter(t => monthOf(t.datum) === monat && billable(t) && (!offeneNur || !t.reNr)).sort(sortT);
  const tage = [...new Set(ts.map(t => t.datum))];
  const P = [];
  for (const d of tage) {
    const dt = ts.filter(t => t.datum === d);
    for (const t of dt) {
      const tn = tnById(t.tnId), name = tn ? tn.name : '';
      let txt = (ARTEN_TEXT[t.art] || ARTEN_TEXT.coaching)(name, t);
      if (t.status === 'fehl_abr') txt += ' – Fehlzeit (unentschuldigt)';
      if (t.ort === 'kiel' && tn) txt += ' Kiel';
      P.push({ datum: fDs(d), leistung: txt, jc: (tn && tn.kdnr) || '-', satzCent, anzahl: ueOf(t), einheit: 'UE' });
    }
    if (dt.some(t => fahrttag(t.ort, s.orte))) {
      P.push({ datum: fDs(d), leistung: 'Fahrzeit (Hin- und Rückweg)', jc: '-', satzCent, anzahl: fahrzeitUE, einheit: 'UE' });
      P.push({ datum: fDs(d), leistung: 'Fahrkosten (Hin- und Rückweg)', jc: '-', satzCent: kmCent, anzahl: kmTag, einheit: 'Km' });
    }
  }
  return P;
}

const zeileCent = p => Math.round(p.satzCent * p.anzahl);
const summeCent = P => P.reduce((a, p) => a + zeileCent(p), 0);

// Monatsübersicht: welche Monate haben abrechenbare Termine, wie viele davon offen, grobe Summe.
function monate(S) {
  const map = {};
  for (const t of (S.termine || [])) {
    if (!billable(t)) continue;
    const m = monthOf(t.datum);
    (map[m] ||= { monat: m, termine: 0, offen: 0 }).termine++;
    if (!t.reNr) map[m].offen++;
  }
  return Object.values(map).sort((a, b) => b.monat.localeCompare(a.monat))
    .map(x => ({ ...x, summeCent: summeCent(positionen(S, x.monat)) }));
}

// Für den Server: Übersicht aller Monate (liest die Datei).
function uebersicht(datei) {
  return { monate: monate(laden(datei)) };
}

// Für den Server: fertiger Rechnungsvorschlag eines Monats (von/bis + Positionen).
function vorschlag(datei, monat) {
  if (!/^\d{4}-\d{2}$/.test(String(monat || ''))) throw R.fehler('Bitte einen Monat im Format JJJJ-MM wählen.');
  const S = laden(datei);
  const P = positionen(S, monat);
  if (!P.length) throw R.fehler(`Für ${monat} gibt es in der Doku keine offenen, abrechenbaren Termine.`);
  const tage = [...new Set((S.termine || []).filter(t => monthOf(t.datum) === monat && billable(t) && !t.reNr).map(t => t.datum))].sort();
  return { monat, von: fDs(tage[0]), bis: fDs(tage.at(-1)), positionen: P, summeCent: summeCent(P) };
}

module.exports = { uebersicht, vorschlag, positionen, monate, ueOf, billable, laden, _fahrttag: fahrttag };

  },
  "./nachweise": function (module, exports, require, __dirname, process, Buffer) {
// Nachweise zu Fahrten (Route mit km, Einladung/Flyer). Eigener Ordner je Fahrt; nichts wird gelöscht.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const R = require('./register');
const F = require('./fahrten');

const ARTEN = { route: 'Route', anlass: 'Anlass' };
const TYP = /\.(pdf|png|jpe?g|heic)$/i;

const ordnerVon = (daten, id) => {
  if (!/^f\d+-\d+$/.test(id)) throw R.fehler('Unbekannte Fahrt.');
  return path.join(daten, 'Fahrtbelege', id);
};

function liste(daten, id) {
  const o = ordnerVon(daten, id);
  if (!fs.existsSync(o)) return [];
  return fs.readdirSync(o).filter(f => TYP.test(f)).sort();
}

function hinzufuegen(daten, { id, art, name, base64 }) {
  if (!F.laden(daten).fahrten.some(f => f.id === id)) throw R.fehler('Diese Fahrt gibt es nicht.');
  if (!ARTEN[art]) throw R.fehler('Bitte Art des Nachweises wählen.');
  const endung = path.extname(String(name || '')).toLowerCase();
  if (!TYP.test(endung)) throw R.fehler('Nachweis bitte als Bild (PNG, JPG, HEIC) oder PDF. Eine E-Mail als Screenshot.');
  const inhalt = Buffer.from(String(base64 || ''), 'base64');
  if (!inhalt.length) throw R.fehler('Die Datei ist leer.');
  const o = ordnerVon(daten, id);
  fs.mkdirSync(o, { recursive: true });
  let i = 1;
  while (fs.readdirSync(o, { recursive: true }).some(f => path.basename(f).startsWith(`${ARTEN[art]}-${i}.`))) i++;
  fs.writeFileSync(path.join(o, `${ARTEN[art]}-${i}${endung}`), inhalt, { flag: 'wx' });
}

function entfernen(daten, { id, datei }) {
  if (!liste(daten, id).includes(datei)) throw R.fehler('Datei nicht gefunden.');
  const o = ordnerVon(daten, id);
  fs.mkdirSync(path.join(o, 'entfernt'), { recursive: true });
  fs.renameSync(path.join(o, datei), path.join(o, 'entfernt', datei));
}

const h = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Aufstellung + je Fahrt ihre Nachweise als ein PDF. erzeugen(html) liefert den Pfad eines PDFs.
function gesamtPdf(daten, angaben, projektName, absender, erzeugen) {
  const { html, fahrten } = F.abrechnung(daten, angaben, projektName, absender, id => liste(daten, id));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nachweis-'));
  const teile = [{ datei: erzeugen(html) }];
  // Jede Seite hier entspricht genau einem Bild (oder dem Hinweisblatt einer Fahrt nur mit PDF-Anlagen).
  const seiten = [], plan = [];
  for (const f of fahrten) {
    const dateien = liste(daten, f.id).sort((a, b) => b.localeCompare(a)); // Route vor Anlass
    if (!dateien.length) continue;
    const bilder = dateien.filter(d => !/\.pdf$/i.test(d));
    const titel = `Anlage zur Fahrt am ${f.datum}: ${f.start} – ${F.nach(f)} (${f.km} km) · ${f.zweck}`;
    const von = seiten.length;
    for (const [n, d] of (bilder.length ? bilder : [null]).entries()) {
      let bild = d && path.join(ordnerVon(daten, f.id), d);
      if (bild && /\.heic$/i.test(bild)) {
        const jpg = path.join(tmp, `${f.id}-${n}.jpg`);
        execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', bild, '--out', jpg], { stdio: 'ignore' });
        bild = jpg;
      }
      const endung = bild && path.extname(bild).slice(1).toLowerCase().replace('jpg', 'jpeg');
      seiten.push(`<section><h3>${h(titel)}</h3>${bild ? `<p>${h(d.replace(/\.\w+$/, ''))}</p><img src="data:image/${endung};base64,${fs.readFileSync(bild).toString('base64')}">` : '<p>Nachweis siehe folgende Seiten.</p>'}</section>`);
    }
    plan.push({ von, bis: seiten.length, pdfs: dateien.filter(d => /\.pdf$/i.test(d)).map(d => path.join(ordnerVon(daten, f.id), d)) });
  }
  if (seiten.length) {
    const anlagen = erzeugen(`<!DOCTYPE html><html lang="de"><meta charset="utf-8"><style>@page{size:A4;margin:12mm}body{font:10pt Helvetica,sans-serif;margin:0}
    section{break-after:page;height:265mm;overflow:hidden}h3{font-size:11pt;margin:0 0 2mm}p{margin:0 0 3mm}img{max-width:100%;max-height:240mm}</style>${seiten.join('')}</html>`);
    for (const p of plan) teile.push({ datei: anlagen, von: p.von, bis: p.bis }, ...p.pdfs.map(datei => ({ datei })));
  }
  const ziel = path.join(tmp, 'gesamt.pdf');
  execFileSync('osascript', ['-l', 'JavaScript', path.join(__dirname, 'pdfzusammen.js'), JSON.stringify({ ziel, teile })], { stdio: ['ignore', 'pipe', 'pipe'] });
  return ziel;
}

module.exports = { liste, hinzufuegen, entfernen, gesamtPdf, ordnerVon };

  },
  "./abgabe": function (module, exports, require, __dirname, process, Buffer) {
// Übersicht und Vorbereitung der EÜR. Es wird nichts an das Finanzamt gesendet.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const R = require('./register');
const RE = require('./rechnungen');
const A = require('./ausgaben');
const F = require('./fahrten');

const GRENZE_VORJAHR = 2500000, GRENZE_LAUFEND = 10000000; // Cent, § 19 UStG
const GWG_BRUTTO = 95200;
const HOMEOFFICE_TAG = 600, HOMEOFFICE_MAX = 210;

// Zeilen der Anlage EÜR 2026. pruefen = Zuordnung bitte im Formular oder mit dem Steuerberater bestätigen.
const ZEILEN = {
  12: 'Betriebseinnahmen als Kleinunternehmer', 30: 'Bezogene Fremdleistungen', 44: 'Telekommunikation',
  45: 'Übernachtungs- und Reisenebenkosten', 46: 'Fortbildung', 51: 'Laufende EDV-Kosten', 52: 'Arbeitsmittel, Bürobedarf, Fachliteratur',
  61: 'Übrige Betriebsausgaben', 64: 'Bewirtung (70 % abziehbar)', 67: 'Homeoffice-Tagespauschale', 72: 'Fahrtkosten mit privatem Fahrzeug',
};
const KATEGORIE_ZEILE = {
  'Fremdleistungen': 30, 'Telefon und Internet': 44, 'Fahrtkosten (Bahn, ÖPNV)': 45, 'Kfz und Kilometer': 45, 'Fortbildung': 46,
  'Software und Abos': 51, 'Büromaterial': 52, 'Fachliteratur': 52, 'Arbeitsmittel': 52, 'Porto': 61, 'Bewirtung': 64, 'Sonstiges': 61,
};

const jahrVon = d => Number(d.split('.')[2]);
const monatVon = d => Number(d.split('.')[1]);

function rechnen(ordner, belege, { jahr, telefonProzent = 100, homeofficeTage = 0, projekt = '' }) {
  jahr = Number(jahr);
  const s = RE.stammdaten(ordner);
  const art = id => s.projekte.find(p => p.id === id)?.art || 'freiberuflich';
  const projektVon = name => s.kunden.find(k => k.name === name)?.projekt;
  // Ohne Projektfilter: alle freiberuflichen (wie bisher, für die EÜR). Mit Projektfilter: nur dieses Projekt.
  const nimmtKunde = name => projekt ? projektVon(name) === projekt : art(projektVon(name)) === 'freiberuflich';
  const nimmtProjekt = id => projekt ? id === projekt : art(id) === 'freiberuflich';
  const eintraege = Object.values(R.laden(ordner)?.nummern || {});
  const bezahlt = eintraege.filter(e => e.bezahlt && nimmtKunde(e.auftraggeber));
  const einnahmenJahr = j => bezahlt.filter(e => jahrVon(e.bezahlt) === j).reduce((x, e) => x + e.bezahltCent, 0);

  const zeilen = {}, monate = Array.from({ length: 12 }, () => ({ einnahmen: 0, ausgaben: 0 })), hinweise = [], posten = [];
  const buchen = (zeile, cent, datum, text, beleg = '') => {
    zeilen[zeile] = (zeilen[zeile] || 0) + cent;
    monate[monatVon(datum) - 1][zeile === 12 ? 'einnahmen' : 'ausgaben'] += cent;
    posten.push({ datum, art: zeile === 12 ? 'Einnahme' : 'Ausgabe', zeile, cent, text, beleg });
  };
  for (const e of bezahlt) if (jahrVon(e.bezahlt) === jahr) buchen(12, e.bezahltCent, e.bezahlt, `Rechnung ${e.nummer} ${e.auftraggeber}`);

  const ausgaben = A.uebersicht(ordner, belege).ausgaben.filter(a => jahrVon(a.datum) === jahr && nimmtProjekt(a.projekt));
  let tanken = 0;
  for (const a of ausgaben) {
    const name = `${a.kategorie}: ${a.haendler}`;
    if (a.kategorie === 'Tanken (privates Auto)') { tanken += a.betragCent; continue; }
    if (a.kategorie === 'Arbeitsmittel' && a.betragCent > GWG_BRUTTO) {
      hinweise.push(`Nicht eingerechnet (Abschreibung prüfen): ${a.datum} ${a.haendler}, ${(a.betragCent / 100).toFixed(2).replace('.', ',')} €.`);
      continue;
    }
    let cent = a.betragCent;
    if (a.kategorie === 'Telefon und Internet') cent = Math.round(cent * Math.min(100, Math.max(0, Number(telefonProzent) || 0)) / 100);
    if (a.kategorie === 'Bewirtung') cent = Math.round(cent * 0.7);
    buchen(KATEGORIE_ZEILE[a.kategorie] || 61, cent, a.datum, name, a.beleg);
  }
  for (const f of F.liste(ordner).fahrten)
    if (f.art === 'betrieblich' && !f.storniert && jahrVon(f.datum) === jahr && nimmtProjekt(f.projekt))
      buchen(72, f.betragCent, f.datum, `Fahrt ${f.start} – ${F.nach(f)}, ${f.km} km`);
  const tage = Math.min(HOMEOFFICE_MAX, Math.max(0, Math.floor(Number(homeofficeTage) || 0)));
  if (tage) buchen(67, tage * HOMEOFFICE_TAG, `31.12.${jahr}`, `${tage} Homeoffice-Tage`);

  const einnahmen = zeilen[12] || 0;
  const summeAusgaben = Object.entries(zeilen).filter(([z]) => z !== '12').reduce((x, [, c]) => x + c, 0);
  const ohneBeleg = ausgaben.filter(a => a.belegFehlt).length;
  const unbezahlt = eintraege.filter(e => e.status === 'vergeben' && !e.bezahlt && !e.storniertDurch && !e.stornoVon).length;
  if (tanken) hinweise.push(`Tankbelege (${(tanken / 100).toFixed(2).replace('.', ',')} €) sind abgelegt, aber nicht eingerechnet: beim privaten Auto deckt die km-Pauschale sie ab.`);
  if (ohneBeleg) hinweise.push(`${ohneBeleg} Ausgaben ohne Beleg.`);
  if (unbezahlt) hinweise.push(`${unbezahlt} Rechnungen sind nicht als bezahlt markiert und zählen nicht als Einnahme.`);
  if (zeilen[45]) hinweise.push('Zeile 45: Bahn/ÖPNV und Parken – Zuordnung bitte prüfen.');
  if (zeilen[46] || zeilen[61]) hinweise.push('Zeilen 46 und 61: Zuordnung bitte im Formular prüfen.');

  const vorjahr = einnahmenJahr(jahr - 1), laufend = einnahmenJahr(jahr);
  return {
    jahr, einnahmen, ausgaben: summeAusgaben, gewinn: einnahmen - summeAusgaben, monate, hinweise, posten,
    zeilen: Object.entries(zeilen).map(([z, cent]) => ({ zeile: Number(z), name: ZEILEN[z], cent })).sort((a, b) => a.zeile - b.zeile),
    grenze: {
      vorjahr, laufend, grenzeVorjahr: GRENZE_VORJAHR, grenzeLaufend: GRENZE_LAUFEND,
      warnung: laufend > GRENZE_VORJAHR ? `Über 25.000 € in ${jahr}: ab ${jahr + 1} voraussichtlich keine Kleinunternehmerregelung. Bitte mit dem Steuerberater klären.`
        : vorjahr > GRENZE_VORJAHR ? `Umsatz ${jahr - 1} über 25.000 €: ${jahr} gilt die Regelung voraussichtlich nicht.`
        : laufend > GRENZE_VORJAHR * 0.8 ? `Achtung: ${jahr} sind schon mehr als 20.000 € eingegangen (Grenze 25.000 €).` : '',
    },
  };
}

const euro = c => (c / 100).toFixed(2).replace('.', ',');
const h = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const zelle = v => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;

// ZIP mit Zusammenfassung (PDF), allen Posten (CSV) und den Belegen.
function paket(ordner, belege, angaben, pdfErzeugen) {
  const d = rechnen(ordner, belege, angaben);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'euer-'));
  const wurzel = path.join(tmp, `EUER_${d.jahr}`);
  fs.mkdirSync(path.join(wurzel, 'Belege'), { recursive: true });
  const zeilen = [['Datum', 'Art', 'Zeile', 'Betrag', 'Beschreibung', 'Beleg'], ...d.posten.map(p => [p.datum, p.art, p.zeile, euro(p.cent), p.text, p.beleg])];
  fs.writeFileSync(path.join(wurzel, 'Einnahmen_Ausgaben.csv'), '\ufeff' + zeilen.map(z => z.map(zelle).join(';')).join('\r\n'));
  for (const p of d.posten) if (p.beleg && fs.existsSync(path.join(belege, p.beleg))) {
    fs.mkdirSync(path.join(wurzel, 'Belege', path.dirname(p.beleg)), { recursive: true });
    fs.copyFileSync(path.join(belege, p.beleg), path.join(wurzel, 'Belege', p.beleg));
  }
  const html = `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><style>body{font:10pt Helvetica,sans-serif}td{border-bottom:1px solid #ccc;padding:2mm 4mm}.z{text-align:right}</style>
  <h2>Vorbereitung Anlage EÜR ${d.jahr}</h2><table>${d.zeilen.map(z => `<tr><td>Zeile ${z.zeile}</td><td>${h(z.name)}</td><td class="z">${euro(z.cent)} €</td></tr>`).join('')}
  <tr><td></td><td><b>Gewinn</b></td><td class="z"><b>${euro(d.gewinn)} €</b></td></tr></table>${d.hinweise.map(x => `<p>${h(x)}</p>`).join('')}</html>`;
  fs.copyFileSync(pdfErzeugen(html), path.join(wurzel, 'Zusammenfassung.pdf'));
  const ziel = path.join(tmp, `EUER_${d.jahr}.zip`);
  execFileSync('/usr/bin/zip', ['-qr', ziel, `EUER_${d.jahr}`], { cwd: tmp });
  return ziel;
}

module.exports = { rechnen, paket };

  },
  "./dashboard": function (module, exports, require, __dirname, process, Buffer) {
// Zahlen für die Startseite.
const R = require('./register');
const RE = require('./rechnungen');
const AB = require('./abgabe');
const A = require('./ausgaben');
const F = require('./fahrten');
const N = require('./nachweise');

function dashboard(daten, belege, heute = new Date(), projekt = '') {
  const jahr = heute.getFullYear();
  const e = AB.rechnen(daten, belege, { jahr, projekt });
  const s = RE.stammdaten(daten);
  const projektVonName = name => s.kunden.find(k => k.name === name)?.projekt;
  const tage = d => { const [t, m, j] = d.split('.'); return Math.floor((heute - new Date(j, m - 1, t)) / 864e5); };
  const offen = Object.values(R.laden(daten)?.nummern || {})
    .filter(x => x.status === 'vergeben' && !x.bezahlt && !x.storniertDurch && !x.stornoVon && (!projekt || projektVonName(x.auftraggeber) === projekt))
    .map(x => ({ nummer: x.nummer, auftraggeber: x.auftraggeber, betragCent: x.betragCent || 0, datum: x.datum, ueberfaellig: !!x.versendet && tage(x.versendet) > 14 }))
    .sort((a, b) => a.nummer - b.nummer);
  return {
    jahr, projekt, einnahmen: e.einnahmen, ausgaben: e.ausgaben, gewinn: e.gewinn, monate: e.monate, grenze: e.grenze, offen,
    entwuerfe: RE.alle(daten).rechnungen.filter(x => x.status === 'entwurf' && (!projekt || s.kunden.find(k => k.id === x.kunde)?.projekt === projekt)).length,
    ohneBeleg: A.uebersicht(daten, belege).ausgaben.filter(a => a.belegFehlt).length,
    eingang: A.eingang(belege).length,
    ohneNachweis: F.liste(daten).fahrten.filter(f => f.projekt === 'lanemo' && f.art === 'betrieblich' && !f.storniert
      && !['Route', 'Anlass'].every(art => N.liste(daten, f.id).some(d => d.startsWith(art)))).length,
  };
}

module.exports = { dashboard };

  },
  "./vorlage": function (module, exports, require, __dirname, process, Buffer) {
// Rechnung und Kostenvoranschlag als HTML; Chrome macht daraus das PDF.
// Drei Vorlagen (layout): "tabelle" = Kurstabelle mit JC-Kd.-Nr., "frei" = Brief mit Titel und Aufzählung je Leistung, "brief" = Brief für regelmäßige Aufträge.
// Zwei Farbwelten (farbe): "gold" = Dunkelgrün und Gold (Standard), "tiefsee" = Dunkelblau und Türkis wie das Programm.
const { zeileCent, summeCent } = require('./rechnungen');

const h = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const euro = c => (c / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 }) + ' €';
const zahl = n => n.toLocaleString('de-DE');
const zeilen = s => h(s).replace(/\n/g, '<br>');

const HINWEIS = 'Gemäß § 19 UStG ist in dem ausgewiesenen Betrag keine Umsatzsteuer enthalten, da ich als Kleinunternehmer im Sinne von § 19 Abs. 1 UStG von der Umsatzsteuer befreit bin.';
const UNVERBINDLICH = 'Dieser Kostenvoranschlag ist unverbindlich. Zeichnet sich eine wesentliche Überschreitung ab, informiere ich Sie vorab.';
const ZAHLUNG = 'Bitte überweisen Sie den Rechnungsbetrag innerhalb von 14 Tagen unter Angabe der Rechnungsnummer auf das unten genannte Konto.';

const FARBEN = {
  gold: { tinte: '#1a231d', leise: '#6a6a5c', linie: '#e3dfd0', akzent: '#b08d2f', tiefe: '#173d2c', fuell: '#054239', hell: '#ead9a6', klein: '#86691c', hauch: '#f6f3e8' },
  tiefsee: { tinte: '#0c1620', leise: '#516273', linie: '#d7e0e8', akzent: '#16a394', tiefe: '#12304a', fuell: '#0d2438', hell: '#c9d8e6', klein: '#087a6e', hauch: '#f1f5f8' },
};

// Die Schriften des Programms. Am Mac stecken sie in der Seite selbst (das PDF braucht sie), im Browser kommen sie vom Programm.
// Fehlen die Dateien, nimmt die Seite Helvetica.
let schriftCss;
function schriften() {
  if (schriftCss != null) return schriftCss;
  const quelle = datei => typeof document !== 'undefined' ? new URL(datei, document.baseURI).href
    : 'data:font/woff2;base64,' + require('fs').readFileSync(require('path').join(__dirname, 'web', datei)).toString('base64');
  try {
    schriftCss = [400, 500, 600, 700].map(w => `@font-face { font-family: Rubik; src: url(${quelle(`rubik-${w}.woff2`)}) format('woff2'); font-weight: ${w}; }`).join('\n  ');
  } catch { schriftCss = ''; }
  return schriftCss;
}

// Hintergrund: feine Bögen aus zwei Ecken und ein schmales Sternband am rechten Rand.
// Nur einfache Linien mit eigener Deckkraft (keine Masken, keine Muster), damit jedes PDF-Programm sie gleich zeigt.
const hintergruende = {};
function hintergrund(farbe) {
  if (hintergruende[farbe]) return hintergruende[farbe];
  const W = 595.276, H = 841.89, Y0 = 54, teile = [];
  const weich = x => { const t = Math.max(0, Math.min(1, (W - 46 - x) / 110)); return t * t * (3 - 2 * t); };
  for (let r = 30; r < 420; r += 5) {
    const o = Math.min(.9, (.3 * (1 - r / 440) + .03) * 1.5);
    teile.push(`<path stroke-opacity="${o.toFixed(3)}" d="M0 ${(H - r).toFixed(1)} A${r} ${r} 0 0 1 ${r} ${H}"/>`);
    const n = Math.max(6, Math.floor(r / 9));   // rechte obere Ecke in Stücken: Sie blendet zum Sternband hin aus
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI / 2 * i / n, a1 = Math.PI / 2 * (i + 1) / n;
      const x0 = W - r * Math.cos(a0), y0 = Y0 + r * Math.sin(a0), x1 = W - r * Math.cos(a1), y1 = Y0 + r * Math.sin(a1);
      const m = o * weich((x0 + x1) / 2);
      if (m >= .012) teile.push(`<path stroke-opacity="${m.toFixed(3)}" d="M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 0 0 ${x1.toFixed(2)} ${y1.toFixed(2)}"/>`);
    }
  }
  const c = 15, R = 12.6, q = R * .7071, k = 22 / 30;
  const stern = `M${c - q} ${c - q} h${2 * q} v${2 * q} h-${2 * q} z M${c} ${c - R} L${c + R} ${c} L${c} ${c + R} L${c - R} ${c} z M0 ${c} H${c - R} M${c + R} ${c} H30 M${c} 0 V${c - R} M${c} ${c + R} V30`;
  for (const [x, o] of [[W - 44, .22], [W - 22, .44]]) for (let z = 0; z < 39; z++)
    teile.push(`<path stroke-width="${(.5 / k).toFixed(2)}" stroke-opacity="${o}" transform="translate(${x.toFixed(2)} ${z * 22}) scale(${k.toFixed(4)})" d="${stern}"/>`);
  return hintergruende[farbe] = `<div class="wm"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" fill="none" stroke="${farbe}" stroke-width="0.4">${teile.join('')}</svg></div>`;
}

// Vorlage "frei": die Zeilen bis zum ersten Aufzählungspunkt sind der Titel, Zeilen mit •, -, – oder * werden Punkte.
function mitTitel(text) {
  const teile = String(text ?? '').split('\n').map(z => z.trim()).filter(Boolean);
  if (teile.length < 2) return zeilen(text);
  const istPunkt = z => /^[•\-–*]\s+/.test(z);
  const erster = teile.findIndex(istPunkt);
  if (erster < 0) return `<b>${h(teile[0])}</b><br>${teile.slice(1).map(h).join('<br>')}`;
  const punkte = [];
  for (const z of teile.slice(erster)) istPunkt(z) ? punkte.push(z.replace(/^[•\-–*]\s+/, '')) : punkte[punkte.length - 1] += ' ' + z;   // umbrochene Zeile gehört zum Punkt davor
  return `${erster ? `<b>${h(teile.slice(0, erster).join(' '))}</b>` : ''}<ul>${punkte.map(p => `<li>${h(p)}</li>`).join('')}</ul>`;
}

// Die Bilder (Name, Name mit Unterschrift) liegen privat im OneDrive-Datenordner (Unterschrift/), nie im öffentlichen Web-Code.
// server.js ruft bilderOrdner(DATEN) auf. Fehlt ein Bild, steht der Name als Text da (wie bisher).
let BILDER = null;
const bilderOrdner = o => { BILDER = o; };
const BILD = n => {
  try {
    const fs = require('fs'), path = require('path');
    if (!BILDER) return null;
    return 'data:image/png;base64,' + fs.readFileSync(path.join(BILDER, 'Unterschrift', n + '.png')).toString('base64');
  } catch { return null; }
};
function unterschriftBlock(r, nr, a) {
  const bild = BILD(r.unterschrift ? 'name_und_unterschrift' : 'name_allein');
  if (!bild) return `<p><br>${h(a.name)}</p>`;
  return `<div class="unter">${r.unterschrift ? unterschriftGrund(nr, r.datum) : ''}<img alt="" src="${bild}"></div>`;
}

// Feines Sternnetz genau hinter Name und Unterschrift: beginnt an der Textkante und ist so breit wie das Bild (50 mm).
// Nur einfache Linien mit eigener Deckkraft (wie der Seitenhintergrund), dazu eine winzige Zeile mit Rechnungsnummer und Datum.
function unterschriftGrund(nr, datum) {
  const W = 50, H = 37, R = 3.6, q = R * .7071, NX = 5, NY = 7, zx = (W - 2 * R) / NX, zy = (H - 2 * R) / NY, teile = [];
  const stern = (x, y) => `M${(x - q).toFixed(2)} ${(y - q).toFixed(2)} h${(2 * q).toFixed(2)} v${(2 * q).toFixed(2)} h-${(2 * q).toFixed(2)} z M${x.toFixed(2)} ${(y - R).toFixed(2)} L${(x + R).toFixed(2)} ${y.toFixed(2)} L${x.toFixed(2)} ${(y + R).toFixed(2)} L${(x - R).toFixed(2)} ${y.toFixed(2)} z`;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX - j % 2; i++) {
    const x = R + (i + (j % 2) / 2) * zx, y = R + j * zy;
    const d = Math.min(1, Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)));
    teile.push(`<path stroke-opacity="${(.2 + .38 * (1 - d)).toFixed(3)}" d="${stern(x, y)}"/>`);
  }
  const mikro = h(`${nr} · ${datum} · `).repeat(4), zeilen_ = [];
  for (let y = 3; y < H; y += 7.75) zeilen_.push(`<text x="0" y="${y.toFixed(2)}" textLength="${W}" font-size="1.05" font-family="Rubik, Helvetica, Arial, sans-serif" fill="#8b7f58" fill-opacity=".38" stroke="none" xml:space="preserve">${mikro.replace(/ · $/, '')}</text>`);
  // Die Lage steht am umgebenden div, nicht am svg: Der PDF-Baustein der Web-Version rechnet sie beim svg sonst doppelt.
  return `<div class="grund"><svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${W} ${H}" fill="none" stroke="#b9a779" stroke-width=".24">${teile.join('')}${zeilen_.join('')}</svg></div>`;
}

// Name und Berufsbezeichnung im Kopf: beide Zeilen genau gleich breit und mit erhabener Kante (zweite Zeile halb so stark).
// Als svg, weil textLength die Breite auf jedem Gerät festlegt. Maße in pt.
function kopfName(name, rolle) {
  const g1 = 15, breit = Math.round(name.length * g1 * .67), g2 = rolle ? Math.min(13.2, breit / (rolle.length * .455)) : 0;
  const zeile = (text, y, g, dick, tief) => [[1.1, 2, '#000'], [.6, 1.2, '#000'], [0, -.5, '#dccb9c'], [0, 0, '#b9a779']].map(([x, dy, farbe]) =>
    `<text x="${(x * .75 * tief).toFixed(2)}" y="${(y + dy * .75 * tief).toFixed(2)}" textLength="${breit}" font-size="${g.toFixed(2)}" font-weight="${dick}" fill="${farbe}">${h(text)}</text>`).join('');
  const hoch = rolle ? 36 : 20;
  return `<svg class="name" xmlns="http://www.w3.org/2000/svg" width="${breit + 2}pt" height="${hoch}pt" viewBox="0 0 ${breit + 2} ${hoch}" font-family="Georgia, 'Times New Roman', serif">${zeile(name, 14.5, g1, 700, 1)}${rolle ? zeile(rolle, 31, g2, 400, .5 * g2 / g1) : ''}</svg>`;
}

// Khatam-Sterne im Kopf: an beiden Rändern kaum sichtbar, zur Mitte hin ganz weg. Einfache Linien ohne Masken.
let kopfMuster_;
function kopfMuster() {
  if (kopfMuster_) return kopfMuster_;
  const W = 595.276, Z = 22, H = 66, c = 15, R = 12.6, q = R * .7071, k = Z / 30, teile = [];
  const stern = `M${c - q} ${c - q} h${2 * q} v${2 * q} h-${2 * q} z M${c} ${c - R} L${c + R} ${c} L${c} ${c + R} L${c - R} ${c} z M0 ${c} H${c - R} M${c + R} ${c} H30 M${c} 0 V${c - R} M${c} ${c + R} V30`;
  const n = Math.ceil(W / Z), x0 = (W - n * Z) / 2;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * Z, rand = Math.min(x + Z / 2, W - x - Z / 2), o = .27 * Math.pow(Math.max(0, 1 - rand / 215), 1.3);
    if (o < .012) continue;
    for (let y = 0; y < H; y += Z) teile.push(`<path stroke-opacity="${o.toFixed(3)}" transform="translate(${x.toFixed(2)} ${y}) scale(${k.toFixed(4)})" d="${stern}"/>`);
  }
  return kopfMuster_ = `<div class="muster"><svg xmlns="http://www.w3.org/2000/svg" width="${W}pt" height="${H}pt" viewBox="0 0 ${W} ${H}" fill="none" stroke="#c8b88a" stroke-width=".6">${teile.join('')}</svg></div>`;
}

function html(r, k, a) {
  const art_ = r.layout || k.layout, tabelle = art_ === 'tabelle', frei = art_ === 'frei';
  const f = FARBEN[r.farbe || k.farbe] || FARBEN.gold;
  const nr = r.nummer ?? '— Entwurf —';
  const art = r.angebot ? 'Kostenvoranschlag' : r.stornoVon ? 'Stornorechnung' : 'Rechnung';
  const zeitraum = r.angebot ? (r.gueltig ? ['Gültig bis', r.gueltig] : null) : r.von === r.bis ? ['Leistungsdatum', r.von] : ['Leistungszeitraum', `${r.von} – ${r.bis}`];
  const jc = r.positionen.some(p => p.jc);
  // Eigene Angaben neben der Nummer, eine je Zeile: „Uhrzeit: 16:00 – 18:00 Uhr“.
  const zusatz = String(r.zusatz ?? '').split('\n').map(z => z.trim()).filter(Boolean).map(z => { const i = z.indexOf(':'); return i < 0 ? [z, ''] : [z.slice(0, i).trim(), z.slice(i + 1).trim()]; });

  const meta = [[r.angebot ? 'Nummer' : 'Rechnung Nr.', nr], [r.angebot ? 'Datum' : 'Rechnungsdatum', r.datum], zeitraum, k.kundennummer ? ['Kunden-Nr.', k.kundennummer] : null, ...zusatz]
    .filter(Boolean).map(([a_, b]) => `<tr><td>${h(a_)}</td><td>${h(b)}</td></tr>`).join('');

  const rolle = a.untertitel ? `<span class="rolle">${h(a.untertitel)}</span>` : '';
  // „Ansprechpartner(in): Name" → „z. Hd. Name" (nur Anzeige; die Daten bleiben unverändert)
  const ansprech = k.ansprechperson ? 'z. Hd. ' + k.ansprechperson.replace(/^\s*Ansprechpartner(in)?\s*:?\s*/i, '').trim() : '';
  const kopf = `<div class="kopf">${kopfMuster()}${kopfName(String(a.name ?? ''), String(a.untertitel ?? ''))}<div class="kontakt">${h(a.strasse)}, ${h(a.ort)}<br>${[k.absenderEmail, a.mobil].filter(Boolean).map(h).join(' · ')}</div></div>`;
  const fuss = `<div><b>${h(a.name)}${rolle}</b>${h(a.strasse)}, ${h(a.ort)}<br>St.-Nr.: ${h(a.steuernummer)}</div>
    <div><b>Kontakt</b>${h(k.absenderEmail)}<br>Mobil: ${h(a.mobil)}</div>
    <div><b>Bankverbindung</b>${h(a.bank)}<br>Kontoinhaber: ${h(a.name)}<br>IBAN: ${h(a.iban)}<br>BIC: ${h(a.bic)}</div>`;

  const spalten = [['Pos'], ['Datum'], ['Leistung'], jc ? ['JC-Kd.-Nr.'] : null,
    ['Preis pro Einheit', 'mitte'], ['Anzahl', 'mitte'], ['Einheit', 'mitte'], ['Gesamt', 'z']].filter(Boolean);
  const positionen = r.positionen.map((p, i) => `<tr><td class="m">${i + 1}</td><td class="m">${h(p.datum)}</td><td class="fach">${frei ? mitTitel(p.leistung) : zeilen(p.leistung)}</td>
    ${jc ? `<td class="m">${h(p.jc || '-')}</td>` : ''}<td class="mitte">${euro(p.satzCent)}</td><td class="mitte">${zahl(p.anzahl)}</td><td class="mitte">${h(p.einheit)}</td><td class="z"><b>${euro(zeileCent(p))}</b></td></tr>`).join('');
  const summe = euro(summeCent(r));

  return `<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>${art} ${h(nr)}</title><style>
  ${schriften()}
  @page { size: A4; margin: 0; }
  .platz { height: 34mm; }   /* Fußzeile (ca. 24 mm samt Rand) plus 10 mm Sicherheitsabstand zur Goldlinie; die Fußzeile selbst bleibt unverändert */
  html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font: 9.2pt/1.562 Rubik, Helvetica, Arial, sans-serif; color: ${f.tinte}; margin: 0; font-variant-numeric: tabular-nums; }
  .seite { width: 100%; border-collapse: collapse; } .seite > thead > tr > td, .seite > tfoot > tr > td { padding: 0; } .seite > tbody > tr > td { padding: 0 16mm; }
  .kopf { position: relative; display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; padding: 2.4mm 16mm 3.5mm; margin-bottom: 5mm; background: ${f.fuell}; border-bottom: 3px solid; border-image: linear-gradient(to bottom, #ead9a6, ${f.akzent} 55%, #8a6c16) 1; box-shadow: 0 4px 4px -2px rgba(0,0,0,.32); }
  .kopf .name { display: block; flex: none; position: relative; margin-bottom: -.6mm; }
  .kopf .muster { position: absolute; inset: 0; overflow: hidden; } .muster svg { display: block; }
  .kopf .kontakt { position: relative; text-align: left; color: #fff; font-size: 8.5pt; font-family: Georgia, 'Times New Roman', serif; text-shadow: 0.5px 1px 0 #02221d, 0.9px 1.6px 0 #02221d; }
  footer { position: fixed; top: 297mm; transform: translateY(calc(-100% - 2mm)); left: 16mm; right: 16mm; display: grid; grid-template-columns: 1fr 1fr 1.4fr; gap: 7mm; padding-top: 3mm; border-top: 1.5px solid ${f.akzent}; font-size: 7pt; line-height: 1.55; color: ${f.leise}; white-space: nowrap; text-shadow: 0.24px 0.42px 0 #bccac2; }
  footer b { display: block; color: ${f.tiefe}; font-weight: 600; }
  footer .rolle { display: block; font-weight: 400; color: ${f.tiefe}; }
  footer > div:nth-child(2) { text-align: center; }
  footer > div:nth-child(3) { justify-self: end; text-align: right; }
  /* Ab Seite 2: 15 mm Abstand unter dem Kopf (5 mm Kopfrand + 10 mm). Auf Seite 1 zieht der negative Rand den Inhalt zurück an die alte Stelle. */
  .kopfluft { height: 10mm; } .adresse { margin-top: -10mm; }
  .adresse { display: flex; justify-content: space-between; align-items: flex-start; gap: 10mm; line-height: 1.28; color: ${f.tiefe}; }
  .an { font-size: 10pt; font-weight: 600; color: ${f.tiefe}; letter-spacing: .04em; margin-bottom: 1.5mm; }
  /* Die erste Zeile rechts (Rechnung Nr.) steht genau auf der Höhe des Auftraggeber-Namens links:
     um die Zeile "An" nach unten gerückt (10pt × 1.28 Zeilenhöhe + 1.5mm Abstand − 0.35mm Zellenpolster). */
  .meta { border-collapse: collapse; margin-top: calc(10pt * 1.28 + 1.15mm); } .meta td { padding: .35mm 0 .35mm 10mm; vertical-align: top; }
  .meta td:first-child { color: ${f.tiefe}; padding-left: 0; } .meta td:last-child { text-align: right; font-weight: 600; color: ${f.tiefe}; }
  h1 { font: 600 25pt/1 Rubik, Helvetica, Arial, sans-serif; letter-spacing: -.02em; color: ${f.fuell}; margin: 10mm 0 2.5mm; }
  p { margin: 0 0 2.5mm; }
  .pos { width: 100%; border-collapse: collapse; margin-top: 4mm; }
  .pos th { font-size: 8pt; white-space: nowrap; font-weight: 600; text-align: left; vertical-align: bottom; padding: 2.2mm 1.3mm; background: ${f.hauch}; color: ${f.tiefe}; border-bottom: 1.5px solid ${f.tiefe}; }
  .pos td { padding: 3.75mm 1.3mm; border-bottom: 1px solid ${f.linie}; vertical-align: top; }
  .pos tbody tr:last-child td { border-bottom: 1.5px solid ${f.tiefe}; }
  .pos td b { font-weight: 600; } .pos ul { margin: 1mm 0 0; padding-left: 4mm; } .pos li::marker { color: ${f.akzent}; }
  .pos tr, .pos td, .summen, .hinweis, .abschluss { break-inside: avoid; page-break-inside: avoid; }
  .m { white-space: nowrap; } .pos .z, .summen .z { text-align: right; white-space: nowrap; }
  .pos .mitte { text-align: center; white-space: nowrap; }
  /* Zeilennummern und Gesamt-Spalte in Dunkelgrün (Textfarbe der Farbwelt), fett; Zwischensumme und Umsatzsteuer ebenso */
  .pos td:first-child, .pos td.z { color: ${f.tiefe}; font-weight: 700; } .pos td.z b { font-weight: 700; }
  .summen tr:not(.end) td, .summen tr:not(.end) td:first-child { color: ${f.tiefe}; font-weight: 700; }
  .pos.tab { font-size: 8.4pt; } .pos.tab th { padding: 2.2mm 0.8mm; } .pos.tab td { padding: 1.4mm 0.8mm; } .pos.tab .fach { white-space: normal; }   /* Tabelle bleibt in der Seitenbreite: sonst verkleinert Chrome die ganze Seite */
  .summen { margin: 2.5mm 0 0 auto; border-collapse: collapse; width: 82mm; }
  .summen td { padding: 1.5mm 0; border-bottom: 1px solid ${f.linie}; } .summen td:first-child { color: ${f.leise}; }
  .summen .end td { border: 0; padding: 0; }
  .summen .end div { display: flex; justify-content: space-between; align-items: baseline; margin-top: 2mm; padding: 3mm 4mm 3.4mm; background: ${f.fuell}; box-shadow: inset 0 -2.5px 0 ${f.akzent}; color: #fff; font: 600 12.5pt Rubik, Helvetica, Arial, sans-serif; }
  .summen .end span { font: 500 9pt Rubik, Helvetica, Arial, sans-serif; color: #fff; }
  .hinweis { font-size: 8.5pt; color: ${f.tiefe}; margin: 0 0 4mm; } .summen + .hinweis { margin-top: 6mm; } .hinweis b { color: ${f.tiefe}; font-weight: 600; }
  .gruss { margin: 4mm 0 1mm; font-size: 8.5pt; color: ${f.tiefe}; }
  .unter { margin-top: 3mm; position: relative; width: 50mm; } .unter img { display: block; width: 50mm; height: auto; position: relative; }
  .unter .grund { position: absolute; left: 0; top: -1.4mm; width: 50mm; height: 37mm; } .grund svg { display: block; }
  .wm { position: fixed; top: 0; left: 0; width: 210mm; height: 297mm; z-index: -1; } .wm svg { width: 100%; height: 100%; display: block; }
  .wasser { position: fixed; top: 40%; left: 10%; font-size: 80pt; color: #d0000018; transform: rotate(-30deg); }
  </style>
  ${r.nummer ? '' : '<div class="wasser">ENTWURF</div>'}
  ${hintergrund((r.farbe || k.farbe) === 'tiefsee' ? f.akzent : '#b9a779')}
  <footer>${fuss}</footer>
  <table class="seite"><thead><tr><td>${kopf}<div class="kopfluft"></div></td></tr></thead><tfoot><tr><td><div class="platz"></div></td></tr></tfoot><tbody><tr><td>
  <div class="adresse"><div><div class="an">An</div>${zeilen(k.anschrift)}${ansprech ? '<br>' + h(ansprech) : ''}</div><table class="meta">${meta}</table></div><h1>${art}</h1>
  ${r.anrede ? `<p>${h(r.anrede)}</p>` : ''}${r.einleitung ? `<p>${zeilen(r.einleitung)}</p>` : ''}
  <table class="pos${tabelle ? ' tab' : ''}"><thead><tr>${spalten.map(([s, klasse]) => `<th${klasse ? ` class="${klasse}"` : ''}>${s}</th>`).join('')}</tr></thead><tbody>${positionen}</tbody></table>
  <div class="ende">
  <table class="summen"><tr><td>Zwischensumme</td><td class="z">${summe}</td></tr><tr><td>Umsatzsteuer (§ 19 UStG)</td><td class="z">0,00 €</td></tr>
  <tr class="end"><td colspan="2"><div><span>${r.angebot ? 'Voraussichtlicher Betrag' : 'Rechnungsbetrag'}</span>${summe}</div></td></tr></table>
  <p class="hinweis"><b>Hinweis:</b> ${HINWEIS}</p>${r.angebot ? `<p class="hinweis">${UNVERBINDLICH}</p>` : r.stornoVon ? '' : `<p class="hinweis"><b>Zahlungsbedingungen:</b> ${ZAHLUNG}</p>`}
  <div class="abschluss"><p class="gruss">Mit freundlichen Grüßen</p>${unterschriftBlock(r, nr, a)}</div>
  </div></td></tr></tbody></table><script>
/* Füllt die Seite: Reicht die Tabelle über eine Seite hinaus (oder rutschen die Summen auf die nächste Seite), wird der Zeilenabstand der Zeilen dieser Seite gleichmäßig vergrößert, bis die letzte Zeile 10 mm über der Fußzeile endet. */
(function () {
  var MM = 96 / 25.4, CUSH = 0.6 * MM, fertig = false;
  function fit() {
    var tab = document.querySelector('table.pos'); if (!tab) return;
    var rows = [].slice.call(tab.tBodies[0].rows); if (!rows.length) return;
    rows.forEach(function (r) { [].forEach.call(r.cells, function (c) { c.style.paddingTop = ''; c.style.paddingBottom = ''; }); });
    var Y = function (e) { return e.getBoundingClientRect().top + window.pageYOffset; };
    var platz = document.querySelector('.platz').offsetHeight;
    var L = 297 * MM - platz - CUSH;
    var kopf = document.querySelector('.seite > thead').offsetHeight + (tab.tHead ? tab.tHead.offsetHeight : 0);
    var tops = rows.map(Y), ende = Y(rows[rows.length - 1]) + rows[rows.length - 1].getBoundingClientRect().height;
    var h = rows.map(function (r, i) { return (i + 1 < rows.length ? tops[i + 1] : ende) - tops[i]; });
    var seiten = [], von = 0, y = tops[0];
    for (var i = 0; i < rows.length; i++) {
      if (y + h[i] > L && i > von) { seiten.push({ von: von, bis: i, rest: L - y }); von = i; y = kopf; }
      y += h[i];
    }
    var summen = document.querySelector('.summen'), brauch = summen ? summen.getBoundingClientRect().height + 2.5 * MM : 0;
    var letzte = { von: von, bis: rows.length, rest: L - y };
    if (letzte.rest < brauch) seiten.push(letzte);
    seiten.forEach(function (s) {
      var n = s.bis - s.von, d = s.rest / (2 * n); if (d <= 0) return;
      for (var i = s.von; i < s.bis; i++) [].forEach.call(rows[i].cells, function (c) {
        var cs = getComputedStyle(c);
        c.style.paddingTop = (parseFloat(cs.paddingTop) + d) + 'px'; c.style.paddingBottom = (parseFloat(cs.paddingBottom) + d) + 'px';
      });
    });
  }
  function los() { if (fertig) return; fertig = true; fit(); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(los); window.addEventListener('load', function () { setTimeout(los, 0); });
})();
</script></html>`;
}

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Erzeugt eine temporäre PDF-Datei und gibt ihren Pfad zurück.
function pdf(inhalt) {
  const fs = require('fs'), os = require('os'), path = require('path');
  const { spawnSync } = require('child_process');
  const { fehler } = require('./register');
  if (!fs.existsSync(CHROME)) throw fehler('Google Chrome fehlt, ohne ihn kann kein PDF erzeugt werden.');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rechnung-'));
  fs.writeFileSync(path.join(d, 'r.html'), inhalt);
  const ziel = path.join(d, 'r.pdf');
  spawnSync(CHROME, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(d, 'profil')}`, '--no-pdf-header-footer',
    `--print-to-pdf=${ziel}`, 'file://' + path.join(d, 'r.html')], { timeout: 40000, killSignal: 'SIGKILL' });
  if (!fs.existsSync(ziel)) throw fehler('PDF konnte nicht erzeugt werden. Bitte "PDF erzeugen" erneut versuchen.');
  return ziel;
}

module.exports = { html, pdf, bilderOrdner };

  },
  };
  const fertig = {};
  const prozess = { env: {}, hrtime: { bigint: () => BigInt(Date.now()) } };
  const puffer = { isBuffer: x => x instanceof Uint8Array, from: (d, enc) => { if (enc === 'base64') { const b = atob(d); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } return new TextEncoder().encode(String(d)); } };
  function require(name) {
    if (name === 'fs') return window.Ablage.fs;
    if (name === 'path') return window.Ablage.path;
    if (name === 'os') return { homedir: () => '/', tmpdir: () => '/tmp' };
    if (name === 'child_process') return { execFileSync() { throw window.Ablage.nurAmMac(); }, spawnSync() { throw window.Ablage.nurAmMac(); } };
    if (!module[name]) throw new Error('Modul fehlt: ' + name);
    if (!fertig[name]) {
      const m = fertig[name] = { exports: {} };
      module[name](m, m.exports, require, '/app', prozess, puffer);
    }
    return fertig[name].exports;
  }
  return { require };
})();
