const { app, BrowserWindow, Menu, nativeTheme, nativeImage, ipcMain, systemPreferences, globalShortcut, shell, net, screen } = require('electron');
const { execFile, spawn } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { pathToFileURL, fileURLToPath } = require('url');
const { buatThumbnail } = require('./thumbnail.js');

const EKSTENSI = /\.(mp3|wav|flac|m4a|aac|ogg|oga|opus|weba|wma|mka|aif|aiff|mp4|m4v|mov|webm|mkv|ogv|avi|wmv|mpg|mpeg|3gp|flv)$/i;

// Repository GitHub tempat rilis diumumkan (dipakai untuk cek update)
const REPO_GITHUB = 'jordanapit/BV-Media-Player';

app.setAppUserModelId('com.bv.mediaplayer');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');
// Tetap render walau window tertutup aplikasi lain, supaya preview taskbar (frame video) selalu segar
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

let jendela = null;
let rendererSiap = false;
let izinTutup = false;
let menungguTutup = false;

// Morph tinggi jendela (mode tanpa playlist)
let kompakDiminta = false;
let kompakAktif = false;
let tinggiKompak = 220;
let tinggiNormal = 740;
let idAnimasi = null;

const warnaSimbol = () => (nativeTheme.shouldUseDarkColors ? '#ffffff' : '#000000');

function ambilFile(argv) {
  return argv
    .slice(app.isPackaged ? 1 : 2)
    .filter((a) => {
      try {
        return !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isFile();
      } catch (e) { return false; }
    })
    .map((p) => ({
      nama: path.basename(p, path.extname(p)),
      url: pathToFileURL(path.resolve(p)).href,
      valid: EKSTENSI.test(p)
    }));
}

// ===== Warna accent Windows =====
// WinUI memakai SystemAccentColorDark1 (tema terang) dan SystemAccentColorLight2 (tema gelap).
// Windows menyimpan palet accent-nya di registry: 8 warna x 4 byte (Light3, Light2, Light1,
// Accent, Dark1, Dark2, Dark3, ...). Bila registry tidak terbaca, warna diturunkan dari accent dasar.
const AKSEN_BAWAAN = { terang: '#0067c0', gelap: '#4cc2ff' };

function rgbKeHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function hslKeHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}

function aksenDariSistem() {
  try {
    const hex = systemPreferences.getAccentColor(); // 'rrggbbaa'
    if (!/^[0-9a-f]{6}/i.test(hex)) return AKSEN_BAWAAN;
    const [h, s, l] = rgbKeHsl(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16));
    return { terang: hslKeHex(h, s, Math.max(0, l - 0.04)), gelap: hslKeHex(h, s, Math.min(0.85, l + 0.23)) };
  } catch (e) {
    return AKSEN_BAWAAN;
  }
}

function bacaAksen() {
  return new Promise((resolve) => {
    const kunci = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Accent';
    execFile('reg', ['query', kunci, '/v', 'AccentPalette'], { windowsHide: true, timeout: 3000 }, (err, out) => {
      try {
        if (err) throw err;
        const m = /AccentPalette\s+REG_BINARY\s+([0-9A-Fa-f]+)/.exec(out);
        if (!m || m[1].length < 40) throw new Error('palet accent tidak ditemukan');
        const warna = (i) => '#' + m[1].slice(i * 8, i * 8 + 6).toLowerCase();
        resolve({ terang: warna(4), gelap: warna(1) }); // Dark1 dan Light2
      } catch (e) {
        resolve(aksenDariSistem());
      }
    });
  });
}

async function kirimAksen() {
  const aksen = await bacaAksen();
  if (jendela && !jendela.isDestroyed()) jendela.webContents.send('aksen', aksen);
}

// ===== Tema Windows (terang / gelap) =====
// Preview taskbar mengikuti tema sistem Windows, bukan tema yang dipilih di dalam aplikasi,
// jadi nilainya dibaca langsung dari registry.
let temaSistem = nativeTheme.shouldUseDarkColors ? 'gelap' : 'terang';

