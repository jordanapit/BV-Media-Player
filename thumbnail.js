'use strict';
// Preview taskbar berisi gambar sendiri (video / album art), bukan tangkapan seluruh window.
//
// Electron tidak punya API untuk ini, jadi memakai fitur DWM Windows ("iconic bitmap"):
//   1. Window ditandai DWMWA_FORCE_ICONIC_REPRESENTATION + DWMWA_HAS_ICONIC_BITMAP.
//   2. Windows meminta gambar lewat pesan WM_DWMSENDICONICTHUMBNAIL (preview kecil) dan
//      WM_DWMSENDICONICLIVEPREVIEWBITMAP (saat kursor diarahkan ke preview / Aero Peek).
//   3. Kita menjawab dengan DwmSetIconicThumbnail / DwmSetIconicLivePreviewBitmap.
// Pemanggilan API Windows dilakukan lewat paket "koffi" (binary siap pakai, tanpa kompilasi).
// Bila koffi tidak ada atau gagal dimuat, modul ini diam saja dan preview kembali normal.
//
// Aturan penting: setiap permintaan dari Windows HARUS dijawab dengan bitmap yang valid.
// Kalau tidak dijawab (atau jawabannya ditolak), Windows menampilkan spinner loading terus-menerus.
// Karena itu setiap permintaan punya jalur cadangan (gambar -> ikon aplikasi -> kotak polos).


const { nativeImage, nativeTheme, screen } = require('electron');

const WM_DWMSENDICONICTHUMBNAIL = 0x0323;
const WM_DWMSENDICONICLIVEPREVIEWBITMAP = 0x0326;
const DWMWA_FORCE_ICONIC_REPRESENTATION = 7;
const DWMWA_HAS_ICONIC_BITMAP = 10;

// Target frame per detik untuk preview video saat preview taskbar sedang dilihat.
// Naikkan (mis. 60) untuk lebih mulus, turunkan untuk lebih hemat CPU.
const FPS_PREVIEW = 60;

// Saat preview besar (Aero Peek) tampil, window ditangkap sebanyak ini per detik (selain mode video).
const FPS_PEEK_LAIN = 20;

// true = Aero Peek digambar DWM dengan bingkai + bayangan window asli (DWM_SIT_DISPLAYFRAME).
// Bila di peek muncul title bar sistem ganda, ubah ke false.
const PAKAI_FRAME_DWM = true;
const DWM_SIT_DISPLAYFRAME = 0x1;
const FLAG_PEEK = PAKAI_FRAME_DWM ? DWM_SIT_DISPLAYFRAME : 0;

// Ukuran tombol window (WCO) dalam DIP. Samakan dengan titleBarOverlay di main.js (height: 40).
const LEBAR_TOMBOL = 46;
const TINGGI_TOMBOL = 40;

// Cetak ke terminal berapa frame/detik yang ditangkap dan berapa kali Windows meminta gambar
const LOG_FPS = false;

let koffi = null;
let api = null; // null = belum dicoba, false = tidak tersedia

const hex = (hr) => '0x' + (hr >>> 0).toString(16).toUpperCase();

