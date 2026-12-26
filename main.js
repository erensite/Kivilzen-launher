const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('fs'), path = require('path'), https = require('https');
const { Client, Authenticator } = require('minecraft-launcher-core');
const { Auth } = require('msmc');
const Zip = require('adm-zip');
let win, running = false;
const home = path.join(app.getPath('appData'), '.kivilzen');
try { const old = app.getPath('userData'); if (!fs.existsSync(home) && fs.existsSync(old)) fs.renameSync(old, home); } catch {}
fs.mkdirSync(home, { recursive: true });
app.setPath('userData', home);
const loaderOf = p => p.loader || (p.fabric ? 'fabric' : '');
const data = (...p) => path.join(app.getPath('userData'), ...p);
const inst = id => data('instances', path.basename(id));
const send = (n, d) => win && !win.isDestroyed() && win.webContents.send(n, d);

function get(url) {
  return new Promise((ok, no) => https.get(url, { headers: { 'User-Agent': 'KivilzenLauncher/1.0' } }, r => {
    if (r.statusCode > 300 && r.statusCode < 400) return get(new URL(r.headers.location, url).href).then(ok, no);
    if (r.statusCode !== 200) return no(new Error('HTTP ' + r.statusCode));
    const c = []; r.on('data', d => c.push(d)); r.on('end', () => ok(Buffer.concat(c))); r.on('error', no);
  }).on('error', no));
}
const json = async u => JSON.parse(await get(u));

async function java(mc, custom) {
  if (custom) return custom;
  if (process.platform !== 'win32') return 'java';
  const list = await json('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
  const meta = await json(list.versions.find(v => v.id === mc).url);
  let n = meta.javaVersion?.majorVersion || 8; if (n === 16) n = 17;
  const dir = data('java', String(n));
  const find = () => fs.existsSync(dir) && fs.readdirSync(dir).map(d => path.join(dir, d, 'bin', 'javaw.exe')).find(fs.existsSync);
  if (!find()) {
    send('status', 'Java ' + n + ' ...');
    const arch = process.arch === 'ia32' ? 'x86' : 'x64';
    new Zip(await get(`https://api.adoptium.net/v3/binary/latest/${n}/ga/windows/${arch}/jre/hotspot/normal/eclipse`)).extractAllTo(dir, true);
  }
  return find();
}

async function install(p, project, type, seen = new Set()) {
  if (seen.has(project)) return; seen.add(project);
  const q = `game_versions=${encodeURIComponent(JSON.stringify([p.mc]))}` + (type === 'mod' ? '&loaders=' + encodeURIComponent(JSON.stringify([loaderOf(p)])) : '');
  const v = (await json(`https://api.modrinth.com/v2/project/${encodeURIComponent(project)}/version?${q}`))[0];
  if (!v) throw new Error('Bu sürüm için uygun dosya yok: ' + p.mc);
  const f = v.files.find(x => x.primary) || v.files[0];
  const dir = path.join(inst(p.id), type === 'mod' ? 'mods' : 'resourcepacks');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, path.basename(f.filename));
  if (!fs.existsSync(out)) fs.writeFileSync(out, await get(f.url));
  for (const d of v.dependencies) if (d.dependency_type === 'required' && d.project_id) await install(p, d.project_id, type, seen);
}

function look(game, mc, enabled) {
  const [a, b] = mc.split('.').map(Number);
  if (!(a > 1 || b >= 21)) return;
  const file = path.join(game, 'options.txt'), name = 'file/Kivilzen.zip';
  let text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : 'version:3955\nresourcePacks:["vanilla"]\n';
  if (!/^resourcePacks:/m.test(text)) text += 'resourcePacks:["vanilla"]\n';
  text = text.replace(/^resourcePacks:(.*)$/m, (line, list) => {
    const packs = JSON.parse(list).filter(x => x !== name);
    if (enabled) packs.push(name);
    return 'resourcePacks:' + JSON.stringify(packs);
  });
  fs.mkdirSync(path.join(game, 'resourcepacks'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'assets', 'kivilzen-pack.zip'), path.join(game, 'resourcepacks', 'Kivilzen.zip'));
  fs.writeFileSync(file, text);
}