function bacaTemaSistem() {
  return new Promise((resolve) => {
    const kunci = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize';
    execFile('reg', ['query', kunci, '/v', 'SystemUsesLightTheme'], { windowsHide: true, timeout: 3000 }, (err, out) => {
      const m = /SystemUsesLightTheme\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(out || '');
      if (!err && m) resolve(parseInt(m[1], 16) === 0 ? 'gelap' : 'terang');
      else resolve(nativeTheme.shouldUseDarkColors ? 'gelap' : 'terang');
    });
  });
}

async function perbaruiTemaSistem() {
  const baru = await bacaTemaSistem();
  if (baru === temaSistem) return;
  temaSistem = baru;
  pasangThumbar();
  if (jendela && !jendela.isDestroyed()) jendela.webContents.send('tema-sistem', temaSistem);
}

// ===== Tombol kontrol di preview taskbar =====
// Ikon digambar sendiri (poligon + anti-aliasing), jadi tidak perlu file gambar tambahan.
const BENTUK_IKON = {
  prev: [[[8, 8], [11, 8], [11, 24], [8, 24]], [[24, 8], [24, 24], [12.5, 16]]],
  next: [[[21, 8], [24, 8], [24, 24], [21, 24]], [[8, 8], [8, 24], [19.5, 16]]],
  play: [[[11, 7], [11, 25], [25, 16]]],
  pause: [[[9, 8], [14, 8], [14, 24], [9, 24]], [[18, 8], [23, 8], [23, 24], [18, 24]]],
  stop: [[[9, 9], [23, 9], [23, 23], [9, 23]]]
};
const cacheIkon = new Map();

function dalamPoligon(x, y, poli) {
  let dalam = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [xi, yi] = poli[i], [xj, yj] = poli[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dalam = !dalam;
  }
  return dalam;
}

function gambarIkon(nama, warna, alpha) {
  const kunci = nama + warna.join(',') + alpha;
  if (cacheIkon.has(kunci)) return cacheIkon.get(kunci);
  const N = 32, SS = 4;
  const bentuk = BENTUK_IKON[nama];
  const buf = Buffer.alloc(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let kena = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS, py = y + (sy + 0.5) / SS;
          if (bentuk.some((p) => dalamPoligon(px, py, p))) kena++;
        }
      }
      const a = (kena / (SS * SS)) * alpha;
      const i = (y * N + x) * 4;      // BGRA, premultiplied
      buf[i] = Math.round(warna[2] * a);
      buf[i + 1] = Math.round(warna[1] * a);
      buf[i + 2] = Math.round(warna[0] * a);
      buf[i + 3] = Math.round(a * 255);
    }
  }
  const img = nativeImage.createFromBitmap(buf, { width: N, height: N });
  cacheIkon.set(kunci, img);
  return img;
}

let statusMedia = { ada: false, main: false };
let teksThumbar = { prev: 'Previous', play: 'Play', pause: 'Pause', stop: 'Stop', next: 'Next' };

function kirimAksi(nama) {
  if (jendela && !jendela.isDestroyed()) jendela.webContents.send('aksi-media', nama);
}

function pasangThumbar() {
  if (!jendela || jendela.isDestroyed() || !jendela.isVisible()) return;
  const warna = temaSistem === 'gelap' ? [255, 255, 255] : [27, 27, 27];
  const aktif = statusMedia.ada;
  const ik = (nama) => gambarIkon(nama, warna, aktif ? 1 : 0.4);
  const flags = aktif ? [] : ['disabled'];
  try {
    jendela.setThumbarButtons([
      { tooltip: teksThumbar.prev, icon: ik('prev'), flags, click: () => kirimAksi('prev') },
      {
        tooltip: statusMedia.main ? teksThumbar.pause : teksThumbar.play,
        icon: ik(statusMedia.main ? 'pause' : 'play'), flags, click: () => kirimAksi('playpause')
      },
      { tooltip: teksThumbar.stop, icon: ik('stop'), flags, click: () => kirimAksi('stop') },
      { tooltip: teksThumbar.next, icon: ik('next'), flags, click: () => kirimAksi('next') }
    ]);
  } catch (e) {
    console.error('[thumbar]', e);
  }
}

// ===== Preview taskbar (gambar video / album art) =====
let thumbnail = null;

