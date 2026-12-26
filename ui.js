const L = {
 tr:['profil','ayarlar','modlar','sürüm listesi','OYNA','aktif','kapalı','Oyun açılınca sunucuya gir','Sunucu IP','Dil','Sodium otomatik kur','Java yolu (boş = otomatik)','Kaydet','Kapat','Oyuncu adı','Offline ekle','Microsoft ile giriş','Sil','Klasör','Ekle','Ara','Kur','Kaynak paketleri','Önce bir Fabric sürümü ekle','Emin misin?','Kuruldu','Test sürümleri','Kıvılzen görünümü'],
 az:['profil','ayarlar','modlar','versiya siyahısı','OYNA','aktiv','bağlı','Oyun açılanda serverə qoşul','Server IP','Dil','Sodium avtomatik qur','Java yolu (boş = avtomatik)','Yadda saxla','Bağla','Oyunçu adı','Offline əlavə et','Microsoft ilə giriş','Sil','Qovluq','Əlavə et','Axtar','Qur','Resurs paketləri','Əvvəlcə Fabric versiyası əlavə et','Əminsən?','Quruldu','Test versiyaları','Kıvılzen görünüşü'],
 en:['profile','settings','mods','versions','PLAY','online','offline','Join server on start','Server IP','Language','Auto-install Sodium','Java path (empty = auto)','Save','Close','Player name','Add offline','Sign in with Microsoft','Delete','Folder','Add','Search','Install','Resource packs','Add a Fabric version first','Are you sure?','Installed','Test versions','Kivilzen theme'],
 es:['perfil','ajustes','mods','versiones','JUGAR','en línea','apagado','Entrar al servidor al iniciar','IP del servidor','Idioma','Instalar Sodium','Ruta de Java (vacío = auto)','Guardar','Cerrar','Nombre','Añadir offline','Entrar con Microsoft','Borrar','Carpeta','Añadir','Buscar','Instalar','Paquetes de recursos','Añade primero una versión Fabric','¿Seguro?','Instalado','Versiones de prueba','Tema Kivilzen']};
let c;
const $ = id => document.getElementById(id), t = i => L[c.lang][i];
function el(tag, text, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); if (text) e.textContent = text; e.append(...kids); return e; }
const btn = (text, fn) => el('button', text, { className: 'btn', onclick: ev => { ev.stopPropagation(); Promise.resolve(fn()).catch(err => alert(err.message)); } });
const row = (text, ...kids) => el('div', '', { className: 'row' }, el('span', text), ...kids);
const save = () => api.call('save', c);
const current = () => c.profiles.find(p => p.id === c.selected);
function open(...kids) { $('box').replaceChildren(...kids, btn(t(13), close)); $('modal').style.display = 'grid'; }
const close = () => { $('modal').style.display = 'none'; };

function draw() {
  const a = c.accounts[c.account];
  $('profile').textContent = a ? a.name : t(0);
  $('gear').textContent = '⚙ ' + t(1); $('mods').textContent = t(2); $('versions').textContent = t(3); $('rp').textContent = t(22); $('play').textContent = t(4); $('ip').textContent = c.ip;
  $('list').replaceChildren(...c.profiles.map(p => {
    const r = row(p.mc, el('small', p.fabric ? 'Fabric' : ''), btn('⋮', () => open(el('h3', p.mc), btn(t(18), () => api.call('folder', p.id)), btn(t(17), async () => {
      if (!confirm(t(24))) return;
      await api.call('removeProfile', p.id); c.profiles = c.profiles.filter(x => x !== p); c.selected = c.profiles[0]?.id; await save(); draw(); close();
    }))));
    if (p.id === c.selected) r.classList.add('on');
    r.onclick = () => { c.selected = p.id; save(); draw(); };
    return r;
  }));
}

async function status() {
  try {
    const s = await (await fetch('https://api.mcsrvstat.us/3/' + encodeURIComponent(c.ip))).json();
    $('dot').style.background = s.online ? '#3fc000' : '#a00';
    $('online').textContent = s.online ? `${t(5)}: ${s.players.online}/${s.players.max}` : t(6);
  } catch { $('online').textContent = t(6); }
}

function accounts() {
  const name = el('input', '', { placeholder: t(14), maxLength: 16 });
  const add = async a => { c.account = c.accounts.push(a) - 1; await save(); draw(); accounts(); };
  open(...c.accounts.map((a, i) => row(`${a.name} (${a.type === 'ms' ? 'Microsoft' : 'offline'})`,
    btn('✓', async () => { c.account = i; await save(); draw(); close(); }),
    btn(t(17), async () => { c.accounts.splice(i, 1); c.account = 0; await save(); draw(); accounts(); }))),
    name, btn(t(15), () => /^\w{3,16}$/.test(name.value) ? add({ type: 'offline', name: name.value }) : alert('3-16: A-Z 0-9 _')),
    btn(t(16), async () => add(await api.call('msLogin'))));
}

