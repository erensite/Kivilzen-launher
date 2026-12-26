const L = {
 tr:['profil','ayarlar','modlar','sürüm listesi','OYNA','aktif','kapalı','Oyun açılınca sunucuya gir','Sunucu IP','Dil','Sodium otomatik kur','Java yolu (boş = otomatik)','Kaydet','Kapat','Oyuncu adı','Offline ekle','Microsoft ile giriş','Sil','Klasör','Ekle','Ara','Kur','Kaynak paketleri','Önce bir Fabric sürümü ekle','Emin misin?','Kuruldu','Test sürümleri','Kıvılzen görünümü'],
 az:['profil','ayarlar','modlar','versiya siyahısı','OYNA','aktiv','bağlı','Oyun açılanda serverə qoşul','Server IP','Dil','Sodium avtomatik qur','Java yolu (boş = avtomatik)','Yadda saxla','Bağla','Oyunçu adı','Offline əlavə et','Microsoft ilə giriş','Sil','Qovluq','Əlavə et','Axtar','Qur','Resurs paketləri','Əvvəlcə Fabric versiyası əlavə et','Əminsən?','Quruldu','Test versiyaları','Kıvılzen görünüşü'],
 en:['profile','settings','mods','versions','PLAY','online','offline','Join server on start','Server IP','Language','Auto-install Sodium','Java path (empty = auto)','Save','Close','Player name','Add offline','Sign in with Microsoft','Delete','Folder','Add','Search','Install','Resource packs','Add a Fabric version first','Are you sure?','Installed','Test versions','Kivilzen theme'],
 es:['perfil','ajustes','mods','versiones','JUGAR','en línea','apagado','Entrar al servidor al iniciar','IP del servidor','Idioma','Instalar Sodium','Ruta de Java (vacío = auto)','Guardar','Cerrar','Nombre','Añadir offline','Entrar con Microsoft','Borrar','Carpeta','Añadir','Buscar','Instalar','Paquetes de recursos','Añade primero una versión Fabric','¿Seguro?','Instalado','Versiones de prueba','Tema Kivilzen']};
let c, view = 'home';
const $ = id => document.getElementById(id), t = i => L[c.lang][i];
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const toast = m => { $('status').textContent = m; };
const btn = (text, fn, cls = 'btn') => el('button', { className: cls, onclick: () => Promise.resolve(fn()).catch(e => toast(e.message)) }, text);
const row = (text, ...kids) => el('div', { className: 'row' }, el('span', {}, text), ...kids);
const save = () => api.call('save', c);
const loaderOf = p => p.loader || (p.fabric ? 'fabric' : '');
const label = p => `${p.mc} ${loaderOf(p) || 'vanilla'}`;
const current = () => c.profiles.find(p => p.id === c.selected);
const picker = after => { const s = el('select', {}, ...c.profiles.map(p => el('option', { value: p.id }, label(p)))); s.value = c.selected; s.onchange = async () => { c.selected = s.value; await save(); after(); }; return s; };

function go(name) {
  view = name;
  const pages = { home: homePage, mods: () => content('mod'), packs: () => content('resourcepack'), versions, settings, profile };
  const titles = { home: '', mods: t(2), packs: t(22), versions: t(3), settings: t(1), profile: t(0) };
  $('tabs').replaceChildren(...['mods', 'packs', 'versions'].map(n => btn(titles[n], () => go(n), n === name ? 'tab on' : 'tab')));
  const a = c.accounts[c.account];
  $('user').textContent = '👤 ' + (a ? a.name : t(0));
  $('gear').textContent = '⚙ ' + t(1);
  const page = el('section');
  if (name !== 'home') page.append(el('div', { className: 'head' }, el('h2', {}, titles[name]), btn('✕', () => go('home'), 'close')));
  $('page').replaceChildren(page);
  Promise.resolve(pages[name]()).then(nodes => page.append(...nodes)).catch(e => toast(e.message));
}

function homePage() {
  const play = btn(t(4), async () => {
    const profile = current(), account = c.accounts[c.account];
    if (!account) return go('profile');
    if (!profile) return go('versions');
    play.disabled = true;
    try { await api.call('play', { profile, account, cfg: c }); }
    catch (e) { play.disabled = false; throw e; }
  }, 'play');
  play.id = 'play';
  const server = el('p', { id: 'server' }, '...');
  status(server);
  return [el('img', { src: 'assets/logo.png', className: 'hero' }), server, el('div', { className: 'bar' }, picker(() => {}), play)];
}

async function status(node) {
  try {
    const s = await (await fetch('https://api.mcsrvstat.us/3/' + encodeURIComponent(c.ip))).json();
    node.textContent = `${s.online ? '🟢' : '🔴'} ${c.ip}  •  ${s.online ? `${t(5)}: ${s.players.online}/${s.players.max}` : t(6)}`;
  } catch { node.textContent = '🔴 ' + t(6); }
}

