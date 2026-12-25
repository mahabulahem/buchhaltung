// Web-Version: Rechnung oder Kostenvoranschlag als PDF-Datei direkt im Browser.
// Der Mac erzeugt PDFs mit Chrome; das iPhone hat das nicht. Hier wird dieselbe Vorlage aufgebaut,
// in A4-Blätter geteilt (Kopf, Fuß und Hintergrund auf jedem Blatt), als Bild gezeichnet und in eine PDF gelegt.
window.PdfBauen = (() => {
  const MM = 96 / 25.4, BREIT = 210 * MM, HOCH = 297 * MM, UNTEN = 36 * MM, FAKTOR = 3;

  // Was nicht mehr auf das Blatt passt, kommt zurück und wandert auf das nächste.
  function ueberlauf(inhalt, blatt, doc) {
    const grenze = blatt.getBoundingClientRect().top + HOCH - UNTEN;
    const unten = e => e.getBoundingClientRect().bottom;
    const kinder = [...inhalt.children];
    if (!kinder.length || unten(kinder.at(-1)) <= grenze) return [];
    const i = kinder.findIndex(e => unten(e) > grenze), k = kinder[i];
    let neu;
    if (k.matches('table.pos')) {
      const zeilen = [...k.tBodies[0].rows];
      let j = zeilen.findIndex(z => unten(z) > grenze);
      if (j === 0 && i === 0) j = 1;                     // mindestens eine Zeile bleibt, sonst ginge es nie voran
      if (j === -1) neu = kinder.slice(i + 1);
      else if (j === 0) neu = kinder.slice(i);
      else {
        const t = k.cloneNode(false);
        t.append(k.tHead.cloneNode(true), doc.createElement('tbody'));
        t.tBodies[0].append(...zeilen.slice(j));
        neu = [t, ...kinder.slice(i + 1)];
      }
    } else neu = kinder.slice(i === 0 ? 1 : i);
    for (const e of neu) e.remove();
    return neu;
  }

  async function blaetter(html) {
    const rahmen = Object.assign(document.createElement('iframe'), { srcdoc: html, ariaHidden: 'true', tabIndex: -1 });
    rahmen.style.cssText = `position:fixed;left:-10000px;top:0;width:${BREIT}px;height:${HOCH}px;border:0`;
    await new Promise(ok => { rahmen.onload = ok; document.body.append(rahmen); });
    const doc = rahmen.contentDocument;
    await doc.fonts.ready;
    const kopf = doc.querySelector('.kopf'), luft = doc.querySelector('.kopfluft'), zelle = doc.querySelector('.seite > tbody > tr > td');
    const fest = ['.wm', '.wasser', 'footer'].map(s => doc.querySelector(s)).filter(Boolean);
    // Die Goldkante unter dem Kopf ist in der Vorlage ein Verlaufsrand; der wird hier als eigener Streifen gezeichnet.
    const kante = doc.createElement('div');
    kante.style.cssText = `position:absolute;left:0;right:0;bottom:-3px;height:3px;background:${doc.defaultView.getComputedStyle(kopf).borderImageSource}`;
    kopf.append(kante);
    doc.head.append(Object.assign(doc.createElement('style'), { textContent:
      `html, body { margin: 0; width: ${BREIT}px; background: #fff; }
       html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
       .blatt { position: relative; z-index: 0; width: ${BREIT}px; height: ${HOCH}px; overflow: hidden; background: #fff; }
       .blatt .wm, .blatt .wasser { position: absolute; }
       .blatt footer { position: absolute; top: auto; bottom: 2mm; transform: none; }
       .blatt .kopf { position: relative; border-image: none; border-bottom-color: transparent; }
       .blatt .inhalt { padding: 0 16mm; }` }));
    let rest = [...zelle.children];
    const seiten = [];
    doc.body.replaceChildren();
    while (rest.length && seiten.length < 40) {
      const blatt = Object.assign(doc.createElement('div'), { className: 'blatt' }), inhalt = Object.assign(doc.createElement('div'), { className: 'inhalt' });
      blatt.append(...fest.map(e => e.cloneNode(true)), kopf.cloneNode(true), ...(luft ? [luft.cloneNode(true)] : []), inhalt);   // ohne „kopfluft“ rutscht die Anschrift unter den Kopf
      inhalt.append(...rest);
      doc.body.append(blatt);
      seiten.push(blatt);
      rest = ueberlauf(inhalt, blatt, doc);
    }
    return { rahmen, seiten };
  }

  // Kleinste PDF, die reicht: je Seite ein JPEG-Bild über das ganze A4-Blatt.
  function pdf(bilder) {
    const teile = [], versatz = [], kodierer = new TextEncoder();
    let laenge = 0;
    const roh = b => { teile.push(b); laenge += b.length; };
    const text = s => roh(kodierer.encode(s));
    const obj = (n, kopf, strom) => { versatz[n] = laenge; text(`${n} 0 obj\n${kopf}\n`); if (strom) { text('stream\n'); roh(strom); text('\nendstream\n'); } text('endobj\n'); };
    const W = 595.276, H = 841.89;
    text('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${bilder.length} /Kids [${bilder.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
    bilder.forEach((b, i) => {
      const s = 3 + i * 3, inhalt = kodierer.encode(`q ${W} 0 0 ${H} 0 0 cm /B Do Q`);
      obj(s, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /B ${s + 1} 0 R >> >> /Contents ${s + 2} 0 R >>`);
      obj(s + 1, `<< /Type /XObject /Subtype /Image /Width ${b.breit} /Height ${b.hoch} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${b.bytes.length} >>`, b.bytes);
      obj(s + 2, `<< /Length ${inhalt.length} >>`, inhalt);
    });
    const start = laenge, zahl = 3 + bilder.length * 3;
    text(`xref\n0 ${zahl}\n0000000000 65535 f \n` + versatz.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join(''));
    text(`trailer\n<< /Size ${zahl} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
    return new Blob(teile, { type: 'application/pdf' });
  }

  // Gezeichnet wird auf einer Leinwand der App-Seite; die Schrift der Rechnung muss deshalb auch dort geladen sein.
  // Eine Leinwand kennt keine "gleich breiten Ziffern" als Einstellung. Darum gibt es die Schrift hier als eigene
  // Dateien (rubik-zahlen-*.woff2), in denen die gleich breiten Ziffern fest eingebaut sind: So stimmt jede Zahl mit dem Mac überein.
  let schrift;
  const schriftLaden = () => schrift ||= Promise.all([400, 500, 600, 700].map(async w => document.fonts.add(await new FontFace('RubikZahlen', `url(rubik-zahlen-${w}.woff2)`, { weight: String(w) }).load())));

  async function datei(html) {
    await schriftLaden();
    const ende = html.indexOf('</style>');
    html = html.slice(0, ende).replaceAll('Rubik', 'RubikZahlen').replaceAll('rubik-', 'rubik-zahlen-') + html.slice(ende);
    if (!window.html2canvas) await new Promise((ok, nein) => document.head.append(Object.assign(document.createElement('script'), { src: 'html2canvas.min.js', onload: ok, onerror: () => nein(new Error('Die PDF ließ sich nicht erzeugen (Baustein fehlt). Bitte Seite neu laden.')) })));
    const { rahmen, seiten } = await blaetter(html);
    try {
      const bilder = [];
      for (const blatt of seiten) {
        const bild = await html2canvas(blatt, { scale: FAKTOR, backgroundColor: '#ffffff', logging: false });
        const b64 = bild.toDataURL('image/jpeg', 0.9).split(',')[1], bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        bilder.push({ bytes, breit: bild.width, hoch: bild.height });
        bild.width = bild.height = 0;                    // Speicher gleich freigeben (iPhone)
      }
      return pdf(bilder);
    } finally { rahmen.remove(); }
  }

  return { datei };
})();
