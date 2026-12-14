# Rush

A launcher for the web apps and deployments you open every day. Add an address and Rush picks up the site's name and icon. Click a tile to open it in your default browser.

![Rush showing links grouped into folders, each tile tinted with its site's colour and tagged with its environment](docs/screenshot.png)

- **Tiles that look like the site.** Each tile takes its colour from the site's own icon.
- **Environments at a glance.** Tag links as Production, Staging, Preview, Dev, QA or Local. Rush guesses from the address (`app.staging.acme.io` → Staging).
- **Folders.** Group links by project, client or team. Open a whole folder at once from its right-click menu.
- **Keyboard first.** Press ⌘K (Ctrl+K on Windows and Linux), or just start typing, to jump to any link, folder or saved page.
- **Quick to add.** Paste an address anywhere in the window, or drag a link in from your browser.
- **Local dev servers.** A link can start the app you're developing: opening it runs your server's command if it isn't up yet, then opens the page. See [Local dev servers](#local-dev-servers).
- **Later and Bookmarks.** Save pages from your browser without switching to Rush. See [Saving pages for later](#saving-pages-for-later).
- **Backups.** Keep the latest 20 copies of your library in any S3-compatible storage. See [Backups](#backups).
- **Help built in.** Press ? for an overview and every keyboard shortcut.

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
2. Create a code-signing certificate named **Rush Dev**, once. The build signs Rush with it, so macOS still recognises Rush after you rebuild it. Open Keychain Access and choose **Keychain Access → Certificate Assistant → Create a Certificate…**. Enter `Rush Dev` as the name, keep Identity Type as **Self-Signed Root**, set Certificate Type to **Code Signing**, and click **Create**.
3. Build the app and copy it into Applications:
   ```sh
   cargo tauri build --bundles app
   cp -R target/release/bundle/macos/Rush.app /Applications/
   ```
4. Open Rush from Spotlight, Launchpad or the Applications folder. To keep it in the Dock, right-click its icon and choose Options → Keep in Dock.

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

## Local dev servers

A link can start the app you're working on, so opening it works whether or not its server is running.

1. Add a link with the address your server uses, like `http://localhost:3000`.
2. In the link's editor, turn on **Start a local server when I open this**. Choose the project folder and enter the command you'd type in a terminal there: `bin/rails server`, `mix phx.server`, `npm run dev`, and so on.

When you open the link, Rush checks whether anything answers on that address's port. If something does, it opens the page straight away. If not, Rush runs the command in the folder, waits for the port to answer (up to two minutes), then opens the page. If the server stops or never answers, Rush says so, and **Show output** displays what the server printed.

- Commands run through your own shell as a login shell, so version managers like asdf, mise, rbenv and nvm work as they do in a terminal.
- A green dot on the tile means a server Rush started is running; it pulses while starting. Right-click the tile to stop or restart it, or to show its output.
- **Rush stops the servers it started when you quit it**, including anything those servers started. Servers you started yourself, in a terminal for instance, are never touched.
- Output is kept in `server-logs/` in Rush's data folder, one file per link, replaced each time the server starts.

**Commands from elsewhere ask first.** Your library can come from a backup, and a command in it runs programs on your computer. So Rush runs a command without asking only if it was typed on this computer. Rush keeps a fingerprint of each command you type, in `trusted-commands.json`, which is never backed up. Any other command, such as one restored from a backup, shows a **Run this command?** confirmation with the folder and command in full before it first runs.

## Saving pages for later

Next to your launcher links, Rush keeps two lists of saved pages:

- **Later** is a queue for anything you want to come back to: an article to read, a product to try, a tab you'd otherwise leave open and forget. When you're done with something, tick its ✓ and it moves to the **Done** group. To keep it instead, right-click it and choose **Move to Bookmarks**, or **Add to launcher** if you'll open it every day.
- **Bookmarks** are pages worth keeping for reference.

Later and Bookmarks each have their own folders, separate from your link folders and listed under them in the sidebar. To file a page, right-click it or drag it onto one of its list's folders. To add a folder, right-click Later or Bookmarks, or create one as you save (below).

### Saving from your browser

- **Shortcuts (macOS):** in any browser, press ⌃⌥⌘L to save the current tab to Later, or ⌃⌥⌘B to save it to Bookmarks. A small panel opens over the browser. Pick a folder (the one you used last is already selected) and press ↵, or press Esc to cancel. To file it in a new folder, type the folder's name, choose **Create**, press Tab to change its colour, then press ↵. This works in Safari, Chrome, Arc, Brave, Edge, Vivaldi and Opera. The first time, macOS asks whether Rush may control your browser. Firefox can't share its current tab, so there you copy the address first (⌘L, then ⌘C) and then press the shortcut.
- **Bookmarklets (any browser and system):** open Later, click **Save from your browser**, and drag the two bookmarklets to your browser's bookmarks bar. Clicking one saves the page you're on, unfiled. Your browser asks whether to open Rush the first time.

Rush has to be running for these to work. On macOS, closing the window keeps Rush running; click its Dock icon to bring the window back, or press ⌘Q to quit.

### Keeping Later from piling up

- The Dock icon shows how many items are waiting in Later.
- Items waiting more than two weeks say so in amber ("Waiting 3 weeks").
- **Weekly reminder:** in Later, click **Weekly reminder** and pick a day and time. Rush then sends a notification listing what's waiting, but only if something is. If Rush wasn't running at that time, the reminder comes when you next open it.

## Backups

Rush can back up your library to any S3-compatible storage: Cloudflare R2, Amazon S3, Backblaze B2, Wasabi, MinIO and others.

1. Create a bucket, and an access key that can read and write it.
2. In Rush, click **Set up backups** at the bottom of the sidebar (or press ⌘,).
3. Choose your service and fill in the endpoint, bucket, region and keys. **Connect** checks them before saving anything.

From then on:

- About 10 minutes after you change something, and each time Rush starts, it uploads a copy named like `rush/library-2026-12-13T15-31-44.605Z.json`. If nothing changed, it uploads nothing.
- Rush keeps the latest 20 copies and deletes older ones, so storage stays small however often you make changes.
- The bottom of the sidebar shows when the last backup happened, or that it failed.

**Restoring.** Connect the same bucket on a new computer and Rush lists the backups it finds, newest first, and asks which to restore. You can also restore from the Backups sheet at any time. Before replacing a library that has anything in it, Rush backs that library up first, so you can go back.

**Your keys.** The secret key is kept in the system keychain. The other connection details are kept in `backup.json`, next to your library but never inside it, so they aren't uploaded. The first time Rush backs up, macOS asks whether Rush may read its key from the keychain; choose **Always Allow**. Because Rush is signed with your **Rush Dev** certificate, macOS doesn't ask again after you rebuild it.

## Where your links are kept

Your links, folders and saved pages live in one file, `library.json`. Beside it are `backup.json` (backup settings), `trusted-commands.json` (fingerprints of dev-server commands typed on this computer) and `server-logs/` (dev-server output). Your library leaves your computer only if you turn on backups, and then only to your own bucket. Rush also visits each site once to fetch its name and icon.

| System | Location |
| --- | --- |
| macOS | `~/Library/Application Support/com.kaisersakhi.rush/` |
| Windows | `%APPDATA%\com.kaisersakhi.rush\` |
| Linux | `~/.local/share/com.kaisersakhi.rush/` |

## Shortcuts

On Windows and Linux, use Ctrl wherever this table says ⌘, and Shift for ⇧.

| Keys | Action |
| --- | --- |
| ⌘K, ⌘F, or just start typing | Jump to a link, folder or saved page |
| ⌘N / ⇧⌘N | Add a link / new folder |
| ⌘V (anywhere) | Add the copied address |
| Arrow keys, ↵ | Move between links, open one |
| ⌘E · ⌘D · ⌘⌫ | Edit · pin · delete the selected link |
| ⌘1–9 | Switch sidebar section |
| ⌘\\ | Switch between grid, list and lanes (lanes in All links; drag a lane's header to reorder folders) |
| ⌘, | Backups |
| ? | Help |
| ⌃⌥⌘L / ⌃⌥⌘B, in any app (macOS) | Save the current browser tab to Later / Bookmarks |

To reorganise, drag tiles onto a folder or onto Pinned, or between other tiles. To add a link, drag one in from your browser.

## Development

```sh
cd src-tauri && cargo run
```

The interface in `src/` is plain HTML, CSS and JavaScript, so there's no Node build step. `index.html` is the main window and `quick-save.html` is the panel the save shortcuts open.

`rush://` links (the bookmarklets) only reach a built app that macOS has registered, not `cargo run`. To try them, build the app bundle and open it once.

### Tests

```sh
cd src-tauri && cargo test                 # Rust, offline
npm test                                   # interface logic (needs Node, no packages)
cd src-tauri && cargo test -- --ignored finds_icons_for_real_sites   # fetches real sites
cd src-tauri && cargo test -- --ignored starts_and_stops_a_server   # runs python3 through your login shell
```

The backup test talks to a real S3 server. To run it against a throwaway local one, using [rclone](https://rclone.org):

```sh
mkdir -p /tmp/s3/backups
rclone serve s3 --auth-key test,testsecret --addr 127.0.0.1:8333 /tmp/s3 &
cd src-tauri && RUSH_S3_TEST=http://127.0.0.1:8333 cargo test -- --ignored round_trip
```

### App icon

`src-tauri/icons/icon.svg` is the source. After editing it, run `scripts/icons.sh` to regenerate every PNG, `icon.icns` and `icon.ico`.
