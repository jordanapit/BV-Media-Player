const { app, BrowserWindow, Menu, nativeTheme, ipcMain, systemPreferences } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { pathToFileURL, fileURLToPath } = require('url');

const EKSTENSI = /\.(mp3|wav|flac|m4a|aac|ogg|oga|opus|weba|wma|mka|aif|aiff|mp4|m4v|mov|webm|mkv|ogv|avi|wmv|mpg|mpeg|3gp|flv)$/i;

app.setAppUserModelId('com.bv.mediaplayer');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');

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
    width: 900,
    height: 740,
    minWidth: 760,
    minHeight: 600,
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
  jendela.on('page-title-updated', (e) => e.preventDefault());

  nativeTheme.on('updated', () => {
    if (jendela && !jendela.isDestroyed()) {
      jendela.setTitleBarOverlay({ color: '#00000000', symbolColor: warnaSimbol(), height: 40 });
    }
  });

  jendela.on('enter-full-screen', () => jendela.webContents.send('fullscreen', true));
  jendela.on('leave-full-screen', () => {
    jendela.webContents.send('fullscreen', false);
    terapkanUkuran();
  });
  jendela.on('unmaximize', terapkanUkuran);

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
ipcMain.handle('ambil-versi', () => app.getVersion());
ipcMain.handle('ambil-file-awal', () => {
  rendererSiap = true;
  const daftar = fileAwal;
  fileAwal = [];
  return daftar;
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

app.on('window-all-closed', () => app.quit());