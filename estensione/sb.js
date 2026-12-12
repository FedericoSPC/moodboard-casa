// Client minimo per Supabase (auth con email e password, tabelle, storage). Nessuna dipendenza.
// Usato sia dalla pagina sia dall'estensione: tenere le due copie identiche.
window.SB = (() => {
  const C = window.MB_CONFIG || {};
  const URL0 = (C.url || '').replace(/\/$/, '');
  const KEY = C.key || '';
  const SKEY = 'mb-session';
  const BUCKET = 'moodboard';
  let sess = null, refreshing = null;
  try { sess = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { sess = null; }
  const keep = s => { sess = s; try { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); } catch (e) { /* ok */ } };

  async function authCall(path, body) {
    const r = await fetch(`${URL0}/auth/v1/${path}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'Accesso non riuscito');
    return { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, email: (j.user && j.user.email || '').toLowerCase() };
  }

  async function token() {
    if (!sess) throw new Error('login');
    if (Date.now() < sess.exp - 60000) return sess.access;
    if (!refreshing) refreshing = authCall('token?grant_type=refresh_token', { refresh_token: sess.refresh })
      .then(s => { keep(s); return s; })
      .catch(e => { keep(null); throw new Error('login'); })
      .finally(() => { refreshing = null; });
    return (await refreshing).access;
  }

  async function req(url, opt = {}) {
    const t = await token();
    const r = await fetch(url, { ...opt, headers: { apikey: KEY, Authorization: 'Bearer ' + t, ...(opt.headers || {}) } });
    if (r.status === 401) { keep(null); throw new Error('login'); }
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.message || j.error || ('Errore ' + r.status)); }
    const txt = await r.text();
    return txt ? JSON.parse(txt) : null;
  }

  return {
    configured: !!(URL0 && KEY && !URL0.includes('INCOLLA')),
    get email() { return sess ? sess.email : ''; },
    get logged() { return !!sess; },
    async login(email, password) { keep(await authCall('token?grant_type=password', { email: email.trim(), password })); return sess.email; },
    logout() { keep(null); },
    // Tabelle: path come 'images?select=*'
    get: path => req(`${URL0}/rest/v1/${path}`),
    upsert: (table, rows, conflict) => req(`${URL0}/rest/v1/${table}${conflict ? '?on_conflict=' + conflict : ''}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows)
    }),
    patch: (path, data) => req(`${URL0}/rest/v1/${path}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(data) }),
    del: path => req(`${URL0}/rest/v1/${path}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }),
    // Storage
    upload: (path, blob) => req(`${URL0}/storage/v1/object/${BUCKET}/${path}`, { method: 'POST', headers: { 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'true' }, body: blob }),
    async sign(paths, expiresIn = 60 * 60 * 24) {
      if (!paths.length) return {};
      const out = {};
      for (let i = 0; i < paths.length; i += 200) {
        const res = await req(`${URL0}/storage/v1/object/sign/${BUCKET}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn, paths: paths.slice(i, i + 200) }) });
        for (const r of res || []) if (r.signedURL) out[r.path] = `${URL0}/storage/v1${r.signedURL}`;
      }
      return out;
    }
  };
})();

// Riduce un'immagine a JPEG (lato lungo max `max` px). Restituisce {blob, w, h}.
window.shrinkImage = async function (blob, max = 1200) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const out = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
  return { blob: out, w, h };
};
