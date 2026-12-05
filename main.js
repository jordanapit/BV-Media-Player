const { app, BrowserWindow, Menu, nativeTheme, ipcMain } = require('electron');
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
  });
}

app.on('window-all-closed', () => app.quit());