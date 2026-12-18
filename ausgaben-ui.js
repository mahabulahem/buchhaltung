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
    kategorie: auswahl([['', '— wählen —'], ...d.kategorien.map(k => [k, k])], '', 'Kategorie'),
    zahlungsart: auswahl(['Karte', 'Bar', 'Überweisung', 'Lastschrift', 'PayPal'].map(z => [z, z]), 'Karte', 'Zahlungsart'),
    auftraggeber: auswahl([['', '—'], ...re.kunden.map(k => [k.name, k.name])], '', 'Auftraggeber'),
    notiz: feld('Notiz'),
    projekt: auswahl(re.projekte.map(p => [p.id, p.name]), projektFilter() || re.projekte[0].id, 'Projekt'),
  };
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

  inhalt.replaceChildren(
    ablage,
    ...d.eingang.map(x => el('div', { className: 'box' }, 'Neuer Beleg im Eingang: ', el('a', { href: '/beleg?datei=' + encodeURIComponent('_Eingang/' + x.name), target: '_blank', textContent: x.name }), ' ',
      knopf('Erfassen', async () => { id = null; eingang = x.name; datei.disabled = true; fuellen({ ...x, name: undefined }, 'Beleg wird gelesen …'); gelesen(await api('/api/analyse', { eingang: x.name }), x.name); }))),
    el('div', { className: 'box' }, hinweis,
      el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Datum', f.datum), beschriftet('Betrag', f.betrag), beschriftet('Händler', f.haendler),
        beschriftet('Projekt', f.projekt), beschriftet('Kategorie', f.kategorie), beschriftet('Zahlungsart', f.zahlungsart), beschriftet('Auftraggeber (optional)', f.auftraggeber), beschriftet('Notiz', f.notiz), beschriftet('Beleg (Foto/PDF)', datei)),
      el('p', { className: 'klein', textContent: 'Fahrten mit dem eigenen Auto bitte nur im Fahrtenbuch erfassen (0,30 € je km decken Tanken usw. ab).' }),
      el('p', {}, speichern, ' ', knopf('Neue Kategorie', async () => {
        const n = prompt('Name der neuen Kategorie:');
        if (n) { await api('/api/kategorie', { name: n }); await zeigeAusgaben(); }
      }))),
    el('p', {}, el('b', { textContent: `${liste.length} Ausgaben · ${euro(liste.reduce((s, a) => s + a.betragCent, 0))}` }),
      ohne ? el('span', { className: 'warn', textContent: ` · ${ohne} ohne Beleg` }) : null),
    el('table', {}, el('tr', {}, ...['Datum', 'Händler', 'Kategorie', 'Betrag', 'Beleg', ''].map(t => el('th', { textContent: t }))),
      ...liste.map(a => el('tr', {},
        el('td', { textContent: a.datum }),
        el('td', {}, a.haendler, el('div', { className: 'klein', textContent: [a.auftraggeber, a.notiz].filter(Boolean).join(' · ') })),
        el('td', { textContent: a.kategorie }),
        el('td', { textContent: euro(a.betragCent) }),
        el('td', {}, a.beleg ? el('a', { href: '/beleg?datei=' + encodeURIComponent(a.beleg), target: '_blank', textContent: 'ansehen' }) : null,
          a.belegFehlt ? el('span', { className: 'warn', textContent: ' fehlt' }) : null),
        el('td', {}, a.rechnung ? el('div', { className: 'klein', textContent: `auf Rechnung: ${a.rechnung}` }) : null,
          knopf('Ändern', async () => { id = a.id; eingang = null; datei.disabled = !!a.beleg && !a.belegFehlt; fuellen(a, 'Ausgabe wird geändert.'); }),
          a.rechnung ? null : knopf('Löschen', async () => {
            if (confirm('Eintrag löschen? Die Belegdatei bleibt im Ordner.')) { await api('/api/ausgabe-loeschen', { id: a.id }); await zeigeAusgaben(); }
          }))))));
}
document.getElementById('tab-ausgaben').onclick = e => { aktuell = zeigeAusgaben; tun(e.target, zeigeAusgaben); };
