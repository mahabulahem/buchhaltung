// Lesen der Programmdaten aus dem eigenen OneDrive (Microsoft Graph).
window.OneDrive = {
  // Gibt null zurück, wenn es die Datei nicht gibt.
  async json(name) {
    const pfad = `${CONFIG.ordner}/${name}`.split('/').map(encodeURIComponent).join('/');
    const res = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${pfad}`, { headers: { Authorization: 'Bearer ' + await Auth.token() }, cache: 'no-store' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`OneDrive nicht erreichbar (${res.status}).`);
    const meta = await res.json();
    const datei = await fetch(meta['@microsoft.graph.downloadUrl'], { cache: 'no-store' });
    if (!datei.ok) throw new Error(`Datei ${name} nicht lesbar.`);
    return datei.json();
  },
};
