// Shared Foolscap Press primitives for Hermes reskin mockups:
// - 5x7 dot-matrix SVG glyph renderer (.fc-matrix)
// - 8-strand braided helical wave section divider (.fc-wave)
// - Glitch image canvas split-ink effect (.fc-glitch-img)
// - Theme / glitch / still synchronization with parent gallery harness

(function () {
  const glyphs = {
    A:'0e11111f111111', B:'1e11111e11111e', C:'0f10101010100f',
    D:'1e11111111111e', E:'1f10101e10101f', F:'1f10101e101010',
    G:'0f10101711110f', H:'1111111f111111', I:'1f04040404041f',
    J:'0702020212120c', K:'11121418141211', L:'1010101010101f',
    M:'111b1515111111', N:'11191915131311', O:'0e11111111110e',
    P:'1e11111e101010', Q:'0e11111115120d', R:'1e11111e141211',
    S:'0f10100e01011e', T:'1f040404040404', U:'1111111111110e',
    V:'11111111110a04', W:'1111111515150a', X:'11110a040a1111',
    Y:'11110a04040404', Z:'1f01020408101f',
    0:'0e11131519110e', 1:'040c040404040e', 2:'0e11010204081f',
    3:'1e01010e01011e', 4:'02060a121f0202', 5:'1f10101e01011e',
    6:'0708101e11110e', 7:'1f010204080808', 8:'0e11110e11110e',
    9:'0e11110f01021c', '.':'00000000000c0c', ' ':'00000000000000',
    '-':'0000001f000000', '/':'01020204080810', ':':'000c0c000c0c00',
    '#':'0a0a1f0a1f0a0a', '+':'0004041f040400', '%':'191a04040b1300',
    '_':'0000000000001f'
  };
  const svgNS = 'http://www.w3.org/2000/svg';

  function renderMatrix(label) {
    if (label.dataset.fcMatrixDone) return;
    const raw = label.textContent.trim();
    let dots = '', x = 0;
    for (const ch of raw.toUpperCase()) {
      const rows = glyphs[ch]?.match(/../g);
      if (!rows) return;
      rows.forEach((bits, y) => {
        for (let k = 0; k < 5; k++) {
          if (parseInt(bits, 16) & (16 >> k)) dots += 'M' + (x + k * 10) + ' ' + (y * 10) + 'h8v8h-8Z';
        }
      });
      x += ch === ' ' ? 36 : ch === '.' ? 32 : 64;
    }
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + Math.max(10, x - 14) + ' 68');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', dots);
    svg.append(path);
    const text = document.createElement('span');
    text.textContent = raw;
    label.replaceChildren(text, svg);
    label.dataset.fcMatrixDone = '1';
  }

  // Authentic 8-strand braided wave divider from Foolscap Press
  const turn = 2 * Math.PI;
  const threadCount = 8;
  const samples = Array.from({ length: 65 }, (_, i) => {
    const u = i / 32 - 1;
    return { u, weight: Math.cos(u * Math.PI / 2) ** 2 };
  });
  const smoothStep = t => {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
  };

  const dividers = new Map();
  let raf = 0, lastTick = 0;

  function initWave(svg, index) {
    if (svg.dataset.fcReady) return;
    svg.dataset.fcReady = '1';
    svg.setAttribute('viewBox', '0 -10 1000 20');
    svg.setAttribute('preserveAspectRatio', 'none');
    const threads = Array.from({ length: threadCount }, (_, i) => {
      const p = document.createElementNS(svgNS, 'path');
      if (i === 2 || i === 6) p.classList.add('spot');
      svg.append(p);
      return p;
    });
    const period = 24 + (index % 3) * 4;
    let phase = 0.36 + (index * 0.17) % 0.35;
    let loc = (0.28 + index * 0.31) % 0.72 + 0.14;
    let radius = 140;
    let abscissas = [];

    function locate() {
      const center = radius + 24 + loc * (952 - 2 * radius);
      abscissas = samples.map(({ u }) => 'L' + (center + radius * u).toFixed(2) + ' ');
    }
    function draw() {
      const rot = turn * (phase * 1.65 + index * 0.3);
      threads.forEach((p, i) => {
        const delay = 0.18 * i / (threadCount - 1);
        const t = phase - delay;
        const open = smoothStep(t / 0.28) * smoothStep((0.8 - t) / 0.28);
        let d = 'M0 0';
        if (open > 0) {
          const ang = rot + turn * i / threadCount;
          samples.forEach(({ u, weight }, j) => {
            const twist = ang + u * 5.8;
            const depth = 1 + 0.12 * Math.cos(twist);
            const y = 7.6 * open * weight * Math.sin(twist) * depth;
            d += abscissas[j] + y.toFixed(2);
          });
        }
        p.setAttribute('d', d + 'L1000 0');
      });
    }
    function resize() {
      const w = Math.max(120, svg.clientWidth || 500);
      const span = Math.min(240, Math.max(96, w * 0.26));
      radius = 500 * span / w;
      locate();
      draw();
    }
    resize();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(svg);
    dividers.set(svg, sec => {
      phase += sec / period;
      if (phase >= 1) {
        phase -= 1;
        loc = (loc + 0.27 + 0.35 * Math.random()) % 0.76 + 0.12;
        locate();
      }
      draw();
    });
  }

  function tick(now) {
    if (!lastTick) lastTick = now;
    const dt = now - lastTick;
    if (dt >= 50) {
      for (const fn of dividers.values()) fn(Math.min(dt, 150) / 1000);
      lastTick = now;
    }
    raf = requestAnimationFrame(tick);
  }

  function syncMotion() {
    const still = document.documentElement.hasAttribute('data-still') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still && dividers.size && !raf) raf = requestAnimationFrame(tick);
    if (still && raf) { cancelAnimationFrame(raf); raf = 0; lastTick = 0; }
  }

  // Canvas split-ink glitch renderer for woodland / artwork plates
  function initGlitchPlates() {
    document.querySelectorAll('[data-glitch-plate]').forEach(box => {
      const img = box.querySelector('img');
      const canvas = box.querySelector('canvas');
      if (!img || !canvas) return;
      const ctx = canvas.getContext('2d');
      let seed = 1;

      function renderGlitch() {
        const w = box.clientWidth || 320;
        const h = box.clientHeight || 120;
        if (!img.naturalWidth) return;
        canvas.width = w;
        canvas.height = h;
        const isGlitch = document.documentElement.dataset.glitch !== 'off';
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, w, h);

        // Cover-fit source rect
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const boxAspect = w / h;
        let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
        if (imgAspect > boxAspect) {
          sw = img.naturalHeight * boxAspect;
          sx = (img.naturalWidth - sw) / 2;
        } else {
          sh = img.naturalWidth / boxAspect;
          sy = (img.naturalHeight - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

        if (!isGlitch) return;

        // Horizontal slice displacement + chromatic fringe bars (taint-safe on file://)
        const bands = 7;
        for (let i = 0; i < bands; i++) {
          const yFrac = (Math.sin(seed * 13.7 + i * 4.1) * 0.5 + 0.5) * 0.78 + 0.08;
          const y = Math.floor(yFrac * h);
          const bh = Math.max(3, Math.floor(3 + (i % 3) * 3));
          const syBand = sy + (y / h) * sh;
          const shBand = (bh / h) * sh;
          const shift = Math.floor((i % 2 === 0 ? 1 : -1) * (5 + (i * 5) % 16));
          // Re-draw shifted slice directly from source image (never calls getImageData)
          ctx.drawImage(img, sx, syBand, sw, shBand, shift, y, w, bh);
          // Chromatic cyan / vermilion registration fringe
          ctx.fillStyle = i % 2 === 0 ? 'rgba(114, 222, 255, 0.36)' : 'rgba(249, 148, 88, 0.32)';
          ctx.fillRect(shift > 0 ? 0 : w + shift, y, Math.abs(shift) + 8, bh);
          // Short horizontal interference bars (Foolscap Press interference.webp motif)
          if (i % 2 === 0) {
            ctx.fillStyle = i % 4 === 0 ? 'rgba(114, 222, 255, 0.65)' : 'rgba(234, 207, 116, 0.55)';
            const bx = Math.floor((i * 83 + seed * 37) % Math.max(32, w - 36));
            ctx.fillRect(bx, y + 1, 16 + (i * 7) % 28, 2);
          }
        }
        // Subtle CRT scanline comb
        ctx.fillStyle = 'rgba(8, 23, 32, 0.22)';
        for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
      }

      if (img.complete) renderGlitch();
      else img.addEventListener('load', renderGlitch);
      if (window.ResizeObserver) new ResizeObserver(renderGlitch).observe(box);
      box.addEventListener('pointerenter', () => { seed += 1.3; renderGlitch(); });
      box.addEventListener('click', () => { seed += 2.7; renderGlitch(); });
      window.addEventListener('fc:state', renderGlitch);
    });
  }

  function applyQueryAndBoot() {
    const q = new URLSearchParams(location.search);
    const root = document.documentElement;
    if (!root.dataset.theme) root.dataset.theme = q.get('theme') || 'dark';
    else if (q.get('theme')) root.dataset.theme = q.get('theme');
    if (!root.dataset.glitch) root.dataset.glitch = q.get('glitch') || 'on';
    else if (q.get('glitch')) root.dataset.glitch = q.get('glitch');
    if (q.get('still') === '1') root.setAttribute('data-still', '');

    document.querySelectorAll('.fc-matrix').forEach(renderMatrix);
    document.querySelectorAll('.fc-wave').forEach((s, i) => initWave(s, i));
    initGlitchPlates();
    syncMotion();
  }

  // Allow parent comparison gallery to toggle theme / glitch / still / nav live
  window.addEventListener('message', ev => {
    const d = ev.data;
    if (!d || typeof d !== 'object') return;
    const root = document.documentElement;
    if (d.type === 'fc-theme') root.dataset.theme = d.value;
    if (d.type === 'fc-glitch') root.dataset.glitch = d.value;
    if (d.type === 'fc-still') {
      if (d.value) root.setAttribute('data-still', '');
      else root.removeAttribute('data-still');
      syncMotion();
    }
    window.dispatchEvent(new Event('fc:state'));
  });

  window.fcKit = {
    toggleTheme() {
      const root = document.documentElement;
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      window.dispatchEvent(new Event('fc:state'));
      return root.dataset.theme;
    },
    toggleGlitch() {
      const root = document.documentElement;
      root.dataset.glitch = root.dataset.glitch === 'on' ? 'off' : 'on';
      window.dispatchEvent(new Event('fc:state'));
      return root.dataset.glitch;
    },
    toggleStill() {
      const root = document.documentElement;
      if (root.hasAttribute('data-still')) root.removeAttribute('data-still');
      else root.setAttribute('data-still', '');
      syncMotion();
      window.dispatchEvent(new Event('fc:state'));
    },
    scan() {
      document.querySelectorAll('.fc-matrix').forEach(renderMatrix);
      document.querySelectorAll('.fc-wave').forEach((s, i) => initWave(s, i));
      syncMotion();
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyQueryAndBoot);
  else applyQueryAndBoot();
})();
