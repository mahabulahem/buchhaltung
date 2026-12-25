// Erzeugt von web-bauen.js – nicht von Hand ändern.
// Oberfläche für Ausgaben (nutzt Helfer aus index.html und rechnungen-ui.js).
const dateiLesen = f => new Promise((ok, nein) => {
  const r = new FileReader();
  r.onload = () => ok({ name: f.name, base64: r.result.split(',')[1] });
  r.onerror = () => nein(new Error('Datei konnte nicht gelesen werden.'));
  r.readAsDataURL(f);
});

async function zeigeAusgaben() {
  titel('Ausgaben');
  const [d, re] = [await api('/api/ausgaben'), await api('/api/rechnungen')];
  const f = {
    datum: feld('TT.MM.JJJJ', heute()), betrag: feld('Betrag €'), haendler: feld('Händler'),
    kategorie: el('input', { type: 'text', placeholder: 'wählen oder neu eingeben', ariaLabel: 'Kategorie', autocomplete: 'off' }),
    zahlungsart: auswahl(['Karte', 'Bar', 'Überweisung', 'Lastschrift', 'PayPal'].map(z => [z, z]), 'Karte', 'Zahlungsart'),
    auftraggeber: auswahl([['', '—'], ...re.kunden.map(k => [k.name, k.name])], '', 'Auftraggeber'),
    notiz: feld('Notiz'),
    projekt: auswahl(re.projekte.map(p => [p.id, p.name]), projektFilter() || re.projekte[0].id, 'Projekt'),
  };
  f.kategorie.setAttribute('list', 'kat-liste'); // "list" ist eine readonly-Property – nur als Attribut setzen
  const datei = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.heic,.xml' });
  let id = null, eingang = null;
  const hinweis = el('p', { className: 'warn' });
  const fuellen = (a, meldetext) => {
    for (const n of ['datum', 'haendler', 'kategorie', 'zahlungsart', 'auftraggeber', 'notiz', 'projekt']) if (a[n] !== undefined) f[n].value = a[n];
    f.betrag.value = zahlText(a.betragCent ?? null);
    hinweis.textContent = meldetext;
    scrollTo(0, 0);
  };
  const speichern = knopf('Ausgabe speichern', async () => {
    const w = Object.fromEntries(Object.entries(f).map(([n, e]) => [n, e.value]));
    await api('/api/ausgabe', { ...w, id, eingang, betragCent: centAus(w.betrag), beleg: datei.files[0] ? await dateiLesen(datei.files[0]) : null });
    await zeigeAusgaben();
  });

  const liste = d.ausgaben.filter(a => !projektFilter() || a.projekt === projektFilter()).sort((a, b) => b.datum.split('.').reverse().join('').localeCompare(a.datum.split('.').reverse().join('')));
  const ohne = liste.filter(a => a.belegFehlt).length;
  // Am iPhone fotografierte Belege: haben ein Bild, aber Betrag/Händler fehlen noch. Auslesen geht nur am Mac.
  const zuLesen = typeof Web === 'undefined' ? liste.filter(a => a.beleg && (!a.betragCent || !a.haendler)).length : 0;

  // Beleg lesen (auf diesem Mac) und Formular vorausfüllen.
  const gelesen = (a, woher) => {
    for (const n of ['datum', 'haendler', 'kategorie', 'zahlungsart']) if (a[n]) f[n].value = a[n];
    if (a.betragCent) f.betrag.value = zahlText(a.betragCent);
    const doppelt = d.ausgaben.find(x => x.datum === a.datum && x.betragCent === a.betragCent);
    hinweis.textContent = `${woher} gelesen. Bitte jede Angabe prüfen.`
      + (doppelt ? ` Achtung: Am ${doppelt.datum} gibt es schon eine Ausgabe über ${euro(doppelt.betragCent)}.` : '')
      + (a.kategorie === 'Tanken (privates Auto)' ? ' Tankbeleg: wird abgelegt, zählt beim privaten Auto nicht extra (km-Pauschale).' : '');
  };
  const analysieren = async file => {
    hinweis.textContent = 'Beleg wird gelesen …';
    const t = new DataTransfer(); t.items.add(file); datei.files = t.files; datei.disabled = false; eingang = null;
    try { gelesen(await api('/api/analyse', await dateiLesen(file)), file.name); }
    catch (e) { hinweis.textContent = e.message; }
  };
  const wahlFoto = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.heic,.xml', ariaLabel: 'Beleg zum Auslesen', onchange: () => wahlFoto.files[0] && analysieren(wahlFoto.files[0]) });
  const ablage = el('div', { className: 'ablage' }, el('p', {}, el('b', { textContent: 'Rechnung oder Quittung hier hineinziehen' })),
    el('p', { className: 'klein', textContent: 'Foto oder PDF. Datum, Betrag und Händler werden auf diesem Mac ausgelesen.' }), wahlFoto);
  ablage.ondragover = e => { e.preventDefault(); ablage.classList.add('drauf'); };
  ablage.ondragleave = () => ablage.classList.remove('drauf');
  ablage.ondrop = e => { e.preventDefault(); ablage.classList.remove('drauf'); if (e.dataTransfer.files[0]) analysieren(e.dataTransfer.files[0]); };

  // Am iPhone: Beleg nur fotografieren und in den Eingang legen; ausgelesen wird später am Mac.
  const fotoEingang = el('div', { className: 'ablage' }, el('p', {}, el('b', { textContent: 'Beleg fotografieren' })),
    el('p', { className: 'klein', textContent: 'Das Foto wird gespeichert. Datum, Betrag und Händler liest du später am Mac aus („Neuer Beleg im Eingang").' }),
    el('input', { type: 'file', accept: 'image/*,.pdf', capture: 'environment', ariaLabel: 'Beleg fotografieren', onchange: async ev => {
      const file = ev.target.files[0];
      if (!file) return;
      hinweis.textContent = 'Beleg wird hochgeladen …';
      try { await api('/api/beleg-eingang', await dateiLesen(file)); hinweis.textContent = 'Beleg gespeichert. Am Mac unter „Neuer Beleg im Eingang" auslesen.'; ev.target.value = ''; }
      catch (x) { hinweis.textContent = x.message; }
    } }));

  inhalt.replaceChildren(
    el('p', {}, knopf('Mehrere auf einmal (Kontoauszug oder Beleg-Eingang)', zeigeNacherfassen)),
    typeof Web === 'undefined' ? ablage : fotoEingang,
    ...d.eingang.map(x => el('div', { className: 'box' }, 'Neuer Beleg im Eingang: ', el('a', { href: '/beleg?datei=' + encodeURIComponent('_Eingang/' + x.name), target: '_blank', textContent: x.name }), ' ', dateiKnoepfe('/beleg?datei=' + encodeURIComponent('_Eingang/' + x.name), x.name), ' ',
      typeof Web === 'undefined'
        ? knopf('Erfassen', async () => { id = null; eingang = x.name; datei.disabled = true; fuellen({ ...x, name: undefined }, 'Beleg wird gelesen …'); gelesen(await api('/api/analyse', { eingang: x.name }), x.name); })
        : el('a', { className: 'klein', href: 'http://localhost:4750', target: '_blank', textContent: 'im Mac-Programm auslesen →' }))),
    el('div', { className: 'box' }, hinweis,
      el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Datum', f.datum), beschriftet('Betrag', f.betrag), beschriftet('Händler', f.haendler),
        beschriftet('Projekt', f.projekt), beschriftet('Kategorie', f.kategorie), beschriftet('Zahlungsart', f.zahlungsart), beschriftet('Auftraggeber (optional)', f.auftraggeber), beschriftet('Notiz', f.notiz), beschriftet('Beleg (Foto/PDF)', datei),
        el('datalist', { id: 'kat-liste' }, ...d.kategorien.map(k => el('option', { value: k })))),
      el('p', { className: 'klein', textContent: 'Kategorie: aus der Liste wählen oder einfach neu eintippen. Fahrten mit dem eigenen Auto bitte nur im Fahrtenbuch erfassen (0,30 € je km decken Tanken usw. ab).' }),
      el('p', {}, speichern)),
    el('p', {}, el('b', { textContent: `${liste.length} Ausgaben · ${euro(liste.reduce((s, a) => s + a.betragCent, 0))}` }),
      ohne ? el('span', { className: 'warn', textContent: ` · ${ohne} ohne Beleg` }) : null,
      zuLesen ? el('span', { className: 'klein', textContent: ` · ${zuLesen} Beleg(e) vom iPhone zum Auslesen` }) : null),
    el('table', {}, el('tr', {}, ...['Datum', 'Händler', 'Kategorie', 'Betrag', 'Beleg', ''].map(t => el('th', { textContent: t }))),
      ...liste.map(a => el('tr', {},
        el('td', { textContent: a.datum }),
        el('td', {}, a.haendler, el('div', { className: 'klein', textContent: [a.auftraggeber, a.notiz].filter(Boolean).join(' · ') })),
        el('td', { textContent: a.kategorie }),
        el('td', { textContent: euro(a.betragCent) }),
        el('td', {}, a.beleg ? el('span', {}, el('a', { href: '/beleg?datei=' + encodeURIComponent(a.beleg), target: '_blank', textContent: 'ansehen' }), ' ', dateiKnoepfe('/beleg?datei=' + encodeURIComponent(a.beleg), a.beleg.split('/').pop())) : null,
          a.belegFehlt ? el('span', { className: 'warn', textContent: ' fehlt' }) : null),
        el('td', {}, a.rechnung ? el('div', { className: 'klein', textContent: `auf Rechnung: ${a.rechnung}` }) : null,
          (typeof Web === 'undefined' && a.beleg && (!a.betragCent || !a.haendler))
            ? knopf('Beleg auslesen', async () => { id = a.id; eingang = null; datei.disabled = true; fuellen(a, 'Beleg wird gelesen …'); gelesen(await api('/api/beleg-lesen', { id: a.id }), 'Beleg'); })
            : null,
          knopf('Ändern', async () => { id = a.id; eingang = null; datei.disabled = !!a.beleg && !a.belegFehlt; fuellen(a, 'Ausgabe wird geändert.'); }),
          a.rechnung ? null : knopf('Löschen', async () => {
            if (confirm('Eintrag löschen? Die Belegdatei bleibt im Ordner.')) { await api('/api/ausgabe-loeschen', { id: a.id }); await zeigeAusgaben(); }
          }))))));
}
document.getElementById('tab-ausgaben').onclick = e => { aktuell = zeigeAusgaben; tun(e.target, zeigeAusgaben); };

