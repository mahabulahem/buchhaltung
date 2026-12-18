// Ansicht: Übersicht, Rechnungen, Ausgaben (in diesem Schritt nur lesen).
(() => {
  const inhalt = document.getElementById('inhalt');
  const el = (tag, attrs = {}, ...kinder) => { const e = Object.assign(document.createElement(tag), attrs); e.append(...kinder.filter(k => k !== null && k !== '')); return e; };
  const euro = c => (c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const zeile = (oben, rechts, unten) => el('li', {}, el('div', {}, el('b', { textContent: oben }), el('b', { textContent: rechts })), el('small', { textContent: unten }));
  const kachel = (titel, wert) => el('div', { className: 'kachel' }, el('small', { textContent: titel }), el('strong', { textContent: wert }));
  const sortDatum = d => d.split('.').reverse().join('');

  let daten, ansicht = 'uebersicht';

  function zeigen() {
    const rechnungen = Object.values(daten.nummern?.nummern || {}).filter(e => e.status === 'vergeben').sort((a, b) => b.nummer - a.nummer);
    const ausgaben = [...(daten.ausgaben?.ausgaben || [])].sort((a, b) => sortDatum(b.datum).localeCompare(sortDatum(a.datum)));
    const offen = rechnungen.filter(e => !e.bezahlt && !e.storniertDurch && !e.stornoVon);
    const jahr = String(new Date().getFullYear());
    const summe = liste => liste.reduce((s, x) => s + x, 0);
    const rechnung = e => zeile(`${e.nummer} · ${e.auftraggeber}`, euro(e.betragCent || 0), `${e.datum} · ${e.bezahlt ? 'bezahlt ' + e.bezahlt : e.versendet ? 'offen, versendet ' + e.versendet : 'offen'}`);
    const seiten = {
      uebersicht: () => [
        el('div', { className: 'kacheln' },
          kachel(`Eingegangen ${jahr}`, euro(summe(rechnungen.filter(e => e.bezahlt?.endsWith(jahr)).map(e => e.bezahltCent || 0)))),
          kachel(`Offen (${offen.length})`, euro(summe(offen.map(e => e.betragCent || 0)))),
          kachel(`Ausgaben ${jahr}`, euro(summe(ausgaben.filter(a => a.datum.endsWith(jahr)).map(a => a.betragCent))))),
        el('h2', { textContent: 'Offene Rechnungen' }), el('ul', {}, ...offen.map(rechnung))],
      rechnungen: () => [el('ul', {}, ...rechnungen.map(rechnung))],
      ausgaben: () => [el('ul', {}, ...ausgaben.map(a => zeile(a.haendler || a.kategorie, euro(a.betragCent), `${a.datum} · ${a.kategorie}`)))],
    };
    for (const b of document.querySelectorAll('nav button')) b.classList.toggle('aktiv', b.dataset.seite === ansicht);
    inhalt.replaceChildren(...seiten[ansicht]());
  }

  const meldung = (text, ...knoepfe) => inhalt.replaceChildren(el('p', { textContent: text }), ...knoepfe);
  const knopf = (text, aktion) => el('button', { className: 'haupt', textContent: text, onclick: aktion });

  async function laden() {
    meldung('Lade aus OneDrive …');
    const [nummern, ausgaben] = await Promise.all([OneDrive.json('nummern.json'), OneDrive.json('ausgaben.json')]);
    if (!nummern) return meldung(`Keine Daten gefunden in OneDrive/${CONFIG.ordner}.`, knopf('Erneut versuchen', start), knopf('Abmelden', Auth.abmelden));
    daten = { nummern, ausgaben };
    document.querySelector('nav').hidden = false;
    zeigen();
  }

  async function start() {
    try {
      if (!CONFIG.clientId) return meldung('Noch nicht eingerichtet: Die Anwendungs-ID fehlt in config.js.');
      await Auth.rueckkehr();
      if (!await Auth.token()) return meldung('Die Daten liegen in deinem OneDrive.', knopf('Mit Microsoft anmelden', Auth.anmelden));
      await laden();
    } catch (e) {
      meldung(e.message, knopf('Erneut versuchen', start), knopf('Neu anmelden', Auth.anmelden));
    }
  }

  for (const b of document.querySelectorAll('nav button')) b.onclick = () => { ansicht = b.dataset.seite; zeigen(); };
  // Beim Zurückkehren in die App den neuesten Stand holen.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && daten) laden().catch(e => meldung(e.message, knopf('Erneut versuchen', start))); });
  window.App = { zeige: d => { daten = d; document.querySelector('nav').hidden = false; zeigen(); } };
  start();
})();
