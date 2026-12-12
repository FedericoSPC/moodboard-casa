// Menu contestuale "Aggiungi al moodboard casa": trova l'immagine e apre la finestra di salvataggio.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'mb-add', title: 'Aggiungi al moodboard casa', contexts: ['all'] });
});

function b64(buf) {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Fotografa la scheda e ritaglia il riquadro dell'elemento (per video e reel).
async function captureCrop(tab, rect) {
  const shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  const bmp = await createImageBitmap(await (await fetch(shot)).blob());
  const k = bmp.width / (tab.width || bmp.width / (rect.dpr || 1));
  const x = Math.max(0, Math.round(rect.x * k)), y = Math.max(0, Math.round(rect.y * k));
  const w = Math.min(bmp.width - x, Math.round(rect.w * k)), h = Math.min(bmp.height - y, Math.round(rect.h * k));
  if (w < 40 || h < 40) return null;
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').drawImage(bmp, x, y, w, h, 0, 0, w, h);
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  return 'data:image/jpeg;base64,' + b64(await blob.arrayBuffer());
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'mb-add' || !tab) return;
  let found = null;
  try { found = await chrome.tabs.sendMessage(tab.id, { t: 'find' }, { frameId: info.frameId || 0 }); } catch (e) { /* pagina senza script (es. pagine di Chrome) */ }
  const item = { pageUrl: tab.url || '', title: tab.title || '', src: null, data: null, note: '' };
  if (info.mediaType === 'image' && info.srcUrl) item.src = info.srcUrl;
  if (found && found.src) item.src = found.src;
  if (!item.src && found && found.poster) item.src = found.poster;
  if (!item.src && found && found.rect && (info.frameId || 0) === 0) {
    try { item.data = await captureCrop(tab, found.rect); item.note = 'Fotogramma catturato dallo schermo'; } catch (e) { /* ignora */ }
  }
  const id = 'p' + Date.now();
  await chrome.storage.session.set({ [id]: item });
  const w = 480, h = 760;
  chrome.windows.create({ url: 'save.html#' + id, type: 'popup', width: w, height: h });
});