// ===== Cek update lewat GitHub Releases =====
// Membandingkan angka per segmen: 1.1.261210 > 1.1.261001 > 1.0.9
function bandingkanVersi(a, b) {
  const pecah = (v) => String(v).trim().replace(/^v/i, '').split(/[-+]/)[0].split('.').map((n) => parseInt(n, 10) || 0);
  const x = pecah(a), y = pecah(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

let pathInstallerUpdate = null;
let installSaatTutup = false;

async function cekUpdate() {
  const sekarang = app.getVersion();
  const batas = new AbortController();
  const timer = setTimeout(() => batas.abort(), 10000);
  try {
    const res = await net.fetch(`https://api.github.com/repos/${REPO_GITHUB}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'BV-Media-Player/' + sekarang
      },
      signal: batas.signal
    });
    if (res.status === 404) return { status: 'gagal', alasan: 'No release has been published on GitHub yet.', sekarang };
    if (!res.ok) return { status: 'gagal', alasan: 'GitHub returned an error (' + res.status + ').', sekarang };
    const rilis = await res.json();
    const tag = String(rilis.tag_name || '');
    if (!tag) return { status: 'gagal', alasan: 'The latest release has no version tag.', sekarang };
    const versi = tag.replace(/^v/i, '');
    if (bandingkanVersi(versi, sekarang) > 0) {
      // Cari asset installer .exe
      const assetExe = (rilis.assets || []).find((a) => /\.exe$/i.test(a.name));
      return {
        status: 'ada',
        versi,
        sekarang,
        url: String(rilis.html_url || `https://github.com/${REPO_GITHUB}/releases/latest`),
        downloadUrl: assetExe ? assetExe.browser_download_url : null,
        namaFile: assetExe ? assetExe.name : `BV-Media-Player-Setup-${versi}.exe`
      };
    }
    return { status: 'terbaru', versi, sekarang };
  } catch (e) {
    return { status: 'gagal', alasan: 'Could not reach GitHub. Check your internet connection.', sekarang };
  } finally {
    clearTimeout(timer);
  }
}

// Download installer di background sambil mengirim progress ke renderer
ipcMain.handle('unduh-update', async (_e, { downloadUrl, namaFile }) => {
  if (!downloadUrl) return { ok: false, alasan: 'Installer .exe tidak ditemukan di rilis ini.' };
  try {
    const res = await net.fetch(downloadUrl, {
      headers: { 'User-Agent': 'BV-Media-Player/' + app.getVersion() }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);

    const total = parseInt(res.headers.get('content-length') || '0', 10);
    const tujuan = path.join(os.tmpdir(), namaFile);
    const streamTulis = fs.createWriteStream(tujuan);
    const reader = res.body.getReader();

    let diterima = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      streamTulis.write(Buffer.from(value));
      diterima += value.length;
      if (total > 0 && jendela && !jendela.isDestroyed()) {
        jendela.webContents.send('progress-update', Math.round((diterima / total) * 100));
      }
    }
    await new Promise((r, rej) => { streamTulis.end(r); streamTulis.on('error', rej); });
    pathInstallerUpdate = tujuan;
    return { ok: true };
  } catch (err) {
    return { ok: false, alasan: err.message };
  }
});

// Jalankan installer secara silent (/S)
// Penting: spawn() langsung gagal dengan EACCES bila installer meminta hak admin (UAC),
// karena CreateProcess tidak bisa melakukan elevasi. Karena itu dijalankan lewat "start" (ShellExecute),
// yang bisa menampilkan UAC bila perlu. Bila tetap gagal, buka installer secara biasa (dengan jendela).
function jalankanInstaller() {
  if (!pathInstallerUpdate || !fs.existsSync(pathInstallerUpdate)) return;
  const exe = pathInstallerUpdate;
  pathInstallerUpdate = null;
  const cadangan = (err) => {
    console.error('[update] gagal menjalankan installer:', err);
    shell.openPath(exe).catch(() => {});
  };
  try {
    const p = spawn('cmd.exe', ['/d', '/s', '/c', `"start "" "${exe}" /S --updated --force-run"`], {
      detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true
    });
    p.on('error', cadangan);   // tanpa handler ini error spawn menjadi "Uncaught Exception"
    p.unref();
  } catch (err) {
    cadangan(err);
  }
}

ipcMain.on('restart-untuk-update', () => {
  installSaatTutup = false;
  jalankanInstaller();
  selesaiTutup();
});

ipcMain.on('update-nanti', () => {
  installSaatTutup = true;
});

// ===== Pintasan Win + Shift + Enter (fullscreen) =====
let pintasanFsAktif = false;
function pasangPintasanFs() {
  if (pintasanFsAktif) return;
  try {
    pintasanFsAktif = globalShortcut.register('Super+Shift+Enter', () => {
      if (jendela && !jendela.isDestroyed()) jendela.webContents.send('toggle-fullscreen');
    });
  } catch (e) {
    console.error('[pintasan]', e);
  }
}
function lepasPintasanFs() {
  if (!pintasanFsAktif) return;
  try { globalShortcut.unregister('Super+Shift+Enter'); } catch (e) { /* abaikan */ }
  pintasanFsAktif = false;
}

let fileAwal = ambilFile(process.argv);

function kirimFile(daftar) {
  if (daftar.length === 0) return;
  if (!rendererSiap) fileAwal.push(...daftar);
  else if (jendela && !jendela.isDestroyed()) jendela.webContents.send('buka-file', daftar);
}

function selesaiTutup() {
  if (jendela && !jendela.isDestroyed()) {
    izinTutup = true;
    jendela.close();
  }
}

function morphTinggi(ke, selesai) {
  clearInterval(idAnimasi);
  const dari = jendela.getBounds().height;
  const mulai = Date.now();
  const durasi = 300;
  idAnimasi = setInterval(() => {
    if (!jendela || jendela.isDestroyed()) { clearInterval(idAnimasi); return; }
    const t = Math.min(1, (Date.now() - mulai) / durasi);
    const e = 1 - Math.pow(1 - t, 3);
    const b = jendela.getBounds();
    jendela.setBounds({ x: b.x, y: b.y, width: b.width, height: Math.round(dari + (ke - dari) * e) });
    if (t >= 1) {
      clearInterval(idAnimasi);
      idAnimasi = null;
      if (selesai) selesai();
    }
  }, 16);
}

function terapkanUkuran() {
  if (!jendela || jendela.isDestroyed() || jendela.isFullScreen() || jendela.isMaximized()) return;
  if (kompakDiminta === kompakAktif) return;
  kompakAktif = kompakDiminta;
  const selisih = jendela.getBounds().height - jendela.getContentBounds().height;
  jendela.setMinimumSize(760, 100);
  jendela.setMaximumSize(10000, 10000);
  if (kompakAktif) {
    tinggiNormal = jendela.getContentBounds().height;
    const ke = tinggiKompak + selisih;
    morphTinggi(ke, () => {
      jendela.setMinimumSize(760, ke);
      jendela.setMaximumSize(10000, ke);
    });
  } else {
    const ke = Math.max(600, tinggiNormal) + selisih;
    morphTinggi(ke, () => jendela.setMinimumSize(760, 600));
  }
}

function buatJendela() {
  jendela = new BrowserWindow({
    width: 1100,
    height: 740,
    minWidth: 760,
    minHeight: 600,
    show: false,
    icon: path.join(__dirname, 'app-icon.png'),
    backgroundMaterial: 'mica',
    backgroundColor: '#00000000',
    title: 'BV Media Player',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: warnaSimbol(), height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false
    }
  });

// Tampilkan jendela tepat saat frame pertama (splash screen) siap digambar
  jendela.once('ready-to-show', () => {
    jendela.show();
    setTimeout(pasangThumbar, 300);
    setTimeout(pasangThumbar, 1000);
  });

  jendela.on('page-title-updated', (e) => e.preventDefault());

  nativeTheme.on('updated', () => {
    if (jendela && !jendela.isDestroyed()) {
      jendela.setTitleBarOverlay({ color: '#00000000', symbolColor: warnaSimbol(), height: 40 });
    }
    setTimeout(perbaruiTemaSistem, 300);
  });

  jendela.on('enter-full-screen', () => jendela.webContents.send('fullscreen', true));
  jendela.on('leave-full-screen', () => {
    jendela.webContents.send('fullscreen', false);
    terapkanUkuran();
  });
  jendela.on('unmaximize', terapkanUkuran);

  // Win + Shift + Enter = fullscreen. Kombinasi tombol Windows sering tidak sampai ke halaman web,
  // jadi didaftarkan sebagai hotkey hanya selama jendela ini aktif.
  jendela.on('focus', pasangPintasanFs);
  jendela.on('blur', lepasPintasanFs);
  jendela.on('closed', lepasPintasanFs);

  jendela.on('close', (e) => {
    if (izinTutup) return;
    e.preventDefault();
    if (menungguTutup) return;
    menungguTutup = true;
    jendela.hide(); // window langsung hilang, audio fade out di belakang layar
    if (!jendela.webContents.isDestroyed()) jendela.webContents.send('akan-tutup');
    setTimeout(selesaiTutup, 1500);
  });

  jendela.loadFile('index.html');
  thumbnail = buatThumbnail(jendela, {
    ikon: path.join(__dirname, 'app-icon.png'),
    tema: () => temaSistem
  });
  jendela.on('closed', () => { if (thumbnail) thumbnail.hancurkan(); });
  pasangThumbar();
  bacaTemaSistem().then((t) => { temaSistem = t; pasangThumbar(); });
}

