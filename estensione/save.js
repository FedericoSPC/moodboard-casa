{
const $ = id => document.getElementById(id);
const pid = location.hash.slice(1);
let item = null, status = '';
const sel = new Set();
const show = s => ['nolog', 'form', 'done'].forEach(k => { $(k).hidden = k !== s; });
function fail(msg) { $('err').textContent = msg; $('err').hidden = false; }

function chips(el, list) {
  el.textContent = '';
  for (const g of list) {
    const b = document.createElement('button');
    b.textContent = g.name; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => { sel.has(g.id) ? sel.delete(g.id) : sel.add(g.id); b.setAttribute('aria-pressed', String(sel.has(g.id))); };
    el.appendChild(b);
  }
}

async function getBlob() {
  if (item.data) return (await fetch(item.data)).blob();
  for (const cred of ['omit', 'include']) {
    try {
      const r = await fetch(item.src, { credentials: cred });
      if (r.ok) { const b = await r.blob(); if (b.size > 1000) return b; }
    } catch (e) { /* prova la prossima */ }
  }
  throw new Error('download');
}

function newId() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  let host = 'web';
  try { host = new URL(item.pageUrl).hostname.replace(/^www\./, '').split('.')[0] || 'web'; } catch (e) { /* ok */ }
  return `web_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_${host.replace(/[^a-z0-9-]/gi, '')}`;
}

async function save() {
  $('save').disabled = true; $('save').textContent = 'Caricamento…'; $('err').hidden = true;
  try {
    const raw = await getBlob();
    let shrunk;
    try { shrunk = await shrinkImage(raw); } catch (e) { throw new Error('formato'); }
    const id = newId(), path = id + '.jpg';
    await SB.upload(path, shrunk.blob);
    await SB.upsert('images', [{ id, path, w: shrunk.w, h: shrunk.h, g: [...sel], source: item.pageUrl || null, added_by: SB.email }], 'id');
    const n = $('note').value.trim();
    if (status || n) await SB.upsert('votes', [{ image_id: id, email: SB.email, s: status, n }], 'image_id,email');
    await chrome.storage.session.remove(pid);
    show('done');
    setTimeout(() => window.close(), 1500);
  } catch (e) {
    $('save').disabled = false; $('save').textContent = 'Salva nel moodboard';
    if (e.message === 'login') { show('nolog'); return; }
    fail(e.message === 'download' ? 'Il sito non permette di scaricare questa immagine. Aprila da sola (clic destro › Apri immagine in una nuova scheda) e riprova da lì.'
      : e.message === 'formato' ? 'Formato immagine non leggibile. Prova a salvare un\'altra versione della foto.'
      : 'Errore: ' + e.message);
  }
}

async function start() {
  if (!SB.configured || !SB.logged) { show('nolog'); return; }
  item = (await chrome.storage.session.get(pid))[pid];
  if (!item) { show('done'); $('okmsg').textContent = 'Niente da salvare: fai clic destro su un\'immagine e scegli "Aggiungi al moodboard casa".'; return; }
  show('form');
  $('src').textContent = item.title || item.pageUrl;
  if (item.data || item.src) $('img').src = item.data || item.src;
  else fail('Non ho trovato un\'immagine in quel punto. Prova a fare clic destro direttamente sulla foto.');
  $('img').onerror = () => fail('Anteprima non disponibile: provo comunque a salvarla.');
  if (item.note) $('note').placeholder = item.note + '. Cosa ti piace?';
  $('st').querySelectorAll('button').forEach(b => b.onclick = () => {
    status = status === b.dataset.s ? '' : b.dataset.s;
    $('st').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.s === status)));
  });
  $('save').onclick = save;
  $('cancel').onclick = async () => { await chrome.storage.session.remove(pid); window.close(); };
  try {
    const groups = await SB.get('groups?select=id,name,kind&order=sort,name');
    chips($('rooms'), groups.filter(g => g.kind === 'stanza'));
    chips($('themes'), groups.filter(g => g.kind === 'tema' && g.id !== 'c-fuori'));
  } catch (e) {
    if (e.message === 'login') show('nolog'); else $('rooms').textContent = 'Stanze non disponibili: puoi salvare lo stesso.';
  }
}
start();
}