async function play({ profile: p, account, cfg }) {
  const root = data('minecraft'), game = inst(p.id);
  fs.mkdirSync(game, { recursive: true });
  let authorization;
  if (account.type === 'ms') {
    const x = await new Auth('select_account').refresh(account.token);
    authorization = (await x.getMinecraft()).mclc();
  } else authorization = await Authenticator.getAuth(account.name);
  const version = { number: p.mc, type: p.type || 'release' };
  let forge;
  if (loaderOf(p) === 'forge') {
    const promos = (await json('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json')).promos;
    const f = promos[p.mc + '-recommended'] || promos[p.mc + '-latest'];
    if (!f) throw new Error('Forge bu sürümü desteklemiyor: ' + p.mc);
    const full = `${p.mc}-${f}`;
    forge = data('forge', full + '.jar');
    if (!fs.existsSync(forge)) {
      send('status', 'Forge ' + full + ' ...');
      fs.mkdirSync(path.dirname(forge), { recursive: true });
      fs.writeFileSync(forge, await get(`https://maven.minecraftforge.net/net/minecraftforge/forge/${full}/forge-${full}-installer.jar`));
    }
  }
  if (loaderOf(p) === 'fabric') {
    const l = (await json('https://meta.fabricmc.net/v2/versions/loader/' + p.mc))[0];
    if (!l) throw new Error('Fabric bu sürümü desteklemiyor: ' + p.mc);
    version.custom = `fabric-loader-${l.loader.version}-${p.mc}`;
    const d = path.join(root, 'versions', version.custom);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, version.custom + '.json'), await get(`https://meta.fabricmc.net/v2/versions/loader/${p.mc}/${l.loader.version}/profile/json`));
    if (cfg.sodium) await install(p, 'sodium', 'mod').catch(e => send('status', 'Sodium: ' + e.message));
  }
  if (forge) opts.forge = forge;
  look(game, p.mc, cfg.look);
  const opts = { authorization, root, version, javaPath: await java(p.mc, cfg.java), memory: { max: cfg.ram + 'G', min: '1G' }, overrides: { gameDirectory: game } };
  if (cfg.autoJoin) {
    const [a, b] = p.mc.split('.').map(Number);
    const modern = a > 1 || b >= 20 || /w/.test(p.mc);
    opts.quickPlay = { type: modern ? 'multiplayer' : 'legacy', identifier: cfg.ip.includes(':') ? cfg.ip : cfg.ip + ':25565' };
  }
  const mc = new Client(); let log = '';
  mc.on('progress', e => send('status', `${e.type}: ${e.task}/${e.total}`));
  mc.on('data', d => { log = (log + d).slice(-1500); send('status', ''); });
  mc.on('debug', d => { log = (log + d + '\n').slice(-1500); });
  mc.on('close', code => { running = false; send('closed', code ? log : ''); });
  if (!await mc.launch(opts)) throw new Error(log);
}

const handlers = {
  load: () => { try { return JSON.parse(fs.readFileSync(data('config.json'))); } catch { return null; } },
  save: c => fs.writeFileSync(data('config.json'), JSON.stringify(c)),
  window: a => a === 'min' ? win.minimize() : a === 'max' ? (win.isMaximized() ? win.unmaximize() : win.maximize()) : win.close(),
  msLogin: async () => { const x = await new Auth('select_account').launch('electron'); const m = await x.getMinecraft(); return { type: 'ms', name: m.profile.name, token: x.save() }; },
  play: async a => { if (running) return; running = true; try { await play(a); } catch (e) { running = false; throw e; } },
  install: (p, id, type) => install(p, id, type),
  files: (id, type) => { try { return fs.readdirSync(path.join(inst(id), type === 'mod' ? 'mods' : 'resourcepacks')); } catch { return []; } },
  removeFile: (id, type, f) => fs.rmSync(path.join(inst(id), type === 'mod' ? 'mods' : 'resourcepacks', path.basename(f)), { force: true }),
  removeProfile: id => fs.rmSync(inst(id), { recursive: true, force: true }),
  folder: id => { fs.mkdirSync(inst(id), { recursive: true }); return shell.openPath(inst(id)); }
};
for (const [n, f] of Object.entries(handlers)) ipcMain.handle(n, (e, ...a) => f(...a));

app.whenReady().then(() => {
  win = new BrowserWindow({ width: 1000, height: 560, minWidth: 860, minHeight: 500, frame: false, icon: path.join(__dirname, 'assets/logo.png'), webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  win.loadFile('index.html');
});
app.on('window-all-closed', () => app.quit());
