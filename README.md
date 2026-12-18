<p align="center"><img src="assets/icon.png" width="96" alt="Maddy's Memory icon"></p>

# Maddy's Memory

A retro pixel paint program for Windows, macOS and Linux, in the style of the classic late-90s desktop paint apps: chunky 3D bevels, a navy title bar, a two-column tool box, a 28-colour palette, and crisp, un-smoothed pixels.

![Maddy's Memory screenshot](docs/screenshot.png)

## Download and install

Grab the latest installer from the [**Releases page**](https://github.com/MadaraPremawardhana/maddys-memory/releases/latest):

| System | File | How to install |
| --- | --- | --- |
| Windows 10/11 | `MaddysMemory-Setup-x.y.z.exe` | Run it and follow the wizard. It adds Start-menu and desktop shortcuts. If SmartScreen warns about an unknown publisher, click **More info → Run anyway** (the app isn't code-signed). |
| macOS (Apple silicon) | `MaddysMemory-x.y.z-mac-arm64.dmg` | Open the DMG and drag the app to Applications. First launch: right-click the app → **Open**. |
| macOS (Intel) | `MaddysMemory-x.y.z-mac-x64.dmg` | As above. |
| Linux | `MaddysMemory-x.y.z-linux-x86_64.AppImage` | `chmod +x` the file, then run it. |

To uninstall on Windows, use **Settings → Apps → Maddy's Memory → Uninstall**.

## Features

**Tools**: Free-Form Select, Select, Eraser / Color Eraser (right-drag replaces only the foreground colour), Fill With Color, Pick Color, Magnifier (1×–8×), Pencil, Brush (12 shapes), Airbrush (3 nozzles), Text (font, size, bold/italic/underline, opaque or transparent), Line, Curve (two bend points), Rectangle, Polygon, Ellipse and Rounded Rectangle (outline, outline + fill, or fill only; five line widths).

**Editing**: undo/redo (40 levels), cut/copy/paste with the system clipboard, move selections (Ctrl-drag to copy, Shift-drag to stamp a trail), opaque or transparent selections, arrow-key nudging, Copy To / Paste From files.

**Image**: Flip/Rotate, Stretch/Skew, Invert Colors, Attributes (canvas size), Clear Image, and drag handles on the canvas edges to resize.

**View**: zoom with a pixel grid, View Bitmap (full-window preview), toggle the tool box, colour box and status bar.

**Colours**: left-click for foreground, right-click for background; double-click a swatch for the Edit Colors dialog (basic colours, 16 custom colours, RGB/hex and a system picker). Your palette is remembered.

**Files**: open PNG, BMP, JPEG, GIF, WebP and ICO; save as PNG, 24-bit BMP or JPEG; drag a picture onto the window to open it; print.

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+N / Ctrl+O / Ctrl+S / Ctrl+P | New / Open / Save / Print |
| Ctrl+Z / Ctrl+Y | Undo / Redo |
| Ctrl+X / Ctrl+C / Ctrl+V / Del | Cut / Copy / Paste / Clear selection |
| Ctrl+A | Select all |
| Ctrl+R / Ctrl+W / Ctrl+I / Ctrl+E | Flip-Rotate / Stretch-Skew / Invert / Attributes |
| Ctrl+PgUp / Ctrl+PgDn / Ctrl+wheel | Normal size / Large size / Zoom |
| Ctrl+G / Ctrl+F | Grid / View bitmap |
| Ctrl+T / Ctrl+L | Tool box / Colour box |
| Shift (while drawing) | Straight 45° lines, perfect squares and circles |
| Esc | Cancel the shape in progress |
| Alt / F10 | Keyboard menu navigation |

## Build it yourself

Requires [Node.js](https://nodejs.org/) 20 or newer.

```sh
git clone https://github.com/MadaraPremawardhana/maddys-memory.git
cd maddys-memory
npm install
npm start            # run the app
npm run dist:win     # build dist/MaddysMemory-Setup-<version>.exe
npm run dist:mac     # build .dmg files (on a Mac)
npm run dist:linux   # build an .AppImage
```

The app also runs in a normal browser: serve the repository folder with any static web server and open `src/index.html` (saving downloads the picture instead of showing a Save dialog).

## Releasing

Pushing a tag such as `v1.0.1` runs the GitHub Actions workflow in `.github/workflows/release.yml`, which builds the Windows, macOS and Linux installers and attaches them to a new GitHub release:

```sh
npm version patch
git push --follow-tags
```

## Project layout

```
main.js            Electron main process: window, file dialogs, clipboard
preload.js         Safe bridge between the window and the main process
src/index.html     App layout
src/style.css      The retro look
src/app.js         Paint engine, tools, menus and dialogs
scripts/make-icon.js  Generates assets/icon.png
```

## Licence

[MIT](LICENSE) © 2026 Madara Premawardhana.

Maddy's Memory is an independent project inspired by classic desktop paint programs. It is not affiliated with or endorsed by Microsoft.
