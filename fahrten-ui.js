// Erzeugt von web-bauen.js – nicht von Hand ändern.
// Oberfläche Fahrtenbuch.
// Nachweise zu einer Fahrt: Screenshot der Route und Einladung/Flyer, per Datei oder Einfügen (Cmd+V).
function nachweiseDialog(fahrt) {
  const dialog = el('dialog', { className: 'box', style: 'width:min(620px,92vw);background:Canvas' });
  const karte = 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: 1, origin: fahrt.start, destination: fahrt.ziel, travelmode: 'driving' });
  const art = auswahl([['route', 'Route mit Kilometern'], ['anlass', 'Einladung / Flyer / E-Mail']], fahrt.anlagen.some(a => a.startsWith('Route')) ? 'anlass' : 'route', 'Art');
  const inhaltD = el('div');
  const hochladen = async datei => {
    await api('/api/nachweis', { id: fahrt.id, art: art.value, ...(await dateiLesen(datei)) });
    art.value = 'anlass';
    await neu();
  };
  const neu = async () => {
    const f = (await api('/api/fahrten')).fahrten.find(x => x.id === fahrt.id);
    fahrt.anlagen = f.anlagen;
    inhaltD.replaceChildren(...f.anlagen.map(d => el('p', {},
      el('a', { href: `/nachweis?id=${f.id}&datei=${encodeURIComponent(d)}`, target: '_blank', textContent: d }), ' ', dateiKnoepfe(`/nachweis?id=${f.id}&datei=${encodeURIComponent(d)}`, d), ' ',
      knopf('entfernen', async () => { await api('/api/nachweis-entfernen', { id: f.id, datei: d }); await neu(); }))),
      f.anlagen.length ? '' : el('p', { className: 'klein', textContent: 'Noch keine Nachweise.' }));
  };
  const fehler = el('p', { className: 'fehler' });
  const sicher = async datei => { fehler.textContent = ''; try { await hochladen(datei); } catch (e) { fehler.textContent = e.message; } };
  const datei = el('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg,.heic', onchange: async () => { if (datei.files[0]) await sicher(datei.files[0]); datei.value = ''; } });
  dialog.onpaste = e => {
    const bild = [...e.clipboardData.files].find(f => f.type.startsWith('image/'));
    if (bild) { e.preventDefault(); sicher(bild); }
  };
  dialog.onclose = () => { dialog.remove(); zeigeFahrten(); };
  dialog.append(el('b', { textContent: `Nachweise: ${fahrt.datum}, ${fahrt.start} → ${fahrt.ziel}` }),
    el('ol', {}, el('li', {}, el('a', { href: karte, target: '_blank', rel: 'noopener', textContent: 'Route in Google Maps öffnen' })),
      el('li', { textContent: 'Cmd + Ctrl + Shift + 4 drücken, den Bereich mit den Kilometern markieren.' }),
      el('li', { textContent: 'Hier Cmd + V drücken. Danach genauso die Einladung oder den Flyer (oder unten als Datei wählen).' })),
    el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Was wird hinzugefügt?', art), beschriftet('Datei', datei)),
    fehler, inhaltD, el('button', { type: 'button', textContent: 'Fertig', onclick: () => dialog.close() }));
  document.body.append(dialog);
  dialog.showModal();
  neu();
}

// Häufige Strecken aus früheren Fahrten: je Start+Ziel die neueste, häufigste zuerst.
function strecken(fahrten) {
  const map = new Map();
  for (const x of [...fahrten].sort((a, b) => a.nr - b.nr)) {
    if (x.storniert || x.art !== 'betrieblich') continue;
    const k = x.start + '→' + x.ziel;
    map.set(k, { ...x, anzahl: (map.get(k)?.anzahl || 0) + 1 });
  }
  return [...map.values()].sort((a, b) => b.anzahl - a.anzahl || b.nr - a.nr);
}