function settings(first) {
  const lang = el('select', '', {}, ...[['tr', 'Türkçe'], ['az', 'Azərbaycanca'], ['en', 'English'], ['es', 'Español']].map(([v, n]) => el('option', n, { value: v })));
  lang.value = c.lang;
  lang.onchange = () => { c.lang = lang.value; draw(); settings(first); };
  const field = (i, key, type) => { const e = el('input', '', { type }); if (type === 'checkbox') e.checked = c[key]; else e.value = c[key]; e.onchange = () => { c[key] = type === 'checkbox' ? e.checked : e.value.trim(); }; return el('label', t(i), {}, e); };
  const ram = field(0, 'ram', 'number'); ram.firstChild.textContent = 'RAM (GB)';
  open(el('h3', t(1)), el('label', t(9), {}, lang), field(7, 'autoJoin', 'checkbox'),
    ...(first ? [] : [field(8, 'ip', 'text'), ram, field(10, 'sodium', 'checkbox'), field(27, 'look', 'checkbox'), field(11, 'java', 'text')]),
    btn(t(12), async () => { await save(); draw(); status(); first ? accounts() : close(); }));
}

async function versions() {
  const all = (await (await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json')).json()).versions;
  const q = el('input', '', { placeholder: t(20) }), test = el('input', '', { type: 'checkbox' }), out = el('div');
  const add = async (v, fabric) => { const id = v.id + (fabric ? '-fabric' : ''); if (!c.profiles.some(p => p.id === id)) c.profiles.push({ id, mc: v.id, type: v.type, fabric }); c.selected = id; await save(); draw(); close(); };
  const list = () => out.replaceChildren(...all.filter(v => (test.checked || v.type === 'release') && v.id.includes(q.value)).map(v => row(v.id, btn('Vanilla', () => add(v, false)), btn('Fabric', () => add(v, true)))));
  q.oninput = test.onchange = list; list();
  open(el('h3', t(3)), q, el('label', t(26), {}, test), out);
}

async function mods(type = 'mod') {
  const p = current();
  if (!p || (type === 'mod' && !p.fabric)) return open(el('p', t(23)), btn(t(3), versions), btn(t(22), () => mods('resourcepack')));
  const q = el('input', '', { placeholder: t(20) }), out = el('div'), mine = el('div');
  const installed = async () => mine.replaceChildren(el('b', t(25)), ...(await api.call('files', p.id, type)).map(f => row(f, btn(t(17), async () => { await api.call('removeFile', p.id, type, f); installed(); }))));
  const search = async () => {
    const facets = [['project_type:' + type], ['versions:' + p.mc]]; if (type === 'mod') facets.push(['categories:fabric']);
    const r = await (await fetch(`https://api.modrinth.com/v2/search?limit=20&query=${encodeURIComponent(q.value)}&facets=${encodeURIComponent(JSON.stringify(facets))}`)).json();
    out.replaceChildren(...r.hits.map(h => {
      const b = btn(t(21), async () => { b.disabled = true; try { await api.call('install', p, h.project_id, type); b.textContent = '✓'; installed(); } finally { b.disabled = false; } });
      const r2 = row(h.title, b); r2.prepend(el('img', '', { src: h.icon_url || 'assets/logo.png', width: 36, height: 36 })); return r2;
    }));
  };
  let timer; q.oninput = () => { clearTimeout(timer); timer = setTimeout(search, 350); };
  open(el('h3', p.mc), el('div', '', {}, btn(t(2), () => mods('mod')), ' ', btn(t(22), () => mods('resourcepack'))), q, out, mine);
  await installed(); await search();
}

$('profile').onclick = accounts;
$('gear').onclick = () => settings(false);
$('mods').onclick = () => mods().catch(e => alert(e.message));
$('rp').onclick = () => mods('resourcepack').catch(e => alert(e.message));
$('versions').onclick = () => versions().catch(e => alert(e.message));
$('play').onclick = async () => {
  const profile = current(), account = c.accounts[c.account];
  if (!account) return accounts();
  if (!profile) return versions();
  $('play').disabled = true; $('logo').style.opacity = .35;
  try { await api.call('play', { profile, account, cfg: c }); }
  catch (e) { $('status').textContent = e.message; $('play').disabled = false; }
};
api.on('status', s => { $('status').textContent = s; });
api.on('closed', log => { $('play').disabled = false; $('logo').style.opacity = 1; $('status').textContent = log; });

(async () => {
  const saved = await api.call('load');
  c = { lang: 'tr', ip: 'kivilzenmc.mangoohost.live', autoJoin: true, sodium: true, look: true, ram: 3, java: '', accounts: [], account: 0,
    profiles: [{ id: '1.21.1-fabric', mc: '1.21.1', type: 'release', fabric: true }, { id: '1.21.5', mc: '1.21.5', type: 'release' }], selected: '1.21.1-fabric', ...saved };
  draw(); status(); setInterval(status, 60000);
  if (!saved) settings(true);
})();