function muatApi() {
  if (api !== null) return api;
  api = false;
  if (process.platform !== 'win32') return api;
  try {
    koffi = require('koffi');
    const dwm = koffi.load('dwmapi.dll');
    const gdi = koffi.load('gdi32.dll');
    const usr = koffi.load('user32.dll');
    const k32 = koffi.load('kernel32.dll');
    koffi.struct('BITMAPINFOHEADER', {
      biSize: 'uint32', biWidth: 'int32', biHeight: 'int32', biPlanes: 'uint16', biBitCount: 'uint16',
      biCompression: 'uint32', biSizeImage: 'uint32', biXPelsPerMeter: 'int32', biYPelsPerMeter: 'int32',
      biClrUsed: 'uint32', biClrImportant: 'uint32'
    });
    koffi.struct('RECT_BV', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    api = {
      setAttr: dwm.func('int32 DwmSetWindowAttribute(uintptr_t hwnd, uint32 attr, void* value, uint32 size)'),
      setThumb: dwm.func('int32 DwmSetIconicThumbnail(uintptr_t hwnd, uintptr_t hbmp, uint32 flags)'),
      setPeek: dwm.func('int32 DwmSetIconicLivePreviewBitmap(uintptr_t hwnd, uintptr_t hbmp, void* ppt, uint32 flags)'),
      invalidate: dwm.func('int32 DwmInvalidateIconicBitmaps(uintptr_t hwnd)'),
      createDib: gdi.func('uintptr_t CreateDIBSection(uintptr_t hdc, BITMAPINFOHEADER* pbmi, uint32 usage, _Out_ uintptr_t* bits, uintptr_t section, uint32 offset)'),
      salin: k32.func('void RtlMoveMemory(uintptr_t dst, void* src, uintptr_t n)'),
      hapus: gdi.func('int32 DeleteObject(uintptr_t h)'),
      clientRect: usr.func('int32 GetClientRect(uintptr_t hwnd, _Out_ RECT_BV* rect)')
    };
  } catch (e) {
    console.error('[thumbnail] koffi tidak bisa dimuat, preview taskbar memakai tampilan bawaan:', e.message);
    api = false;
  }
  return api;
}

// ===== Fungsi murni (mudah diuji) =====

// Ukuran terbesar yang muat di dalam batas, dengan rasio asli
function hitungUkuran(w, h, maxW, maxH) {
  const k = Math.min(maxW / w, maxH / h);
  return { width: Math.max(1, Math.floor(w * k)), height: Math.max(1, Math.floor(h * k)) };
}

// Buffer BGRA berisi satu warna solid [b, g, r]
function bitmapPolos(lebar, tinggi, latar) {
  const buf = Buffer.alloc(lebar * tinggi * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = latar[0]; buf[i + 1] = latar[1]; buf[i + 2] = latar[2]; buf[i + 3] = 255;
  }
  return buf;
}

// Menaruh gambar BGRA (premultiplied) di tengah kanvas berlatar warna solid [b, g, r]
function susunBitmap(lebar, tinggi, latar, src, sw, sh) {
  const buf = bitmapPolos(lebar, tinggi, latar);
  const ox = Math.floor((lebar - sw) / 2), oy = Math.floor((tinggi - sh) / 2);
  for (let y = 0; y < sh; y++) {
    const ty = oy + y;
    if (ty < 0 || ty >= tinggi) continue;
    for (let x = 0; x < sw; x++) {
      const tx = ox + x;
      if (tx < 0 || tx >= lebar) continue;
      const s = (y * sw + x) * 4, d = (ty * lebar + tx) * 4;
      const sisa = 255 - src[s + 3];                 // src premultiplied: out = src + dst * (1 - a)
      buf[d] = src[s] + Math.round((buf[d] * sisa) / 255);
      buf[d + 1] = src[s + 1] + Math.round((buf[d + 1] * sisa) / 255);
      buf[d + 2] = src[s + 2] + Math.round((buf[d + 2] * sisa) / 255);
      buf[d + 3] = 255;
    }
  }
  return buf;
}

// Menaruh gambar BGRA di tengah kanvas, tanpa mengubah ukurannya.
// latar = [b, g, r] untuk bar solid, atau null untuk bar transparan.
function bingkai(lebar, tinggi, latar, src, sw, sh) {
  if (latar) return susunBitmap(lebar, tinggi, latar, src, sw, sh);
  const buf = Buffer.alloc(lebar * tinggi * 4);          // semua nol = transparan
  const ox = Math.floor((lebar - sw) / 2), oy = Math.floor((tinggi - sh) / 2);
  for (let y = 0; y < sh; y++) {
    src.copy(buf, ((oy + y) * lebar + ox) * 4, y * sw * 4, (y + 1) * sw * 4);
  }
  return buf;
}

// Piksel BGRA dari NativeImage beserta ukuran piksel yang SEBENARNYA.
// Pada layar HiDPI, getSize() (satuan DIP) bisa tidak cocok dengan jumlah byte toBitmap().
// Ukuran yang salah membuat bitmap ditolak dan preview tinggal spinner.
function ambilBgra(img) {
  const s = img.getSize();
  if (!s.width || !s.height) return null;
  const buf = img.toBitmap();
  if (buf.length === s.width * s.height * 4) return { buf, w: s.width, h: s.height };
  const k = Math.sqrt(buf.length / (s.width * s.height * 4));
  const w = Math.round(s.width * k), h = Math.round(s.height * k);
  if (w > 0 && h > 0 && buf.length === w * h * 4) return { buf, w, h };
  return null;
}

// Jarak titik ke segmen garis
function jarakKeSegmen(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// Garis anti-alias ke buffer BGRA opak. warna = [b, g, r]
function gambarGaris(buf, W, H, x1, y1, x2, y2, tebal, warna) {
  const pad = tebal / 2 + 1;
  const xa = Math.max(0, Math.floor(Math.min(x1, x2) - pad)), xb = Math.min(W - 1, Math.ceil(Math.max(x1, x2) + pad));
  const ya = Math.max(0, Math.floor(Math.min(y1, y2) - pad)), yb = Math.min(H - 1, Math.ceil(Math.max(y1, y2) + pad));
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      const cov = Math.min(1, Math.max(0, tebal / 2 + 0.5 - jarakKeSegmen(x + 0.5, y + 0.5, x1, y1, x2, y2)));
      if (cov <= 0) continue;
      const i = (y * W + x) * 4;
      buf[i] = Math.round(buf[i] + (warna[0] - buf[i]) * cov);
      buf[i + 1] = Math.round(buf[i + 1] + (warna[1] - buf[i + 1]) * cov);
      buf[i + 2] = Math.round(buf[i + 2] + (warna[2] - buf[i + 2]) * cov);
    }
  }
}