async function zeigeFahrten() {
  titel('Fahrtenbuch');
  const [d, re] = [await api('/api/fahrten'), await api('/api/rechnungen')];
  const projektName = id => re.projekte.find(p => p.id === id)?.name || '';
  const stand = d.letzterStand;

  // Fahrzeug: einmal speichern, danach nur noch eine Zeile.
  const kz = feld('z. B. KI-AB 123', d.fahrzeug.kennzeichen), modell = feld('z. B. VW Golf', d.fahrzeug.modell), fzName = feld('z. B. Mein Auto (optional)', d.fahrzeug.name);
  const fahrzeugForm = el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Name', fzName), beschriftet('Typ / Modell', modell), beschriftet('Kennzeichen', kz),
    knopf('Fahrzeug speichern', async () => { await api('/api/fahrzeug', { kennzeichen: kz.value, modell: modell.value, name: fzName.value }); await zeigeFahrten(); }));
  const fahrzeug = d.fahrzeug.kennzeichen
    ? el('details', { className: 'klein' }, el('summary', { textContent: `Fahrzeug: ${[d.fahrzeug.name, d.fahrzeug.modell, d.fahrzeug.kennzeichen].filter(Boolean).join(' · ')}` }), fahrzeugForm)
    : el('div', { className: 'box' }, el('h2', { textContent: 'Einmalig: Ihr Fahrzeug' }), fahrzeugForm);

  const bekannt = strecken(d.fahrten);
  const liste = (id, werte) => el('datalist', { id }, ...[...new Set(werte.filter(Boolean))].map(v => el('option', { value: v })));
  const f = {
    ziel: feld('Wohin?'), zweck: feld('Wozu?'), kontakt: feld('Bei wem? (Person / Firma)'),
    kmEnde: feld('Tacho nach der Fahrt'),
    datum: feld('TT.MM.JJJJ', heute()), start: feld('Von', d.heim), kmStart: feld('Tacho vor der Fahrt', stand ?? ''),
    art: auswahl(d.arten.map(a => [a, a]), 'betrieblich', 'Art'),
    projekt: auswahl(re.projekte.map(p => [p.id, p.name]), projektFilter() || bekannt[0]?.projekt || re.projekte[0].id, 'Projekt'),
    auftraggeber: auswahl([['', '—'], ...re.kunden.map(k => [k.name, k.name])], '', 'Auftraggeber'),
    umweg: feld('nur bei Umweg: warum'),
  };
  for (const [n, id] of [['ziel', 'l-ziel'], ['start', 'l-ziel'], ['zweck', 'l-zweck'], ['kontakt', 'l-kontakt']]) f[n].setAttribute('list', id);
  const zurueck = el('input', { type: 'checkbox', ariaLabel: 'Rückfahrt' });
  const vorschau = el('p', { className: 'klein' });
  let strecke = null;
  const rechnen = () => {
    const km = Number(f.kmEnde.value) - Number(f.kmStart.value);
    vorschau.textContent = km > 0 ? `${km} km${zurueck.checked ? ` + ${km} km zurück` : ''}`
      + (f.art.value === 'betrieblich' ? ` = ${euro(km * (zurueck.checked ? 2 : 1) * d.kmCent)}` : '') + ' · bitte mit dem Tacho vergleichen' : '';
  };
  const uebernehmen = x => {
    for (const n of ['start', 'ziel', 'zweck', 'kontakt', 'projekt', 'auftraggeber']) f[n].value = x[n] || '';
    strecke = x.km;
    if (f.kmStart.value) f.kmEnde.value = Number(f.kmStart.value) + x.km;
    rechnen();
  };
  // Bekanntes Ziel getippt → Rest ausfüllen.
  f.ziel.onchange = () => { const x = bekannt.find(b => b.ziel === f.ziel.value); if (x && !f.zweck.value) uebernehmen(x); };
  f.kmStart.oninput = () => { if (strecke && f.kmStart.value) f.kmEnde.value = Number(f.kmStart.value) + strecke; rechnen(); };
  f.kmEnde.oninput = () => { strecke = null; rechnen(); };
  zurueck.onchange = f.art.onchange = rechnen;

  const speichern = knopf('Fahrt speichern', async () => {
    const w = Object.fromEntries(Object.entries(f).map(([n, e]) => [n, e.value]));
    await api('/api/fahrt', w);
    if (zurueck.checked) {
      const km = Number(w.kmEnde) - Number(w.kmStart);
      try { await api('/api/fahrt', { ...w, start: w.ziel, ziel: w.start, umweg: '', auftraggeber: w.auftraggeber, kmStart: Number(w.kmEnde), kmEnde: Number(w.kmEnde) + km }); }
      catch (e) { await zeigeFahrten(); throw new Error('Hinfahrt gespeichert, Rückfahrt nicht: ' + e.message); }
    }
    await zeigeFahrten();
    if (w.art === 'betrieblich' && w.projekt === 'lanemo') {
      const neue = (await api('/api/fahrten')).fahrten.filter(x => !x.storniert).sort((a, b) => b.nr - a.nr);
      nachweiseDialog(neue[zurueck.checked ? 1 : 0]);
    }
  });

  const erfassen = el('div', { className: 'box' },
    el('h2', { textContent: 'Neue Fahrt' }),
    bekannt.length ? el('div', { className: 'schnell' }, ...bekannt.slice(0, 6).map(x => knopf(`${x.ziel === d.heim ? 'zurück von ' + x.start : x.ziel} · ${x.km} km`, async () => uebernehmen(x)))) : null,
    el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Ziel', f.ziel), beschriftet('Zweck', f.zweck), beschriftet('Besucht', f.kontakt), beschriftet('Kilometerstand danach', f.kmEnde)),
    el('p', {}, zurueck, ' Rückfahrt gleich mit eintragen (gleiche Strecke)'),
    el('details', {}, el('summary', { textContent: `Mehr Angaben (Datum heute, Start ${d.heim}, Projekt)` }),
      el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Datum', f.datum), beschriftet('Start', f.start), beschriftet('Kilometerstand davor', f.kmStart),
        beschriftet('Art', f.art), beschriftet('Projekt', f.projekt), beschriftet('Auftraggeber (zum Weiterberechnen)', f.auftraggeber), beschriftet('Umweg', f.umweg))),
    vorschau, speichern,
    liste('l-ziel', [d.heim, ...d.fahrten.map(x => x.ziel)]), liste('l-zweck', d.fahrten.map(x => x.zweck)), liste('l-kontakt', d.fahrten.map(x => x.kontakt)));
  // Ohne bisherigen Stand muss er einmal eingegeben werden.
  if (stand === null) erfassen.querySelector('details').open = true;

  // Erstattung durch den Arbeitgeber/Träger (z. B. LaNeMo)
  const aProjekt = auswahl(re.projekte.map(p => [p.id, p.name]), projektFilter() || 'lanemo', 'Projekt');
  const aVon = feld('TT.MM.JJJJ', '01' + heute().slice(2)), aBis = feld('TT.MM.JJJJ', heute()), aSatz = feld('€ je km', '0,20');
  const abrechnen = knopf('Abrechnung als PDF', async () => {
    const iso = t => t.split('.').reverse().join('');
    const unvollstaendig = d.fahrten.filter(x => x.projekt === aProjekt.value && x.art === 'betrieblich' && !x.storniert && iso(x.datum) >= iso(aVon.value) && iso(x.datum) <= iso(aBis.value)
      && !(x.anlagen.some(a => a.startsWith('Route')) && x.anlagen.some(a => a.startsWith('Anlass'))));
    if (unvollstaendig.length && !confirm(`Bei ${unvollstaendig.length} Fahrt(en) fehlen Nachweise. Trotzdem erstellen?`)) return;
    const res = await Web.holen('/fahrtkosten.pdf?' + new URLSearchParams({ projekt: aProjekt.value, von: aVon.value, bis: aBis.value, satzCent: centAus(aSatz.value) }));
    if (!res.ok) throw new Error((await res.json()).fehler);
    const name = `Fahrtkosten_${aProjekt.selectedOptions[0].textContent}_${aVon.value}-${aBis.value}.pdf`;
    el('a', { href: URL.createObjectURL(await res.blob()), download: name }).click();
    alert(`Gespeichert im Ordner „Downloads“:\n${name}`);
  });
  const jahr = feld('Jahr', String(new Date().getFullYear()));
  const laden = (typ, voll) => Web.oeffnen(`/fahrtenbuch.${typ}?jahr=${encodeURIComponent(jahr.value)}&voll=${voll ? 1 : ''}&projekt=${voll ? '' : encodeURIComponent(projektFilter())}`);

  // Nicht erfasste Kilometer sind fast immer privat: ein Klick.
  const privat = x => knopf('als Privatfahrt eintragen', async () => {
    await api('/api/fahrt', { datum: x.datum, art: 'privat', projekt: x.projekt, kmStart: x.kmStart - x.luecke, kmEnde: x.kmStart });
    await zeigeFahrten();
  });
  const sichtbar = d.fahrten.filter(x => !projektFilter() || x.projekt === projektFilter()).reverse();

  inhalt.replaceChildren(
    fahrzeug,
    d.fahrzeug.kennzeichen ? erfassen : '',
    el('table', {}, el('tr', {}, ...['Datum', 'Fahrt', 'km', ''].map(t => el('th', { textContent: t }))),
      ...sichtbar.map(x => el('tr', { style: x.storniert ? 'opacity:.5' : '' },
        el('td', { textContent: x.datum }),
        el('td', {}, x.art === 'privat' ? 'privat' : `${x.start} → ${x.ziel}`,
          el('div', { className: 'klein', textContent: [`Nr. ${x.nr}`, projektName(x.projekt), x.zweck, x.kontakt, `Tacho ${x.kmStart}–${x.kmEnde}`].filter(Boolean).join(' · ') }),
          x.luecke ? el('div', { className: 'warn' }, `${x.luecke} km davor fehlen `, privat(x)) : null,
          x.spaet ? el('div', { className: 'klein', textContent: 'nachträglich erfasst' }) : null,
          x.storniert ? el('div', { className: 'warn', textContent: 'storniert: ' + x.storniert.grund }) : null),
        el('td', { textContent: x.km }),
        el('td', {}, x.storniert || x.art !== 'betrieblich' ? null : knopf(`Nachweise (${x.anlagen.length})`, async () => nachweiseDialog(x)),
          x.storniert ? null : knopf('Stornieren', async () => {
            const grund = prompt(`Fahrt ${x.nr} stornieren. Grund:`);
            if (grund) { await api('/api/fahrt-storno', { id: x.id, grund }); await zeigeFahrten(); }
          }))))),
    el('details', { className: 'box' }, el('summary', { textContent: 'Abrechnung und Export' }),
      el('h2', { textContent: 'Fahrtkostenabrechnung zur Erstattung' }),
      el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Projekt', aProjekt), beschriftet('von', aVon), beschriftet('bis', aBis), beschriftet('€ je km', aSatz), abrechnen),
      el('p', { className: 'klein', textContent: 'Innerhalb von 6 Monaten nach der Fahrt einreichen. In geförderten Projekten gilt in der Regel die Wegstreckenentschädigung nach § 5 BRKG: 0,20 € je km, höchstens 130,00 € je Dienstreise. 0,30 € nur, wenn der Träger es ausdrücklich zusagt. Die 0,30 € im Fahrtenbuch oben sind die steuerliche Pauschale für die eigene EÜR – das ist etwas anderes.' }),
      el('h2', { textContent: 'Fahrtenbuch fürs Finanzamt' }),
      el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Jahr', jahr),
        knopf('Alle Fahrten als PDF', async () => laden('pdf', true)), knopf('Alle Fahrten als CSV', async () => laden('csv', true)),
        knopf('Nur betriebliche als PDF', async () => laden('pdf', false)))));
}
document.getElementById('tab-fahrten').onclick = e => { aktuell = zeigeFahrten; tun(e.target, zeigeFahrten); };
