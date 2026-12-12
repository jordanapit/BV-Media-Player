<div align="center">

<img src="app-icon.png" alt="BV Media Player logo" width="128" height="128">

# BV Media Player

**Play your music and videos, and start and stop them smoothly.**
A simple audio and video player with a playlist, one-click fade in and fade out, and full Windows media key support.

[![Download](https://img.shields.io/badge/Download-Latest%20Release-2ea44f?style=for-the-badge&logo=github)](../../releases/latest)

![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D4?logo=windows&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)
![Built with](https://img.shields.io/badge/built%20with-Electron-47848F?logo=electron&logoColor=white)

</div>

---

## Why BV Media Player?

Playing a song or a video should be simple, and when you play it in front of people it should also sound good. A track that starts or stops with a sudden jump is distracting.

**BV Media Player** is a small, fast player that opens your audio and video files and adds the thing live events need: **Play Fade In** and **Stop Fade Out**. One click brings the volume up gently, and one click takes it down gently. No audio editor, no extra mixer, no complicated settings.

It is a great fit for **live streams, events, seminars, classrooms, meetings, shops, cafes, and any occasion** where you play background music, a song, or a short video for an audience. It is made for everyone, whatever your background or beliefs.

## Screenshots

**Light theme, with the playlist**

![BV Media Player in the light theme, with the playlist open](screenshots/screenshot-1.jpg)

**Compact mode**: hide the playlist and the window shrinks into a slim player.

![BV Media Player in compact mode](screenshots/screenshot-2.jpg)

**Dark theme**

![BV Media Player in the dark theme](screenshots/screenshot-3.jpg)

**Video playback**, with a capture-frame button and a full screen button.

![BV Media Player playing a video](screenshots/screenshot-4.jpg)

## Features

- **Play audio and video**: MP3, WAV, FLAC, M4A, AAC, OGG, Opus, MP4, MKV, MOV, WebM and more. Playback depends on the codecs built into the app, so a few rare formats may not play.
- **Open files your way**: use the **Open** button, press `Ctrl + O`, drag and drop files into the window, or double-click a file in Windows Explorer.
- **Playlist**: add songs with **Add** (`Ctrl + Shift + O`), drag them to reorder, double-click to play, and remove them with `Delete` or the right-click menu.
- **Play Fade In and Stop Fade Out**: start and stop playback with a smooth volume ramp. Set the length of each fade from 0 to 30 seconds in Settings.
- **Fade out on close**: when you close the app, the sound fades out instead of cutting off.
- **Fade on pause, stop, and resume**: a short fade makes pausing and resuming sound smooth. You can turn it off in Settings.
- **Dissolve between songs**: optionally blend one song into the next instead of a hard switch.
- **Full playback controls**: Previous, Next, Play / Pause, Stop, Back 10 seconds, Forward 10 seconds, Mute, volume, and a seek bar.
- **Repeat and Shuffle**: Repeat has three states, **Off**, **One**, and **All**.
- **Full screen video**: press `Ctrl + F`, `Alt + Enter`, or `Win + Shift + Enter`, or double-click the video. You can also make videos start in full screen automatically. Controls hide by themselves and come back when you move the mouse.
- **Compact mode**: hide the playlist and the window shrinks into a slim player. Show the playlist and it grows back smoothly.
- **Windows media controls**: your keyboard media keys, headset buttons, and the Windows volume flyout work with the player. The song title, artist, album, and cover art are shown there too.
- **Taskbar preview controls**: hover the taskbar icon to get Previous, Play / Pause, Stop, and Next buttons right in the preview.
- **Clean taskbar preview**: while a video plays, the taskbar preview shows only the video, without the window around it. It updates up to 60 times per second while you are looking at the preview (about once a second otherwise, to save CPU), and it stays live even when the window is minimized. While music plays, it shows only the album art, or a Fluent-style music note tile when the file has no artwork (it follows the Windows light or dark theme). With nothing loaded, it shows the whole window.
- **Update check**: the app looks for a newer version on GitHub when it starts (at most once a day) and shows a small notice with a **Download** button. You can also check by hand in **Settings > Updates**, or turn the automatic check off.
- **10 languages**: English, Indonesian, Spanish, Simplified Chinese, Brazilian Portuguese, Japanese, Korean, and three regional Indonesian languages: **Basa Jawa**, **Batak Toba**, and **Cakap Karo**. See [Languages](#languages).
- **Light and Dark themes**: or follow your Windows setting automatically.
- **Modern Windows 11 look**: WinUI 3 style controls, a Mica backdrop, and your Windows accent color.
- **Opens media from Explorer**: the installer can register BV Media Player as an audio and video app, so a double-click or **Open with** just works.
- **One window at a time**: opening another file while the player is running sends it to the existing window.

## Languages

BV Media Player speaks your language. Open **Settings > Appearance > Language** and pick one of these 10 languages. The change applies right away, with no restart. By default the app follows your Windows display language, and falls back to English when that language is not in the list.

| Language | Name in the app |
|---|---|
| English | English |
| Indonesian | Bahasa Indonesia |
| Javanese | Basa Jawa |
| Batak Toba | Batak Toba |
| Karo | Cakap Karo |
| Spanish (Latin America) | Español |
| Chinese (Simplified) | 简体中文 |
| Portuguese (Brazil) | Português (Brasil) |
| Japanese | 日本語 |
| Korean | 한국어 |

The language also applies to the buttons in the taskbar preview.

### Keeping Indonesia's regional languages alive

Indonesia is home to hundreds of regional languages, and many of them are used less and less in everyday digital life. Most software is only available in a handful of major languages, so a person who grew up speaking Javanese, Toba Batak, or Karo at home usually has to switch to another language the moment they open an app.

That is why BV Media Player includes **Basa Jawa**, **Batak Toba**, and **Cakap Karo** as full interface languages, right next to Indonesian and English. We want people to be able to play a favorite song, a family video, or a recording of a special event in the language they speak with their family and community, and we hope this small step helps keep these languages visible and in daily use for the next generation.

> **Help us get it right.** The Javanese, Batak Toba, and Karo translations are a first effort, and regional languages have many local variations. If you are a native speaker and see a word that could be better, please [open an issue](../../issues) or send a pull request. Every correction is welcome.

## Download and install

Go to the [**Releases**](../../releases/latest) page and download the installer:

| File | Description |
|---|---|
| `BV Media Player Setup x.x.x.exe` | **Installer.** Installs for all users on the computer, with optional file association, and creates Desktop and Start Menu shortcuts. |

The installer walks you through these steps:

1. **License agreement**
2. **Installation folder** (you can change it)
3. **File associations**: choose whether audio and video files should open with BV Media Player
4. **Install**
5. **Finish**: tick **Open BV Media Player** to start the app right away

The app is installed for all users of the computer (in `Program Files`), so Windows asks for administrator permission once, during setup. The same applies when the app installs an update.

> **Windows SmartScreen warning?** This app is not code-signed yet, so Windows may show "Windows protected your PC". Click **More info**, then **Run anyway**. The full source code is in this repository for you to inspect or build yourself.

### Make BV Media Player your default player

If you left the file association option ticked during setup, BV Media Player is registered for the common audio and video types. Windows can still keep another app as the default for some types. To set it yourself, right-click a file, choose **Open with**, then **Choose another app**, pick **BV Media Player**, and tick **Always**. You can also do it in **Settings > Apps > Default apps**.

The installer registers these file types: `mp3`, `wav`, `flac`, `m4a`, `aac`, `ogg`, `oga`, `opus`, `weba`, `mka`, `mp4`, `m4v`, `mov`, `webm`, `mkv`, `ogv`. BV Media Player always appears in the **Open with** menu, even if you did not tick the option.

## Quick start

1. **Open BV Media Player**, then open files with **Open**, by dragging them into the window, or by double-clicking a file in Explorer.
2. Use **Add** to put more songs at the end of the playlist.
3. Press **Play / Pause** or the `Space` bar to control playback.
4. Click **Play Fade In** to start with a gentle volume rise, and **Stop Fade Out** to end with a gentle volume fall.
5. Set the length of the fades in **Settings**.

### Controls

| Control | What it does |
|---|---|
| **Open** | Opens files and replaces the playlist. |
| **Add** | Adds files to the end of the current playlist. |
| **Previous / Next** | Goes to the previous or next item in the playlist. |
| **Back 10 / Forward 10** | Jumps 10 seconds back or forward. |
| **Play / Pause** | Starts or pauses playback. |
| **Stop** | Stops playback and returns to the start. |
| **Play Fade In** | Starts playback with the volume rising smoothly. |
| **Stop Fade Out** | Lowers the volume smoothly, then stops. |
| **Mute and volume slider** | Mutes the sound or sets the volume. |
| **Repeat** | Cycles through Off, One, and All. |
| **Shuffle** | Plays the playlist in random order. |
| **Show / hide playlist** | Shows or hides the playlist. Hiding it switches to compact mode. |
| **Full screen** | Shows the video in full screen. |
| **Settings** | Theme, language, startup volume, and fade lengths. |

### Keyboard shortcuts

| Key | Action |
|---|---|
| `Ctrl` + `O` | Open files (replaces the playlist) |
| `Ctrl` + `Shift` + `O` | Add files to the playlist |
| `Space` | Play / Pause |
| `Delete` | Remove the selected song from the playlist |
| `Ctrl` + `F`, `Alt` + `Enter`, or `Win` + `Shift` + `Enter` | Enter or leave full screen (video only) |
| `Esc` | Leave full screen, or close an open dialog |
| `Ctrl` + `Shift` + `U` | Preview the update notice (a simulation, nothing is downloaded) |
| Media keys | Play / Pause, Stop, Previous, Next |
| `C` | Capture the current video frame |

### Drag and drop

- Drop files **anywhere in the window** to clear the playlist and play them right away.
- Drop files **onto the playlist** to add them to the existing list.

### Settings

Open **Settings** with the gear button.

| Setting | What it does |
|---|---|
| **Theme** | Light, Dark, or Use System Settings. |
| **Language** | The language of the app. Choose Use System Settings or one of the 10 languages. |
| **Volume on startup** | Resets the volume to 100% every time the app opens. |
| **Play Fade In** | Length of the fade in, from 0 to 30 seconds. |
| **Stop Fade Out** | Length of the fade out, from 0 to 30 seconds. |
| **Fade when pausing, stopping, and resuming** | Fades the volume out when you pause or stop, and in when you play from a paused state. |
| **Dissolve audio when changing songs** | Fades the current song out while the next song fades in. |
| **Play videos in full screen** | Switches to full screen automatically when a video starts. |
| **Capture frame format** | Image format (PNG or JPG) used when you capture a video frame. |
| **Check for updates automatically** | Looks for a new version on GitHub when the app starts, at most once a day. |
| **Software update** | Checks for a new version right now. When one is found, the button becomes **Download** and opens the release page. |
| **About** | Version, publisher, and developer information. |

Your settings and volume are saved automatically in your user profile.

## Code signing policy

Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

Windows releases of BV Media Player will be signed this way once the project's application to the SignPath Foundation is approved. Until then, releases are unsigned (see the SmartScreen note above).

| Role | Person | Responsibility |
|---|---|---|
| **Author** | JORD Andreas ([@jordanapit](https://github.com/jordanapit)) | Writes and maintains the source code. |
| **Reviewer** | JORD Andreas ([@jordanapit](https://github.com/jordanapit)) | Reviews changes before they enter a release build. Contributions from others are reviewed before they are merged. |
| **Approver** | JORD Andreas ([@jordanapit](https://github.com/jordanapit)) | Approves every signing request by hand. |

- Only binaries built from the source code and build scripts in this repository are signed.
- Every signing request is approved manually. Nothing is signed automatically.
- Everyone with access to this repository or to the signing service uses multi-factor authentication.

## Privacy

BV Media Player does not collect personal data and has no telemetry. The only network connection is the optional update check on GitHub. See the full [Privacy Policy](PRIVACY.md).

## System requirements

| | Minimum | Recommended |
|---|---|---|
| **Operating system** | Windows 10, 64-bit | Windows 11 |
| **Permissions** | Administrator permission to install and update | |

> The Mica backdrop looks best on Windows 11. On Windows 10 the app works, but some visual effects are not available.

## FAQ and troubleshooting

**A file will not play.**
Make sure the file is not damaged. Some rare formats and codecs are not supported by the built-in player engine.

**A file still opens in another program when I double-click it.**
Windows keeps your existing default app. See [Make BV Media Player your default player](#make-bv-media-player-your-default-player).

**Windows shows "Windows protected your PC" when I run the installer.**
The installer is not code-signed yet. Click **More info**, then **Run anyway**.

**The background looks plain or dark.**
The Mica effect needs Windows 11 with *Transparency effects* turned on in *Settings > Personalization > Colors*.

**The window got small and the playlist is gone.**
This is compact mode. Click **Show / hide playlist** to bring the playlist back.

**The icon of my media files did not change after installing.**
Windows caches file icons. Restart Windows Explorer or sign out and in again.

## Build from source

You need **Windows 10/11**, [Node.js](https://nodejs.org) (latest LTS), and [Git](https://git-scm.com).

1. Clone this repository and open a terminal in its folder:

   ```
   git clone https://github.com/jordanapit/BV-Media-Player.git
   cd BV-Media-Player
   ```

2. Install the dependencies:

   ```
   npm install
   ```

3. Run the app:

   ```
   npm start
   ```

To open a specific file right away:

```
npm start -- "C:\path\to\song.mp3"
```

### Build the installer

```
npm run dist
```

The installer is created by [electron-builder](https://www.electron.build) (NSIS target). You will find it in the `dist` folder, for example `dist/BV Media Player Setup 1.0.0.exe`.

> The `dist` and `node_modules` folders are not committed to Git (see `.gitignore`). Share installers through the **Releases** page on GitHub.

### Publish a new version

The update check reads the **latest release** of this repository on GitHub and compares its tag with the `version` in `package.json`.

1. Change `version` in `package.json` (for example `1.1.261210`), then run `npm install` once so `package-lock.json` follows.
2. Run `npm run dist` to build the installer.
3. Commit and push, then create a GitHub **Release** whose tag is the same version with a leading `v` (for example `v1.1.261210`).
4. Attach the installer `.exe` from the `dist` folder to the release and publish it (not as a draft or pre-release, because those are ignored).

Versions are compared number by number, so `1.1.261210` is newer than `1.1.261001`, and `1.2.0` is newer than both.

## Project structure

| File | Purpose |
|---|---|
| `main.js` | Electron main process: window, theme, compact mode, file association, single window |
| `i18n.js` | All translations (10 languages) and the small helper that applies them. To fix or add a language, edit this file |
| `preload.js` | Safe bridge between the main process and the interface |
| `index.html` | The whole interface: player, playlist, settings |
| `metadata.js` | Reads song tags (title, artist, album, cover art) for Windows media controls |
| `thumbnail.js` | Draws the taskbar preview (video frame or album art) through the Windows DWM API, using the `koffi` package. Video frames are captured faster while the preview is open (`FPS_PREVIEW`, default 60) |
| `PRIVACY.md` | Privacy policy |
| `package.json` | Project settings and installer build settings |
| `app-icon.png` | Application icon |
| `build/installer.nsh` | Extra NSIS installer script: file association page and registry entries |
| `build/license.txt` | License text shown in the installer |
| `build/icon.png` | Icon used for the app and installer |
| `build/file.ico` / `build/file.png` | Icon shown on media files that open with this app |
| `build/installerHeader.bmp` / `build/installerSidebar.bmp` | Installer artwork |

## Built with

- [Electron](https://www.electronjs.org/)
- [electron-builder](https://www.electron.build/) and [NSIS](https://nsis.sourceforge.io/) for packaging

## Contributing

Bug reports, ideas, and pull requests are very welcome. Please open an [issue](../../issues) to start a conversation.

**Translations** are especially welcome. All texts live in `i18n.js`: each language is one block with the same keys as the `en` block. To correct a word, edit it in that block. To add a language, copy the `en` block, translate it, and add the language to the `DAFTAR` list at the bottom of the file.

## License

BV Media Player is free and open source software, released under the **MIT License**. See the [LICENSE](LICENSE) file for details.

Third-party components remain under their own licenses.

## Credits

Developed by **JORD Andreas**.
Published by **BellaVoz Software**.

Copyright (c) 2026 BellaVoz Software.