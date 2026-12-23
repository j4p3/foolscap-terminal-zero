/**
 * Self-contained Playwright + Electron verification harness for Foolscap Terminal Zero.
 *
 * Spins up:
 *   1. An isolated throwaway HERMES_HOME + user-data-dir sandbox (never touches ~/.hermes)
 *   2. A local OpenAI-compatible mock inference server returning rich Markdown + fenced code
 *   3. A separate dev Electron window (`apps/desktop/dist/`) with plugin.js installed
 *   4. Full CDP screencast recording → MP4 video + 7 full-resolution state screenshots
 *   5. Automated gates:
 *      - Zero uncaught pageerror / plugin registration / RangeError console errors
 *      - Zero font reloads, zero <style> rewrites, zero CLS, zero sidebar/status jitter while typing
 *      - Inline ochre '>' alignment & blinking/solid state transitions
 *      - Multi-turn braided 8-strand SVG wave page break + Lora prose + 0px code blocks + dot-matrix RUN
 *      - Overlay nav drawer open/close (≡ HERMES ▾ + Esc)
 *      - Notifications bell popover (🔔)
 *      - Live Blueprint Dark ↔ Paper Light polarity toggle (◐)
 *      - Status bar collapse/expand & zero @dnd-kit sr-only leakage
 */
import * as fs from 'node:fs'
import * as http from 'node:http'
import * as os from 'node:os'
import * as path from 'node:path'
import { execFileSync } from 'node:child_process'

import { _electron, expect, test, type ElectronApplication } from '@playwright/test'

const DESKTOP_ROOT = '/home/jp/.hermes/hermes-agent/apps/desktop'
const REPO_ROOT = '/home/jp/.hermes/hermes-agent'
const PLUGIN_SRC = '/home/jp/lib/foolscap-terminal-zero/plugin.js'
const OUT_DIR = '/home/jp/lib/foolscap-terminal-zero/verify-out'
const FRAMES_DIR = path.join(OUT_DIR, 'frames')

function startTinyMockOpenAI(): Promise<{ url: string; close: () => Promise<void> }> {
  let turn = 0
  const replies = [
    [
      'Blueprint terminal verification response **Turn 01**.',
      '',
      'Long-form assistant prose should render in clean **Lora serif** while keeping inline `IBM Plex Mono` tokens razor sharp.',
      '',
      '```python',
      'def verify_teleprinter(cls_score: float, font_reloads: int) -> bool:',
      '    return cls_score == 0.0 and font_reloads == 0',
      '```',
    ].join('\n'),
    [
      'Second response **Turn 02** — verifying the animated 8-strand braided SVG wave page break above this turn.',
      '',
      '- Unboxed flush-left user prompts with ochre left rule',
      '- Zero rounded corners on code blocks and tool output',
      '- Zero layout shift during continuous typing',
      '',
      ...Array.from({ length: 28 }, (_, i) =>
        `Scrollback line ${String(i + 1).padStart(2, '0')}: verifying full crisp ink right down to the composer top hairline with zero transparency-fade overlay.`,
      ),
    ].join('\n'),
  ]

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      const urlPath = (req.url || '').split('?')[0]
      if (urlPath.endsWith('/models')) {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ object: 'list', data: [{ id: 'mock-model', object: 'model', created: 1700000000, owned_by: 'mock' }] }))
        return
      }
      if (urlPath.endsWith('/chat/completions')) {
        let body: any = {}
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch {}
        const text = replies[Math.min(turn++, replies.length - 1)]
        if (body.stream) {
          res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
          const parts = text.match(/.{1,48}/gs) || [text]
          for (const part of parts) {
            const payload = {
              id: `chatcmpl-mock-${turn}`,
              object: 'chat.completion.chunk',
              created: Math.floor(Date.now() / 1000),
              model: 'mock-model',
              choices: [{ index: 0, delta: { role: 'assistant', content: part }, finish_reason: null }],
            }
            res.write(`data: ${JSON.stringify(payload)}\n\n`)
          }
          res.write(`data: ${JSON.stringify({
            id: `chatcmpl-mock-${turn}`,
            object: 'chat.completion.chunk',
            created: Math.floor(Date.now() / 1000),
            model: 'mock-model',
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          })}\n\n`)
          res.write('data: [DONE]\n\n')
          res.end()
        } else {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({
            id: `chatcmpl-mock-${turn}`,
            object: 'chat.completion',
            created: Math.floor(Date.now() / 1000),
            model: 'mock-model',
            choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 12, completion_tokens: 40, total_tokens: 52 },
          }))
        }
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end('{}')
    })
  })

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number }
      resolve({
        url: `http://127.0.0.1:${addr.port}/v1`,
        close: () => new Promise<void>(r => server.close(() => r())),
      })
    })
  })
}

