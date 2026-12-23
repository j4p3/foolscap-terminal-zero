# Foolscap Terminal Zero — Reference & Implementation Notes

Working workspace for the Hermes Desktop `foolscap-terminal-zero` theme.

## Local Reference Repos (`~/lib/`)
- `~/lib/hermes-desktop-theme-pack` — CliffWade's 50+ YAML skin pack (`colors:` + `light_colors:` dual-polarity CLI/TUI skins + `theme-switcher` desktop plugin).
- `~/lib/hermes-chatgpt-style` — Pure `THEMES_AREA` + `customCSS` (zero JS DOM mutation). Cleanest complete map of real Hermes Desktop `data-slot` / `data-sidebar` / `data-tree-group` hooks.
- `~/lib/hermes-codex-theme` — Dual light/dark `THEMES_AREA` + `customCSS` + Settings page (`ctx.registerSettingsPage`). Documents key specificity traps (`html [data-slot="composer-surface"]`, `--dt-user-bubble` scoping on `[data-slot="aui_user-bubble-actions"]`, `[data-streamdown="code-block"]`, `[data-conversation-scaffold]`).
- `~/lib/minimalist-themes-for-hermes` — 18 palettes + embedded fonts + terminal ANSI palettes + secondary-surface compatibility CSS (CodeMirror MCP editor, Capabilities, Manage Profiles) + `followCliSkins()` bridge.

## Key Lessons Learned (Why v1 Broke)
1. Must set BOTH `--ui-bg-*` (`--ui-bg-chrome`, `--ui-bg-sidebar`, `--ui-bg-editor`, `--ui-bg-elevated`, `--ui-bg-input`) AND `--portal-*` tokens — Portal & shared/classic surfaces consume both.
2. Exact DOM hooks:
   - User messages: `[data-slot="aui_user-message-root"] [data-slot="aui_user-bubble-actions"] .composer-human-message`
   - Assistant prose: `[data-slot="aui_assistant-message-content"] .aui-md`
   - Turn separator: `[data-slot="aui_turn-pair"]`
   - Code blocks: `[data-slot="code-card"]`, `[data-slot="aui_user-fence"]`, `[data-streamdown="code-block"]`
   - Tools & thinking: `[data-conversation-scaffold]`, `[data-slot="tool-block"]`, `[data-slot="aui_turn-activity"]`, `[data-slot="aui_thinking-disclosure"]`, `[data-slot="aui_thinking-body"]`
   - Sidebar: `[data-slot="sidebar"]`, `[data-sidebar="menu-button"]`, `[data-sidebar="menu-item"]`, `[data-slot="profile-rail"]`
   - Composer: `[data-slot="composer-dock"]`, `[data-slot="composer-root"]`, `[data-slot="composer-surface"]`, `[data-slot="composer-attachments"]`, `[data-slot="composer-status-stack"]`, `[data-slot="composer-rich-input"]`, `[data-tour="model-pill"]`, `[data-testid="reasoning-pill"]`
   - Menus & popovers: `[data-slot="dropdown-menu-content"]`, `[data-slot="dropdown-menu-item"]`, `[data-slot="dropdown-menu-radio-group"]`, `[data-slot="dropdown-menu-radio-item"]`, `[data-slot="dropdown-menu-search"]`, `[data-slot="popover-content"]`, `[data-slot="dialog-content"]`
   - Status bar: `[data-slot="statusbar"]` (classic) and `[data-slot="portal-status-bar"]` (portal)
