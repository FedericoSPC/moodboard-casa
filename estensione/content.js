// Ricorda dove hai fatto clic destro e, su richiesta, trova l'immagine in quel punto.
let last = null;
document.addEventListener('contextmenu', e => { last = { x: e.clientX, y: e.clientY }; }, true);

function bestFromSrcset(img) {
  const set = img.getAttribute('srcset');
  if (!set) return img.currentSrc || img.src;
  let best = null, bw = 0;
  for (const part of set.split(',')) {
    const [url, d] = part.trim().split(/\s+/);
    const w = d && d.endsWith('w') ? parseInt(d) : d && d.endsWith('x') ? parseFloat(d) * 1000 : 1;
    if (url && w >= bw) { bw = w; best = url; }
  }
  return best ? new URL(best, location.href).href : (img.currentSrc || img.src);
}

function rectOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height, dpr: devicePixelRatio };
}

function inside(r, p) { return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom; }

function find() {
  if (!last) return null;
  const stack = document.elementsFromPoint(last.x, last.y);
  for (const el of stack) {
    if (el.tagName === 'IMG' && (el.currentSrc || el.src)) return { src: bestFromSrcset(el), rect: rectOf(el) };
    if (el.tagName === 'VIDEO') return { video: true, poster: el.poster || null, rect: rectOf(el) };
    const bg = getComputedStyle(el).backgroundImage;
    const m = bg && bg.match(/url\(["']?(.*?)["']?\)/);
    if (m && !m[1].startsWith('data:image/svg')) return { src: new URL(m[1], location.href).href, rect: rectOf(el) };
  }
  // Immagini coperte da livelli trasparenti (es. Instagram): cerca la più grande sotto il cursore.
  let pick = null, area = 0;
  for (const img of document.images) {
    const r = img.getBoundingClientRect();
    if (inside(r, last) && r.width * r.height > area && (img.currentSrc || img.src)) { area = r.width * r.height; pick = img; }
  }
  if (pick) return { src: bestFromSrcset(pick), rect: rectOf(pick) };
  for (const v of document.querySelectorAll('video')) {
    if (inside(v.getBoundingClientRect(), last)) return { video: true, poster: v.poster || null, rect: rectOf(v) };
  }
  return stack[0] ? { none: true, rect: rectOf(stack[0]) } : null;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg && msg.t === 'find') reply(find());
});
