// WindyHub is a protected area of the group portal. It has no separate credentials.
const byId = id => document.getElementById(id);
const revision = document.querySelector('meta[name="windyhub-revision"]').content;
const subject = document.querySelector('meta[name="windyhub-subject"]').content;
const update = byId('pwaUpdate'), exit = byId('accountLogout');
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('kg-portal-logout') : null;
let leaving = false;
function say(text, tone = 'info') {
  const message = byId('pwaMessage');
  message.textContent = text;
  message.hidden = !text;
  message.dataset.tone = tone;
}
function leave(path) {
  leaving = true;
  document.body.hidden = true;
  location.replace(path);
}
function connection() {
  byId('pwaConnection').textContent = navigator.onLine ? 'Çevrimiçi' : 'Çevrimdışı';
  byId('pwaConnection').dataset.online = String(navigator.onLine);
}
async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    return await fetch(path, {credentials:'same-origin', cache:'no-store', redirect:'error', signal:controller.signal, ...options});
  } finally { clearTimeout(timer); }
}
async function verify(manual = false) {
  if (leaving || exit.disabled) return;
  if (manual) {
    update.disabled = true;
    say('Güncellemeler kontrol ediliyor…');
  }
  try {
    const response = await request('/windyhub/session');
    if (leaving || exit.disabled) return;
    if (response.status === 401) return leave('/login');
    if (response.status === 403) return leave('/');
    if (!response.ok) throw new Error();
    const state = await response.json();
    if (encodeURIComponent(state.subject) !== subject) return leave('/');
    if (manual && state.revision !== revision) return location.reload();
    if (manual) say('Herhangi bir güncelleme yok.', 'success');
    else if (state.revision !== revision) say('Yeni rapor hazır. Açmak için güncellemeleri kontrol edin.');
    document.body.hidden = false;
  } catch {
    if (document.body.hidden) return leave('/');
    say('Bağlantı kurulamadı. Lütfen tekrar deneyin.', 'warning');
  } finally { if (!leaving && !exit.disabled) update.disabled = false; }
}
exit.addEventListener('click', async () => {
  if (leaving || exit.disabled) return;
  if (!navigator.onLine) return say('Çıkış yapmak için internete bağlanın.', 'warning');
  update.disabled = exit.disabled = true;
  exit.textContent = 'Çıkış yapılıyor…';
  try {
    const response = await request('/api/auth/logout', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'
    }).catch(() => null);
    // The POST may have ended the session even if its response did not arrive.
    if (response?.status !== 200 || !response.headers.get('content-type')?.includes('application/json')) {
      if ((await request('/windyhub/session')).status !== 401) throw new Error();
    }
    channel?.postMessage('signed-out');
    leave('/login');
  } catch {
    update.disabled = exit.disabled = false;
    exit.textContent = 'Çıkış yap';
    say('Çıkış doğrulanamadı. Oturumunuz açık olabilir. Lütfen tekrar deneyin.', 'warning');
  }
});
update.addEventListener('click', () => verify(true));
channel?.addEventListener('message', event => { if (event.data === 'signed-out') leave('/login'); });
window.addEventListener('online', () => { connection(); verify(); });
window.addEventListener('offline', connection);
window.addEventListener('pagehide', () => { document.body.hidden = true; });
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !leaving && !exit.disabled) {
    document.body.hidden = true;
    verify();
  }
});
const topbar = document.querySelector('.topbar');
if (topbar) {
  const resize = () => document.documentElement.style.setProperty('--portal-header-height', topbar.offsetHeight + 'px');
  new ResizeObserver(resize).observe(topbar);
  resize();
}
connection();
