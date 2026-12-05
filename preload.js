const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('app', {
  setTheme: (tema) => ipcRenderer.send('set-theme', tema),
  onAkanTutup: (cb) => ipcRenderer.on('akan-tutup', () => cb()),
  tutupSekarang: () => ipcRenderer.send('tutup-sekarang'),
  onBukaFile: (cb) => ipcRenderer.on('buka-file', (_e, daftar) => cb(daftar)),
  ambilFileAwal: () => ipcRenderer.invoke('ambil-file-awal'),
  setFullscreen: (nilai) => ipcRenderer.send('set-fullscreen', nilai),
  onFullscreen: (cb) => ipcRenderer.on('fullscreen', (_e, aktif) => cb(aktif)),
  minimize: () => ipcRenderer.send('minimize'),
  tutupJendela: () => ipcRenderer.send('tutup-jendela'),
  ubahMode: (kompak, tinggi) => ipcRenderer.send('ubah-mode', kompak, tinggi),
  pathFile: (file) => webUtils.getPathForFile(file),
  bacaMetadata: (sumber) => ipcRenderer.invoke('baca-metadata', sumber),
  ambilAksen: () => ipcRenderer.invoke('ambil-aksen'),
  onAksen: (cb) => ipcRenderer.on('aksen', (_e, aksen) => cb(aksen)),
  ambilVersi: () => ipcRenderer.invoke('ambil-versi')
});