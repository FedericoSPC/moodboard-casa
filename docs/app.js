{
const $ = id => document.getElementById(id);
const LBL = { love: 'Sì', maybe: 'Forse', no: 'No' };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let groups = [], members = [], images = [], votes = {}, urls = {};
let fil = 'all', grp = null, view = 'grid', cur = -1, list = [], busy = 0;
const me = () => SB.email;
const setSync = t => { $('sync').textContent = t; };
const img = id => images.find(i => i.id === id);
const vote = (id, who = me()) => (votes[id] && votes[id][who]) || { s: '', n: '' };
const live = () => images.filter(i => i.path && !i.x);
const rooms = () => groups.filter(g => g.kind === 'stanza');
const themes = () => groups.filter(g => g.kind === 'tema');
const gname = id => (groups.find(g => g.id === id) || {}).name;
const nameOf = e => (members.find(m => m.email === e) || {}).name || e.split('@')[0];

// ---------- dati ----------
async function load() {
  try {
    const [g, m, im, v] = await Promise.all([
      SB.get('groups?select=*&order=sort,name'), SB.get('members?select=email,name'),
      SB.get('images?select=*&order=created_at.desc,id'), SB.get('votes?select=*')
    ]);
    groups = g; members = m.map(x => ({ ...x, email: x.email.toLowerCase() })); images = im;
    votes = {};
    for (const r of v) (votes[r.image_id] = votes[r.image_id] || {})[r.email.toLowerCase()] = { s: r.s, n: r.n };
    const need = images.filter(i => i.path && !urls[i.path]).map(i => i.path);
    Object.assign(urls, await SB.sign(need));
    if (!members.find(x => x.email === me())) setSync('Il tuo account non è tra i membri: chiedi di aggiungerlo.');
    else setSync('Aggiornato');
    render();
  } catch (e) { handle(e); }
}
function handle(e) {
  if (e.message === 'login') { showLogin(); return; }
  setSync('Errore: ' + e.message);
}
async function write(fn) {
  busy++; setSync('Salvataggio…');
  try { await fn(); setSync('Salvato'); } catch (e) { handle(e); load(); } finally { busy--; }
}
function setImg(id, patch) {
  const i = img(id); if (!i) return;
  Object.assign(i, patch); render();
  write(() => SB.patch('images?id=eq.' + encodeURIComponent(id), { ...patch, updated_at: new Date().toISOString() }));
}
function setVote(id, patch) {
  const v = { ...vote(id), ...patch };
  (votes[id] = votes[id] || {})[me()] = v; render();
  write(() => SB.upsert('votes', [{ image_id: id, email: me(), s: v.s, n: v.n, updated_at: new Date().toISOString() }], 'image_id,email'));
}
function toggleG(id, g, force) {
  const i = img(id); if (!i) return;
  const has = i.g.includes(g); if (has && force) return;
  setImg(id, { g: has ? i.g.filter(x => x !== g) : i.g.concat(g) });
}

// ---------- vista ----------
function visible() {
  return images.filter(i => {
    if (!i.path) return false;
    if (fil === 'trash') return i.x;
    if (i.x) return false;
    const s = vote(i.id).s;
    if (fil === 'todo' && s) return false;
    if (['love', 'maybe', 'no'].includes(fil) && s !== fil) return false;
    if (fil === 'both' && !(members.length && members.every(m => vote(i.id, m.email).s === 'love'))) return false;
    if (grp && !i.g.includes(grp)) return false;
    return true;
  });
}
const count = g => live().filter(i => i.g.includes(g) && vote(i.id).s !== 'no').length;
function cover(g) { const f = live().find(i => i.g.includes(g) && vote(i.id).s === 'love') || live().find(i => i.g.includes(g) && vote(i.id).s !== 'no'); return f && urls[f.path]; }
const custom = g => (g.id.startsWith('c-') || g.id.startsWith('r-')) && g.id !== 'c-arte' && g.id !== 'c-fuori';
function gBtn(g) {
  const c = cover(g.id);
  return `<button class="g" data-g="${esc(g.id)}" aria-pressed="${grp === g.id}"><span class="sw"${c ? ` style="background-image:url('${esc(c)}')"` : ''}></span>${esc(g.name)}<span class="n">${count(g.id) || ''}</span>${custom(g) ? `<span class="x" data-delg="${esc(g.id)}" role="button" aria-label="Elimina ${g.kind}">×</span>` : ''}</button>`;
}
function othersHtml(id) {
  return members.filter(m => m.email !== me()).map(m => { const v = vote(id, m.email); return v.s ? `<span class="ob ${v.s}">${esc(m.name)}: ${LBL[v.s]}</span>` : ''; }).join('');
}
function card(i) {
  const v = vote(i.id), id = esc(i.id);
  const tags = i.g.map(g => gname(g) ? `<span class="tag${g.startsWith('t-') || g.startsWith('c-') ? ' t' : ''}">${esc(gname(g))}</span>` : '').join('');
  return `<figure class="card${v.s ? ' s-' + v.s : ''}${i.x ? ' gone' : ''}" draggable="true" data-id="${id}"><button class="del" data-x="${id}">${i.x ? 'Ripristina' : 'Elimina'}</button><button class="ph" data-open="${id}" aria-label="Apri immagine"><img src="${esc(urls[i.path] || '')}" width="${i.w || 600}" height="${i.h || 800}" loading="lazy" alt="Immagine di ispirazione"></button><div class="acts">${['love', 'maybe', 'no'].map(s => `<button data-s="${s}" data-id="${id}" aria-pressed="${v.s === s}">${LBL[s]}</button>`).join('')}</div><div class="others">${othersHtml(i.id)}</div><div class="tags">${tags}</div>${v.n ? `<p class="note">${esc(v.n)}</p>` : ''}</figure>`;
}
function thumb(i) {
  const v = vote(i.id), col = v.s === 'love' ? 'var(--pet)' : v.s === 'maybe' ? 'var(--oak)' : 'transparent';
  return `<button data-open="${esc(i.id)}" aria-label="Apri immagine"><img src="${esc(urls[i.path] || '')}" loading="lazy" alt="Immagine di ispirazione"><span class="dot" style="background:${col};${v.s ? '' : 'display:none'}"></span></button>`;
}
function render() {
  const L = live(), c = { love: 0, maybe: 0, no: 0 };
  L.forEach(i => { const s = vote(i.id).s; if (s) c[s]++; });
  const both = L.filter(i => members.length > 1 && members.every(m => vote(i.id, m.email).s === 'love')).length;
  $('stats').innerHTML = [['Sì', c.love], ['Forse', c.maybe], ['No', c.no], ['Da vedere', L.length - c.love - c.maybe - c.no], ['Piace a tutti', both]].map(([l, n]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');
  $('rooms').innerHTML = rooms().map(gBtn).join('');
  $('themes').innerHTML = themes().map(gBtn).join('');
  const pending = images.filter(i => !i.path).length;
  const banner = pending ? `<p class="banner">${pending} foto del moodboard iniziale ancora da caricare: trascina qui i file della cartella <b>moodboard-web/img</b> (o usa Aggiungi foto). Stanze e temi verranno abbinati da soli.</p>` : '';
  const vis = visible();
  list = vis.map(i => i.id);
  if (view === 'grid') {
    $('main').innerHTML = banner + (vis.length ? `<div class="wall">${vis.map(card).join('')}</div>` : `<p class="empty">${fil === 'trash' ? 'Nessuna immagine eliminata.' : 'Nessuna immagine con questo filtro.'}</p>`);
  } else {
    const kept = vis.filter(i => vote(i.id).s !== 'no');
    const order = [];
    const secs = groups.filter(g => !grp || g.id === grp).map(g => {
      const ids = kept.filter(i => i.g.includes(g.id)); ids.forEach(i => order.push(i.id));
      return ids.length ? `<section class="sec"><h3>${esc(g.name)}<span>${ids.length} foto</span></h3><div class="strip">${ids.map(thumb).join('')}</div></section>` : '';
    }).join('');
    const loose = grp ? [] : kept.filter(i => !i.g.length); loose.forEach(i => order.push(i.id));
    list = [...new Set(order)];
    $('main').innerHTML = banner + ((secs + (loose.length ? `<section class="sec"><h3>Senza stanza<span>${loose.length} foto da assegnare</span></h3><div class="strip">${loose.map(thumb).join('')}</div></section>` : '')) || `<p class="empty">Nessuna foto assegnata con questo filtro.</p>`);
  }
  if (cur >= 0) fillDetail();
}
function fillDetail() {
  const id = list[cur]; if (!id) { closeD(); return; }
  const i = img(id), v = vote(id);
  $('bimg').src = urls[i.path] || '';
  $('pos').textContent = (cur + 1) + ' di ' + list.length;
  $('ddel').textContent = i.x ? 'Ripristina' : 'Elimina';
  $('dacts').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', v.s === b.dataset.s));
  $('drooms').innerHTML = rooms().map(g => `<button data-tg="${esc(g.id)}" aria-pressed="${i.g.includes(g.id)}">${esc(g.name)}</button>`).join('');
  $('dthemes').innerHTML = themes().map(g => `<button data-tg="${esc(g.id)}" aria-pressed="${i.g.includes(g.id)}">${esc(g.name)}</button>`).join('');
  $('dothers').innerHTML = members.filter(m => m.email !== me()).map(m => { const o = vote(id, m.email); return o.s || o.n ? `<h4>${esc(m.name)}</h4>${o.s ? `<p class="others"><span class="ob ${o.s}">${LBL[o.s]}</span></p>` : ''}${o.n ? `<p class="onote">${esc(o.n)}</p>` : ''}` : ''; }).join('');
  let src = '';
  try { src = i.source && i.source.startsWith('http') ? new URL(i.source).hostname.replace(/^www\./, '') : ''; } catch (e) { src = ''; }
  $('dsrc').innerHTML = src ? `Da <a href="${esc(i.source)}" target="_blank" rel="noopener">${esc(src)}</a>${i.added_by ? ' · aggiunta da ' + esc(nameOf(i.added_by)) : ''}` : '';
  if (document.activeElement !== $('dnote')) $('dnote').value = v.n || '';
}
function openD(id) { cur = list.indexOf(id); if (cur < 0) { list = [id]; cur = 0; } $('ov').classList.add('on'); fillDetail(); $('close').focus(); }
function closeD() { cur = -1; $('ov').classList.remove('on'); }
function step(d) { if (cur < 0) return; cur = (cur + d + list.length) % list.length; fillDetail(); }

// ---------- caricamento foto ----------
const slug = s => s.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 90) || 'foto';
async function addFiles(files) {
  files = [...files].filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  let ok = 0, skip = 0, fail = 0;
  for (const f of files) {
    setSync(`Carico ${ok + skip + fail + 1} di ${files.length}…`);
    try {
      let id = slug(f.name);
      const ex = img(id);
      if (ex && ex.path) { skip++; continue; }
      if (!ex && images.some(i => i.id === id)) id += '-' + Date.now().toString(36);
      const { blob, w, h } = await shrinkImage(f);
      const path = id + '.jpg';
      await SB.upload(path, blob);
      await SB.upsert('images', [ex ? { id, path, w, h } : { id, path, w, h, g: grp ? [grp] : [], added_by: me() }], 'id');
      ok++;
    } catch (e) { if (e.message === 'login') { showLogin(); return; } fail++; }
  }
  setSync(`Caricate ${ok}${skip ? `, ${skip} già presenti` : ''}${fail ? `, ${fail} non riuscite` : ''}`);
  load();
}
$('fi').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
let dragDepth = 0;
const isFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragenter', e => { if (isFiles(e)) { dragDepth++; $('drop').classList.add('on'); } });
window.addEventListener('dragleave', e => { if (isFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('drop').classList.remove('on'); } });
window.addEventListener('dragover', e => { if (isFiles(e)) e.preventDefault(); });
window.addEventListener('drop', e => { if (isFiles(e)) { e.preventDefault(); dragDepth = 0; $('drop').classList.remove('on'); addFiles(e.dataTransfer.files); } });

// ---------- eventi ----------
document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-delg]'); if (!t || !$('app').contains(t)) return;
  if (t.dataset.delg) {
    e.stopPropagation(); const gid = t.dataset.delg; const gg = groups.find(g => g.id === gid);
    const n = images.filter(i => i.g.includes(gid)).length;
    if (n && !confirm(`Eliminare ${gg ? gg.kind + ' «' + gg.name + '»' : 'questo gruppo'}? Le ${n} foto assegnate restano nel moodboard, solo senza questa ${gg ? gg.kind : 'voce'}.`)) return;
    groups = groups.filter(g => g.id !== gid);
    images.forEach(i => { if (i.g.includes(gid)) setImg(i.id, { g: i.g.filter(x => x !== gid) }); });
    if (grp === gid) grp = null; render();
    write(() => SB.del('groups?id=eq.' + encodeURIComponent(gid))); return;
  }
  if (t.dataset.f) { fil = t.dataset.f; $('fil').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === t)); render(); }
  else if (t.dataset.v) { view = t.dataset.v; $('vw').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === t)); render(); }
  else if (t.dataset.g) { grp = grp === t.dataset.g ? null : t.dataset.g; render(); }
  else if (t.dataset.x) setImg(t.dataset.x, { x: !img(t.dataset.x).x });
  else if (t.id === 'ddel') {
    const id = list[cur]; if (!id) return; const was = img(id).x; setImg(id, { x: !was });
    if (!was && fil !== 'trash') { list = visible().map(i => i.id); if (!list.length) closeD(); else { cur = Math.min(cur, list.length - 1); fillDetail(); } }
  }
  else if (t.dataset.open) openD(t.dataset.open);
  else if (t.dataset.s) { const id = t.dataset.id || list[cur]; if (id) setVote(id, { s: vote(id).s === t.dataset.s ? '' : t.dataset.s }); }
  else if (t.dataset.tg) { const id = list[cur]; if (id) toggleG(id, t.dataset.tg); }
});
$('close').onclick = closeD; $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
$('ov').addEventListener('click', e => { if (e.target === $('ov')) closeD(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.getAttribute('for') === 'fi') { $('fi').click(); return; }
  if (cur < 0 || e.target === $('dnote')) return;
  if (e.key === 'Escape') closeD(); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1);
  else if (['1', '2', '3'].includes(e.key)) { const s = ['love', 'maybe', 'no'][+e.key - 1], id = list[cur]; setVote(id, { s: vote(id).s === s ? '' : s }); }
});
let nt;
$('dnote').addEventListener('input', e => {
  const id = list[cur]; if (!id) return; const n = e.target.value;
  (votes[id] = votes[id] || {})[me()] = { ...vote(id), n };
  clearTimeout(nt); nt = setTimeout(() => setVote(id, { n }), 700);
});
['addr', 'addf'].forEach(fid => $(fid).addEventListener('submit', e => {
  e.preventDefault(); const f = e.currentTarget, inp = f.querySelector('input'), n = inp.value.trim(); if (!n) return;
  const kind = f.dataset.kind;
  const g = { id: (kind === 'stanza' ? 'r-' : 'c-') + Date.now().toString(36), name: n, kind, sort: 100 };
  groups.push(g); inp.value = ''; render();
  write(() => SB.upsert('groups', [g], 'id'));
}));
let dragId = null;
document.addEventListener('dragstart', e => { const c = e.target.closest && e.target.closest('.card'); if (!c) return; dragId = c.dataset.id; c.classList.add('drag'); e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'copy'; });
document.addEventListener('dragend', () => { document.querySelectorAll('.drag,.over').forEach(x => x.classList.remove('drag', 'over')); dragId = null; });
document.addEventListener('dragover', e => { const g = e.target.closest && e.target.closest('.g'); if (g && dragId) { e.preventDefault(); document.querySelectorAll('.over').forEach(x => x !== g && x.classList.remove('over')); g.classList.add('over'); } });
document.addEventListener('drop', e => { const g = e.target.closest && e.target.closest('.g'); if (g && dragId) { e.preventDefault(); toggleG(dragId, g.dataset.g, true); } });

// ---------- accesso ----------
function showLogin() { $('app').hidden = true; $('login').hidden = false; $('le').focus(); }
function showApp() { $('login').hidden = true; $('app').hidden = false; $('whoami').textContent = 'Accesso come ' + me(); load(); }
$('lf').addEventListener('submit', async e => {
  e.preventDefault(); $('lerr').textContent = ''; $('lb').disabled = true;
  try { await SB.login($('le').value, $('lp').value); $('lp').value = ''; showApp(); }
  catch (err) { $('lerr').textContent = /invalid/i.test(err.message) ? 'Email o password non corretti.' : err.message; }
  finally { $('lb').disabled = false; }
});
$('out').onclick = () => { SB.logout(); showLogin(); };
setInterval(() => { if (SB.logged && !document.hidden && !busy && document.activeElement !== $('dnote')) load(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && SB.logged) load(); });

if (!SB.configured) { document.body.innerHTML = '<p style="padding:24px">Manca la configurazione: inserisci URL e chiave in config.js.</p>'; }
else if (SB.logged) showApp(); else showLogin();
}