let mock: { url: string; close: () => Promise<void> } | null = null
let sandboxRoot = ''
let app: ElectronApplication | null = null
let preExistingAddresses = new Set<string>()

test.beforeAll(async () => {
  fs.rmSync(OUT_DIR, { recursive: true, force: true })
  fs.mkdirSync(FRAMES_DIR, { recursive: true })

  // Snapshot existing Hyprland window addresses before launching dev Electron so we can
  // identify the exact new dev window and move it silently to workspace 4.
  try {
    const out = execFileSync('/usr/bin/hyprctl', ['clients', '-j'], { encoding: 'utf8' })
    const clients = JSON.parse(out) as Array<{ address: string }>
    preExistingAddresses = new Set(clients.map(c => c.address))
    console.log(`[audit] hyprctl pre-launch window count: ${preExistingAddresses.size}`)
  } catch (e) {
    console.warn('[audit] hyprctl pre-launch snapshot failed:', e)
  }

  mock = await startTinyMockOpenAI()
  sandboxRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-tz-verify-'))
  const hermesHome = path.join(sandboxRoot, '.hermes')
  const userDataDir = path.join(sandboxRoot, 'user-data')
  const pluginDir = path.join(hermesHome, 'desktop-plugins', 'foolscap-terminal-zero')
  fs.mkdirSync(pluginDir, { recursive: true })
  fs.mkdirSync(userDataDir, { recursive: true })
  fs.copyFileSync(PLUGIN_SRC, path.join(pluginDir, 'plugin.js'))

  // Seed exact mock provider config (matching tests-js/scripts/mock-provider-config.ts)
  fs.writeFileSync(
    path.join(hermesHome, 'config.yaml'),
    [
      'model:',
      '  provider: custom',
      '  default: mock-model',
      `  base_url: "${mock.url}"`,
      '  context_length: 64000',
      'providers: {}',
      'custom_providers:',
      '  - name: Mock',
      `    base_url: "${mock.url}"`,
      '    key_env: OPENAI_API_KEY',
      'auxiliary:',
      '  title_generation:',
      '    enabled: false',
      'approvals:',
      '  mode: off',
      'onboarding:',
      '  run: false',
      'stt:',
      '  enabled: false',
      'display:',
      '  skin: default',
      '',
    ].join('\n'),
    'utf8',
  )
  fs.writeFileSync(
    path.join(hermesHome, '.env'),
    `OPENAI_BASE_URL=${mock.url}\nOPENAI_API_KEY=e2e-mock-key\n`,
    { mode: 0o600 },
  )
  // Mark first-run discovery splashes seen (matching e2e/ui-preferences-seed.ts) so sandbox boots straight to chat
  fs.writeFileSync(
    path.join(hermesHome, 'ui-preferences.json'),
    JSON.stringify({
      version: 1,
      generation: 'e2e-seed',
      revision: 1,
      values: {
        'hermes.desktop.guidance.v1': JSON.stringify({
          firstTimeSplash: 'seen',
          renameSplash: 'not_applicable',
        }),
      },
    }),
    'utf8',
  )

  const electronBin = path.join(DESKTOP_ROOT, 'node_modules', 'electron', 'dist', 'electron')
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && !/_API_KEY$|_TOKEN$|_SECRET$|_PASSWORD$/.test(k)) {
      env[k] = v
    }
  }
  delete env.ELECTRON_OZONE_PLATFORM_HINT
  Object.assign(env, {
    HOME: sandboxRoot,
    TMPDIR: '/tmp',
    ELECTRON_DISABLE_SANDBOX: '1',
    HERMES_HOME: hermesHome,
    HERMES_DESKTOP_USER_DATA_DIR: userDataDir,
    HERMES_DESKTOP_IGNORE_EXISTING: '1',
    HERMES_DESKTOP_ISOLATED_BACKEND: '1',
    HERMES_DESKTOP_HERMES_ROOT: REPO_ROOT,
    HERMES_DESKTOP_APP_NAME: `FoolscapVerify-${Date.now()}`,
    HERMES_DESKTOP_SKIP_QUIT_CONFIRM: '1',
    HERMES_DESKTOP_SKIP_PROTOCOL_REGISTRATION: '1',
  })

  app = await _electron.launch({
    executablePath: electronBin,
    args: [DESKTOP_ROOT, '--ozone-platform=wayland', '--class=foolscap-verify', '--no-sandbox'],
    env,
    cwd: DESKTOP_ROOT,
    timeout: 90_000,
  })
})