// ---------- Mehrere Ausgaben auf einmal: Kontoauszug einlesen oder alle Belege im Eingang ----------

// Zerlegt eine CSV-Datei (Komma, Semikolon oder Tabulator; Anführungszeichen werden beachtet).
function csvZeilen(roh) {
  const t = String(roh).replace(/^\uFEFF/, '');
  const kopf = t.split(/\r?\n/).find(z => z.trim()) || '';
  const trenner = [';', '\t', ','].map(c => [c, kopf.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const zeilen = [];
  let feld = '', zeile = [], inAnf = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inAnf) { if (c !== '"') feld += c; else if (t[i + 1] === '"') { feld += '"'; i++; } else inAnf = false; continue; }
    if (c === '"') inAnf = true;
    else if (c === trenner) { zeile.push(feld); feld = ''; }
    else if (c === '\n') { zeile.push(feld); zeilen.push(zeile); zeile = []; feld = ''; }
    else if (c !== '\r') feld += c;
  }
  if (feld !== '' || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  return zeilen.filter(z => z.some(x => x.trim()));
}

const SPALTE = {
  datum: /buchung|buchungstag|^datum|valuta|wertstellung|completed|started|^date/i,
  betrag: /betrag|umsatz|^amount|soll|^wert$/i,
  empfaenger: /beg.{0,2}nstigter|empf[äa]nger|zahlungspartner|^partner|^name$|description|beschreibung/i,
  zweck: /verwendungszweck|buchungstext|referenz/i,
};

// "1.234,56" oder "-1234.56" → Cent (negativ = Ausgabe).
function centAusZeile(s) {
  const roh = String(s).replace(/\u2212/g, '-').replace(/[^0-9,.-]/g, '');
  if (!/\d/.test(roh)) return null;
  const deutsch = /,\d{1,2}$/.test(roh);
  const n = Number(deutsch ? roh.replace(/\./g, '').replace(',', '.') : roh.replace(/,/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

function datumAusZeile(s) {
  const d = String(s).trim();
  let m = /(\d{4})-(\d{2})-(\d{2})/.exec(d);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  m = /(\d{1,2})[.\/](\d{1,2})[.\/](\d{2,4})/.exec(d);
  if (m) return `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}.${m[3].length === 2 ? '20' + m[3] : m[3]}`;
  return '';
}

// Aus einem Kontoauszug werden Vorschläge: nur Abbuchungen, Datum und Betrag und ein Text als Händler.
function ausKontoauszug(roh) {
  const zeilen = csvZeilen(roh);
  let kopf = -1, spalten = null;
  for (let i = 0; i < Math.min(zeilen.length, 15); i++) {
    const z = zeilen[i];
    const w = { datum: z.findIndex(x => SPALTE.datum.test(x)), betrag: z.findIndex(x => SPALTE.betrag.test(x)),
      empfaenger: z.findIndex(x => SPALTE.empfaenger.test(x)), zweck: z.findIndex(x => SPALTE.zweck.test(x)) };
    if (w.datum >= 0 && w.betrag >= 0) { kopf = i; spalten = w; break; }
  }
  if (kopf < 0) throw new Error('In dieser Datei sind keine Spalten für Datum und Betrag zu finden. Bitte den Kontoauszug als CSV herunterladen.');
  const posten = [];
  for (const z of zeilen.slice(kopf + 1)) {
    const datum = datumAusZeile(z[spalten.datum] || ''), cent = centAusZeile(z[spalten.betrag] || '');
    if (!datum || cent == null || cent >= 0) continue;   // Eingänge gehören nicht zu den Ausgaben
    const wer = (spalten.empfaenger >= 0 ? z[spalten.empfaenger] : '').trim();
    const warum = (spalten.zweck >= 0 ? z[spalten.zweck] : '').trim();
    const ersatz = z.filter(x => x && !/^[\d.,\s€-]+$/.test(x)).sort((a, b) => b.length - a.length)[0] || '';
    posten.push({ datum, betragCent: -cent, haendler: (wer || warum || ersatz).slice(0, 60),
      notiz: wer && warum ? warum.slice(0, 120) : '', kategorie: '', zahlungsart: 'Lastschrift' });
  }
  if (!posten.length) throw new Error('In dieser Datei stehen keine Abbuchungen.');
  return posten;
}

// Die Prüfliste: jede Zeile kann geändert oder abgewählt werden. Gespeichert wird erst am Schluss.
async function zeigeNacherfassen() {
  titel('Mehrere Ausgaben auf einmal');
  const d = await api('/api/ausgaben'), re = await api('/api/rechnungen');
  const hinweis = el('p', { className: 'warn' });
  const tabelle = el('tbody');
  let zeilen = [];

  const sammelKat = el('input', { type: 'text', placeholder: 'Kategorie für alle Zeilen', ariaLabel: 'Kategorie für alle Zeilen', autocomplete: 'off' });
  sammelKat.setAttribute('list', 'kat-liste');
  const sammelProjekt = auswahl(re.projekte.map(p => [p.id, p.name]), projektFilter() || re.projekte[0].id, 'Projekt für alle Zeilen');

  const zeichnen = () => {
    tabelle.replaceChildren(...zeilen.map(z => el('tr', {},
      el('td', {}, z.dabei), el('td', {}, z.datum), el('td', {}, z.haendler), el('td', {}, z.betrag), el('td', {}, z.kategorie),
      el('td', { className: 'klein', textContent: z.eingang || '' }))));
  };

  const uebernehmen = (posten, woher) => {
    zeilen = posten.map(p => {
      const kategorie = el('input', { type: 'text', value: p.kategorie || '', ariaLabel: 'Kategorie', autocomplete: 'off' });
      kategorie.setAttribute('list', 'kat-liste');
      return {
        eingang: p.eingang || '',
        dabei: el('input', { type: 'checkbox', checked: true, ariaLabel: 'übernehmen' }),
        datum: feld('TT.MM.JJJJ', p.datum || ''), haendler: feld('Händler', p.haendler || ''),
        betrag: feld('Betrag €', zahlText(p.betragCent ?? null)), kategorie,
        zahlungsart: p.zahlungsart || 'Karte',
      };
    });
    hinweis.textContent = `${zeilen.length} Zeile(n) aus ${woher}. Bitte durchgehen, Kategorie setzen und dann übernehmen.`;
    zeichnen();
    scrollTo(0, 0);
  };

  const csvFeld = el('input', { type: 'file', accept: '.csv,.txt', onchange: async ev => {
    const datei = ev.target.files[0];
    if (!datei) return;
    try { uebernehmen(ausKontoauszug(await datei.text()), 'dem Kontoauszug'); }
    catch (e) { hinweis.textContent = e.message; }
    ev.target.value = '';
  } });

  const belegeLesen = typeof Web === 'undefined'
    ? knopf('Alle Belege im Eingang lesen', async () => {
        hinweis.textContent = 'Die Belege werden gelesen – das dauert einen Moment.';
        const a = await api('/api/eingang-lesen', {});
        if (!a.posten.length) { hinweis.textContent = 'Im Eingang liegt kein Beleg.'; return; }
        uebernehmen(a.posten, 'dem Beleg-Eingang');
      })
    : el('p', { className: 'klein', textContent: 'Belege lesen geht nur am Mac. Hier können Sie einen Kontoauszug einlesen.' });

  const speichern = knopf('Alle markierten übernehmen', async () => {
    const posten = zeilen.filter(z => z.dabei.checked).map(z => ({
      datum: z.datum.value.trim(), haendler: z.haendler.value.trim(), betragCent: centAus(z.betrag.value),
      kategorie: z.kategorie.value.trim() || sammelKat.value.trim(), zahlungsart: z.zahlungsart,
      projekt: sammelProjekt.value, eingang: z.eingang || undefined,
    }));
    if (!posten.length) { hinweis.textContent = 'Es ist keine Zeile markiert.'; return; }
    const a = await api('/api/ausgaben-mehrere', { posten });
    meldung.textContent = `${a.eingetragen} Ausgabe(n) eingetragen.`;
    await zeigeAusgaben();
  });

  inhalt.replaceChildren(
    el('p', { textContent: 'Für ein ganzes Jahr auf einmal: Kontoauszug als CSV einlesen, oder alle Belege im Eingang lesen lassen. Nichts wird gespeichert, bevor Sie es durchgesehen haben.' }),
    el('div', { className: 'box' }, beschriftet('Kontoauszug (CSV)', csvFeld), belegeLesen),
    el('div', { className: 'box' }, beschriftet('Kategorie für alle Zeilen ohne eigene', sammelKat), beschriftet('Projekt für alle Zeilen', sammelProjekt),
      el('datalist', { id: 'kat-liste' }, ...d.kategorien.map(k => el('option', { value: k })))),
    hinweis,
    el('table', {}, el('thead', {}, el('tr', {}, ...['', 'Datum', 'Händler', 'Betrag', 'Kategorie', 'Beleg'].map(t => el('th', { textContent: t })))), tabelle),
    el('p', {}, speichern, ' ', knopf('Zurück', zeigeAusgaben)));
}