// Menggambar tombol minimize / maximize / close (meniru titleBarOverlay) di pojok kanan atas.
// Tangkapan capturePage tidak memuat tombol ini karena digambar oleh frame native, bukan halaman web.
function gambarTombolWindow(buf, W, H, skala, simbolPutih, maksimal) {
  const warna = simbolPutih ? [255, 255, 255] : [0, 0, 0];
  const lb = LEBAR_TOMBOL * skala;
  const t = Math.max(1, Math.round(skala));            // tebal garis = 1 DIP, minimal 1 piksel
  const g = Math.round(10 * skala);                     // sisi simbol
  const h = t / 2;
  const cy = Math.round((TINGGI_TOMBOL * skala) / 2);
  const kotak = (x0, y0, x1, y1) => {
    gambarGaris(buf, W, H, x0 - h, y0, x1 + h, y0, t, warna);
    gambarGaris(buf, W, H, x0 - h, y1, x1 + h, y1, t, warna);
    gambarGaris(buf, W, H, x0, y0 - h, x0, y1 + h, t, warna);
    gambarGaris(buf, W, H, x1, y0 - h, x1, y1 + h, t, warna);
  };
  const awal = (cx) => ({ x0: Math.round(cx - g / 2) + 0.5, y0: Math.round(cy - g / 2) + 0.5 });

  // minimize
  let p = awal(W - lb * 2.5);
  gambarGaris(buf, W, H, p.x0 - h, cy + 0.5, p.x0 + g - 1 + h, cy + 0.5, t, warna);

  // maximize / restore
  p = awal(W - lb * 1.5);
  if (!maksimal) {
    kotak(p.x0, p.y0, p.x0 + g - 1, p.y0 + g - 1);
  } else {
    const d = Math.max(2, Math.round(2 * skala));
    kotak(p.x0, p.y0 + d, p.x0 + g - 1 - d, p.y0 + g - 1);                 // kotak depan
    gambarGaris(buf, W, H, p.x0 + d, p.y0 + d - h, p.x0 + d, p.y0, t, warna); // kotak belakang (dua sisi terlihat)
    gambarGaris(buf, W, H, p.x0 + d - h, p.y0, p.x0 + g - 1 + h, p.y0, t, warna);
    gambarGaris(buf, W, H, p.x0 + g - 1, p.y0 - h, p.x0 + g - 1, p.y0 + g - 1 - d + h, t, warna);
    gambarGaris(buf, W, H, p.x0 + g - 1 - d, p.y0 + g - 1 - d, p.x0 + g - 1 + h, p.y0 + g - 1 - d, t, warna);
  }

  // close (X)
  p = awal(W - lb * 0.5);
  gambarGaris(buf, W, H, p.x0, p.y0, p.x0 + g - 1, p.y0 + g - 1, t, warna);
  gambarGaris(buf, W, H, p.x0, p.y0 + g - 1, p.x0 + g - 1, p.y0, t, warna);
}