3. Avoid heavy DOM-mutating `MutationObserver` hacks on core shell chrome (especially forcing `[data-slot="global-nav"]` to `position: fixed` outside Hermes's layout geometry); prefer clean CSS overrides verified surface-by-surface.

## Shipped Implementation (`plugin.js` v1.1.1)
- Symlinked to `~/.hermes/desktop-plugins/foolscap-terminal-zero` (`133 KiB`, ESM verified).
- **Reusable Isolated Verification Harness:** `/home/jp/lib/foolscap-terminal-zero/run-verify.sh` + `verify.spec.ts`
  - Launches an isolated dev Electron window (moved silently to Hyprland workspace `4` at full `1280×772` width) against a local mock OpenAI inference server and throwaway `HERMES_HOME` sandbox.
  - Records a CDP screencast MP4 (`verify-out/verify-session.mp4`) + 7 state screenshots (`01-idle-dark.png` through `07-status-collapsed.png`).
  - Enforces automated gates: `pageErrors = []`, `consoleErrors = []`, `CLS = 0`, `0` `@font-face` reloads, `0` `<style id="fc-tz-fonts">` rewrites, `0px` sidebar/status-bar jitter across 76 typed characters + 1.5s post-typing settle, multi-turn braided SVG wave break, overlay drawer open/Esc close, notifications popover, Paper Light (`#F6F0E1` + `#96321F` terracotta `>`) toggle, and collapsed status bar.
- **Layout & Chrome:** Permanent 80px/200px global rail collapsed to `0px` resting overlay drawer (`≡ HERMES ▾` / `Mod+\``, width matched pixel-for-pixel to `233px` sidebar edge), compact `232px` hairline session index (dissolved agent card boxes, tracked uppercase host headers, flat sidebar promo cards with cosmic lattice art removed), `0px` corners globally (including Tailwind v4 `--radius-*` tokens and arbitrary `rounded-[...]` diff/code cards), zero offset shadows or cosmic artwork, offline `IBM Plex Mono` (`400`/`500`/`600` preloaded once in permanent `<style id="fc-tz-fonts">`) + `Lora` serif assistant prose, matching 16-color Foolscap Blueprint/Paper ANSI terminal palettes.
- **Interactive Teleprinter Zero Elements:**
  - Inline blinking ochre (`#EACF74` dark) / terracotta (`#96321F` light) `>` prompt cursor cleanly offset in `.portal-composer-field`'s left margin (turns solid when typing).
  - Dot-matrix `RUN` + always-on 11-bar individual-line rippling SVG with occasional spot-ink glitch on active `.portal-composer-send` (hidden/cleaned automatically on `.portal-composer-talk`, `.portal-composer-stop`, and disabled states).
  - Clean centered 8-strand braided SVG wave page breaks (`01`, `02`, … + `⌖`, zero dashed borders) between `[data-slot="aui_turn-pair"]` turns (viewport-culled 20fps rAF, pauses at idle).
  - Top-right `| ◐ 🔔 |` dock: half-filled circle Blueprint Dark / Paper Light toggle wired to Hermes's live `useTheme().setMode()` bridge + Notifications bell/badge popover right-anchored directly under the bell and wired to `ctx.onEvent('*')`.
  - Flat edge-to-edge bottom status bar with single 1px vertical hairlines, suppressed empty chips, untouched `@dnd-kit` sr-only nodes, and cleanly framed bottom-left collapsed toggle with sidebar bottom clearance.
- **Important Pitfalls Solved:**
  - Never keep base64 `@font-face` rules inside `<style id="hermes-desktop-custom-css">` or rewrite that `<style>` from a `MutationObserver` — mount fonts once in a dedicated permanent `<style id="fc-tz-fonts">` and ignore composer typing mutations in `bodyObs`.
  - Store `window.__fcTzStop` so reloads always clean up prior observers even if an earlier version threw.
  - Override Tailwind v4 `--radius-xs..3xl` AND `[class*='rounded-[']` to square arbitrary-value diff/code cards (`rounded-[0.3125rem]`).
  - Gate `[data-fc-run-enhanced='1']` strictly with `:not(.portal-composer-talk):not(.portal-composer-stop):not(:disabled)` so hidden/Talk buttons never bleed `RUN`/`↑` glyphs.
  - Never apply `display: inline-flex !important` to `[data-slot="portal-status-bar-items"] > *` (unhides `@dnd-kit`'s hidden `DndDescribedBy` div); target `[data-slot="portal-status-bar-chip"]` only.

## Local Files Here
- `mockup.html` — Approved interactive Teleprinter Zero mockup (Direction 04)
- `assets/` — Local Foolscap fonts (`Cooper BT`, `Lora`, `IBM Plex Mono`) + `woodland-path.png` + shared kit