ipcMain.on('set-theme', (_e, tema) => {
  if (['system', 'light', 'dark'].includes(tema)) nativeTheme.themeSource = tema;
});
ipcMain.on('tutup-sekarang', selesaiTutup);
ipcMain.on('tutup-jendela', () => { if (jendela && !jendela.isDestroyed()) jendela.close(); });
ipcMain.on('minimize', () => { if (jendela && !jendela.isDestroyed()) jendela.minimize(); });
ipcMain.on('set-fullscreen', (_e, nilai) => {
  if (jendela && !jendela.isDestroyed()) jendela.setFullScreen(!!nilai);
});
ipcMain.on('ubah-mode', (_e, kompak, tinggi) => {
  kompakDiminta = !!kompak;
  tinggiKompak = Math.max(120, Math.min(600, Math.round(tinggi)));
  terapkanUkuran();
});
ipcMain.on('sesuaikan-video', (_e, vw, vh, extraW, extraH) => {
  if (!jendela || jendela.isDestroyed() || jendela.isFullScreen() || jendela.isMaximized()) return;
  if (!vw || !vh) return;

  // Hentikan animasi morph bila sedang jalan
  clearInterval(idAnimasi);
  idAnimasi = null;
  kompakAktif = false;
  kompakDiminta = false;

  const area = screen.getDisplayMatching(jendela.getBounds()).workArea;
  const b = jendela.getBounds();
  const cb = jendela.getContentBounds();
  const dw = b.width - cb.width;
  const dh = b.height - cb.height;

  // Batas maksimal agar jendela tidak pernah melebihi 90% layar
  const maxVidW = Math.max(300, Math.floor(area.width * 0.9) - dw - extraW);
  const maxVidH = Math.max(200, Math.floor(area.height * 0.9) - dh - extraH);

  const rasio = vw / vh;
  let vidW = vw;
  let vidH = vh;

  // Kalau video terlalu kecil, perbesar proporsional minimal selebar batas minimum jendela (760)
  if (vidW + extraW < 760) {
    vidW = 760 - extraW;
    vidH = vidW / rasio;
  }

  // Kalau video terlalu besar, perkecil proporsional supaya muat di layar
  const skala = Math.min(1, maxVidW / vidW, maxVidH / vidH);
  vidW = Math.round(vidW * skala);
  vidH = Math.round(vidH * skala);

  const targetW = Math.max(760, vidW + extraW) + dw;
  const targetH = Math.max(300, vidH + extraH) + dh;

  // Jaga agar jendela tetap di tengah posisi sebelumnya dan tidak keluar dari layar
  let x = Math.round(b.x + (b.width - targetW) / 2);
  let y = Math.round(b.y + (b.height - targetH) / 2);
  x = Math.max(area.x, Math.min(area.x + area.width - targetW, x));
  y = Math.max(area.y, Math.min(area.y + area.height - targetH, y));

  jendela.setMinimumSize(760, Math.min(600, targetH));
  jendela.setMaximumSize(10000, 10000);
  jendela.setBounds({ x, y, width: targetW, height: targetH });
  tinggiNormal = targetH - dh;
});

