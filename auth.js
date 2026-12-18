// Anmeldung bei Microsoft (OAuth mit PKCE, ohne Zusatzbibliothek und ohne Geheimnis).
(() => {
  const BASIS = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/';
  const SCOPE = 'Files.ReadWrite offline_access';
  const zurueck = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const zufall = () => b64(crypto.getRandomValues(new Uint8Array(32)));
  const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  async function anmelden() {
    const pruefer = zufall(), state = zufall();
    sessionStorage.setItem('pkce', JSON.stringify({ pruefer, state }));
    const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pruefer)));
    location.assign(BASIS + 'authorize?' + new URLSearchParams({ client_id: CONFIG.clientId, response_type: 'code', redirect_uri: zurueck(), scope: SCOPE, state, code_challenge: challenge, code_challenge_method: 'S256' }));
  }

  async function tokenHolen(angaben) {
    const res = await fetch(BASIS + 'token', { method: 'POST', body: new URLSearchParams({ client_id: CONFIG.clientId, scope: SCOPE, ...angaben }) });
    const j = await res.json();
    if (!res.ok) { localStorage.removeItem('token'); throw new Error('Anmeldung abgelaufen oder fehlgeschlagen. Bitte neu anmelden.'); }
    localStorage.setItem('token', JSON.stringify({ zugriff: j.access_token, erneuern: j.refresh_token, bis: Date.now() + (j.expires_in - 60) * 1000 }));
    return j.access_token;
  }

  // Nach der Rückkehr von Microsoft den Code einlösen.
  async function rueckkehr() {
    const p = new URLSearchParams(location.search), gemerkt = JSON.parse(sessionStorage.getItem('pkce') || 'null');
    if (!p.has('code') && !p.has('error')) return;
    history.replaceState(null, '', zurueck());
    sessionStorage.removeItem('pkce');
    if (!p.has('code') || !gemerkt || p.get('state') !== gemerkt.state) throw new Error('Anmeldung abgebrochen.');
    await tokenHolen({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: zurueck(), code_verifier: gemerkt.pruefer });
  }

  async function token() {
    const t = JSON.parse(localStorage.getItem('token') || 'null');
    if (!t) return null;
    return Date.now() < t.bis ? t.zugriff : tokenHolen({ grant_type: 'refresh_token', refresh_token: t.erneuern });
  }

  window.Auth = { anmelden, rueckkehr, token, abmelden: () => { localStorage.removeItem('token'); location.reload(); } };
})();
