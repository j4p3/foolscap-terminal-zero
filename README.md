# Foolscap Terminal Zero

A minimal, typography-forward **Hermes Desktop** plugin and dual-mode theme (**Blueprint Dark** `#081720` / **Paper Light** `#F6F0E1`) inspired by the [Foolscap](https://github.com/j4p3/foolscap) design system and Omarchy.

## Screenshots

| Blueprint Dark | Paper Light |
| --- | --- |
| ![Blueprint Dark multi-turn transcript with braided SVG wave break](screenshots/blueprint-dark.png) | ![Paper Light mode](screenshots/paper-light.png) |

| Composer Typing & Dot-Matrix `RUN` | Expandable Overlay Nav Drawer |
| --- | --- |
| ![Expanded composer with aligned + / > and 11-bar waveform RUN](screenshots/typing-run.png) | ![Collapsible top-left overlay drawer](screenshots/overlay-nav.png) |

| Native HUD Mode (`Mod+Shift+H`) |
| --- |
| ![Foolscap Teleprinter Zero HUD mode with Blueprint Dark transcript band](screenshots/hud-mode.png) |

## Highlights
- **Zero-inset, `0px`-radius Teleprinter shell:** Permanent left nav rail collapsed to an expandable overlay drawer (`≡ HERMES ▾` or `Mod+\``), compact `232px` hairline session index, unboxed flush-left ochre-ruled user prompts, `Lora` serif assistant prose, offline embedded `IBM Plex Mono` UI chrome, borderless inline code chips, and `0px` syntax-highlighted code/diff blocks.
- **Full-bleed bottom-pinned composer:** Pinned flush above the bottom status bar regardless of scrollback state, matched bold monospace `+` & blinking `>` prompt (`#EACF74` dark / `#96321F` light, dead-on vertical alignment when expanded), and dot-matrix `RUN` with an 11-bar rippling SVG waveform.
- **Braided 8-strand SVG wave page breaks:** Animated hairline turn separators (`01`, `02`, … + `⌖`) between multi-turn exchanges.
- **Top-right utility dock (`| ◐ 🔔 |`):** Half-circle Blueprint Dark ↔ Paper Light toggle wired to Hermes's live theme mode bridge + Notifications popover wired to gateway events.
- **Native HUD mode (`Mod+Shift+H`):** Transparent host window, crisp `0px` floating Teleprinter bar with ochre/terracotta focus border, squared Wayland drag grip, Blueprint Dark translucent transcript band, and gentle top scroll fade.

## Install (Hermes Desktop)
Symlink or copy this directory into `~/.hermes/desktop-plugins/foolscap-terminal-zero`:

```bash
ln -s /path/to/foolscap-terminal-zero ~/.hermes/desktop-plugins/foolscap-terminal-zero
```

Then pick **Foolscap Terminal Zero** in **Settings → Appearance** (or run `Theme: switch to Foolscap Terminal Zero` from `⌘K`/`Ctrl+K`).

## Verification Harness
Run the isolated Playwright + Electron + mock LLM verification suite (tests typing layout stability, `CLS = 0`, zero font reloads, multi-turn waves, overlay drawer, notifications, Paper Light toggle, collapsed status bar, and HUD mode):

```bash
./run-verify.sh
```