async function content(type) {
  const p = current();
  if (!p || (type === 'mod' && !loaderOf(p))) return [el('p', {}, t(23) + ' (Fabric / Forge)'), btn(t(3), () => go('versions'))];
  const q = el('input', { placeholder: t(20) }), out = el('div', { className: 'grid' }), mine = el('div');
  const installed = async () => mine.replaceChildren(el('h3', {}, t(25)), ...(await api.call('files', p.id, type)).map(f => row(f, btn(t(17), async () => { await api.call('removeFile', p.id, type, f); await installed(); }))));
  const search = async () => {
    const facets = [['project_type:' + type], ['versions:' + p.mc]]; if (type === 'mod') facets.push(['categories:' + loaderOf(p)]);
    const r = await (await fetch(`https://api.modrinth.com/v2/search?limit=30&query=${encodeURIComponent(q.value)}&facets=${encodeURIComponent(JSON.stringify(facets))}`)).json();
    out.replaceChildren(...r.hits.map(h => {
      const b = btn(t(21), async () => { b.disabled = true; try { await api.call('install', p, h.project_id, type); b.textContent = '✓'; await installed(); } finally { b.disabled = false; } });
      return el('div', { className: 'card' }, el('img', { src: h.icon_url || 'assets/logo.png' }), el('b', {}, h.title), b);
    }));
  };
  let timer; q.oninput = () => { clearTimeout(timer); timer = setTimeout(() => search().catch(e => toast(e.message)), 350); };
  await installed(); await search();
  return [el('div', { className: 'tools' }, picker(() => go(view)), q), out, mine];
}

async function versions() {
  const all = (await (await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json')).json()).versions;
  const q = el('input', { placeholder: t(20) }), test = el('input', { type: 'checkbox' }), out = el('div');
  const add = async (v, loader) => { const id = v.id + (loader ? '-' + loader : ''); if (!c.profiles.some(p => p.id === id)) c.profiles.push({ id, mc: v.id, type: v.type, loader }); c.selected = id; await save(); go('home'); };
  const list = () => out.replaceChildren(...all.filter(v => (test.checked || v.type === 'release') && v.id.includes(q.value)).map(v => row(v.id, btn('Vanilla', () => add(v, '')), btn('Fabric', () => add(v, 'fabric')), btn('Forge', () => add(v, 'forge')))));
  q.oninput = test.onchange = list; list();
  const mine = c.profiles.map(p => row(label(p), btn(t(18), () => api.call('folder', p.id)), btn(t(17), async () => {
    if (!confirm(t(24))) return;
    await api.call('removeProfile', p.id); c.profiles = c.profiles.filter(x => x !== p); c.selected = c.profiles[0]?.id; await save(); go('versions');
  })));
  return [el('h3', {}, t(25)), ...mine, el('div', { className: 'tools' }, q, el('label', {}, t(26), test)), out];
}

function profile() {
  const name = el('input', { placeholder: t(14), maxLength: 16 });
  const add = async a => { c.account = c.accounts.push(a) - 1; await save(); go('profile'); };
  return [...c.accounts.map((a, i) => row(`${i === c.account ? '✔ ' : ''}${a.name} (${a.type === 'ms' ? 'Microsoft' : 'offline'})`,
    btn('✓', async () => { c.account = i; await save(); go('home'); }),
    btn(t(17), async () => { c.accounts.splice(i, 1); c.account = 0; await save(); go('profile'); }))),
    el('div', { className: 'tools' }, name, btn(t(15), () => /^\w{3,16}$/.test(name.value) ? add({ type: 'offline', name: name.value }) : toast('3-16: A-Z 0-9 _'))),
    btn(t(16), async () => add(await api.call('msLogin')))];
}

function settings() {
  const lang = el('select', {}, ...[['tr', 'Türkçe'], ['az', 'Azərbaycanca'], ['en', 'English'], ['es', 'Español']].map(([v, n]) => el('option', { value: v }, n)));
  lang.value = c.lang;
  lang.onchange = async () => { c.lang = lang.value; await save(); go('settings'); };
  const field = (i, key, type, text) => { const e = el('input', { type }); if (type === 'checkbox') e.checked = c[key]; else e.value = c[key]; e.onchange = () => { c[key] = type === 'checkbox' ? e.checked : e.value.trim(); save(); }; return el('label', {}, text || t(i), e); };
  return [el('label', {}, t(9), lang), field(7, 'autoJoin', 'checkbox'), field(8, 'ip', 'text'), field(0, 'ram', 'number', 'RAM (GB)'), field(10, 'sodium', 'checkbox'), field(27, 'look', 'checkbox'), field(11, 'java', 'text'), btn(t(12), async () => { await save(); go('home'); })];
}

$('home').onclick = () => go('home');
$('user').onclick = () => go('profile');
$('gear').onclick = () => go('settings');
api.on('status', toast);
api.on('closed', log => { if ($('play')) $('play').disabled = false; toast(log); });

(async () => {
  const saved = await api.call('load');
  c = { lang: 'tr', ip: 'kivilzenmc.mangoohost.live', autoJoin: true, sodium: true, look: true, ram: 3, java: '', accounts: [], account: 0,
    profiles: [{ id: '1.21.1-fabric', mc: '1.21.1', type: 'release', loader: 'fabric' }], selected: '1.21.1-fabric', ...saved };
  if (!saved) { await save(); go('settings'); } else go('home');
})();
