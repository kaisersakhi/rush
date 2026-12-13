# Rush

A Mac launcher for the web apps and deployments you open every day. Add an address and Rush fetches the page's name and icon. Click a tile to open it in your default browser.

## Run

```sh
cd src-tauri && cargo run
```

No Node toolchain is needed: the frontend in `src/` is plain HTML, CSS and JS.

Your library is stored in `~/Library/Application Support/com.kaisersakhi.rush/library.json`.

## Shortcuts

| Keys | Action |
| --- | --- |
| ⌘K, ⌘F, or just start typing | Jump to a link or folder |
| ⌘N / ⇧⌘N | Add link / new folder |
| ⌘V (anywhere) | Add the copied address |
| Arrow keys, ↵ | Move between links, open |
| ⌘E · ⌘D · ⌘⌫ | Edit · pin · delete the focused link |
| ⌘1–9 | Switch sidebar section |
| ⌘\\ | Toggle grid / list |

Drag a link from your browser into the window to add it. Drag tiles onto a folder or onto Pinned, or between tiles to reorder them.

## Tests

```sh
cd src-tauri && cargo test                 # Rust, offline
npm test                                   # frontend logic (Node only, no dependencies)
cd src-tauri && cargo test -- --ignored    # fetches real sites
```

## App icon

`src-tauri/icons/icon.svg` is the source. After editing it, run `scripts/icons.sh` to regenerate every PNG, `icon.icns` and `icon.ico`.
