// Erzeugt von web-bauen.js – nicht von Hand ändern.
// Startseite: was ist offen, wie läuft das Jahr.
async function zeigeDashboard() {
  const proj = projektFilter();
  titel('Übersicht' + (proj ? ' · ' + projektWahl.options[projektWahl.selectedIndex].text : ''));
  const d = await api('/api/dashboard?projekt=' + encodeURIComponent(proj));
  const gehe = id => () => document.getElementById(id).click();
  const zahlZeile = (name, wert, zusatz) => el('div', {}, el('span', { textContent: name }), el('strong', { textContent: wert }), el('small', { textContent: zusatz }));
  const summeOffen = d.offen.reduce((s, x) => s + x.betragCent, 0), spaet = d.offen.filter(x => x.ueberfaellig).length;

  const aufgaben = [
    [spaet, 'überfällige Rechnung(en)', 'tab-nummern'], [d.entwuerfe, 'Rechnungsentwurf/-entwürfe', 'tab-rechnungen'],
    [d.eingang, 'neue Belege im Eingang', 'tab-ausgaben'], [d.ohneBeleg, 'Ausgabe(n) ohne Beleg', 'tab-ausgaben'],
    [d.ohneNachweis, 'LaNeMo-Fahrt(en) ohne vollständige Nachweise', 'tab-fahrten'],
  ].filter(a => a[0]);

  const anteil = Math.min(100, d.grenze.laufend / d.grenze.grenzeVorjahr * 100);
  inhalt.replaceChildren(
    el('div', { className: 'schnell' },
      knopf('Neue Rechnung', async () => { gehe('tab-rechnungen')(); await zeigeRechnungen(); bearbeitenNeu(); }),
      knopf('Beleg erfassen', async () => gehe('tab-ausgaben')()),
      knopf('Fahrt eintragen', async () => gehe('tab-fahrten')())),
    el('div', { className: 'kennzahlen' },
      zahlZeile(`Einnahmen ${d.jahr}`, euro(d.einnahmen), 'eingegangene Zahlungen'),
      zahlZeile('Ausgaben', euro(d.ausgaben), 'laut EÜR'),
      zahlZeile('Gewinn', euro(d.gewinn), 'Einnahmen − Ausgaben'),
      zahlZeile('Offen', euro(summeOffen), `${d.offen.length} Rechnung(en)`)),
    el('div', { className: 'spalten' },
      el('section', { className: 'box breit' }, el('h2', { textContent: `Monate ${d.jahr}` }), monatsDiagramm(d.monate)),
      el('section', { className: 'box' }, el('h2', { textContent: 'Zu erledigen' }),
        ...(aufgaben.length ? aufgaben.map(([n, text, ziel]) => el('button', { type: 'button', className: 'aufgabe', onclick: gehe(ziel) }, el('b', { textContent: n }), ' ' + text)) : [el('p', { className: 'klein', textContent: 'Nichts offen.' })]),
        ...(proj ? [] : [
          el('h2', { textContent: 'Kleinunternehmergrenze' }),
          el('div', { className: 'balken' + (anteil > 80 ? ' knapp' : ''), role: 'img', ariaLabel: `${Math.round(anteil)} Prozent` }, el('i', { style: `width:${anteil}%` })),
          el('p', { className: 'klein', textContent: `${euro(d.grenze.laufend)} von ${euro(d.grenze.grenzeVorjahr)} eingegangen` })]))),
    el('section', { className: 'box' }, el('h2', { textContent: 'Offene Rechnungen' }),
      d.offen.length ? el('table', {}, el('tr', {}, ...['Nr.', 'Auftraggeber', 'Datum', 'Betrag', ''].map((t, i) => el('th', { textContent: t, className: i === 3 ? 'z' : '' }))),
        ...d.offen.map(x => el('tr', {}, el('td', { textContent: x.nummer }), el('td', { textContent: x.auftraggeber }), el('td', { textContent: x.datum }),
          el('td', { className: 'z', textContent: euro(x.betragCent) }), el('td', {}, x.ueberfaellig ? el('span', { className: 'marke spaet', textContent: 'überfällig' }) : null))))
        : el('p', { className: 'klein', textContent: 'Alle Rechnungen sind als bezahlt markiert.' })));
}

// Gruppierte Säulen: Einnahmen und Ausgaben je Monat.
function monatsDiagramm(monate) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs, ...kinder) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kinder); return e; };
  const namen = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  const max = Math.max(10000, ...monate.flatMap(m => [m.einnahmen, m.ausgaben]));
  const stufe = [1, 2, 2.5, 5, 10].map(f => f * 10 ** Math.floor(Math.log10(max / 4))).find(s => s * 4 >= max);
  const y = v => 190 - v / (stufe * 4) * 170;
  const tipp = el('p', { className: 'klein', textContent: 'Mit der Maus über einen Monat fahren.' });
  const saeule = (x, wert, klasse) => wert > 0 ? svg('path', { class: klasse, d: `M${x} 190V${Math.min(186, y(wert)) + 4}q0-4 4-4h10q4 0 4 4V190z` }) : '';
  const bild = svg('svg', { viewBox: '0 0 620 215', class: 'diagramm', role: 'img', 'aria-label': 'Einnahmen und Ausgaben je Monat' },
    ...[0, 1, 2, 3, 4].flatMap(i => [svg('line', { x1: 48, x2: 620, y1: y(stufe * i), y2: y(stufe * i), class: 'raster' }),
      svg('text', { x: 42, y: y(stufe * i) + 3, 'text-anchor': 'end' }, (stufe * i / 100).toLocaleString('de-DE'))]),
    ...monate.map((m, i) => {
      const x = 48 + i * 47.6;
      const g = svg('g', { class: 'monat', tabindex: 0 }, svg('rect', { x, y: 10, width: 47.6, height: 182, class: 'flaeche' }),
        saeule(x + 4, m.einnahmen, 's1'), saeule(x + 25, m.ausgaben, 's2'), svg('text', { x: x + 23.8, y: 208, 'text-anchor': 'middle' }, namen[i]));
      const zeigen = () => { tipp.textContent = `${namen[i]}: Einnahmen ${euro(m.einnahmen)} · Ausgaben ${euro(m.ausgaben)}`; };
      g.addEventListener('mouseenter', zeigen); g.addEventListener('focus', zeigen);
      return g;
    }));
  return el('div', {}, el('p', { className: 'legende' }, el('span', { className: 's1', textContent: 'Einnahmen' }), el('span', { className: 's2', textContent: 'Ausgaben' })),
    bild, tipp, el('details', {}, el('summary', { textContent: 'Als Tabelle' }),
      el('table', {}, ...monate.map((m, i) => el('tr', {}, el('td', { textContent: namen[i] }), el('td', { className: 'z', textContent: euro(m.einnahmen) }), el('td', { className: 'z', textContent: euro(m.ausgaben) }))))));
}

document.getElementById('tab-start').onclick = e => { aktuell = zeigeDashboard; tun(e.target, zeigeDashboard); };
aktuell = zeigeDashboard;
projekteLaden().catch(e => { meldung.textContent = e.message; }).then(async () => {
  // Vor dem Erstimport führt die Startseite direkt zum Einlesen.
  const s = await api('/api/stand');
  if (s.importiert) await zeigeDashboard();
  else { document.getElementById('tab-nummern').click(); }
}).catch(e => { meldung.textContent = e.message; });