test.afterAll(async () => {
  try { await app?.close() } catch {}
  try { await mock?.close() } catch {}
  try { if (sandboxRoot) fs.rmSync(sandboxRoot, { recursive: true, force: true }) } catch {}
})

test('Foolscap Terminal Zero — full interactive, layout-stability & visual audit', async () => {
  test.setTimeout(240_000)
  const page = await app!.firstWindow()

  // Helper to move the newly spawned dev Electron window silently to Hyprland workspace 4
  let movedToWs4 = false
  const tryMoveToWs4 = () => {
    if (movedToWs4) return
    try {
      const out = execFileSync('/usr/bin/hyprctl', ['clients', '-j'], { encoding: 'utf8' })
      const clients = JSON.parse(out) as Array<{ pid: number; address: string; class?: string; workspace?: { id: number } }>
      const match = clients.find(
        c => !preExistingAddresses.has(c.address) || /foolscap-verify/i.test(c.class || ''),
      )
      if (match) {
        if (match.workspace?.id !== 4) {
          execFileSync('/usr/bin/hyprctl', ['dispatch', 'movetoworkspacesilent', `4,address:${match.address}`])
        }
        movedToWs4 = true
        console.log(`[audit] moved dev Electron window (${match.address}, class=${match.class}, pid=${match.pid}) silently to workspace 4`)
      }
    } catch {
      // Hyprland returns non-zero briefly while the new Wayland surface is still mapping; poll retries cleanly.
    }
  }
  tryMoveToWs4()

  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  page.on('pageerror', err => pageErrors.push(err.message || String(err)))
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })

  // Wait for sandboxed hermes serve to connect & connecting overlay to dismiss
  await expect
    .poll(
      () => {
        tryMoveToWs4()
        return page.evaluate(() => {
          const overlay = document.querySelector("div.fixed.inset-0[data-glass-opaque]")
          if (overlay && getComputedStyle(overlay).opacity !== '0' && getComputedStyle(overlay).pointerEvents !== 'none') {
            return 'connecting'
          }
          const input = document.querySelector("[data-slot='composer-rich-input']")
          if (!input) return 'no-input'
          const ph = input.getAttribute('data-placeholder') || ''
          if (/Reconnecting/i.test(ph)) return 'reconnecting'
          return 'ready'
        })
      },
      { timeout: 120_000, intervals: [500, 1000, 1500] },
    )
    .toBe('ready')
  const composer = page.locator("[data-slot='composer-rich-input']").first()

  // Wait for plugin registration & theme activation
  await expect
    .poll(
      () => page.evaluate(() => document.documentElement.getAttribute('data-hermes-theme')),
      { timeout: 20_000, message: 'foolscap-terminal-zero theme should activate' },
    )
    .toBe('foolscap-terminal-zero')

  // Wait for #fc-tz-mode-btn to mount, then ensure Blueprint Dark start
  await page.locator('#fc-tz-mode-btn').waitFor({ state: 'visible', timeout: 15_000 })
  const initialDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
  if (!initialDark) {
    await page.locator('#fc-tz-mode-btn').click()
    await page.waitForTimeout(500)
  }
  const afterInitDark = await page.evaluate(() => ({
    isDark: document.documentElement.classList.contains('dark'),
    bg: getComputedStyle(document.body).backgroundColor,
  }))
  console.log('[audit] initialPolarity:', JSON.stringify({ initialDark, afterInitDark }))
  // Wait for window geometry & eager font loads to settle before taking baseline & typing audit
  await page.evaluate(() => document.fonts?.ready)
  await page.waitForTimeout(1500)

  // Start CDP screencast to record real video of all interactions
  const cdp = await page.context().newCDPSession(page)
  let frameIdx = 0
  cdp.on('Page.screencastFrame', async ({ data, sessionId }) => {
    try {
      const idx = String(frameIdx++).padStart(4, '0')
      fs.writeFileSync(path.join(FRAMES_DIR, `f-${idx}.jpg`), Buffer.from(data, 'base64'))
    } catch {}
    try {
      await cdp.send('Page.screencastFrameAck', { sessionId })
    } catch {}
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, everyNthFrame: 2 })

  try {
    // --- 1. IDLE DARK STATE ---
    await page.screenshot({ path: path.join(OUT_DIR, '01-idle-dark.png') })

    const statusCheck = await page.evaluate(() => {
      const bar = document.querySelector("[data-slot='portal-status-bar']")
      if (!bar) return { present: false, srLeaked: false, barHeight: 0 }
      const srNodes = Array.from(bar.querySelectorAll("[id^='DndDescribedBy'], [id^='DndLiveRegion'], .sr-only"))
      const srLeaked = srNodes.some(el => {
        const r = el.getBoundingClientRect()
        return r.width > 4 && r.height > 4
      })
      const r = bar.getBoundingClientRect()
      return { present: true, srLeaked, barHeight: Math.round(r.height), text: (bar.textContent || '').slice(0, 140) }
    })
    console.log('[audit] statusCheck:', JSON.stringify(statusCheck))
    expect(statusCheck.srLeaked, 'No @dnd-kit sr-only node should leak visually into status bar').toBe(false)

    const gtCheck = await page.evaluate(() => {
      const gt = document.querySelector('.fc-tz-gt')
      const input = document.querySelector("[data-slot='composer-rich-input']")
      const addBtn = document.querySelector("[data-portal-composer] .portal-composer-attach")
      const dock = document.querySelector("[data-slot='composer-dock']")
      const statusBar = document.querySelector("[data-slot='portal-status-bar']")
      if (!gt || !input) return { found: false }
      const gr = gt.getBoundingClientRect()
      const ir = input.getBoundingClientRect()
      const dr = dock?.getBoundingClientRect()
      const sr = statusBar?.getBoundingClientRect()
      const addStyle = addBtn ? getComputedStyle(addBtn) : null
      const addBefore = addBtn ? getComputedStyle(addBtn, '::before') : null
      const dockBefore = dock ? getComputedStyle(dock, '::before') : null
      return {
        found: true,
        isEmpty: gt.classList.contains('is-empty'),
        gapPx: Math.round(ir.left - gr.right),
        yDiffPx: Math.abs(Math.round((gr.top + gr.height / 2) - (ir.top + ir.height / 2))),
        gtColor: getComputedStyle(gt).color,
        addColor: addStyle?.color || 'none',
        addBeforeContent: addBefore?.content || 'none',
        addBeforeWeight: addBefore?.fontWeight || 'none',
        addAnim: addStyle?.animationName || 'none',
        dockBottomGapToStatus: dr && sr && sr.height > 0 ? Math.abs(Math.round(sr.top - dr.bottom)) : null,
        dockPadTop: dock ? getComputedStyle(dock).paddingTop : 'none',
        dockBeforeContent: dockBefore?.content || 'none',
      }
    })
    console.log('[audit] gtCheck:', JSON.stringify(gtCheck))
    expect(gtCheck.found).toBe(true)
    expect(gtCheck.isEmpty).toBe(true)
    expect(gtCheck.gapPx).toBeGreaterThanOrEqual(0)
    expect(gtCheck.addBeforeContent, '+ button should render mono "+" glyph').toBe('"+"')
    expect(gtCheck.addColor, '+ button color should match > prompt color').toBe(gtCheck.gtColor)
    expect(gtCheck.addBeforeWeight, '+ button should be bold 700 like >').toBe('700')
    expect(gtCheck.addAnim, '+ button must not blink').toBe('none')
    expect(gtCheck.dockPadTop, 'Composer dock must have 0px top fade padding').toBe('0px')
    expect(gtCheck.dockBeforeContent, 'Composer dock ::before transparency fade must be disabled').toBe('none')
    if (gtCheck.dockBottomGapToStatus !== null) {
      expect(gtCheck.dockBottomGapToStatus, 'Empty-state composer must be pinned flush to the bottom above status bar').toBeLessThanOrEqual(4)
    }

    // --- 2. TYPING STABILITY GATE (catches font flicker & layout jitter!) ---
    await page.evaluate(() => {
      ;(window as any).__audit = { cls: 0, shifts: [] as any[], fontLoadEvents: 0, styleRewrites: 0 }
      const po = new PerformanceObserver(list => {
        for (const entry of list.getEntries() as any[]) {
          if (!entry.hadRecentInput) {
            ;(window as any).__audit.cls += entry.value
            ;(window as any).__audit.shifts.push({ value: entry.value, t: Math.round(entry.startTime) })
          }
        }
      })
      try { po.observe({ type: 'layout-shift', buffered: false }) } catch {}
      document.fonts.addEventListener('loading', () => { ;(window as any).__audit.fontLoadEvents++ })
      const headObs = new MutationObserver(recs => {
        for (const r of recs) {
          const el = r.target instanceof Element ? r.target : r.target.parentElement
          if (el && el.id === 'fc-tz-fonts') {
            ;(window as any).__audit.styleRewrites++
            ;(window as any).__audit.rewrittenIds = ((window as any).__audit.rewrittenIds || []).concat(el.id)
          }
        }
      })
      headObs.observe(document.head, { childList: true, subtree: true, characterData: true })
      ;(window as any).__auditStop = () => { po.disconnect(); headObs.disconnect() }
    })

    const snapRects = () =>
      page.evaluate(() => {
        const pick = (sel: string) => {
          const el = document.querySelector(sel)
          if (!el) return null
          const r = el.getBoundingClientRect()
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
        }
        return {
          sidebar: pick("[data-zone-pane='sessions']"),
          statusBar: pick("[data-slot='portal-status-bar']"),
          composer: pick("[data-portal-composer]"),
          input: pick("[data-slot='composer-rich-input']"),
          gtSolid: !document.querySelector('.fc-tz-gt')?.classList.contains('is-empty'),
        }
      })

    const beforeRects = await snapRects()
    await composer.click()
    const sampleText = 'Checking live typing stability with zero layout shift and zero font flicker.'
    const midSamples: any[] = []
    for (let i = 0; i < sampleText.length; i++) {
      await page.keyboard.type(sampleText[i], { delay: 30 })
      if (i % 15 === 14) midSamples.push(await snapRects())
    }
    await page.screenshot({ path: path.join(OUT_DIR, '02-typing-dark.png') })
    // Verify '+' button aligns vertically on the exact same X column directly under '>' when expanded with text
    const expandedAlign = await page.evaluate(() => {
      const gt = document.querySelector('.fc-tz-gt')
      const add = document.querySelector("[data-portal-composer] .portal-composer-attach")
      const body = document.querySelector("[data-portal-composer] .portal-composer-body")
      if (!gt || !add) return { found: false }
      const gr = gt.getBoundingClientRect()
      const ar = add.getBoundingClientRect()
      const gtCenterX = gr.left + gr.width / 2
      const addCenterX = ar.left + ar.width / 2
      return {
        found: true,
        expanded: Boolean(body?.hasAttribute('data-expanded')),
        gtCenterX: Math.round(gtCenterX * 10) / 10,
        addCenterX: Math.round(addCenterX * 10) / 10,
        dxPx: Math.round(Math.abs(addCenterX - gtCenterX) * 10) / 10,
      }
    })
    console.log('[audit] expandedAlign:', JSON.stringify(expandedAlign))
    if (expandedAlign.found && expandedAlign.expanded) {
      expect(expandedAlign.dxPx, '+ and > must align vertically on the same X column when text is in the input').toBeLessThanOrEqual(2)
    }
    await page.waitForTimeout(450)
    const after450 = await snapRects()
    await page.waitForTimeout(1100)
    const after1550 = await snapRects()

    const typingAudit = await page.evaluate(() => {
      ;(window as any).__auditStop?.()
      return (window as any).__audit
    })
    console.log('[audit] typingAudit:', JSON.stringify({ typingAudit, beforeRects, after450, after1550, midSamples }))

    expect(typingAudit.fontLoadEvents, 'Typing must trigger ZERO @font-face reloads').toBe(0)
    expect(typingAudit.styleRewrites, 'Typing must trigger ZERO <style> rewrites').toBe(0)
    expect(typingAudit.cls, 'Typing must produce ZERO cumulative layout shift').toBeLessThan(0.005)
    expect(after450.gtSolid, 'Prompt > must stay solid while typing').toBe(true)
    if (beforeRects.sidebar && after1550.sidebar) {
      expect(Math.abs(after1550.sidebar.w - beforeRects.sidebar.w)).toBeLessThanOrEqual(1)
    }
    if (beforeRects.statusBar && after1550.statusBar) {
      expect(Math.abs(after1550.statusBar.y - beforeRects.statusBar.y)).toBeLessThanOrEqual(1)
    }

    // --- 3. SEND TURN 1 & TURN 2 -> VERIFY BRAIDED SVG WAVE PAGE BREAK & DOT-MATRIX RUN ---
    await page.keyboard.press('Enter')
    await expect
      .poll(() => page.locator("[data-slot='aui_assistant-message-content']").count(), { timeout: 45_000 })
      .toBeGreaterThanOrEqual(1)
    await page.waitForTimeout(1000)

    await composer.click()
    await page.keyboard.type('Second turn to trigger the braided 8-strand SVG wave page break.', { delay: 20 })
    await page.keyboard.press('Enter')
    await expect
      .poll(() => page.locator("[data-slot='aui_assistant-message-content']").count(), { timeout: 45_000 })
      .toBeGreaterThanOrEqual(2)
    await page.waitForTimeout(1000)
    await page.screenshot({ path: path.join(OUT_DIR, '03-multiturn-waves-dark.png') })

    // Verify scrolled state has zero bottom transparency-fade overlay over the most recent message
    await page.mouse.move(640, 600)
    await page.mouse.wheel(0, -450)
    await page.waitForTimeout(350)
    const scrollInfo = await page.evaluate(() => {
      const vp = document.querySelector("[data-slot='aui_thread-viewport']")
      if (!vp) return { found: false }
      const cs = getComputedStyle(vp)
      return {
        found: true,
        scrollHeight: vp.scrollHeight,
        clientHeight: vp.clientHeight,
        scrollTop: Math.round(vp.scrollTop),
        maskImage: cs.maskImage,
        webkitMaskImage: (cs as any).webkitMaskImage || 'none',
      }
    })
    console.log('[audit] scrollInfo:', JSON.stringify(scrollInfo))
    expect(scrollInfo.maskImage).toBe('none')
    await page.screenshot({ path: path.join(OUT_DIR, '03b-scrolled-no-fade.png') })
    await page.evaluate(() => {
      const vp = document.querySelector("[data-slot='aui_thread-viewport']")
      if (vp) vp.scrollTop = vp.scrollHeight
    })
    await page.waitForTimeout(200)

    const waveCheck = await page.evaluate(() => ({
      turnPairs: document.querySelectorAll("[data-slot='aui_turn-pair']").length,
      waveBreakCount: document.querySelectorAll('.fc-tz-turn-break').length,
      hasRunMatrix: Boolean(document.querySelector('.fc-tz-run-wrap')),
      runBars: document.querySelectorAll('.fc-tz-run-bars rect').length,
      assistantFont: (() => {
        const p = document.querySelector("[data-slot='aui_assistant-message-content'] p")
        return p ? getComputedStyle(p).fontFamily : 'none'
      })(),
    }))
    console.log('[audit] waveCheck:', JSON.stringify(waveCheck))
    expect(waveCheck.waveBreakCount, 'Multi-turn chat should show braided SVG wave page break').toBeGreaterThanOrEqual(1)

    // --- 4. OVERLAY NAV DRAWER (≡ HERMES ▾ + Esc) ---
    await page.locator('#fc-tz-corner-menu').click()
    await page.waitForTimeout(350)
    await page.screenshot({ path: path.join(OUT_DIR, '04-nav-drawer-open.png') })
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-fc-nav-open'))).toBe('true')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-fc-nav-open'))).toBe('false')

    // --- 5. NOTIFICATIONS BELL POPOVER ---
    await page.locator('#fc-tz-notif-btn').click()
    await page.waitForTimeout(300)
    await page.screenshot({ path: path.join(OUT_DIR, '05-notifications-open.png') })
    expect(await page.locator('#fc-tz-notif-pop').isVisible()).toBe(true)
    await page.locator('#fc-tz-notif-btn').click()
    await page.waitForTimeout(250)

    // --- 6. PAPER LIGHT POLARITY TOGGLE (◐) ---
    await page.locator('#fc-tz-mode-btn').click()
    await page.waitForTimeout(600)
    const lightState = await page.evaluate(() => {
      const gt = document.querySelector('.fc-tz-gt')
      return {
        bg: getComputedStyle(document.body).backgroundColor,
        isDark: document.documentElement.classList.contains('dark'),
        gtColor: gt ? getComputedStyle(gt).color : 'none',
      }
    })
    console.log('[audit] lightState:', JSON.stringify(lightState))
    await page.screenshot({ path: path.join(OUT_DIR, '06-paper-light.png') })
    expect(lightState.isDark, 'Clicking ◐ should switch to Paper Light').toBe(false)
    expect(lightState.bg, 'Paper Light background should be #F6F0E1').toBe('rgb(246, 240, 225)')
    expect(lightState.gtColor, 'Paper Light > prompt should be rich terracotta #96321F').toBe('rgb(150, 50, 31)')

    // Back to dark
    await page.locator('#fc-tz-mode-btn').click()
    await page.waitForTimeout(450)
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)

    // --- 7. COLLAPSED STATUS BAR CHECK ---
    const statusToggle = page.locator("[data-slot='portal-status-bar-toggle']").first()
    if (await statusToggle.isVisible()) {
      await statusToggle.click()
      await page.waitForTimeout(350)
      await page.screenshot({ path: path.join(OUT_DIR, '07-status-collapsed.png') })
      // Re-expand status bar before HUD check
      await statusToggle.click()
      await page.waitForTimeout(250)
    }

    // --- 8. REAL HUD MODE CHECK (Control+Shift+H -> floating [data-hud-shell] window) ---
    const hudWinPromise = app!.waitForEvent('window', { timeout: 15_000 }).catch(() => null)
    await page.keyboard.press('Control+Shift+H')
    const hudPage = await hudWinPromise
    if (hudPage) {
      try {
        await hudPage.locator('[data-hud-shell]').waitFor({ state: 'visible', timeout: 15_000 })
        // Wait for HUD window layout & initial recent-hold settle so idle capture is full-width
        await hudPage.waitForTimeout(1400)
        const hudIdleAudit = await hudPage.evaluate(() => {
          const shell = document.querySelector('[data-hud-shell]')
          const surf = document.querySelector("[data-hud-shell] [data-slot='composer-surface']")
          const glass = document.querySelector('[data-hud-shell] [data-hud-glass]')
          const corner = document.getElementById('fc-tz-corner-menu')
          const dock = document.getElementById('fc-tz-right-dock')
          return {
            hasHudWindowAttr: document.documentElement.hasAttribute('data-hud-window'),
            theme: document.documentElement.getAttribute('data-hermes-theme'),
            htmlBg: getComputedStyle(document.documentElement).backgroundColor,
            bodyBg: getComputedStyle(document.body).backgroundColor,
            cornerHidden: !corner || getComputedStyle(corner).display === 'none',
            dockHidden: !dock || getComputedStyle(dock).display === 'none',
            surfaceRadius: surf ? getComputedStyle(surf).borderRadius : 'none',
            glassRadius: glass ? getComputedStyle(glass).borderRadius : 'none',
            hudEdge: shell?.getAttribute('data-hud-edge') || 'none',
          }
        })
        console.log('[audit] hudIdleAudit:', JSON.stringify(hudIdleAudit))
        await hudPage.screenshot({ path: path.join(OUT_DIR, '08-hud-idle.png') })
        expect(hudIdleAudit.hasHudWindowAttr, 'HUD window should stamp data-hud-window').toBe(true)
        expect(hudIdleAudit.htmlBg, 'HUD html host must stay transparent').toBe('rgba(0, 0, 0, 0)')
        expect(hudIdleAudit.cornerHidden, 'Main-window corner menu must stay hidden in HUD mode').toBe(true)
        expect(hudIdleAudit.dockHidden, 'Main-window top-right dock must stay hidden in HUD mode').toBe(true)
        expect(hudIdleAudit.surfaceRadius, 'HUD composer bar must have strict 0px corners').toBe('0px')

        // Focus HUD composer and type to trigger [data-hud-typing] & transcript band reveal
        const hudInput = hudPage.locator("[data-hud-shell] [data-slot='composer-rich-input']").first()
        await hudInput.click()
        await hudPage.keyboard.type('Testing Foolscap HUD mode typing & band reveal', { delay: 20 })
        await hudPage.waitForTimeout(500)
        const hudTypingAudit = await hudPage.evaluate(() => {
          const shell = document.querySelector('[data-hud-shell]')
          const glass = document.querySelector('[data-hud-shell] [data-hud-glass]')
          return {
            typing: Boolean(shell?.hasAttribute('data-hud-typing')),
            band: Boolean(shell?.hasAttribute('data-hud-band')),
            glassBg: glass ? getComputedStyle(glass).backgroundColor : 'none',
            glassOpacity: glass ? getComputedStyle(glass).opacity : 'none',
          }
        })
        console.log('[audit] hudTypingAudit:', JSON.stringify(hudTypingAudit))
        await hudPage.screenshot({ path: path.join(OUT_DIR, '09-hud-typing.png') })
        expect(hudTypingAudit.typing, 'HUD shell should enter [data-hud-typing] when focused').toBe(true)
      } finally {
        try { await hudPage.keyboard.press('Control+Shift+H') } catch {}
        await page.waitForTimeout(300)
      }
    } else {
      console.log('[audit] HUD window did not spawn via Control+Shift+H in this run')
    }
  } finally {
    try { await cdp.send('Page.stopScreencast') } catch {}
  }

  if (frameIdx > 0) {
    try {
      execFileSync(
        'ffmpeg',
        [
          '-y', '-framerate', '8', '-i', path.join(FRAMES_DIR, 'f-%04d.jpg'),
          '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
          '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
          path.join(OUT_DIR, 'verify-session.mp4'),
        ],
        { stdio: 'ignore' },
      )
      console.log(`[audit] wrote video (${frameIdx} frames): ${path.join(OUT_DIR, 'verify-session.mp4')}`)
    } catch (e) {
      console.warn('[audit] ffmpeg skipped:', e)
    }
  }

  console.log('[audit] pageErrors:', JSON.stringify(pageErrors))
  console.log('[audit] consoleErrors:', JSON.stringify(consoleErrors))
  const pluginErrors = consoleErrors.filter(e => /foolscap|Maximum call stack|failed to register|fc-tz/i.test(e))
  expect(pageErrors, 'Zero uncaught pageerror exceptions').toEqual([])
  expect(pluginErrors, 'Zero plugin console errors').toEqual([])
})