// Baca tag file (judul, artis, album, cover bawaan) untuk Windows Media Control
ipcMain.handle('baca-metadata', async (_e, sumber) => {
  try {
    if (typeof sumber !== 'string' || !sumber) return null;
    const lokasi = sumber.startsWith('file:') ? fileURLToPath(sumber) : sumber;
    const mm = require('./metadata.js'); // pembaca tag (sudah dibundel, tanpa npm install)
    const { common } = await mm.parseFile(lokasi, { duration: false });
    const cover = common.picture && common.picture.length ? mm.selectCover(common.picture) : null;
    return {
      title: common.title || '',
      artist: common.artist || common.albumartist || '',
      album: common.album || '',
      gambar: cover ? { data: cover.data, format: cover.format } : null
    };
  } catch (err) {
    console.error('[metadata]', err);
    return null;
  }
});
ipcMain.handle('ambil-aksen', () => bacaAksen());
ipcMain.handle('ambil-tema-sistem', () => temaSistem);
ipcMain.on('teks-thumbar', (_e, t) => {
  if (t && typeof t === 'object') {
    for (const k of Object.keys(teksThumbar)) if (typeof t[k] === 'string') teksThumbar[k] = t[k].slice(0, 60);
    pasangThumbar();
  }
});

ipcMain.on('status-media', (_e, st) => {
  if (!st || typeof st !== 'object') return;
  const baru = { ada: !!st.ada, main: !!st.main };
  if (baru.ada === statusMedia.ada && baru.main === statusMedia.main) return;
  statusMedia = baru;
  pasangThumbar();
});
ipcMain.on('mode-thumb', (_e, m) => { if (thumbnail) thumbnail.setMode(m); });
ipcMain.on('thumb-musik', (_e, data) => { if (thumbnail && data) thumbnail.setGambarMusik(data); });
ipcMain.handle('cek-update', () => cekUpdate());
ipcMain.on('buka-halaman-update', (_e, url) => {
  // hanya halaman milik repository ini yang boleh dibuka
  if (typeof url === 'string' && url.startsWith(`https://github.com/${REPO_GITHUB}/`)) shell.openExternal(url);
});
ipcMain.handle('ambil-versi', () => app.getVersion());
ipcMain.handle('ambil-file-awal', () => {
  rendererSiap = true;
  const daftar = fileAwal;
  fileAwal = [];
  return daftar;
});

