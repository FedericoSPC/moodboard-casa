{
const $ = id => document.getElementById(id);
function show() {
  if (!SB.configured) { $('cfg').hidden = false; return; }
  $('lf').hidden = SB.logged; $('in').hidden = !SB.logged;
  if (SB.logged) $('who').textContent = 'Accesso come ' + SB.email;
}
$('lf').addEventListener('submit', async e => {
  e.preventDefault(); $('lerr').textContent = ''; $('lb').disabled = true;
  try { await SB.login($('le').value, $('lp').value); show(); }
  catch (err) { $('lerr').textContent = /invalid/i.test(err.message) ? 'Email o password non corretti.' : err.message; }
  finally { $('lb').disabled = false; }
});
$('out').onclick = () => { SB.logout(); show(); };
$('open').onclick = () => { if (window.MB_CONFIG.site) chrome.tabs.create({ url: window.MB_CONFIG.site }); };
show();
}
