// Erzeugt von web-bauen.js – nicht von Hand ändern.
// Übersicht und EÜR-Vorbereitung.
async function zeigeAbgabe(werte = {}) {
  titel('EÜR & Abgabe');
  const w = { jahr: String(new Date().getFullYear()), telefonProzent: '100', homeofficeTage: '0', ...werte };
  const d = await api('/api/abgabe?' + new URLSearchParams(w));
  const jahr = feld('Jahr', w.jahr), tel = feld('%', w.telefonProzent), home = feld('Tage', w.homeofficeTage);
  const neu = () => ({ jahr: jahr.value, telefonProzent: tel.value, homeofficeTage: home.value });
  const tabelle = (kopf, zeilen) => el('table', {}, el('tr', {}, ...kopf.map(t => el('th', { textContent: t }))),
    ...zeilen.map(z => el('tr', {}, ...z.map(t => el('td', { textContent: t })))));
  const monate = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  inhalt.replaceChildren(
    el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Jahr', jahr), beschriftet('Telefon/Internet beruflich (%)', tel), beschriftet('Homeoffice-Tage', home),
      knopf('Berechnen', async () => zeigeAbgabe(neu()))),
    el('div', { className: 'box' }, el('div', { textContent: `Gewinn ${d.jahr}` }), el('div', { className: 'gross', textContent: euro(d.gewinn) }),
      el('div', { textContent: `Einnahmen ${euro(d.einnahmen)} − Ausgaben ${euro(d.ausgaben)}` })),
    el('div', { className: 'box' }, el('b', { textContent: 'Kleinunternehmergrenze' }),
      el('div', { textContent: `Eingegangen ${d.jahr - 1}: ${euro(d.grenze.vorjahr)} (Grenze ${euro(d.grenze.grenzeVorjahr)})` }),
      el('div', { textContent: `Eingegangen ${d.jahr}: ${euro(d.grenze.laufend)} (laufendes Jahr höchstens ${euro(d.grenze.grenzeLaufend)})` }),
      el('div', { className: 'warn', textContent: d.grenze.warnung })),
    ...d.hinweise.map(t => el('p', { className: 'warn', textContent: t })),
    el('h2', { textContent: 'Werte für die Anlage EÜR' }),
    tabelle(['Zeile', 'Bezeichnung', 'Betrag'], d.zeilen.map(z => [z.zeile, z.name, euro(z.cent)])),
    el('div', { className: 'box' }, el('b', { textContent: 'So geben Sie ab' }),
      el('ol', {}, ...['Alle Zahlungen (Reiter „Nummern“) und Ausgaben prüfen.', 'Paket herunterladen (Zusammenfassung, CSV, Belege).',
        'Auf elster.de anmelden und die Anlage EÜR zur Einkommensteuererklärung öffnen.', 'Die Beträge in die genannten Zeilen eintragen, prüfen und selbst absenden.']
        .map(t => el('li', { textContent: t }))),
      el('a', { href: 'https://www.elster.de', target: '_blank', rel: 'noopener', textContent: 'Mein ELSTER öffnen' }), ' ',
      knopf('Paket (ZIP) herunterladen', async () => { Web.oeffnen('/euer.zip?' + new URLSearchParams(neu())); })),
    el('h2', { textContent: 'Monate' }),
    tabelle(['Monat', 'Einnahmen', 'Ausgaben', 'Überschuss'], d.monate.map((m, i) => [monate[i], euro(m.einnahmen), euro(m.ausgaben), euro(m.einnahmen - m.ausgaben)])));
}
document.getElementById('tab-abgabe').onclick = e => { aktuell = zeigeAbgabe; tun(e.target, () => zeigeAbgabe()); };
