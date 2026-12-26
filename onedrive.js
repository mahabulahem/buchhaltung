// Zugriff auf das eigene OneDrive (Microsoft Graph): lesen, neue Dateien anlegen, vorhandene nur mit Prüfung ersetzen.
window.OneDrive = (() => {
  const WURZEL = 'https://graph.microsoft.com/v1.0/me/drive/root';
  const kodiert = pfad => pfad.split('/').map(encodeURIComponent).join('/');
  const link = e => e['@microsoft.graph.downloadUrl'] || e['@content.downloadUrl'];

  // Gibt null zurück, wenn es den Pfad nicht gibt.
  async function graph(url) {
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + await Auth.token() }, cache: 'no-store' });
    if (res.status === 404) return null;
    if (res.status === 401) throw new Error('Anmeldung abgelaufen. Bitte neu anmelden.');
    if (!res.ok) throw new Error(`OneDrive nicht erreichbar (${res.status}).`);
    return res.json();
  }

  // Einträge eines Ordners (Name, Ordner ja/nein, Download-Link); null, wenn es den Ordner nicht gibt.
  async function kinder(pfad) {
    const alle = [];
    let url = `${WURZEL}:/${kodiert(pfad)}:/children?$top=200`;
    while (url) {
      const j = await graph(url);
      if (!j) return null;
      alle.push(...j.value.map(e => ({ name: e.name, ordner: !!e.folder, link: link(e), etag: e.eTag, id: e.id })));
      url = j['@odata.nextLink'];
    }
    return alle;
  }

  // Link zum Herunterladen einer Datei, gültig für kurze Zeit; null, wenn es sie nicht gibt.
  async function downloadUrl(pfad) {
    const eintrag = await graph(`${WURZEL}:/${kodiert(pfad)}`);
    return eintrag ? link(eintrag) || null : null;
  }

  async function text(pfad, bekannterLink) {
    const url = bekannterLink || await downloadUrl(pfad);
    if (!url) return null;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Datei nicht lesbar: ${pfad}`);
    return res.text();
  }

  // ---------- Schreiben ----------

  const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';
  const geaendert = () => Object.assign(new Error('geändert'), { geaendert: true });
  async function senden(url, optionen) {
    const res = await fetch(url, { ...optionen, headers: { Authorization: 'Bearer ' + await Auth.token(), ...optionen.headers } });
    if (res.status === 401) throw new Error('Anmeldung abgelaufen. Bitte neu anmelden.');
    return res;
  }

  // Legt eine neue Datei an. Gibt es sie schon, wird nichts überschrieben (Fehler).
  async function anlegen(pfad, inhalt) {
    const binaer = typeof inhalt !== 'string';   // Bilder (Belege) kommen als Uint8Array
    const res = await senden(`${WURZEL}:/${kodiert(pfad)}:/content?@microsoft.graph.conflictBehavior=fail`, { method: 'PUT', headers: { 'Content-Type': binaer ? 'application/octet-stream' : 'text/plain' }, body: binaer ? new Blob([inhalt]) : inhalt });
    if (!res.ok) throw new Error(`Datei konnte nicht angelegt werden (${res.status}): ${pfad}`);
    const e = await res.json();
    return { id: e.id, etag: e.eTag };
  }

  async function ordnerAnlegen(elternPfad, name) {
    const res = await senden(`${WURZEL}:/${kodiert(elternPfad)}:/children`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }) });
    if (!res.ok && res.status !== 409) throw new Error(`Ordner konnte nicht angelegt werden (${res.status}): ${name}`);
  }

  // Ersetzt den Inhalt einer vorhandenen Datei – aber nur, wenn sie seit dem Laden niemand geändert hat (eTag).
  // Hat sie sich geändert, antwortet OneDrive mit 412 und es wird nichts geschrieben.
  async function ersetzen(id, etag, inhalt) {
    const sitzung = await senden(`${GRAPH}/items/${id}/createUploadSession`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'If-Match': etag }, body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }) });
    if (sitzung.status === 412 || sitzung.status === 409) throw geaendert();
    if (!sitzung.ok) throw new Error(`OneDrive nimmt die Änderung nicht an (${sitzung.status}).`);
    const daten = new Blob([inhalt]);
    // Dieser Aufruf geht ohne Anmelde-Token an die Adresse, die OneDrive eben genannt hat.
    const res = await fetch((await sitzung.json()).uploadUrl, { method: 'PUT', headers: { 'Content-Range': `bytes 0-${daten.size - 1}/${daten.size}` }, body: daten });
    if (!res.ok) throw new Error(`Speichern im OneDrive fehlgeschlagen (${res.status}).`);
    // Gegenprobe: Im OneDrive muss genau das stehen, was gespeichert werden sollte.
    const eintrag = await graph(`${GRAPH}/items/${id}`);
    const jetzt = eintrag && await (await fetch(link(eintrag), { cache: 'no-store' })).text();
    if (jetzt !== inhalt) throw new Error('Die Gegenprobe nach dem Speichern stimmt nicht. Bitte den Stand am Mac prüfen.');
    return { etag: eintrag.eTag };
  }

  // Legt eine Datei in den Papierkorb von OneDrive (dort lässt sie sich zurückholen). true: Sie ist nicht mehr da.
  async function loeschen(pfad) {
    const res = await senden(`${WURZEL}:/${kodiert(pfad)}`, { method: 'DELETE', headers: {} });
    return res.ok || res.status === 404;
  }

  return { loeschen, kinder, downloadUrl, text, anlegen, ordnerAnlegen, ersetzen };
})();
