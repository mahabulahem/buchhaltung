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

  // Der schnelle Weg: Ziel antippen (oder eintippen), Kilometer der einfachen Strecke, speichern. Alles Seltene steht unter „Mehr Angaben“.
  const bekannt = strecken(d.fahrten);
  const liste = (id, werte) => el('datalist', { id }, ...[...new Set(werte.filter(Boolean))].map(v => el('option', { value: v })));
  const isoTag = t => t.split('.').reverse().join('-');
  const bildfeld = name => el('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg,.heic', ariaLabel: name });
  const f = {
    datum: el('input', { type: 'date', value: isoTag(heute()), max: isoTag(heute()), ariaLabel: 'Datum' }),
    ziel: feld('Wohin?'), km: feld('z. B. 92'), zweck: feld('Wozu?'), kontakt: feld('Bei wem? (Person / Firma)'),
    projekt: auswahl(re.projekte.map(p => [p.id, p.name]), projektFilter() || d.fahrten.reduce((a, x) => !a || x.nr > a.nr ? x : a, null)?.projekt || re.projekte[0].id, 'Projekt'),
    start: feld('Von', d.heim), kmStart: feld('Tacho vor der Fahrt', stand ?? ''), kmEnde: feld('Tacho nach der Fahrt'),
    art: auswahl(d.arten.map(a => [a, a]), 'betrieblich', 'Art'),
    auftraggeber: auswahl([['', '—'], ...re.kunden.map(k => [k.name, k.name])], '', 'Auftraggeber'),
    umweg: feld('nur bei Umweg: warum'),
  };
  for (const [n, id] of [['ziel', 'l-ziel'], ['start', 'l-ziel'], ['zweck', 'l-zweck'], ['kontakt', 'l-kontakt']]) f[n].setAttribute('list', id);
  f.km.inputMode = 'decimal';
  f.kmStart.inputMode = f.kmEnde.inputMode = 'numeric';
  const zurueck = el('input', { type: 'checkbox', checked: true, ariaLabel: 'Hin und zurück' });
  const route = bildfeld('Route'), anlass = bildfeld('Einladung / Flyer');
  const vorschau = el('p', { className: 'klein' });
  const karte = el('a', { target: '_blank', rel: 'noopener', textContent: 'Kilometer in Google Maps nachsehen' });
  const rechnen = () => {
    karte.href = 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: 1, origin: f.start.value, destination: f.ziel.value, travelmode: 'driving' });
    karte.hidden = !f.ziel.value.trim();
    const km = f.kmEnde.value.trim() ? Number(f.kmEnde.value) - Number(f.kmStart.value) : Math.round(Number(f.km.value.trim().replace(',', '.')) * (zurueck.checked ? 2 : 1));
    vorschau.textContent = km > 0 ? `${km} km${f.kmEnde.value.trim() ? ' laut Tacho' : zurueck.checked ? ' hin und zurück' : ''}${f.art.value === 'betrieblich' ? ` = ${euro(km * d.kmCent)}` : ''}` : '';
  };
  const uebernehmen = x => {
    for (const n of ['start', 'ziel', 'zweck', 'kontakt', 'projekt', 'auftraggeber']) f[n].value = x[n] || '';
    zurueck.checked = !!x.zurueck;
    f.km.value = String(x.zurueck ? x.km / 2 : x.km).replace('.', ',');
    f.kmEnde.value = '';
    rechnen();
  };
  // Bekanntes Ziel getippt → Rest ausfüllen.
  f.ziel.onchange = () => { const x = bekannt.find(b => b.ziel === f.ziel.value); if (x && !f.zweck.value) uebernehmen(x); };

  const speichern = knopf('Fahrt speichern', async () => {
    const w = Object.fromEntries(Object.entries(f).map(([n, e]) => [n, e.value]));
    const nachweise = [['route', route.files[0]], ['anlass', anlass.files[0]]].filter(([, datei]) => datei);
    const { id } = await api('/api/fahrt', { ...w, datum: w.datum.split('-').reverse().join('.'), zurueck: zurueck.checked });
    try { for (const [art, datei] of nachweise) await api('/api/nachweis', { id, art, ...(await dateiLesen(datei)) }); }
    catch (e) { await zeigeFahrten(); throw new Error(`Die Fahrt ist gespeichert, aber ein Nachweis fehlt noch: ${e.message} Bitte in der Liste unter „Nachweise“ hinzufügen.`); }
    await zeigeFahrten();
  });

  const formular = (...felder) => el('form', { onsubmit: e => e.preventDefault() }, ...felder);
  const erfassen = el('div', { className: 'box', oninput: rechnen, onchange: rechnen },
    el('h2', { textContent: 'Neue Fahrt' }),
    bekannt.length ? el('div', { className: 'schnell' }, ...bekannt.slice(0, 6).map(x => knopf(`${x.ziel === d.heim ? 'zurück von ' + x.start : x.ziel} · ${x.km} km`, async () => uebernehmen(x)))) : null,
    formular(beschriftet('Datum', f.datum), beschriftet('Ziel', f.ziel), beschriftet('Kilometer (einfache Strecke)', f.km)),
    el('p', {}, el('label', { style: 'display:inline-flex;flex-direction:row;align-items:center;gap:8px;width:auto' }, zurueck, el('span', { textContent: 'Hin und zurück' }))),
    el('p', {}, karte),
    formular(beschriftet('Zweck', f.zweck), beschriftet('Besucht', f.kontakt), beschriftet('Projekt', f.projekt)),
    formular(beschriftet('Route als Bild (optional)', route), beschriftet('Einladung / Flyer (optional)', anlass)),
    el('details', {}, el('summary', { textContent: `Mehr Angaben (Start ${d.heim}, Tacho)` }),
      formular(beschriftet('Start', f.start), beschriftet('Kilometerstand davor', f.kmStart), beschriftet('Kilometerstand danach', f.kmEnde),
        beschriftet('Art', f.art), beschriftet('Auftraggeber (zum Weiterberechnen)', f.auftraggeber), beschriftet('Umweg', f.umweg)),
      el('p', { className: 'klein', textContent: 'Der Tachostand ist freiwillig. Steht er da, zählt er statt der Kilometer oben.' })),
    vorschau, speichern,
    liste('l-ziel', [d.heim, ...d.fahrten.map(x => x.ziel)]), liste('l-zweck', d.fahrten.map(x => x.zweck)), liste('l-kontakt', d.fahrten.map(x => x.kontakt)));
  // Bildschirmfoto mit Cmd + V: zuerst die Route, dann die Einladung.
  erfassen.onpaste = e => {
    const bild = [...e.clipboardData.files].find(x => x.type.startsWith('image/'));
    if (!bild) return;
    e.preventDefault();
    const ablage = new DataTransfer();
    ablage.items.add(bild);
    (route.files.length ? anlass : route).files = ablage.files;
  };
  rechnen();

  // Erstattung durch den Arbeitgeber/Träger (z. B. LaNeMo)
  const aProjekt = auswahl(re.projekte.map(p => [p.id, p.name]), projektFilter() || 'lanemo', 'Projekt');
  const aVon = feld('TT.MM.JJJJ', '01' + heute().slice(2)), aBis = feld('TT.MM.JJJJ', heute()), aSatz = feld('€ je km', '0,30');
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
        el('td', {}, x.art === 'privat' ? 'privat' : `${x.start} ${x.zurueck ? '⇄' : '→'} ${x.ziel}`,
          el('div', { className: 'klein', textContent: [`Nr. ${x.nr}`, projektName(x.projekt), x.zweck, x.kontakt, x.zurueck && 'hin und zurück', x.kmEnde ? `Tacho ${x.kmStart}–${x.kmEnde}` : ''].filter(Boolean).join(' · ') }),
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
      el('p', { className: 'klein', textContent: 'Innerhalb von 6 Monaten nach der Fahrt einreichen. Der Satz ist frei änderbar; in geförderten Projekten gilt häufig die Wegstreckenentschädigung nach § 5 BRKG (0,20 € je km, höchstens 130,00 € je Dienstreise) – bitte beim Träger nachfragen.' }),
      el('h2', { textContent: 'Fahrtenbuch fürs Finanzamt' }),
      el('form', { onsubmit: e => e.preventDefault() }, beschriftet('Jahr', jahr),
        knopf('Alle Fahrten als PDF', async () => laden('pdf', true)), knopf('Alle Fahrten als CSV', async () => laden('csv', true)),
        knopf('Nur betriebliche als PDF', async () => laden('pdf', false)))));
}
document.getElementById('tab-fahrten').onclick = e => { aktuell = zeigeFahrten; tun(e.target, zeigeFahrten); };
