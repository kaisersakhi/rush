# Rush

A launcher for the web apps and deployments you open every day. Add an address and Rush picks up the site's name and icon. Click a tile to open it in your default browser.

![Rush showing links grouped into folders, each tile tinted with its site's colour and tagged with its environment](docs/screenshot.png)

- **Tiles that look like the site.** Each tile takes its colour from the site's own icon.
- **Environments at a glance.** Tag links as Production, Staging, Preview, Dev, QA or Local. Rush guesses from the address (`app.staging.acme.io` → Staging).
- **Folders.** Group links by project, client or team. Open a whole folder at once from its right-click menu.
- **Keyboard first.** Press ⌘K (Ctrl+K on Windows and Linux), or just start typing, to jump to any link.
- **Quick to add.** Paste an address anywhere in the window, or drag a link in from your browser.
- **Later and Bookmarks.** Later is a queue for anything you want to come back to: an article, a product to try, a tab you'd otherwise leave open. The Dock icon shows how many are waiting, items older than two weeks are marked, and an optional weekly reminder tells you what's there. Save the page you're reading without leaving your browser, using a shortcut on macOS (⌃⌥⌘L for Later, ⌃⌥⌘B for Bookmarks) or a bookmarklet in any browser. The shortcut opens a small panel where you choose a folder. Saved pages share your folders with your links but stay out of the launcher grid. To set it up, open Later and click **Save from your browser**.
- **Backups.** Connect any S3-compatible storage (Cloudflare R2, Amazon S3, Backblaze B2, Wasabi, MinIO) from the sidebar. Rush uploads a copy after you change something and keeps a week of copies. Connect the same bucket on a new computer and Rush offers to restore. The secret key stays in the system keychain.
- **Help.** Press ? for an overview of everything above and every keyboard shortcut.

Rush is designed for macOS first. It builds for Windows and Linux too, where it uses a standard window instead of the frosted Mac sidebar. Those builds haven't been tested yet.

## Install

There are no prebuilt downloads yet, so you build Rush from source. Every platform needs [Rust](https://rustup.rs) and the Tauri CLI:

```sh
cargo install tauri-cli --version "^2" --locked
git clone <repo-url> rush
cd rush/src-tauri
```

The first build takes a few minutes; later ones take about two.

### macOS

1. Install Apple's command-line build tools, if you haven't already:
   ```sh
   xcode-select --install
   ```
2. Build the app and copy it into Applications:
   ```sh
   cargo tauri build --bundles app
   cp -R target/release/bundle/macos/Rush.app /Applications/
   ```
3. Open Rush from Spotlight, Launchpad or the Applications folder. To keep it in the Dock, right-click its icon and choose Options → Keep in Dock.

To get a disk image for sharing instead, build with `--bundles dmg`. You'll find it in `target/release/bundle/dmg/`.

### Windows

1. Install the [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) and tick **Desktop development with C++**.
2. Make sure WebView2 is installed. It comes with Windows 10 (version 1803 and later) and Windows 11. On older systems, get it from [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/).
3. Build the installer:
   ```powershell
   cargo tauri build --bundles nsis
   ```
4. Run the installer it creates in `target\release\bundle\nsis\`. It ends in `-setup.exe`.

### Linux

1. Install the system libraries Rush builds against.

   Debian and Ubuntu:
   ```sh
   sudo apt update
   sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
   ```
   Fedora:
   ```sh
   sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file libappindicator-gtk3-devel librsvg2-devel libxdo-devel
   sudo dnf group install "c-development"
   ```
   Arch:
   ```sh
   sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg xdotool
   ```
2. Build the package for your system, then install it:

   | System | Build | Install |
   | --- | --- | --- |
   | Debian, Ubuntu | `cargo tauri build --bundles deb` | `sudo apt install ./target/release/bundle/deb/*.deb` |
   | Fedora | `cargo tauri build --bundles rpm` | `sudo dnf install ./target/release/bundle/rpm/*.rpm` |
   | Any distribution | `cargo tauri build --bundles appimage` | `chmod +x target/release/bundle/appimage/*.AppImage`, then run that file |

### Opening a copy someone else built

Rush isn't signed with a paid Apple or Microsoft certificate. If someone sends you a build, your system asks you to confirm it once. You don't get this prompt for a build you made yourself.

- **macOS:** open Rush, then go to System Settings → Privacy & Security and click **Open Anyway**.
- **Windows:** on the SmartScreen prompt, click **More info**, then **Run anyway**.

## Where your links are kept

Everything Rush knows lives in one file, `library.json`. It never leaves your computer, except that Rush visits each site once to fetch its name and icon.

| System | Location |
| --- | --- |
| macOS | `~/Library/Application Support/com.kaisersakhi.rush/` |
| Windows | `%APPDATA%\com.kaisersakhi.rush\` |
| Linux | `~/.local/share/com.kaisersakhi.rush/` |

## Shortcuts

On Windows and Linux, use Ctrl wherever this table says ⌘, and Shift for ⇧.

| Keys | Action |
| --- | --- |
| ⌘K, ⌘F, or just start typing | Jump to a link or folder |
| ⌘N / ⇧⌘N | Add a link / new folder |
| ⌘V (anywhere) | Add the copied address |
| Arrow keys, ↵ | Move between links, open one |
| ⌘E · ⌘D · ⌘⌫ | Edit · pin · delete the selected link |
| ⌘1–9 | Switch sidebar section |
| ⌘\\ | Switch between grid and list |

To reorganise, drag tiles onto a folder or onto Pinned, or between other tiles. To add a link, drag one in from your browser.

## Development

```sh
cd src-tauri && cargo run
```

The interface in `src/` is plain HTML, CSS and JavaScript, so there's no Node build step.

### Tests

```sh
cd src-tauri && cargo test                 # Rust, offline
npm test                                   # interface logic (needs Node, no packages)
cd src-tauri && cargo test -- --ignored    # fetches real sites
```

### App icon

`src-tauri/icons/icon.svg` is the source. After editing it, run `scripts/icons.sh` to regenerate every PNG, `icon.icns` and `icon.ico`.