ipcMain.handle('simpan-capture', async (_e, { buffer, namaFile, sumberVideo }) => {
  try {
    let folder = app.getPath('pictures');
    if (sumberVideo) {
      const lokasi = sumberVideo.startsWith('file:') ? fileURLToPath(sumberVideo) : sumberVideo;
      const dir = path.dirname(lokasi);
      if (fs.existsSync(dir)) folder = dir;
    }
    // Jangan pernah menimpa file yang sudah ada: bila namanya terpakai, tambahkan " (2)", " (3)", dst.
    // Flag 'wx' membuat penulisan gagal (EEXIST) kalau file sudah ada, jadi aman juga bila dua capture
    // berjalan hampir bersamaan.
    const aman = path.basename(String(namaFile));
    const ekstensi = path.extname(aman);
    const dasar = aman.slice(0, aman.length - ekstensi.length);
    const data = Buffer.from(buffer);
    for (let i = 1; i <= 9999; i++) {
      const nama = i === 1 ? aman : `${dasar} (${i})${ekstensi}`;
      const tujuan = path.join(folder, nama);
      try {
        await fs.promises.writeFile(tujuan, data, { flag: 'wx' });
        return { ok: true, path: tujuan, nama };
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
    }
    throw new Error('Too many captures with the same name.');
  } catch (err) {
    return { ok: false, alasan: err.message };
  }
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (jendela) {
      if (jendela.isMinimized()) jendela.restore();
      jendela.focus();
    }
    kirimFile(ambilFile(argv));
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); // supaya Alt / Alt+Enter tidak memunculkan menu bawaan
    buatJendela();
    // Pengguna mengganti warna accent di Windows Settings: kirim warna baru ke jendela
    systemPreferences.on('accent-color-changed', () => setTimeout(kirimAksen, 300));
  });
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (installSaatTutup) jalankanInstaller();
});
app.on('window-all-closed', () => app.quit());