// ===== Pengelola =====
// opsi: { ikon: path gambar bawaan, tema: () => 'gelap' | 'terang' }
function buatThumbnail(jendela, opsi) {
  const kosong = { aktif: false, setMode() {}, setGambarMusik() {}, hancurkan() {} };
  const a = muatApi();
  if (!a) return kosong;

  let mode = 'none';            // none = seluruh window, video = area video, musik = album art dari renderer
  let area = null;              // persegi video dalam piksel CSS
  const ikon = nativeImage.createFromPath(opsi.ikon);
  let gambar = ikon;
  let gambarMusik = null;
  let sibuk = false;
  let iconikAktif = null;       // true = Windows memakai bitmap kita (musik); false = thumbnail live bawaan Windows
  let nTangkap = 0, nJawab = 0, tLog = Date.now();   // penghitung untuk LOG_FPS
  let terakhirMinta = 0;        // kapan Windows terakhir meminta gambar (= preview sedang tampil)
  let hancur = false;
  let timerPutar = null;        // timer loop tangkap frame
  let sedangPutar = false;      // mencegah dua loop berjalan bersamaan (penyebab frame tidak rata)
  let terakhirPeek = 0;         // kapan Windows terakhir meminta Aero Peek

  const hwnd = () => {
    const b = jendela.getNativeWindowHandle();
    return b.length >= 8 ? b.readBigUInt64LE(0) : BigInt(b.readUInt32LE(0));
  };

  const warnaLatar = () => (mode === 'video' ? [0, 0, 0] : (opsi.tema() === 'gelap' ? [32, 32, 32] : [243, 243, 243]));

  function buatHbitmap(buf, w, h) {
    if (!buf || w < 1 || h < 1 || buf.length !== w * h * 4) return 0;
    const bits = [0];
    const hdr = {
      biSize: 40, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, biCompression: 0,
      biSizeImage: w * h * 4, biXPelsPerMeter: 0, biYPelsPerMeter: 0, biClrUsed: 0, biClrImportant: 0
    };
    const hbm = a.createDib(0, hdr, 0, bits, 0, 0);
    if (!hbm || !bits[0]) { console.error('[thumbnail] CreateDIBSection gagal', hbm, bits[0]); return 0; }
    a.salin(bits[0], buf, w * h * 4);
    return hbm;
  }

  // Bitmap thumbnail selalu berbentuk 16:9: gambar diperkecil dengan rasio asli lalu ditaruh di tengah.
  // Bitmap yang sempit (mis. video portrait) ditarik melebar oleh preview taskbar. 0 bila gagal.
  function hbitmapDariGambar(img, maxW, maxH) {
    try {
      if (!img || img.isEmpty()) return 0;
      const { width, height } = img.getSize();
      if (!width || !height) return 0;
      const kanvas = hitungUkuran(16, 9, maxW, maxH);
      const u = hitungUkuran(width, height, kanvas.width, kanvas.height);
      const d = ambilBgra(img.resize({ width: u.width, height: u.height, quality: mode === 'video' ? 'good' : 'best' }));
      if (!d || d.w > kanvas.width || d.h > kanvas.height) return 0;   // lebih besar dari batas = ditolak Windows
      const latar = null;   // sisi kosong transparan: yang terlihat hanya gambar dengan rasio aslinya
      const buf = bingkai(kanvas.width, kanvas.height, latar, d.buf, d.w, d.h);
      return buatHbitmap(buf, kanvas.width, kanvas.height);
    } catch (e) {
      console.error('[thumbnail] gagal membuat bitmap:', e);
      return 0;
    }
  }

  // Selalu menghasilkan bitmap: gambar sekarang -> ikon aplikasi -> kotak polos
  function hbitmapThumbnail(maxW, maxH) {
    return hbitmapDariGambar(gambar, maxW, maxH)
      || hbitmapDariGambar(ikon, maxW, maxH)
      || buatHbitmap(bitmapPolos(maxW, maxH, warnaLatar()), maxW, maxH);
  }

  function kirimThumbnail(maxW, maxH) {
    if (maxW < 1 || maxH < 1) return;
    const hbm = hbitmapThumbnail(maxW, maxH);
    if (!hbm) { console.error('[thumbnail] tidak ada bitmap untuk dikirim'); return; }
    const hr = a.setThumb(hwnd(), hbm, 0);
    a.hapus(hbm);
    nJawab++;
    if (hr !== 0) console.error('[thumbnail] DwmSetIconicThumbnail gagal, HRESULT', hex(hr), `(${maxW}x${maxH})`);
  }

  let ukuranTerakhir = { W: 900, H: 740 };
  let ukuranPasti = false;      // true = ukuranTerakhir pernah diukur dari window yang tidak minimized
  let gambarPeek = null;        // tangkapan penuh window terakhir (NativeImage)
  let peekBgra = null;          // piksel BGRA dari gambarPeek, dihitung sekali per tangkapan
  let cssTerakhir = 900;        // lebar area client (DIP) terakhir saat tidak minimized
  let skalaTerakhir = 0;

  // Tempelkan warna latar solid di belakang area Mica yang transparan (cepat, lewati area video)
  function ratakanLatar(src, latar) {
    const buf = Buffer.from(src);
    const lb = latar[0], lg = latar[1], lr = latar[2];
    for (let i = 0; i < buf.length; i += 4) {
      const a = buf[i + 3];
      if (a === 255) continue;
      const sisa = 255 - a;
      buf[i]     = buf[i]     + ((lb * sisa) >> 8);
      buf[i + 1] = buf[i + 1] + ((lg * sisa) >> 8);
      buf[i + 2] = buf[i + 2] + ((lr * sisa) >> 8);
      buf[i + 3] = 255;
    }
    return buf;
  }

  // Ukuran area client dalam piksel fisik; saat minimized pakai ukuran terakhir
  function ukuranClient() {
    if (!jendela.isMinimized()) {
      try {
        const r = {};
        if (a.clientRect(hwnd(), r) && r.right - r.left > 100 && r.bottom - r.top > 100) {
          ukuranTerakhir = { W: r.right - r.left, H: r.bottom - r.top };
          ukuranPasti = true;
          return ukuranTerakhir;
        }
      } catch (e) { /* pakai perkiraan */ }
      const skala = screen.getDisplayMatching(jendela.getBounds()).scaleFactor || 1;
      const cb = jendela.getContentBounds();
      if (cb.width > 100 && cb.height > 100) {
        ukuranTerakhir = { W: Math.max(1, Math.round(cb.width * skala)), H: Math.max(1, Math.round(cb.height * skala)) };
        ukuranPasti = true;
        return ukuranTerakhir;
      }
    } else if (!ukuranPasti) {
      // Minimized dan belum pernah diukur: perkirakan dari ukuran window saat dipulihkan.
      // Ukuran bitmap peek yang tidak cocok dengan client ditolak Windows (spinner terus).
      try {
        const nb = jendela.getNormalBounds();
        const skala = screen.getDisplayMatching(nb).scaleFactor || 1;
        if (nb.width > 100 && nb.height > 100) {
          return { W: Math.round(nb.width * skala), H: Math.round(nb.height * skala) };
        }
      } catch (e) { /* pakai ukuran terakhir */ }
    }
    return ukuranTerakhir;
  }

  // Lebar client dalam DIP; saat minimized pakai nilai terakhir
  function lebarCss() {
    if (!jendela.isMinimized()) {
      const cb = jendela.getContentBounds();
      if (cb.width > 100) cssTerakhir = cb.width;
    }
    return cssTerakhir;
  }

  // Skala piksel/DIP untuk menggambar tombol window
  function skalaPiksel(W) {
    if (!jendela.isMinimized()) {
      const cb = jendela.getContentBounds();
      if (cb.width > 100) skalaTerakhir = W / cb.width;
    }
    return skalaTerakhir || screen.getDisplayMatching(jendela.getBounds()).scaleFactor || 1;
  }

  // Potong area video dari tangkapan penuh (d = hasil ambilBgra). null bila gagal.
  function potongArea(d) {
    if (!area || !d) return null;
    const k = d.w / lebarCss();
    const x = Math.max(0, Math.min(d.w - 2, Math.round(area.x * k)));
    const y = Math.max(0, Math.min(d.h - 2, Math.round(area.y * k)));
    const w = Math.min(d.w - x, Math.round(area.width * k));
    const h = Math.min(d.h - y, Math.round(area.height * k));
    if (w < 2 || h < 2) return null;
    const hasil = Buffer.allocUnsafe(w * h * 4);
    for (let r = 0; r < h; r++) {
      const s = ((y + r) * d.w + x) * 4;
      d.buf.copy(hasil, r * w * 4, s, s + w * 4);
    }
    return nativeImage.createFromBitmap(hasil, { width: w, height: h });
  }

  // Preview besar (Aero Peek): gambar window asli (termasuk tombol WCO) dengan latar solid.
  // Hanya memakai tangkapan yang sudah di-cache oleh loop, jadi balasan ke Windows instan.
  function kirimPeek() {
    if (hancur || jendela.isDestroyed()) return;
    const { W, H } = ukuranClient();
    const latar = opsi.tema() === 'gelap' ? [32, 32, 32] : [243, 243, 243];

    let hbm = 0;
    try {
      const asli = !!(gambarPeek && !gambarPeek.isEmpty());
      const src = asli ? gambarPeek : (gambar && !gambar.isEmpty() ? gambar : ikon);
      let d = asli && peekBgra ? peekBgra : ambilBgra(src);
      let buf = null;
      if (d && d.w === W && d.h === H) {
        buf = ratakanLatar(d.buf, latar);
      } else {
        const { width, height } = src.getSize();
        if (width && height) {
          const u = hitungUkuran(width, height, W, H);
          d = ambilBgra(src.resize({ width: u.width, height: u.height, quality: 'good' }));
          if (d && d.w === W && d.h === H) buf = ratakanLatar(d.buf, latar);
          else if (d && d.w <= W && d.h <= H) buf = susunBitmap(W, H, latar, d.buf, d.w, d.h);
        }
      }
      if (buf && asli && !jendela.isFullScreen()) {
        gambarTombolWindow(buf, W, H, skalaPiksel(W), nativeTheme.shouldUseDarkColors, jendela.isMaximized());
      }
      if (buf) hbm = buatHbitmap(buf, W, H);
    } catch (e) {
      console.error('[thumbnail] gagal menyusun peek:', e);
    }
    if (!hbm) hbm = buatHbitmap(bitmapPolos(W, H, latar), W, H);
    if (!hbm) return;
    let hr = a.setPeek(hwnd(), hbm, null, FLAG_PEEK);
    a.hapus(hbm);
    if (hr !== 0) {
      console.error('[thumbnail] DwmSetIconicLivePreviewBitmap gagal, HRESULT', hex(hr), `(${W}x${H})`);
      // Cadangan: coba tanpa flag bingkai dengan kotak polos, daripada Windows menampilkan spinner
      const hb2 = buatHbitmap(bitmapPolos(W, H, latar), W, H);
      if (hb2) { hr = a.setPeek(hwnd(), hb2, null, 0); a.hapus(hb2); }
    }
  }


  function minta() {
    if (hancur || jendela.isDestroyed()) return;
    try { a.invalidate(hwnd()); } catch (e) { console.error('[thumbnail]', e); }
  }

  // Musik: Windows memakai bitmap kita (artwork). Video / umum: thumbnail LIVE bawaan Windows,
  // dipotong ke area video dengan setThumbnailClip, jadi gerak video mulus tanpa capturePage.
  function setIconik(nilai) {
    if (iconikAktif === nilai || jendela.isDestroyed()) return;
    iconikAktif = nilai;
    const t = Buffer.alloc(4);
    t.writeInt32LE(nilai ? 1 : 0, 0);
    // Saat bitmap sendiri tidak dipakai, kedua atribut dimatikan supaya Windows kembali ke thumbnail live
    // dan menghormati setThumbnailClip.
    const h1 = a.setAttr(hwnd(), DWMWA_HAS_ICONIC_BITMAP, t, 4);
    const h2 = a.setAttr(hwnd(), DWMWA_FORCE_ICONIC_REPRESENTATION, t, 4);
    if (h1 !== 0 || h2 !== 0) console.error('[thumbnail] DwmSetWindowAttribute gagal, HRESULT', hex(h1), hex(h2));
    minta();
  }

  function terapkanMode() {
    setIconik(true);   // semua mode memakai bitmap kita (setThumbnailClip diabaikan Windows)
  }

  // Satu tangkapan penuh window per putaran, dipakai untuk semuanya:
  //  - Aero Peek: tangkapan penuh (gambarPeek)
  //  - thumbnail kecil: seluruh window (mode none) atau area video yang dipotong dari tangkapan yang sama (mode video)
  // Sebelumnya peek memakai capturePage terpisah yang sering dilewati (karena "sibuk"), sehingga frame-nya basi.
  async function segarkan() {
    if (sibuk || hancur || jendela.isDestroyed()) return;
    const peek = Date.now() - terakhirPeek < 1500;
    if (mode === 'musik' && !peek) return;                       // thumbnail musik = album art, tidak perlu tangkapan
    // Window di-minimize tetap ditangkap supaya preview tetap live; hanya window yang tersembunyi dilewati
    if (!jendela.isVisible() && !jendela.isMinimized()) return;   // pakai gambar terakhir
    sibuk = true;
    let tw = null;
    try {
      // capturePage kadang tidak pernah selesai; tanpa batas waktu, "sibuk" menyangkut selamanya
      const batas = new Promise((_, tolak) => { tw = setTimeout(() => tolak(new Error('capturePage timeout')), 2000); });
      const img = await Promise.race([jendela.webContents.capturePage(), batas]);
      if (img && !img.isEmpty()) {
        const d = ambilBgra(img);
        const s = img.getSize();
        if (d && s.width > 100 && s.height > 100) { gambarPeek = img; peekBgra = d; }
        if (mode === 'none') {
          gambar = img;
        } else if (mode === 'video' && area) {                    // mis. Settings terbuka (area null): pakai gambar terakhir
          const p = potongArea(d);
          if (p) gambar = p;
        }
        nTangkap++;
        minta();
      }
    } catch (e) {
      /* window sedang tidak bisa ditangkap: lewati */
    } finally {
      clearTimeout(tw);
      sibuk = false;
    }
  }

  // Bangunkan loop sekarang juga (preview baru dibuka). Tidak membuat loop kedua bila loop sedang jalan.
  const bangunkan = () => {
    if (hancur || sedangPutar) return;
    clearTimeout(timerPutar);
    timerPutar = setTimeout(putar, 0);
  };

  // Pasang. Urutan penting: pengait pesan DULU, baru atribut DWM, supaya permintaan pertama
  // dari Windows (yang bisa datang seketika setelah atribut dipasang) tidak terlewat.
  const pasangPesan = () => {
    jendela.hookWindowMessage(WM_DWMSENDICONICTHUMBNAIL, (_w, lParam) => {
      try {
        if (Date.now() - terakhirMinta > 1500) bangunkan();   // preview baru dibuka: langsung ngebut
        terakhirMinta = Date.now();
        const v = lParam.readUInt32LE(0);               // HIWORD = lebar maks, LOWORD = tinggi maks
        kirimThumbnail((v >>> 16) & 0xffff, v & 0xffff);
      } catch (e) { console.error('[thumbnail]', e); }
    });
    jendela.hookWindowMessage(WM_DWMSENDICONICLIVEPREVIEWBITMAP, () => {
      try {
        if (Date.now() - terakhirPeek > 1500) bangunkan();
        terakhirMinta = terakhirPeek = Date.now();
        kirimPeek();
      } catch (e) { console.error('[thumbnail]', e); }
    });
  };
  try {
    pasangPesan();
    setIconik(true);
  } catch (e) {
    console.error('[thumbnail] gagal dipasang:', e);
    return kosong;
  }

  // Uji sekali saat mulai: pastikan pembuatan bitmap lewat koffi bekerja
  try {
    const hb = buatHbitmap(bitmapPolos(8, 8, [0, 0, 255]), 8, 8);
    if (!hb) console.error('[thumbnail] uji bitmap GAGAL, hwnd', String(hwnd()));
    if (hb) a.hapus(hb);
  } catch (e) { console.error('[thumbnail] uji bitmap error:', e); }

  // Minta Windows menanyakan ulang gambar saat window baru tampil / dipulihkan, supaya tidak
  // memakai hasil lama (atau tidak ada hasil sama sekali) dari saat window belum terlihat.
  const saatTampil = () => { setTimeout(() => { if (!jendela.isDestroyed() && !jendela.isMinimized()) ukuranClient(); }, 50); setTimeout(segarkan, 100); setTimeout(minta, 150); };
  jendela.on('show', saatTampil);
  jendela.on('restore', saatTampil);
  jendela.on('ready-to-show', saatTampil);


  // Preview sedang dilihat (thumbnail video atau Aero Peek): ambil frame secepat mungkin
  // (FPS_PREVIEW untuk video, FPS_PEEK_LAIN untuk peek mode lain). Selain itu cukup 1x/detik supaya hemat CPU.
  const putar = async () => {
    if (hancur || sedangPutar) return;
    sedangPutar = true;
    const mulai = Date.now();
    // Selagi window terlihat, terus perbarui ukuran client & skala, supaya saat nanti minimize
    // peek langsung memakai ukuran yang benar (tanpa perlu pernah di-peek sebelumnya)
    if (!jendela.isDestroyed() && !jendela.isMinimized()) { ukuranClient(); lebarCss(); }
    try { await segarkan(); } finally { sedangPutar = false; }
    if (hancur) return;
    const peekAktif = mulai - terakhirPeek < 1500;
    const cepat = (mode === 'video' && mulai - terakhirMinta < 1500) || peekAktif;
    const fps = mode === 'video' ? FPS_PREVIEW : FPS_PEEK_LAIN;
    const jeda = cepat ? Math.max(0, 1000 / fps - (Date.now() - mulai)) : 1000;
    if (LOG_FPS && cepat && Date.now() - tLog >= 2000) {
      const dt = (Date.now() - tLog) / 1000;
      console.log(`[thumbnail] tangkap ${(nTangkap / dt).toFixed(1)}/dtk, Windows meminta ${(nJawab / dt).toFixed(1)}/dtk`);
      nTangkap = 0; nJawab = 0; tLog = Date.now();
    } else if (!cepat) { nTangkap = 0; nJawab = 0; tLog = Date.now(); }
    timerPutar = setTimeout(putar, jeda);
  };
  timerPutar = setTimeout(putar, 1000);
  setTimeout(minta, 500);
  setTimeout(minta, 2500);

  return {
    aktif: true,
    setMode(m) {
      if (!m || !['none', 'video', 'musik'].includes(m.mode)) return;
      const a2 = m.area;
      area = a2 && [a2.x, a2.y, a2.width, a2.height].every(Number.isFinite) && a2.width > 0 && a2.height > 0
        ? { x: Math.round(a2.x), y: Math.round(a2.y), width: Math.round(a2.width), height: Math.round(a2.height) }
        : null;
      if (m.mode === mode) return;
      mode = m.mode;
      if (mode === 'musik') {
        gambar = gambarMusik || ikon;            // jangan menampilkan sisa frame video
      } else {
        if (mode === 'none' || !gambar || gambar === gambarMusik) gambar = ikon;
        setTimeout(segarkan, 50);
      }
      terapkanMode();
      minta();
    },
    setGambarMusik(data) {
      try {
        const img = nativeImage.createFromBuffer(Buffer.from(data));
        if (img.isEmpty()) return;
        gambarMusik = img;
        if (mode === 'musik') { gambar = img; minta(); }
      } catch (e) {
        console.error('[thumbnail]', e);
      }
    },
    hancurkan() {
      hancur = true;
      clearTimeout(timerPutar);
      try {
        if (!jendela.isDestroyed()) {
          jendela.unhookWindowMessage(WM_DWMSENDICONICTHUMBNAIL);
          jendela.unhookWindowMessage(WM_DWMSENDICONICLIVEPREVIEWBITMAP);
        }
      } catch (e) { /* abaikan */ }
    }
  };
}

module.exports = { buatThumbnail, _uji: { hitungUkuran, susunBitmap, bingkai, bitmapPolos, ambilBgra } };