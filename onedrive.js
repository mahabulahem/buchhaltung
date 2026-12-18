// Zugriff auf das eigene OneDrive (Microsoft Graph). In dieser Stufe nur lesen.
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
      alle.push(...j.value.map(e => ({ name: e.name, ordner: !!e.folder, link: link(e), etag: e.eTag })));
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

  return { kinder, downloadUrl, text };
})();
