/* Maddy's Memory — a retro pixel paint program.
 * Everything is drawn without anti-aliasing so fills and colour pickers behave
 * the way they did in the classic paint programs. */
'use strict';
(() => {
  const api = window.mm || null;
  const APP_NAME = "Maddy's Memory";
  const VERSION = '1.0.0';
  const DEFAULT_STATUS = 'For Help, click Help Topics on the Help Menu.';
  const DEFAULT_W = 640, DEFAULT_H = 480, MAX_DIM = 10000, MAX_UNDO = 40;

  // ------------------------------------------------------------------ helpers
  const $ = (s, r = document) => r.querySelector(s);
  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (typeof v !== 'string' && k in e) e[k] = v;
      else e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return e;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hex2 = n => n.toString(16).padStart(2, '0');
  const rgbToHex = (r, g, b) => '#' + hex2(r) + hex2(g) + hex2(b);
  function hexToRgb(h) {
    h = h.replace('#', '');
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  function pack(h) { const { r, g, b } = hexToRgb(h); return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; }
  const escapeHtml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').imageSmoothingEnabled = false;
    return c;
  }
  function copyCanvas(src) {
    const c = newCanvas(src.width, src.height);
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }
  function loadImage(url) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Could not read that picture.'));
      img.src = url;
    });
  }
  function readAsDataURL(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = rej;
      fr.readAsDataURL(file);
    });
  }

  // ---------------------------------------------------------------- pixel art
  const PAL = {
    k: '#000000', g: '#808080', s: '#c0c0c0', w: '#ffffff', r: '#ff0000', y: '#ffff00',
    b: '#0000ff', o: '#804000', n: '#000080', d: '#404040', p: '#ff80c0', t: '#008080', e: '#00c000',
  };
  function pixCanvas(rows, scale = 1) {
    const h = rows.length, w = Math.max(...rows.map(r => r.length));
    const c = newCanvas(w * scale, h * scale), x = c.getContext('2d');
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      const col = PAL[ch];
      if (col) { x.fillStyle = col; x.fillRect(i * scale, j * scale, scale, scale); }
    }));
    return c;
  }
  const pix = (rows, scale) => pixCanvas(rows, scale).toDataURL();

  const ICONS = {
    freeform: ['', '.....k.k.k', '...k.......k', '..k.........k', '.k...........k', '', '.k............k', '..............k',
      '.k', '..k...........k', '...........k', '...k.....k', '.......k', '....k'],
    select: ['', '', '.kk.kk.kk.kk.k', '.k...........k', '.............k', '.k', '.k...........k', '.............k', '.k',
      '.k...........k', '.............k', '.k', '.k.kk.kk.kk.kk'],
    eraser: ['', '', '', '.......kkkkkkkk', '......kppppppkk', '.....kppppppkwk', '....kppppppkwk', '...kppppppkwk',
      '..kkkkkkkkwk', '..kwwwwwwkk', '..kwwwwwwk', '..kkkkkkkk'],
    fill: ['', '......k', '.....kwk', '....kwwwk', '...kwwwwwk', '..kwwwwwwwkb', '.kwwwwwwwwkbb', '..kwwwwwwkkbbb',
      '...kwwwwk..bbb', '....kwwk....bb', '.....kk.....b'],
    picker: ['............kk', '...........kkkk', '..........kkkkk', '.......k.kkkkk', '........kkkkk', '.......kwkkk',
      '......kwwwk', '.....kwwwk.k', '....kwwwk', '...kwwwk', '..kwwwk', '..kwwk', '.k.kk', 'k'],
    magnifier: ['', '....kkkk', '...kwwwwk', '..kwwbwwwk', '..kwbwwwwk', '..kwwwwwwk', '..kwwwwwwk', '...kwwwwk',
      '....kkkkkk', '.........kk', '..........kk', '...........kk', '............kk'],
    pencil: ['............kk', '...........krrk', '..........kyrk', '.........kyyk', '........kyyk', '.......kyyk',
      '......kyyk', '.....kyyk', '....kyyk', '....kok', '...kook', '...kkk', '..kk'],
    brush: ['.............kk', '............kook', '...........koook', '..........kook', '.........kook', '........kook',
      '.......kook', '......kssk', '.....kssk', '....kbbk', '...kbbbk', '..kbbbk', '.kbbk', '.kk'],
    airbrush: ['.......k.k.k', '....kkk..k.k', '....kgk.k.k', '...kkkkk.k', '...kwwwk', '...kwgwk', '...kwgwk', '...kwgwk',
      '...kwgwk', '...kwgwk', '...kwwwk', '...kkkkk'],
    text: ['', '......kk', '......kk', '.....kkkk', '.....k..k', '....kk..kk', '....k....k', '...kkkkkkkk', '...k......k',
      '..kk......kk', '.kkkk....kkkk'],
    line: ['', '.k', '..k', '...k', '....k', '.....k', '......k', '.......k', '........k', '.........k', '..........k',
      '...........k', '............k', '.............k'],
    curve: ['..............k', '.............k', '............k', '...........k', '...........k', '..........k',
      '..........k', '.........k', '.....kkkk', '....k', '...k', '...k', '..k', '..k', '.k'],
    rect: ['', '', '', '.kkkkkkkkkkkkkk', '.k............k', '.k............k', '.k............k', '.k............k',
      '.k............k', '.k............k', '.kkkkkkkkkkkkkk'],
    polygon: ['', '.....k', '....k.k', '...k...k', '..k.....kkkkkk', '.k...........k', 'k...........k',
      '.k.........k', '..k.......k', '...k.......k', '...kkkkkkkkkk'],
    ellipse: ['', '', '.....kkkkkk', '...kk......kk', '..k..........k', '.k............k', '.k............k',
      '.k............k', '..k..........k', '...kk......kk', '.....kkkkkk'],
    roundrect: ['', '', '...kkkkkkkkkk', '..k..........k', '.k............k', '.k............k', '.k............k',
      '.k............k', '..k..........k', '...kkkkkkkkkk'],
  };
  const GLYPHS = {
    min: ['', '', '', '', '', '', 'kkkkkk', 'kkkkkk'],
    max: ['kkkkkkkkk', 'kkkkkkkkk', 'k.......k', 'k.......k', 'k.......k', 'k.......k', 'k.......k', 'kkkkkkkkk'],
    restore: ['..kkkkkk', '..kkkkkk', '..k....k', 'kkkkkk.k', 'kkkkkk.k', 'k....kkk', 'k....k', 'k....k', 'kkkkkk'],
    close: ['kk....kk', '.kk..kk', '..kkkk', '...kk', '..kkkk', '.kk..kk', 'kk....kk'],
    check: ['......k', '.....kk', 'k...kkk', 'kk.kkk', 'kkkkk', '.kkk', '..k'],
    arrow: ['k', 'kk', 'kkk', 'kkkk', 'kkk', 'kk', 'k'],
    warn: ['.......kk', '......kyyk', '......kyyk', '.....kyyyyk', '.....kykkyk', '....kyykkyyk', '....kyykkyyk',
      '...kyyykkyyyk', '...kyyykkyyyk', '..kyyyykkyyyyk', '..kyyyyyyyyyyk', '.kyyyyykkyyyyyk', '.kyyyyykkyyyyyk',
      'kyyyyyyyyyyyyyyk', 'kkkkkkkkkkkkkkkk'],
  };
  const glyph = (name, scale = 1) => el('img', { src: pix(GLYPHS[name], scale), alt: '', draggable: 'false' });

  // ------------------------------------------------------------------ palettes
  const DEFAULT_PALETTE = [
    '#000000', '#808080', '#800000', '#808000', '#008000', '#008080', '#000080', '#800080', '#808040', '#004040', '#0080ff', '#004080', '#8000ff', '#804000',
    '#ffffff', '#c0c0c0', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ffff80', '#00ff80', '#80ffff', '#8080ff', '#ff0080', '#ff8040',
  ];
  const BASIC_COLORS = [
    '#ff8080', '#ffff80', '#80ff80', '#00ff80', '#80ffff', '#0080ff', '#ff80c0', '#ff80ff',
    '#ff0000', '#ffff00', '#80ff00', '#00ff40', '#00ffff', '#0080c0', '#8080c0', '#ff00ff',
    '#804040', '#ff8040', '#00ff00', '#008080', '#004080', '#8080ff', '#800040', '#ff0080',
    '#800000', '#ff8000', '#008000', '#008040', '#0000ff', '#0000a0', '#800080', '#8000ff',
    '#400000', '#804000', '#004000', '#004040', '#000080', '#000040', '#400040', '#400080',
    '#000000', '#808000', '#808040', '#808080', '#408080', '#c0c0c0', '#400040', '#ffffff',
  ];
  let palette = DEFAULT_PALETTE.slice();
  let customColors = Array(16).fill('#ffffff');
  try {
    const saved = JSON.parse(localStorage.getItem('mm.colors') || 'null');
    if (saved && Array.isArray(saved.palette) && saved.palette.length === 28) palette = saved.palette;
    if (saved && Array.isArray(saved.custom) && saved.custom.length === 16) customColors = saved.custom;
  } catch { /* ignore */ }
  const saveColors = () => { try { localStorage.setItem('mm.colors', JSON.stringify({ palette, custom: customColors })); } catch { /* ignore */ } };

  // --------------------------------------------------------------------- state
  const state = { tool: 'pencil', prevTool: 'pencil', primary: '#000000', secondary: '#ffffff', zoom: 1, showGrid: false };
  const opts = {
    selTransparent: false, eraser: 8, mag: 4, brush: { shape: 'circle', size: 5 },
    air: 8, lineWidth: 1, fill: 0, textOpaque: false,
  };
  const FONTS = ['Arial', 'Times New Roman', 'Courier New', 'Comic Sans MS', 'Georgia', 'Impact', 'Lucida Console', 'Tahoma', 'Trebuchet MS', 'Verdana'];
  const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
  const font = { family: 'Arial', size: 16, bold: false, italic: false, underline: false };
  const doc = { path: null, name: 'untitled', dirty: false };

  const canvas = $('#canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const overlay = $('#overlay'), octx = overlay.getContext('2d');
  const wrap = $('#canvas-wrap'), workspace = $('#workspace'), selBox = $('#sel-box'), gridEl = $('#grid');

  let drag = null;       // active pointer gesture
  let sel = null;        // { x, y, w, h, img, mask, lifted }
  let selDraft = null;   // rectangle being dragged out
  let previewFn = null;  // draws tool previews on the overlay
  let textEdit = null;   // { x, y, w, h, ta }
  let internalClip = null;

  // ----------------------------------------------------------------- status bar
  const statusText = $('#status-text'), statusPos = $('#status-pos'), statusSize = $('#status-size');
  const status = t => { statusText.textContent = t || DEFAULT_STATUS; };
  const setCoords = p => { statusPos.textContent = p ? `${p.x},${p.y}` : ''; };
  const setSizeStatus = (w, h) => { statusSize.textContent = w == null ? '' : `${w}x${h}`; };

  // -------------------------------------------------------------- canvas sizing
  function setSize(w, h) {
    canvas.width = w; canvas.height = h;
    overlay.width = w; overlay.height = h;
    ctx.imageSmoothingEnabled = false;
    octx.imageSmoothingEnabled = false;
    applyZoom();
  }
  function applyZoom() {
    const z = state.zoom, W = canvas.width * z, H = canvas.height * z;
    for (const c of [canvas, overlay]) { c.style.width = W + 'px'; c.style.height = H + 'px'; }
    wrap.style.width = W + 'px';
    wrap.style.height = H + 'px';
    gridEl.style.display = state.showGrid && z >= 4 ? 'block' : 'none';
    gridEl.style.backgroundSize = `${z}px ${z}px`;
    updateSelBox();
    styleText();
  }
  function resizeImage(w, h) {
    const old = copyCanvas(canvas);
    setSize(w, h);
    ctx.fillStyle = state.secondary;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(old, 0, 0);
    renderOverlay();
  }
  function setZoom(z) {
    commitText();
    const cx = (workspace.scrollLeft + workspace.clientWidth / 2) / state.zoom;
    const cy = (workspace.scrollTop + workspace.clientHeight / 2) / state.zoom;
    state.zoom = z;
    applyZoom();
    renderOverlay();
    workspace.scrollLeft = cx * z - workspace.clientWidth / 2;
    workspace.scrollTop = cy * z - workspace.clientHeight / 2;
  }

  // ------------------------------------------------------------------- history
  const undoStack = [], redoStack = [];
  function snapshot() {
    return {
      w: canvas.width, h: canvas.height,
      data: ctx.getImageData(0, 0, canvas.width, canvas.height),
      sel: sel ? { ...sel } : null,
    };
  }
  function restore(s) {
    if (s.w !== canvas.width || s.h !== canvas.height) setSize(s.w, s.h);
    ctx.putImageData(s.data, 0, 0);
    sel = s.sel ? { ...s.sel } : null;
    renderOverlay();
  }
  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack.length = 0;
    setDirty(true);
  }
  function undo() {
    if (drag) return;
    abortTool();
    commitText();
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    restore(undoStack.pop());
    setDirty(true);
  }
  function redo() {
    if (drag) return;
    abortTool();
    commitText();
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    restore(redoStack.pop());
    setDirty(true);
  }
  function setDirty(v) { doc.dirty = v; }

  // --------------------------------------------------------- raster primitives
  const stampCache = new Map();
  function makeStamp(shape, size) {
    const spans = [], h = Math.floor(size / 2);
    if (shape === 'square') {
      for (let y = 0; y < size; y++) spans.push([-h, y - h, size]);
    } else if (shape === 'circle') {
      const r = size / 2;
      for (let y = 0; y < size; y++) {
        const dy = y + 0.5 - r, hw = Math.sqrt(Math.max(0, r * r - dy * dy));
        let xl = Math.ceil(r - hw - 0.5), xr = Math.floor(r + hw - 0.5);
        if (size <= 2) { xl = 0; xr = size - 1; }
        if (xl <= xr) spans.push([xl - h, y - h, xr - xl + 1]);
      }
    } else if (shape === 'slash') {
      for (let i = 0; i < size; i++) spans.push([i - h, size - 1 - i - h, 1]);
    } else if (shape === 'backslash') {
      for (let i = 0; i < size; i++) spans.push([i - h, i - h, 1]);
    }
    return spans;
  }
  function getStamp(shape, size) {
    const k = shape + size;
    let s = stampCache.get(k);
    if (!s) { s = makeStamp(shape, size); stampCache.set(k, s); }
    return s;
  }
  function stamp(c, spans, x, y) { for (const s of spans) c.fillRect(x + s[0], y + s[1], s[2], 1); }
  function lineCb(x0, y0, x1, y1, cb) {
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      cb(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  function drawLine(c, x0, y0, x1, y1, spans) { lineCb(x0, y0, x1, y1, (x, y) => stamp(c, spans, x, y)); }
  const lineStamp = () => getStamp('circle', opts.lineWidth);
  const ONE = [[0, 0, 1]];

  function constrain(s, p, mode) {
    const dx = p.x - s.x, dy = p.y - s.y, adx = Math.abs(dx), ady = Math.abs(dy);
    if (mode === 'square') {
      const m = Math.max(adx, ady);
      return { x: s.x + (Math.sign(dx) || 1) * m, y: s.y + (Math.sign(dy) || 1) * m };
    }
    if (adx > ady * 2) return { x: p.x, y: s.y };
    if (ady > adx * 2) return { x: s.x, y: p.y };
    const m = Math.max(adx, ady);
    return { x: s.x + (Math.sign(dx) || 1) * m, y: s.y + (Math.sign(dy) || 1) * m };
  }

  // Shapes are rasterised row by row: spanFn(y) -> [left, right] or null.
  function spanFn(kind, x0, y0, x1, y1, rad) {
    if (x1 < x0 || y1 < y0) return null;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (kind === 'rect') return y => (y < y0 || y > y1 ? null : [x0, x1]);
    if (kind === 'ellipse') {
      const cx = x0 + w / 2, cy = y0 + h / 2, rx = w / 2, ry = h / 2;
      return y => {
        if (y < y0 || y > y1) return null;
        const dy = (y + 0.5 - cy) / ry, t = 1 - dy * dy;
        if (t < 0) return null;
        const hw = rx * Math.sqrt(t);
        const l = Math.ceil(cx - hw - 0.5), r = Math.floor(cx + hw - 0.5);
        return l <= r ? [l, r] : null;
      };
    }
    // rounded rectangle
    const R = Math.max(0, Math.min(rad, w / 2, h / 2));
    return y => {
      if (y < y0 || y > y1) return null;
      const py = y + 0.5;
      let dy = 0;
      if (py < y0 + R) dy = y0 + R - py;
      else if (py > y1 + 1 - R) dy = py - (y1 + 1 - R);
      const inset = R - Math.sqrt(Math.max(0, R * R - dy * dy));
      const l = Math.ceil(x0 + inset - 0.5), r = Math.floor(x1 + 0.5 - inset);
      return l <= r ? [l, r] : null;
    };
  }
  const ROUND_R = 8;
  function drawShape(c, kind, ax, ay, bx, by, d) {
    const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
    const t = opts.lineWidth, mode = opts.fill;
    const outer = spanFn(kind, x0, y0, x1, y1, ROUND_R);
    if (mode === 2) {
      c.fillStyle = d.fg;
      for (let y = y0; y <= y1; y++) { const o = outer(y); if (o) c.fillRect(o[0], y, o[1] - o[0] + 1, 1); }
      return;
    }
    const inner = spanFn(kind, x0 + t, y0 + t, x1 - t, y1 - t, ROUND_R - t);
    for (let y = y0; y <= y1; y++) {
      const o = outer(y);
      if (!o) continue;
      const i = inner ? inner(y) : null;
      if (i && i[0] >= o[0] && i[1] <= o[1]) {
        if (mode === 1) { c.fillStyle = d.bg; c.fillRect(i[0], y, i[1] - i[0] + 1, 1); }
        c.fillStyle = d.fg;
        if (i[0] > o[0]) c.fillRect(o[0], y, i[0] - o[0], 1);
        if (o[1] > i[1]) c.fillRect(i[1] + 1, y, o[1] - i[1], 1);
      } else {
        c.fillStyle = d.fg;
        c.fillRect(o[0], y, o[1] - o[0] + 1, 1);
      }
    }
  }
  function fillPolygon(c, pts) {
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    const n = pts.length;
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5, xs = [];
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n], ay = a.y + 0.5, by = b.y + 0.5;
        if ((ay <= py && by > py) || (by <= py && ay > py)) xs.push(a.x + 0.5 + ((py - ay) / (by - ay)) * (b.x - a.x));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const l = Math.ceil(xs[k] - 0.5), r = Math.floor(xs[k + 1] - 0.5);
        if (r >= l) c.fillRect(l, y, r - l + 1, 1);
      }
    }
  }
  function drawPolygon(c, pts, d, closed = true) {
    const mode = opts.fill;
    if (pts.length >= 3 && mode > 0) {
      c.fillStyle = mode === 1 ? d.bg : d.fg;
      fillPolygon(c, pts);
    }
    const st = mode === 2 ? ONE : lineStamp();
    c.fillStyle = d.fg;
    for (let i = 1; i < pts.length; i++) drawLine(c, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, st);
    if (closed && pts.length >= 3) {
      const a = pts[pts.length - 1], b = pts[0];
      drawLine(c, a.x, a.y, b.x, b.y, st);
    }
  }
  function floodFill(x, y, color) {
    const W = canvas.width, H = canvas.height;
    const img = ctx.getImageData(0, 0, W, H), d = new Uint32Array(img.data.buffer);
    const target = d[y * W + x], fill = pack(color);
    if (target === fill) return false;
    const stack = [x, y];
    while (stack.length) {
      const y1 = stack.pop(), x1 = stack.pop();
      let xl = x1;
      while (xl >= 0 && d[y1 * W + xl] === target) xl--;
      xl++;
      let up = false, down = false;
      for (let xi = xl; xi < W && d[y1 * W + xi] === target; xi++) {
        d[y1 * W + xi] = fill;
        if (y1 > 0) {
          const t = d[(y1 - 1) * W + xi] === target;
          if (t && !up) { stack.push(xi, y1 - 1); up = true; } else if (!t) up = false;
        }
        if (y1 < H - 1) {
          const t = d[(y1 + 1) * W + xi] === target;
          if (t && !down) { stack.push(xi, y1 + 1); down = true; } else if (!t) down = false;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }
  function colorErase(a, b, s) {
    const h = Math.floor(s / 2);
    const x0 = Math.max(0, Math.min(a.x, b.x) - h), y0 = Math.max(0, Math.min(a.y, b.y) - h);
    const x1 = Math.min(canvas.width - 1, Math.max(a.x, b.x) - h + s - 1), y1 = Math.min(canvas.height - 1, Math.max(a.y, b.y) - h + s - 1);
    if (x1 < x0 || y1 < y0) return;
    const w = x1 - x0 + 1, img = ctx.getImageData(x0, y0, w, y1 - y0 + 1), d = new Uint32Array(img.data.buffer);
    const from = pack(state.primary), to = pack(state.secondary);
    lineCb(a.x, a.y, b.x, b.y, (x, y) => {
      for (let yy = Math.max(y - h, y0); yy < Math.min(y - h + s, y1 + 1); yy++) {
        for (let xx = Math.max(x - h, x0); xx < Math.min(x - h + s, x1 + 1); xx++) {
          const i = (yy - y0) * w + (xx - x0);
          if (d[i] === from) d[i] = to;
        }
      }
    });
    ctx.putImageData(img, x0, y0);
  }
  function getPixel(x, y) {
    const d = ctx.getImageData(x, y, 1, 1).data;
    return rgbToHex(d[0], d[1], d[2]);
  }
  function outlineRect(c, x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1);
    c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h);
  }

  // ------------------------------------------------------------------- overlay
  function renderOverlay() {
    octx.clearRect(0, 0, overlay.width, overlay.height);
    if (sel && sel.lifted) octx.drawImage(selImage(), sel.x, sel.y);
    if (previewFn) previewFn(octx);
    updateSelBox();
  }
  function preview(fn) { previewFn = fn; renderOverlay(); }
  function updateSelBox() {
    const r = selDraft || sel;
    if (!r) { selBox.style.display = 'none'; return; }
    const z = state.zoom;
    selBox.style.display = 'block';
    selBox.style.left = r.x * z - 1 + 'px';
    selBox.style.top = r.y * z - 1 + 'px';
    selBox.style.width = r.w * z + 2 + 'px';
    selBox.style.height = r.h * z + 2 + 'px';
  }

  // ----------------------------------------------------------------- selection
  const inBounds = p => p.x >= 0 && p.y >= 0 && p.x < canvas.width && p.y < canvas.height;
  const clampEdge = p => ({ x: clamp(p.x, 0, canvas.width), y: clamp(p.y, 0, canvas.height) });
  const clampPix = p => ({ x: clamp(p.x, 0, canvas.width - 1), y: clamp(p.y, 0, canvas.height - 1) });
  const normRect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });
  const hit = (r, p) => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;
  function crop(r) {
    const c = newCanvas(r.w, r.h);
    c.getContext('2d').drawImage(canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    return c;
  }
  function selImage() {
    if (!opts.selTransparent) return sel.img;
    if (sel._tSrc === sel.img && sel._tKey === state.secondary) return sel._tImg;
    const c = copyCanvas(sel.img), x = c.getContext('2d');
    const img = x.getImageData(0, 0, c.width, c.height), d = new Uint32Array(img.data.buffer);
    const key = pack(state.secondary);
    for (let i = 0; i < d.length; i++) if (d[i] === key) d[i] = 0;
    x.putImageData(img, 0, 0);
    sel._tSrc = sel.img; sel._tKey = state.secondary; sel._tImg = c;
    return c;
  }
  function liftSel(copy) {
    pushUndo();
    if (!copy) {
      if (sel.mask) {
        const t = newCanvas(sel.w, sel.h), tx = t.getContext('2d');
        tx.fillStyle = state.secondary;
        tx.fillRect(0, 0, sel.w, sel.h);
        tx.globalCompositeOperation = 'destination-in';
        tx.drawImage(sel.mask, 0, 0);
        ctx.drawImage(t, sel.x, sel.y);
      } else {
        ctx.fillStyle = state.secondary;
        ctx.fillRect(sel.x, sel.y, sel.w, sel.h);
      }
    }
    sel.lifted = true;
    renderOverlay();
  }
  function stampSel(c) { c.drawImage(selImage(), sel.x, sel.y); }
  function commitSel() {
    if (!sel) return;
    if (sel.lifted) stampSel(ctx);
    sel = null;
    renderOverlay();
  }
  function makeRectSel(r) {
    if (r.w < 1 || r.h < 1) return;
    sel = { x: r.x, y: r.y, w: r.w, h: r.h, img: crop(r), mask: null, lifted: false };
    renderOverlay();
  }
  function makeFreeSel(path) {
    if (path.length < 3) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of path) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
    const r = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    if (r.w < 2 || r.h < 2) return;
    const rel = path.map(p => ({ x: p.x - minX, y: p.y - minY }));
    const mask = newCanvas(r.w, r.h), mx = mask.getContext('2d');
    mx.fillStyle = '#000';
    fillPolygon(mx, rel);
    for (let i = 1; i < rel.length; i++) drawLine(mx, rel[i - 1].x, rel[i - 1].y, rel[i].x, rel[i].y, ONE);
    const img = crop(r), ix = img.getContext('2d');
    ix.globalCompositeOperation = 'destination-in';
    ix.drawImage(mask, 0, 0);
    sel = { ...r, img, mask, lifted: false };
    renderOverlay();
  }

  // --------------------------------------------------------------------- tools
  const TOOLS = [
    { id: 'freeform', name: 'Free-Form Select', hint: 'Selects a free-form area of the picture to move, copy or edit.' },
    { id: 'select', name: 'Select', hint: 'Selects a rectangular area of the picture to move, copy or edit.' },
    { id: 'eraser', name: 'Eraser/Color Eraser', hint: 'Erases part of the picture. Right-drag erases only the foreground colour.' },
    { id: 'fill', name: 'Fill With Color', hint: 'Fills an enclosed area with the current colour.' },
    { id: 'picker', name: 'Pick Color', hint: 'Picks up a colour from the picture.' },
    { id: 'magnifier', name: 'Magnifier', hint: 'Zooms in on part of the picture.' },
    { id: 'pencil', name: 'Pencil', hint: 'Draws a free-form line one pixel wide.' },
    { id: 'brush', name: 'Brush', hint: 'Paints with the selected brush shape and size.' },
    { id: 'airbrush', name: 'Airbrush', hint: 'Sprays paint with the selected nozzle size.' },
    { id: 'text', name: 'Text', hint: 'Adds text to the picture.' },
    { id: 'line', name: 'Line', hint: 'Draws a straight line. Hold Shift for 45° angles.' },
    { id: 'curve', name: 'Curve', hint: 'Draws a curve: drag a line, then click or drag twice to bend it.' },
    { id: 'rect', name: 'Rectangle', hint: 'Draws a rectangle. Hold Shift for a square.' },
    { id: 'polygon', name: 'Polygon', hint: 'Draws a polygon: click each corner, double-click to finish.' },
    { id: 'ellipse', name: 'Ellipse', hint: 'Draws an ellipse. Hold Shift for a circle.' },
    { id: 'roundrect', name: 'Rounded Rectangle', hint: 'Draws a rounded rectangle. Hold Shift for a square.' },
  ];
  const tools = {};

  tools.pencil = {
    down(p) { pushUndo(); ctx.fillStyle = drag.fg; ctx.fillRect(p.x, p.y, 1, 1); },
    move(p) { ctx.fillStyle = drag.fg; drawLine(ctx, drag.last.x, drag.last.y, p.x, p.y, ONE); },
  };

  const brushStamp = () => getStamp(opts.brush.shape, opts.brush.size);
  tools.brush = {
    down(p) { preview(null); pushUndo(); ctx.fillStyle = drag.fg; stamp(ctx, brushStamp(), p.x, p.y); },
    move(p) { ctx.fillStyle = drag.fg; drawLine(ctx, drag.last.x, drag.last.y, p.x, p.y, brushStamp()); },
    hover(p) { preview(c => { c.fillStyle = state.primary; stamp(c, brushStamp(), p.x, p.y); }); },
    leave() { preview(null); },
  };

  tools.eraser = {
    down(p) { pushUndo(); this.apply(p, p); this.hover(p); },
    move(p) { this.apply(drag.last, p); this.hover(p); },
    apply(a, b) {
      const s = opts.eraser;
      if (drag.right) colorErase(a, b, s);
      else { ctx.fillStyle = state.secondary; drawLine(ctx, a.x, a.y, b.x, b.y, getStamp('square', s)); }
    },
    hover(p) {
      const s = opts.eraser, h = Math.floor(s / 2);
      preview(c => {
        c.fillStyle = state.secondary;
        c.fillRect(p.x - h, p.y - h, s, s);
        outlineRect(c, p.x - h, p.y - h, s, s, '#000');
      });
    },
    up() { preview(null); },
    leave() { preview(null); },
  };

  tools.fill = {
    down(p) {
      if (!inBounds(p)) return;
      pushUndo();
      if (!floodFill(p.x, p.y, drag.fg)) undoStack.pop();
    },
  };

  tools.picker = {
    pick(p) {
      if (!inBounds(p)) return;
      const c = getPixel(p.x, p.y);
      if (drag.right) setSecondary(c); else setPrimary(c);
    },
    down(p) { this.pick(p); },
    move(p) { this.pick(p); },
    up(p) { this.pick(p); setTool(state.prevTool); },
  };

  function magRect(p) {
    const z = opts.mag;
    const w = Math.min(Math.ceil(workspace.clientWidth / z), canvas.width);
    const h = Math.min(Math.ceil(workspace.clientHeight / z), canvas.height);
    return { x: clamp(Math.round(p.x - w / 2), 0, canvas.width - w), y: clamp(Math.round(p.y - h / 2), 0, canvas.height - h), w, h };
  }
  tools.magnifier = {
    hover(p) {
      if (state.zoom !== 1 || opts.mag === 1) { preview(null); return; }
      const r = magRect(p);
      preview(c => outlineRect(c, r.x, r.y, r.w, r.h, '#000'));
    },
    leave() { preview(null); },
    up(p) {
      preview(null);
      if (state.zoom === 1 && opts.mag !== 1) {
        const r = magRect(p);
        setZoom(opts.mag);
        workspace.scrollLeft = r.x * state.zoom;
        workspace.scrollTop = r.y * state.zoom;
      } else setZoom(1);
      setTool(state.prevTool);
    },
  };

  const AIR_SIZES = [4, 8, 12];
  tools.airbrush = {
    spray() {
      const r = opts.air, n = Math.ceil(r * 0.9);
      ctx.fillStyle = this.color;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = r * Math.sqrt(Math.random());
        ctx.fillRect(Math.round(this.pos.x + Math.cos(a) * d), Math.round(this.pos.y + Math.sin(a) * d), 1, 1);
      }
    },
    down(p) {
      pushUndo();
      this.pos = p; this.color = drag.fg;
      this.spray();
      clearInterval(this.timer);
      this.timer = setInterval(() => this.spray(), 30);
    },
    move(p) { this.pos = p; this.spray(); },
    up() { clearInterval(this.timer); },
    cancel() { clearInterval(this.timer); },
  };

  tools.line = {
    down(p, e) { this.move(p, e); },
    move(p, e) {
      const s = drag.start, q = e.shiftKey ? constrain(s, p, 'line') : p, fg = drag.fg;
      this.q = q;
      preview(c => { c.fillStyle = fg; drawLine(c, s.x, s.y, q.x, q.y, lineStamp()); });
      setSizeStatus(Math.abs(q.x - s.x), Math.abs(q.y - s.y));
    },
    up() {
      const s = drag.start, q = this.q;
      pushUndo();
      ctx.fillStyle = drag.fg;
      drawLine(ctx, s.x, s.y, q.x, q.y, lineStamp());
      preview(null); setSizeStatus();
    },
    cancel() { preview(null); setSizeStatus(); },
  };

  let curve = null;
  function drawCurve(c, cv) {
    c.fillStyle = cv.fg;
    const st = lineStamp();
    if (!cv.c1) { drawLine(c, cv.p0.x, cv.p0.y, cv.p3.x, cv.p3.y, st); return; }
    const { p0, c1, c2, p3 } = cv;
    const len = Math.hypot(c1.x - p0.x, c1.y - p0.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(p3.x - c2.x, p3.y - c2.y);
    const steps = Math.max(8, Math.ceil(len / 2));
    let prev = p0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      const x = Math.round(u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x);
      const y = Math.round(u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y);
      drawLine(c, prev.x, prev.y, x, y, st);
      prev = { x, y };
    }
  }
  tools.curve = {
    draw() { preview(c => { if (curve) drawCurve(c, curve); }); },
    down(p) {
      if (!curve) curve = { p0: p, p3: p, c1: null, c2: null, stage: 0, fg: drag.fg };
      else if (curve.stage === 1) curve.c1 = curve.c2 = p;
      else curve.c2 = p;
      this.draw();
    },
    move(p, e) {
      if (!curve) return;
      if (curve.stage === 0) curve.p3 = e.shiftKey ? constrain(curve.p0, p, 'line') : p;
      else if (curve.stage === 1) curve.c1 = curve.c2 = p;
      else curve.c2 = p;
      this.draw();
    },
    up() {
      if (!curve) return;
      if (curve.stage === 0) {
        if (curve.p3.x === curve.p0.x && curve.p3.y === curve.p0.y) { curve = null; preview(null); return; }
        curve.stage = 1;
      } else if (curve.stage === 1) curve.stage = 2;
      else this.commit();
    },
    commit() {
      if (!curve) return;
      pushUndo();
      drawCurve(ctx, curve);
      curve = null;
      preview(null);
    },
    cancel() { curve = null; preview(null); },
    deactivate() { this.commit(); },
  };

  function shapeTool(kind) {
    return {
      down(p, e) { this.move(p, e); },
      move(p, e) {
        const s = drag.start, q = e.shiftKey ? constrain(s, p, 'square') : p, d = { fg: drag.fg, bg: drag.bg };
        this.q = q;
        preview(c => drawShape(c, kind, s.x, s.y, q.x, q.y, d));
        setSizeStatus(Math.abs(q.x - s.x) + 1, Math.abs(q.y - s.y) + 1);
      },
      up() {
        pushUndo();
        drawShape(ctx, kind, drag.start.x, drag.start.y, this.q.x, this.q.y, drag);
        preview(null); setSizeStatus();
      },
      cancel() { preview(null); setSizeStatus(); },
    };
  }
  tools.rect = shapeTool('rect');
  tools.ellipse = shapeTool('ellipse');
  tools.roundrect = shapeTool('roundrect');

  let poly = null;
  tools.polygon = {
    draw() {
      preview(c => {
        if (!poly) return;
        drawPolygon(c, this.cur && drag ? poly.pts.concat([this.cur]) : poly.pts, poly, false);
      });
    },
    down(p) {
      if (!poly) poly = { pts: [p], fg: drag.fg, bg: drag.bg };
      this.cur = p;
      this.draw();
    },
    move(p, e) {
      if (!poly) return;
      const last = poly.pts[poly.pts.length - 1];
      this.cur = e.shiftKey ? constrain(last, p, 'line') : p;
      this.draw();
    },
    up() {
      if (!poly) return;
      const pts = poly.pts, q = this.cur, last = pts[pts.length - 1];
      if (q.x !== last.x || q.y !== last.y) pts.push(q);
      const near = Math.max(1, Math.ceil(3 / state.zoom));
      if (pts.length >= 4 && Math.abs(q.x - pts[0].x) <= near && Math.abs(q.y - pts[0].y) <= near) {
        pts.pop();
        this.commit();
        return;
      }
      this.cur = null;
      this.draw();
    },
    dbl() { if (poly && poly.pts.length >= 3) this.commit(); },
    commit() {
      if (!poly) return;
      if (poly.pts.length >= 2) { pushUndo(); drawPolygon(ctx, poly.pts, poly, true); }
      poly = null;
      preview(null);
    },
    cancel() { this.cur = null; this.draw(); },
    abort() { poly = null; preview(null); },
    deactivate() { this.commit(); },
  };

  function selTool(free) {
    return {
      down(p, e) {
        if (sel && hit(sel, p)) {
          this.mode = 'move';
          this.off = { x: p.x - sel.x, y: p.y - sel.y };
          if (!sel.lifted) liftSel(e.ctrlKey);
          else if (e.ctrlKey) { pushUndo(); stampSel(ctx); }
          return;
        }
        commitSel();
        this.mode = 'make';
        this.path = [clampPix(p)];
        if (!free) { selDraft = { x: p.x, y: p.y, w: 0, h: 0 }; updateSelBox(); }
      },
      move(p, e) {
        if (this.mode === 'move') {
          if (e.shiftKey) stampSel(ctx);
          sel.x = p.x - this.off.x;
          sel.y = p.y - this.off.y;
          renderOverlay();
          return;
        }
        if (this.mode !== 'make') return;
        if (free) {
          this.path.push(clampPix(p));
          const path = this.path;
          preview(c => {
            c.fillStyle = '#000';
            for (let i = 1; i < path.length; i++) drawLine(c, path[i - 1].x, path[i - 1].y, path[i].x, path[i].y, ONE);
          });
        } else {
          selDraft = normRect(clampEdge(drag.start), clampEdge(p));
          updateSelBox();
          setSizeStatus(selDraft.w, selDraft.h);
        }
      },
      up(p) {
        if (this.mode === 'make') {
          selDraft = null;
          preview(null);
          setSizeStatus();
          if (free) makeFreeSel(this.path);
          else makeRectSel(normRect(clampEdge(drag.start), clampEdge(p)));
        }
        this.mode = null;
      },
      hover(p) { overlay.style.cursor = sel && hit(sel, p) ? 'move' : ''; },
      cancel() { selDraft = null; this.mode = null; preview(null); },
    };
  }
  tools.select = selTool(false);
  tools.freeform = selTool(true);

  // Text tool ---------------------------------------------------------------
  tools.text = {
    down(p) { selDraft = { x: p.x, y: p.y, w: 0, h: 0 }; updateSelBox(); },
    move(p) { selDraft = normRect(clampEdge(drag.start), clampEdge(p)); updateSelBox(); },
    up(p) {
      let r = normRect(clampEdge(drag.start), clampEdge(p));
      selDraft = null;
      updateSelBox();
      if (r.w < 6 || r.h < 6) {
        const s = clampPix(drag.start);
        r = { x: s.x, y: s.y, w: Math.min(180, canvas.width - s.x), h: Math.min(Math.ceil(font.size * 1.25) + 2, canvas.height - s.y) };
      }
      if (r.w < 2 || r.h < 2) return;
      startText(r);
    },
    cancel() { selDraft = null; updateSelBox(); },
    deactivate() { commitText(); },
  };
  const fontCss = (size) => `${font.italic ? 'italic ' : ''}${font.bold ? 'bold ' : ''}${size}px "${font.family}"`;
  function startText(r) {
    const ta = el('textarea', { class: 'text-edit', spellcheck: 'false' });
    textEdit = { ...r, ta };
    wrap.append(ta);
    ta.addEventListener('input', () => {
      if (ta.scrollHeight > ta.clientHeight + 1 && textEdit) {
        const need = Math.ceil(ta.scrollHeight / state.zoom);
        textEdit.h = Math.min(need, canvas.height - textEdit.y);
        styleText();
      }
    });
    ta.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); commitText(); } });
    styleText();
    setTimeout(() => ta.focus(), 0);
  }
  function styleText() {
    if (!textEdit) return;
    const z = state.zoom, { ta } = textEdit, s = ta.style;
    s.left = textEdit.x * z + 'px';
    s.top = textEdit.y * z + 'px';
    s.width = textEdit.w * z + 'px';
    s.height = textEdit.h * z + 'px';
    s.font = fontCss(font.size * z);
    s.lineHeight = font.size * 1.25 * z + 'px';
    s.textDecoration = font.underline ? 'underline' : 'none';
    s.color = state.primary;
    s.background = opts.textOpaque ? state.secondary : 'transparent';
  }
  function wrapText(c, text, maxW) {
    const lines = [];
    const breakWord = (word) => {
      let part = '';
      for (const ch of word) {
        if (part && c.measureText(part + ch).width > maxW) { lines.push(part); part = ch; } else part += ch;
      }
      return part;
    };
    for (const para of text.split('\n')) {
      let line = '';
      for (const tok of para.split(/(\s+)/)) {
        if (!tok) continue;
        if (c.measureText(line + tok).width <= maxW) { line += tok; continue; }
        if (/^\s+$/.test(tok)) { lines.push(line); line = ''; continue; }
        if (line) lines.push(line.replace(/\s+$/, ''));
        line = c.measureText(tok).width > maxW ? breakWord(tok) : tok;
      }
      lines.push(line);
    }
    return lines;
  }
  function commitText() {
    if (!textEdit) return;
    const { ta, x, y, w, h } = textEdit;
    const text = ta.value;
    textEdit = null;
    ta.remove();
    if (!text.trim()) return;
    pushUndo();
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    if (opts.textOpaque) { ctx.fillStyle = state.secondary; ctx.fillRect(x, y, w, h); }
    ctx.font = fontCss(font.size);
    ctx.fillStyle = state.primary;
    ctx.textBaseline = 'middle';
    const lh = font.size * 1.25;
    wrapText(ctx, text, w).forEach((line, i) => {
      const mid = y + i * lh + lh / 2;
      ctx.fillText(line, x, mid);
      if (font.underline && line) {
        ctx.fillRect(x, Math.round(mid + font.size * 0.42), Math.ceil(ctx.measureText(line).width), Math.max(1, Math.round(font.size / 14)));
      }
    });
    ctx.restore();
  }

  // Tool switching ------------------------------------------------------------
  const CURSORS = { pencil: [2, 13], fill: [12, 10], picker: [1, 13], magnifier: [5, 5], brush: null, airbrush: [8, 1] };
  function updateCursor() {
    const t = state.tool;
    let c = 'crosshair';
    if (t === 'text') c = 'text';
    else if (CURSORS[t]) c = `url(${TOOL_IMG[t]}) ${CURSORS[t][0]} ${CURSORS[t][1]}, crosshair`;
    overlay.dataset.cursor = c;
    overlay.style.cursor = c;
  }
  function abortTool() {
    if (drag) { tools[state.tool].cancel?.(); drag = null; }
    tools.polygon.abort();
    tools.curve.cancel();
    preview(null);
  }
  function finishTool() {
    if (drag) { tools[state.tool].cancel?.(); drag = null; }
    tools.polygon.commit();
    tools.curve.commit();
    commitText();
  }
  function setTool(id) {
    if (!tools[id]) return;
    if (id !== state.tool) {
      tools[state.tool].deactivate?.();
      commitSel();
      commitText();
      if (state.tool !== 'picker' && state.tool !== 'magnifier') state.prevTool = state.tool;
      state.tool = id;
    }
    preview(null);
    renderTools();
    renderOptions();
    updateCursor();
    $('#fontbar').hidden = id !== 'text';
  }

  // ------------------------------------------------------------ pointer input
  function evPos(e) {
    const r = overlay.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left) / state.zoom), y: Math.floor((e.clientY - r.top) / state.zoom) };
  }
  overlay.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    closeMenus();
    if (textEdit) { commitText(); if (state.tool === 'text') return; }
    if (drag) return;
    try { overlay.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    const p = evPos(e), right = e.button === 2;
    drag = {
      btn: e.button, right, start: p, last: p,
      fg: right ? state.secondary : state.primary,
      bg: right ? state.primary : state.secondary,
    };
    tools[state.tool].down?.(p, e);
  });
  overlay.addEventListener('pointermove', e => {
    const p = evPos(e);
    setCoords(inBounds(p) ? p : null);
    if (drag) {
      const other = drag.btn === 0 ? 2 : 1;
      if (e.buttons & other) { // pressing the other button cancels, like the classics
        tools[state.tool].cancel?.();
        drag = null;
        return;
      }
      tools[state.tool].move?.(p, e);
      if (drag) drag.last = p;
    } else {
      tools[state.tool].hover?.(p, e);
      if (!tools[state.tool].hover) overlay.style.cursor = overlay.dataset.cursor || 'crosshair';
    }
  });
  overlay.addEventListener('pointerup', e => {
    if (!drag || e.button !== drag.btn) return;
    const p = evPos(e);
    tools[state.tool].up?.(p, e);
    drag = null;
  });
  overlay.addEventListener('pointercancel', () => { if (drag) { tools[state.tool].cancel?.(); drag = null; } });
  overlay.addEventListener('pointerleave', () => { if (!drag) { tools[state.tool].leave?.(); setCoords(null); } });
  overlay.addEventListener('dblclick', e => tools[state.tool].dbl?.(evPos(e), e));
  document.addEventListener('contextmenu', e => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
  workspace.addEventListener('wheel', e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const levels = [1, 2, 4, 6, 8];
    const i = levels.indexOf(state.zoom);
    const next = levels[clamp((i < 0 ? 0 : i) + (e.deltaY < 0 ? 1 : -1), 0, levels.length - 1)];
    if (next !== state.zoom) setZoom(next);
  }, { passive: false });

  // Canvas resize handles
  for (const h of document.querySelectorAll('.handle')) {
    h.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      h.setPointerCapture(e.pointerId);
      const dir = h.dataset.dir, ghost = $('#resize-ghost'), r0 = wrap.getBoundingClientRect();
      let nw = canvas.width, nh = canvas.height;
      const upd = () => {
        ghost.style.width = nw * state.zoom + 'px';
        ghost.style.height = nh * state.zoom + 'px';
        setSizeStatus(nw, nh);
      };
      ghost.style.display = 'block';
      upd();
      const mv = ev => {
        if (dir !== 'b') nw = clamp(Math.round((ev.clientX - r0.left) / state.zoom), 1, MAX_DIM);
        if (dir !== 'r') nh = clamp(Math.round((ev.clientY - r0.top) / state.zoom), 1, MAX_DIM);
        upd();
      };
      const up = () => {
        h.removeEventListener('pointermove', mv);
        h.removeEventListener('pointerup', up);
        ghost.style.display = 'none';
        setSizeStatus();
        if (nw !== canvas.width || nh !== canvas.height) {
          finishTool(); commitSel();
          pushUndo();
          resizeImage(nw, nh);
        }
      };
      h.addEventListener('pointermove', mv);
      h.addEventListener('pointerup', up);
    });
  }

  // ------------------------------------------------------------ toolbox UI
  const TOOL_IMG = {};
  for (const t of TOOLS) TOOL_IMG[t.id] = pix(ICONS[t.id]);
  function renderTools() {
    const box = $('#tools');
    if (!box.children.length) {
      for (const t of TOOLS) {
        const b = el('button', { class: 'tool', title: t.name, 'data-id': t.id, tabindex: '-1' },
          el('img', { src: TOOL_IMG[t.id], alt: '', draggable: 'false' }));
        b.addEventListener('click', () => setTool(t.id));
        b.addEventListener('mouseenter', () => status(t.hint));
        b.addEventListener('mouseleave', () => status());
        box.append(b);
      }
    }
    for (const b of box.children) b.classList.toggle('active', b.dataset.id === state.tool);
  }

  function optCanvas(w, h, draw, selected) {
    const c = newCanvas(w, h);
    draw(c.getContext('2d'), selected ? '#ffffff' : '#000000', selected);
    return c;
  }
  function drawOpaqueIcon(x, fg, opaque) {
    if (opaque) { x.fillStyle = '#ffffff'; x.fillRect(3, 2, 28, 17); outlineRect(x, 3, 2, 28, 17, fg); }
    x.fillStyle = '#ff0000'; x.fillRect(7, 5, 9, 8);
    x.fillStyle = '#0000ff'; x.fillRect(17, 9, 10, 7);
    x.fillStyle = '#ffff00'; x.fillRect(12, 10, 7, 6);
  }
  function seededDots(x, r, fg) {
    let seed = r * 97;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    x.fillStyle = fg;
    const cx = 17, cy = r + 1;
    for (let i = 0; i < r * 5; i++) {
      const a = rnd() * Math.PI * 2, d = r * Math.sqrt(rnd());
      x.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), 1, 1);
    }
  }
  function renderOptions() {
    const box = $('#tool-options');
    box.innerHTML = '';
    box.className = '';
    const t = state.tool;
    const add = (items) => {
      for (const it of items) {
        const d = el('div', { class: 'opt' + (it.sel ? ' sel' : '') });
        d.append(optCanvas(it.w, it.h, it.draw, it.sel));
        d.addEventListener('click', () => { it.pick(); renderOptions(); styleText(); renderOverlay(); });
        box.append(d);
      }
    };
    if (t === 'select' || t === 'freeform' || t === 'text') {
      const key = t === 'text' ? 'textOpaque' : 'selTransparent';
      const isOpaque = t === 'text' ? opts.textOpaque : !opts.selTransparent;
      add([
        { w: 34, h: 21, sel: isOpaque, draw: (x, fg) => drawOpaqueIcon(x, fg, true), pick: () => { opts[key] = t === 'text'; } },
        { w: 34, h: 21, sel: !isOpaque, draw: (x, fg) => drawOpaqueIcon(x, fg, false), pick: () => { opts[key] = t !== 'text'; } },
      ]);
    } else if (t === 'eraser') {
      add([4, 6, 8, 10].map(s => ({
        w: 34, h: 13, sel: opts.eraser === s,
        draw: (x, fg) => { x.fillStyle = fg; x.fillRect(17 - s / 2, 6 - s / 2 + 0.5 | 0, s, s); },
        pick: () => { opts.eraser = s; },
      })));
    } else if (t === 'magnifier') {
      add([1, 2, 4, 6, 8].map(z => ({
        w: 34, h: 11, sel: opts.mag === z,
        draw: (x, fg) => { x.fillStyle = fg; x.font = '9px Tahoma, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(z + 'x', 17, 6); },
        pick: () => { opts.mag = z; },
      })));
    } else if (t === 'brush') {
      box.className = 'grid3';
      const items = [];
      for (const shape of ['circle', 'square', 'slash', 'backslash']) {
        for (const size of [8, 5, 2]) {
          items.push({
            w: 12, h: 12, sel: opts.brush.shape === shape && opts.brush.size === size,
            draw: (x, fg) => { x.fillStyle = fg; stamp(x, getStamp(shape, size), 6, 6); },
            pick: () => { opts.brush = { shape, size }; },
          });
        }
      }
      add(items);
    } else if (t === 'airbrush') {
      add(AIR_SIZES.map(r => ({
        w: 34, h: Math.min(2 * r + 3, 26), sel: opts.air === r,
        draw: (x, fg) => seededDots(x, Math.min(r, 11), fg),
        pick: () => { opts.air = r; },
      })));
    } else if (t === 'line' || t === 'curve') {
      add([1, 2, 3, 4, 5].map(n => ({
        w: 34, h: 11, sel: opts.lineWidth === n,
        draw: (x, fg) => { x.fillStyle = fg; x.fillRect(4, 5 - Math.floor(n / 2), 26, n); },
        pick: () => { opts.lineWidth = n; },
      })));
    } else if (['rect', 'polygon', 'ellipse', 'roundrect'].includes(t)) {
      add([0, 1, 2].map(m => ({
        w: 34, h: 18, sel: opts.fill === m,
        draw: (x, fg, s) => {
          const gray = s ? '#c0c0c0' : '#808080';
          if (m > 0) { x.fillStyle = gray; x.fillRect(5, 3, 24, 12); }
          if (m < 2) outlineRect(x, 5, 3, 24, 12, fg);
        },
        pick: () => { opts.fill = m; },
      })));
    }
  }

  // --------------------------------------------------------------- colour box
  function setPrimary(c) { state.primary = c; renderCurColors(); styleText(); }
  function setSecondary(c) { state.secondary = c; renderCurColors(); styleText(); if (sel && opts.selTransparent) renderOverlay(); }
  function renderCurColors() {
    $('#cur-primary').style.background = state.primary;
    $('#cur-secondary').style.background = state.secondary;
  }
  function renderPalette() {
    const pal = $('#palette');
    pal.innerHTML = '';
    palette.forEach((c, i) => {
      const sw = el('div', { class: 'swatch' });
      sw.style.backgroundColor = c;
      sw.addEventListener('mousedown', e => {
        if (e.button === 0) setPrimary(palette[i]);
        else if (e.button === 2) setSecondary(palette[i]);
      });
      sw.addEventListener('dblclick', () => editColors(i));
      sw.addEventListener('mouseenter', () => status('Click to pick the foreground colour, right-click for the background colour. Double-click to edit.'));
      sw.addEventListener('mouseleave', () => status());
      pal.append(sw);
    });
  }

  // -------------------------------------------------------------------- dialogs
  function dialog({ title, body, buttons }) {
    return new Promise(resolve => {
      const back = el('div', { class: 'modal-back' });
      const win = el('div', { class: 'window dialog' });
      const cancelValue = (buttons.find(b => b.cancel) || {}).value ?? null;
      const closeBtn = el('button', { class: 'tbtn tclose', tabindex: '-1' }, glyph('close'));
      closeBtn.addEventListener('click', () => done(cancelValue));
      const tb = el('div', { class: 'titlebar' }, el('span', { class: 'title-text', text: title }), closeBtn);
      const row = el('div', { class: 'dlg-buttons' });
      let defBtn = null;
      for (const b of buttons) {
        const be = el('button', { class: 'btn', text: b.label });
        be.addEventListener('click', () => { if (b.validate && b.validate() === false) return; done(b.value); });
        if (b.def) defBtn = be;
        row.append(be);
      }
      win.append(tb, el('div', { class: 'dlg-body' }, body, row));
      back.append(win);
      document.body.append(back);
      const r = win.getBoundingClientRect();
      win.style.left = Math.max(0, (innerWidth - r.width) / 2) + 'px';
      win.style.top = Math.max(0, (innerHeight - r.height) / 2.4) + 'px';
      tb.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        const sx = e.clientX - win.offsetLeft, sy = e.clientY - win.offsetTop;
        tb.setPointerCapture(e.pointerId);
        const mv = ev => { win.style.left = ev.clientX - sx + 'px'; win.style.top = Math.max(0, ev.clientY - sy) + 'px'; };
        const up = () => { tb.removeEventListener('pointermove', mv); tb.removeEventListener('pointerup', up); };
        tb.addEventListener('pointermove', mv);
        tb.addEventListener('pointerup', up);
      });
      const onKey = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(cancelValue); }
        else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.stopPropagation(); defBtn?.click(); }
      };
      document.addEventListener('keydown', onKey, true);
      function done(v) { document.removeEventListener('keydown', onKey, true); back.remove(); resolve(v); }
      const first = body.querySelector('input[type=number], input[type=text], select') || defBtn;
      first?.focus();
      if (first?.select) first.select();
    });
  }
  const OK_CANCEL = [{ label: 'OK', value: 'ok', def: true }, { label: 'Cancel', value: null, cancel: true }];
  let radioSeq = 0;
  function radio(name, value, label, checked) {
    return el('label', { class: 'radio' }, el('input', { type: 'radio', name, value, checked: !!checked }), label);
  }
  function alertBox(text) {
    return dialog({
      title: APP_NAME,
      body: el('div', { class: 'msg' }, el('img', { class: 'msg-icon', src: pix(GLYPHS.warn, 2), alt: '' }), el('div', { text })),
      buttons: [{ label: 'OK', value: 'ok', def: true, cancel: true }],
    });
  }
  function askSave() {
    return dialog({
      title: APP_NAME,
      body: el('div', { class: 'msg' }, el('img', { class: 'msg-icon', src: pix(GLYPHS.warn, 2), alt: '' }), el('div', { text: `Save changes to ${doc.name}?` })),
      buttons: [{ label: 'Yes', value: 'yes', def: true }, { label: 'No', value: 'no' }, { label: 'Cancel', value: 'cancel', cancel: true }],
    });
  }
  function numInput(value, min, max) { return el('input', { type: 'number', value: String(value), min: String(min), max: String(max) }); }

  // ----------------------------------------------------------------- image ops
  const ops = {
    flipH(s) { const c = newCanvas(s.width, s.height), x = c.getContext('2d'); x.translate(s.width, 0); x.scale(-1, 1); x.drawImage(s, 0, 0); return c; },
    flipV(s) { const c = newCanvas(s.width, s.height), x = c.getContext('2d'); x.translate(0, s.height); x.scale(1, -1); x.drawImage(s, 0, 0); return c; },
    rotate(s, deg) {
      const quarter = deg === 90 || deg === 270;
      const c = quarter ? newCanvas(s.height, s.width) : newCanvas(s.width, s.height), x = c.getContext('2d');
      x.translate(c.width / 2, c.height / 2);
      x.rotate(deg * Math.PI / 180);
      x.drawImage(s, -s.width / 2, -s.height / 2);
      return c;
    },
    invert(s) {
      const c = copyCanvas(s), x = c.getContext('2d'), img = x.getImageData(0, 0, c.width, c.height), d = img.data;
      for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
      x.putImageData(img, 0, 0);
      return c;
    },
    stretch(s, px, py) {
      const w = clamp(Math.round(s.width * px / 100), 1, MAX_DIM), h = clamp(Math.round(s.height * py / 100), 1, MAX_DIM);
      const c = newCanvas(w, h);
      c.getContext('2d').drawImage(s, 0, 0, w, h);
      return c;
    },
    skew(s, ax, ay, bg) {
      let cur = s;
      if (ax) {
        const t = Math.tan(ax * Math.PI / 180), extra = Math.ceil(Math.abs(cur.height * t));
        const c = newCanvas(Math.min(cur.width + extra, MAX_DIM), cur.height), x = c.getContext('2d');
        if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
        x.setTransform(1, 0, t, 1, t < 0 ? extra : 0, 0);
        x.drawImage(cur, 0, 0);
        cur = c;
      }
      if (ay) {
        const t = Math.tan(ay * Math.PI / 180), extra = Math.ceil(Math.abs(cur.width * t));
        const c = newCanvas(cur.width, Math.min(cur.height + extra, MAX_DIM)), x = c.getContext('2d');
        if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
        x.setTransform(1, t, 0, 1, 0, t < 0 ? extra : 0);
        x.drawImage(cur, 0, 0);
        cur = c;
      }
      return cur;
    },
  };
  function transform(fn) {
    finishTool();
    if (sel) {
      if (!sel.lifted) liftSel(false); else pushUndo();
      const out = fn(sel.img, null);
      sel = { x: sel.x, y: sel.y, w: out.width, h: out.height, img: out, mask: null, lifted: true };
      renderOverlay();
    } else {
      pushUndo();
      const out = fn(copyCanvas(canvas), state.secondary);
      setSize(out.width, out.height);
      ctx.fillStyle = state.secondary;
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(out, 0, 0);
      renderOverlay();
    }
  }
  async function flipRotateDialog() {
    const n = 'fr' + (++radioSeq), a = 'ang' + radioSeq;
    const body = el('fieldset', {}, el('legend', { text: 'Flip or rotate' }),
      radio(n, 'flipH', 'Flip horizontal', true), radio(n, 'flipV', 'Flip vertical'), radio(n, 'rot', 'Rotate by angle'),
      el('div', { class: 'indent' }, radio(a, '90', '90°', true), radio(a, '180', '180°'), radio(a, '270', '270°')));
    if (await dialog({ title: 'Flip and Rotate', body, buttons: OK_CANCEL }) !== 'ok') return;
    const mode = body.querySelector(`input[name=${n}]:checked`).value;
    if (mode === 'flipH') transform(ops.flipH);
    else if (mode === 'flipV') transform(ops.flipV);
    else { const deg = +body.querySelector(`input[name=${a}]:checked`).value; transform(s => ops.rotate(s, deg)); }
  }
  async function stretchSkewDialog() {
    const sx = numInput(100, 1, 500), sy = numInput(100, 1, 500), kx = numInput(0, -89, 89), ky = numInput(0, -89, 89);
    const body = el('div', {},
      el('fieldset', {}, el('legend', { text: 'Stretch' }),
        el('div', { class: 'form-grid' }, 'Horizontal:', sx, '%', 'Vertical:', sy, '%')),
      el('fieldset', {}, el('legend', { text: 'Skew' }),
        el('div', { class: 'form-grid' }, 'Horizontal:', kx, 'Degrees', 'Vertical:', ky, 'Degrees')));
    const valid = () => {
      const ok = [sx, sy].every(i => +i.value >= 1 && +i.value <= 500) && [kx, ky].every(i => Math.abs(+i.value) <= 89 && i.value !== '');
      if (!ok) alertBox('Stretch must be between 1 and 500 percent and skew between -89 and 89 degrees.');
      return ok;
    };
    if (await dialog({ title: 'Stretch and Skew', body, buttons: [{ ...OK_CANCEL[0], validate: valid }, OK_CANCEL[1]] }) !== 'ok') return;
    const px = +sx.value, py = +sy.value, ax = +kx.value, ay = +ky.value;
    if (px !== 100 || py !== 100) transform(s => ops.stretch(s, px, py));
    if (ax || ay) transform((s, bg) => ops.skew(s, ax, ay, bg));
  }
  async function attributesDialog() {
    finishTool(); commitSel();
    const w = numInput(canvas.width, 1, MAX_DIM), h = numInput(canvas.height, 1, MAX_DIM);
    const body = el('div', {},
      el('div', { class: 'form-grid' }, 'Width:', w, 'pixels', 'Height:', h, 'pixels'),
      el('p', { text: doc.path ? `File: ${doc.path}` : 'File not saved yet.', style: 'color:#404040;max-width:300px;overflow-wrap:anywhere' }));
    const def = el('button', { class: 'btn', text: 'Default' });
    def.addEventListener('click', () => { w.value = DEFAULT_W; h.value = DEFAULT_H; });
    body.append(def);
    const valid = () => {
      const ok = [w, h].every(i => Number.isInteger(+i.value) && +i.value >= 1 && +i.value <= MAX_DIM);
      if (!ok) alertBox(`Width and height must be whole numbers between 1 and ${MAX_DIM}.`);
      return ok;
    };
    if (await dialog({ title: 'Attributes', body, buttons: [{ ...OK_CANCEL[0], validate: valid }, OK_CANCEL[1]] }) !== 'ok') return;
    const nw = +w.value, nh = +h.value;
    if (nw === canvas.width && nh === canvas.height) return;
    pushUndo();
    resizeImage(nw, nh);
  }
  async function customZoomDialog() {
    const n = 'z' + (++radioSeq);
    const body = el('fieldset', {}, el('legend', { text: 'Zoom to' }),
      ...[1, 2, 4, 6, 8].map(z => radio(n, String(z), `${z * 100}%`, state.zoom === z)));
    if (await dialog({ title: 'Custom Zoom', body, buttons: OK_CANCEL }) !== 'ok') return;
    const c = body.querySelector(`input[name=${n}]:checked`);
    if (c) setZoom(+c.value);
  }
  async function editColors(index) {
    const idx = typeof index === 'number' ? index : palette.indexOf(state.primary);
    let current = idx >= 0 ? palette[idx] : state.primary;
    const prevBox = el('div', { class: 'color-preview' });
    const rIn = numInput(0, 0, 255), gIn = numInput(0, 0, 255), bIn = numInput(0, 0, 255);
    const native = el('input', { type: 'color', class: 'color-native' });
    const hexIn = el('input', { type: 'text', style: 'width:64px' });
    const setCur = (c, from) => {
      current = c.toLowerCase();
      prevBox.style.background = current;
      const { r, g, b } = hexToRgb(current);
      if (from !== 'rgb') { rIn.value = r; gIn.value = g; bIn.value = b; }
      if (from !== 'hex') hexIn.value = current;
      if (from !== 'native') native.value = current;
      for (const cell of body.querySelectorAll('.cg')) cell.classList.toggle('sel', cell.dataset.c === current);
    };
    const grid = (colors, onPick) => el('div', { class: 'color-grid' }, colors.map((c, i) => {
      const cell = el('div', { class: 'cg', 'data-c': c });
      cell.style.background = c;
      cell.addEventListener('click', () => onPick(c, i));
      return cell;
    }));
    let customSlot = 0;
    const customGrid = grid(customColors, (c, i) => { customSlot = i; setCur(c); });
    const addCustom = el('button', { class: 'btn', text: 'Add to Custom Colors' });
    addCustom.addEventListener('click', () => {
      customColors[customSlot] = current;
      const cell = customGrid.children[customSlot];
      cell.style.background = current; cell.dataset.c = current;
      customSlot = (customSlot + 1) % 16;
      saveColors();
    });
    const fromRgb = () => setCur(rgbToHex(clamp(+rIn.value | 0, 0, 255), clamp(+gIn.value | 0, 0, 255), clamp(+bIn.value | 0, 0, 255)), 'rgb');
    for (const i of [rIn, gIn, bIn]) i.addEventListener('input', fromRgb);
    hexIn.addEventListener('input', () => { if (/^#?[0-9a-f]{6}$/i.test(hexIn.value)) setCur('#' + hexIn.value.replace('#', ''), 'hex'); });
    native.addEventListener('input', () => setCur(native.value, 'native'));
    const body = el('div', { class: 'colors-dlg' },
      el('div', {}, el('div', { text: 'Basic colors:', style: 'margin-bottom:4px' }), grid(BASIC_COLORS, c => setCur(c)),
        el('div', { text: 'Custom colors:', style: 'margin:8px 0 4px' }), customGrid),
      el('div', {}, el('div', { text: 'Color:', style: 'margin-bottom:4px' }), prevBox,
        el('div', { class: 'rgb-grid' }, 'Red:', rIn, 'Green:', gIn, 'Blue:', bIn, 'Hex:', hexIn, 'Picker:', native),
        el('div', { style: 'margin-top:8px' }, addCustom)));
    setCur(current);
    if (await dialog({ title: 'Edit Colors', body, buttons: OK_CANCEL }) !== 'ok') return;
    if (idx >= 0) { palette[idx] = current; renderPalette(); saveColors(); }
    setPrimary(current);
  }
  function helpDialog() {
    const body = el('div', { class: 'help' },
      el('h3', { text: `Welcome to ${APP_NAME}` }),
      el('p', { text: 'Pick a tool from the toolbox on the left, then draw on the white canvas. The box under the toolbox shows options for the current tool.' }),
      el('h3', { text: 'Colours' }),
      el('p', { text: 'Left-click a colour to make it the foreground colour; right-click for the background colour. Drawing with the right mouse button uses the background colour. Double-click a swatch to change it.' }),
      el('h3', { text: 'Tools' }),
      ...TOOLS.map(t => el('p', {}, el('b', { text: t.name + ': ' }), t.hint)),
      el('h3', { text: 'Selections' }),
      el('p', { text: 'Drag a selection to move it. Hold Ctrl while dragging to copy, or Shift to leave a trail. Choose transparent mode in the options box to make the background colour see-through.' }),
      el('h3', { text: 'Canvas size' }),
      el('p', { text: 'Drag the small blue handles at the edges of the picture, or use Image > Attributes.' }),
      el('h3', { text: 'Keyboard' }),
      el('p', { text: 'Ctrl+Z undo, Ctrl+Y redo, Ctrl+X/C/V cut, copy, paste, Del clear selection, Ctrl+A select all, Ctrl+wheel zoom, Esc cancel.' }));
    return dialog({ title: `${APP_NAME} Help`, body, buttons: [{ label: 'Close', value: null, def: true, cancel: true }] });
  }
  function aboutDialog() {
    const body = el('div', { class: 'about' },
      el('img', { src: '../assets/icon.png', alt: '' }),
      el('div', {},
        el('b', { text: APP_NAME }), el('br'), `Version ${VERSION}`, el('br'),
        'A retro pixel paint program.', el('hr'),
        'Made with love for doodling, pixel art and memories.', el('br'),
        'Open source under the MIT License.'));
    return dialog({ title: `About ${APP_NAME}`, body, buttons: [{ label: 'OK', value: null, def: true, cancel: true }] });
  }

  // ----------------------------------------------------------------- file ops
  function setTitle() {
    const t = `${doc.name} - ${APP_NAME}`;
    document.title = t;
    $('#title-text').textContent = t;
  }
  const baseName = p => p.split(/[\\/]/).pop();
  async function confirmDiscard() {
    if (!doc.dirty) return true;
    const r = await askSave();
    if (r === 'cancel' || r == null) return false;
    if (r === 'yes') return await fileSave();
    return true;
  }
  function resetDoc(path, name) {
    undoStack.length = 0;
    redoStack.length = 0;
    sel = null;
    doc.path = path;
    doc.name = name;
    doc.dirty = false;
    setTitle();
    renderOverlay();
  }
  async function fileNew() {
    finishTool();
    if (!await confirmDiscard()) return;
    sel = null;
    setSize(canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    resetDoc(null, 'untitled');
  }
  async function openFromDataUrl(url, path, name) {
    let img;
    try { img = await loadImage(url); } catch (e) { alertBox(`${name || 'This file'} is not a picture ${APP_NAME} can open.`); return; }
    finishTool();
    sel = null;
    setSize(clamp(img.naturalWidth, 1, MAX_DIM), clamp(img.naturalHeight, 1, MAX_DIM));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    resetDoc(path || null, name || (path ? baseName(path) : 'untitled'));
  }
  async function pickFileBrowser() {
    const input = $('#file-input');
    input.value = '';
    return new Promise(res => {
      input.onchange = async () => {
        const f = input.files[0];
        res(f ? { path: null, name: f.name, dataUrl: await readAsDataURL(f) } : null);
      };
      input.click();
    });
  }
  async function fileOpen() {
    finishTool();
    if (!await confirmDiscard()) return;
    const f = api ? await api.openImage() : await pickFileBrowser();
    if (f && f.error) { alertBox(f.error); return; }
    if (f) await openFromDataUrl(f.dataUrl, f.path, f.name);
  }
  function flatten(src, bg = '#ffffff') {
    const c = newCanvas(src.width, src.height), x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(src, 0, 0);
    return c;
  }
  function encodeBMP(c) {
    const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
    const rowSize = Math.ceil(w * 3 / 4) * 4, size = 54 + rowSize * h;
    const buf = new ArrayBuffer(size), v = new DataView(buf), u = new Uint8Array(buf);
    u[0] = 0x42; u[1] = 0x4d;
    v.setUint32(2, size, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true);
    v.setInt32(18, w, true); v.setInt32(22, h, true); v.setUint16(26, 1, true); v.setUint16(28, 24, true);
    v.setUint32(34, rowSize * h, true); v.setInt32(38, 2835, true); v.setInt32(42, 2835, true);
    for (let y = 0; y < h; y++) {
      const row = 54 + (h - 1 - y) * rowSize;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, o = row + x * 3;
        u[o] = d[i + 2]; u[o + 1] = d[i + 1]; u[o + 2] = d[i];
      }
    }
    return u;
  }
  function u8ToB64(u) {
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const extOf = p => (p.match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
  function encodeImage(c, ext) {
    if (ext === 'bmp') return { b64: u8ToB64(encodeBMP(flatten(c))), mime: 'image/bmp' };
    if (ext === 'jpg' || ext === 'jpeg') return { b64: flatten(c).toDataURL('image/jpeg', 0.92).split(',')[1], mime: 'image/jpeg' };
    return { b64: c.toDataURL('image/png').split(',')[1], mime: 'image/png' };
  }
  function downloadImage(c, name) {
    const ext = extOf(name) || 'png';
    const { b64, mime } = encodeImage(c, ext);
    const a = el('a', { href: `data:${mime};base64,${b64}`, download: extOf(name) ? name : name + '.png' });
    document.body.append(a); a.click(); a.remove();
  }
  async function writeImage(c, path) {
    let p = path;
    if (!['png', 'bmp', 'jpg', 'jpeg'].includes(extOf(p))) p += '.png';
    const { b64 } = encodeImage(c, extOf(p));
    const r = await api.writeFile(p, b64);
    if (r && r.error) { await alertBox(r.error); return null; }
    return p;
  }
  async function fileSave() {
    finishTool(); commitSel();
    if (!api) { downloadImage(canvas, doc.name.includes('.') ? doc.name : doc.name + '.png'); setDirty(false); return true; }
    if (!doc.path) return fileSaveAs();
    const p = await writeImage(canvas, doc.path);
    if (!p) return false;
    setDirty(false);
    return true;
  }
  async function fileSaveAs() {
    finishTool(); commitSel();
    if (!api) return fileSave();
    const target = await api.saveDialog(doc.path || (extOf(doc.name) ? doc.name : doc.name + '.png'));
    if (!target) return false;
    const p = await writeImage(canvas, target);
    if (!p) return false;
    doc.path = p;
    doc.name = baseName(p);
    setDirty(false);
    setTitle();
    return true;
  }
  function filePrint() {
    finishTool(); commitSel();
    const img = $('#print-img');
    img.onload = () => { img.onload = null; window.print(); };
    img.src = canvas.toDataURL('image/png');
  }
  function exitApp() { if (api) api.win('close'); else window.close(); }

  // ----------------------------------------------------------------- edit ops
  async function copySel() {
    if (!sel) return false;
    const c = sel.img;
    internalClip = c;
    try {
      if (api) await api.clipWrite(c.toDataURL('image/png'));
      else {
        const blob = await new Promise(r => c.toBlob(r));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }
    } catch { /* internal clipboard still works */ }
    return true;
  }
  function clearSelection() {
    if (!sel) return;
    if (!sel.lifted) liftSel(false); else pushUndo();
    sel = null;
    renderOverlay();
  }
  async function cutSel() { if (await copySel()) clearSelection(); }
  async function readClipboardImage() {
    try {
      if (api) { const url = await api.clipRead(); if (url) return await loadImage(url); }
      else {
        for (const item of await navigator.clipboard.read()) {
          const type = item.types.find(t => t.startsWith('image/'));
          if (type) return await loadImage(URL.createObjectURL(await item.getType(type)));
        }
      }
    } catch { /* fall through */ }
    return internalClip;
  }
  function pasteImage(src) {
    finishTool();
    if (state.tool !== 'select' && state.tool !== 'freeform') setTool('select');
    commitSel();
    const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
    const c = newCanvas(w, h);
    c.getContext('2d').drawImage(src, 0, 0);
    pushUndo();
    if (w > canvas.width || h > canvas.height) resizeImage(Math.max(w, canvas.width), Math.max(h, canvas.height));
    const vx = clamp(Math.floor(workspace.scrollLeft / state.zoom), 0, Math.max(0, canvas.width - w));
    const vy = clamp(Math.floor(workspace.scrollTop / state.zoom), 0, Math.max(0, canvas.height - h));
    sel = { x: vx, y: vy, w, h, img: c, mask: null, lifted: true };
    renderOverlay();
  }
  async function paste() {
    const img = await readClipboardImage();
    if (img) pasteImage(img);
  }
  function selectAll() {
    finishTool();
    setTool('select');
    commitSel();
    makeRectSel({ x: 0, y: 0, w: canvas.width, h: canvas.height });
  }
  async function copyTo() {
    if (!sel) return;
    if (!api) { downloadImage(sel.img, 'selection.png'); return; }
    const target = await api.saveDialog('selection.png');
    if (target) await writeImage(sel.img, target);
  }
  async function pasteFrom() {
    const f = api ? await api.openImage() : await pickFileBrowser();
    if (!f) return;
    if (f.error) { alertBox(f.error); return; }
    try { pasteImage(await loadImage(f.dataUrl)); } catch { alertBox('That file is not a picture.'); }
  }
  function clearImage() {
    finishTool();
    pushUndo();
    sel = null;
    ctx.fillStyle = state.secondary;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    renderOverlay();
  }

  // ---------------------------------------------------------------- view ops
  const view = { toolbox: true, colorbox: true, statusbar: true };
  function toggleView(k) {
    view[k] = !view[k];
    $('#' + k).style.display = view[k] ? '' : 'none';
  }
  function toggleGrid() { state.showGrid = !state.showGrid; applyZoom(); }
  function viewBitmap() {
    finishTool();
    const c = copyCanvas(canvas);
    if (sel && sel.lifted) c.getContext('2d').drawImage(selImage(), sel.x, sel.y);
    c.style.imageRendering = 'pixelated';
    const v = el('div', { class: 'view-bitmap' }, c);
    document.body.append(v);
    const close = e => { e.preventDefault(); e.stopPropagation(); v.remove(); document.removeEventListener('keydown', close, true); };
    v.addEventListener('mousedown', close);
    document.addEventListener('keydown', close, true);
  }

  // -------------------------------------------------------------------- menus
  const hasSel = () => !!sel;
  const MENUS = [
    { label: '&File', items: [
      { label: '&New', key: 'Ctrl+N', act: fileNew, hint: 'Creates a new picture.' },
      { label: '&Open...', key: 'Ctrl+O', act: fileOpen, hint: 'Opens an existing picture.' },
      { label: '&Save', key: 'Ctrl+S', act: fileSave, hint: 'Saves the picture.' },
      { label: 'Save &As...', act: fileSaveAs, hint: 'Saves the picture with a new name or format (PNG, BMP, JPEG).' },
      '-',
      { label: '&Print...', key: 'Ctrl+P', act: filePrint, hint: 'Prints the picture.' },
      '-',
      { label: 'E&xit', key: 'Alt+F4', act: exitApp, hint: `Quits ${APP_NAME}.` },
    ] },
    { label: '&Edit', items: [
      { label: '&Undo', key: 'Ctrl+Z', act: undo, enabled: () => undoStack.length > 0, hint: 'Undoes the last action.' },
      { label: '&Repeat', key: 'Ctrl+Y', act: redo, enabled: () => redoStack.length > 0, hint: 'Redoes the last undone action.' },
      '-',
      { label: 'Cu&t', key: 'Ctrl+X', act: cutSel, enabled: hasSel, hint: 'Cuts the selection to the clipboard.' },
      { label: '&Copy', key: 'Ctrl+C', act: copySel, enabled: hasSel, hint: 'Copies the selection to the clipboard.' },
      { label: '&Paste', key: 'Ctrl+V', act: paste, hint: 'Pastes a picture from the clipboard.' },
      { label: 'C&lear Selection', key: 'Del', act: clearSelection, enabled: hasSel, hint: 'Deletes the selection.' },
      { label: 'Select &All', key: 'Ctrl+A', act: selectAll, hint: 'Selects the whole picture.' },
      '-',
      { label: 'C&opy To...', act: copyTo, enabled: hasSel, hint: 'Saves the selection to a file.' },
      { label: 'Paste &From...', act: pasteFrom, hint: 'Pastes a picture file as a selection.' },
    ] },
    { label: '&View', items: [
      { label: '&Tool Box', key: 'Ctrl+T', act: () => toggleView('toolbox'), checked: () => view.toolbox, hint: 'Shows or hides the tool box.' },
      { label: '&Color Box', key: 'Ctrl+L', act: () => toggleView('colorbox'), checked: () => view.colorbox, hint: 'Shows or hides the color box.' },
      { label: '&Status Bar', act: () => toggleView('statusbar'), checked: () => view.statusbar, hint: 'Shows or hides the status bar.' },
      '-',
      { label: '&Zoom', hint: 'Changes the magnification.', items: [
        { label: '&Normal Size', key: 'Ctrl+PgUp', act: () => setZoom(1), checked: () => state.zoom === 1 },
        { label: '&Large Size', key: 'Ctrl+PgDn', act: () => setZoom(4), checked: () => state.zoom === 4 },
        { label: 'C&ustom...', act: customZoomDialog },
        '-',
        { label: 'Show &Grid', key: 'Ctrl+G', act: toggleGrid, checked: () => state.showGrid, enabled: () => state.zoom >= 4, hint: 'Shows a pixel grid when zoomed in.' },
      ] },
      { label: '&View Bitmap', key: 'Ctrl+F', act: viewBitmap, hint: 'Shows the whole picture full-window. Click to return.' },
    ] },
    { label: '&Image', items: [
      { label: '&Flip/Rotate...', key: 'Ctrl+R', act: flipRotateDialog, hint: 'Flips or rotates the picture or selection.' },
      { label: '&Stretch/Skew...', key: 'Ctrl+W', act: stretchSkewDialog, hint: 'Stretches or skews the picture or selection.' },
      { label: '&Invert Colors', key: 'Ctrl+I', act: () => transform(ops.invert), hint: 'Inverts the colours of the picture or selection.' },
      { label: '&Attributes...', key: 'Ctrl+E', act: attributesDialog, hint: 'Changes the size of the picture.' },
      { label: '&Clear Image', key: 'Ctrl+Shift+N', act: clearImage, hint: 'Fills the picture with the background colour.' },
      { label: '&Draw Opaque', act: () => { opts.selTransparent = !opts.selTransparent; renderOptions(); renderOverlay(); }, checked: () => !opts.selTransparent, hint: 'Toggles transparent selections.' },
    ] },
    { label: '&Colors', items: [
      { label: '&Edit Colors...', act: () => editColors(), hint: 'Creates a new colour.' },
      { label: '&Reset Palette', act: () => { palette = DEFAULT_PALETTE.slice(); renderPalette(); saveColors(); }, hint: 'Restores the default colour box.' },
    ] },
    { label: '&Help', items: [
      { label: '&Help Topics', key: 'F1', act: helpDialog, hint: 'Shows help.' },
      '-',
      { label: `&About ${APP_NAME}`, act: aboutDialog, hint: 'Shows version information.' },
    ] },
  ];
  const accelHtml = label => escapeHtml(label).replace(/&amp;(.)/, '<u>$1</u>');
  const accelChar = label => { const m = label.match(/&(.)/); return m ? m[1].toLowerCase() : ''; };
  let openMenu = null, dropdowns = [];
  function closeMenus() {
    for (const d of dropdowns) d.el.remove();
    dropdowns = [];
    if (openMenu !== null) MENUS[openMenu].el.classList.remove('open');
    openMenu = null;
    status();
  }
  function buildMenus() {
    const bar = $('#menubar');
    MENUS.forEach((m, i) => {
      const item = el('div', { class: 'menu-top', html: accelHtml(m.label) });
      item.addEventListener('mousedown', e => { e.preventDefault(); if (openMenu === i) closeMenus(); else openTop(i); });
      item.addEventListener('mouseenter', () => { if (openMenu !== null && openMenu !== i) openTop(i); });
      bar.append(item);
      m.el = item;
    });
  }
  function openTop(i, keyboard) {
    closeMenus();
    openMenu = i;
    const m = MENUS[i];
    m.el.classList.add('open');
    const r = m.el.getBoundingClientRect();
    const d = openDropdown(m.items, r.left, r.bottom, 0);
    if (keyboard) hot(d, 0, 1);
  }
  function openDropdown(items, x, y, level) {
    while (dropdowns.length > level) dropdowns.pop().el.remove();
    const dd = el('div', { class: 'menu-dd window' });
    const d = { el: dd, items, rows: [], hot: -1, level };
    items.forEach((it, idx) => {
      if (it === '-') { dd.append(el('div', { class: 'menu-sep' })); d.rows.push(null); return; }
      const disabled = it.enabled && !it.enabled();
      const row = el('div', { class: 'menu-item' + (disabled ? ' disabled' : '') },
        el('span', { class: 'mi-check' }, it.checked && it.checked() ? glyph('check') : null),
        el('span', { class: 'mi-label', html: accelHtml(it.label) }),
        el('span', { class: 'mi-key', text: it.key || '' }),
        el('span', { class: 'mi-arrow' }, it.items ? glyph('arrow') : null));
      row.addEventListener('mouseenter', () => hot(d, idx));
      row.addEventListener('mouseup', () => activate(d, idx));
      dd.append(row);
      d.rows.push(row);
    });
    document.body.append(dd);
    const r = dd.getBoundingClientRect();
    dd.style.left = Math.max(0, Math.min(x, innerWidth - r.width)) + 'px';
    dd.style.top = Math.max(0, Math.min(y, innerHeight - r.height)) + 'px';
    dropdowns.push(d);
    return d;
  }
  function hot(d, idx, dir = 0) {
    if (dir) {
      let i = idx;
      for (let n = 0; n < d.items.length; n++, i = (i + dir + d.items.length) % d.items.length) if (d.items[i] !== '-') break;
      idx = i;
    }
    while (dropdowns.length > d.level + 1) dropdowns.pop().el.remove();
    d.rows.forEach((r, i) => r && r.classList.toggle('hot', i === idx));
    d.hot = idx;
    const it = d.items[idx];
    if (!it || it === '-') return;
    status(it.hint || '');
    const disabled = it.enabled && !it.enabled();
    if (it.items && !disabled) {
      const r = d.rows[idx].getBoundingClientRect();
      openDropdown(it.items, r.right - 3, r.top - 3, d.level + 1);
    }
  }
  function activate(d, idx) {
    const it = d.items[idx];
    if (!it || it === '-' || it.items || (it.enabled && !it.enabled())) return;
    closeMenus();
    it.act();
  }
  function menuKey(e) {
    const d = dropdowns[dropdowns.length - 1];
    if (!d) return false;
    const k = e.key;
    if (k === 'Escape') { if (dropdowns.length > 1) dropdowns.pop().el.remove(); else closeMenus(); }
    else if (k === 'ArrowDown') hot(d, d.hot + 1 >= d.items.length ? 0 : d.hot + 1, 1);
    else if (k === 'ArrowUp') hot(d, d.hot - 1 < 0 ? d.items.length - 1 : d.hot - 1, -1);
    else if (k === 'ArrowRight') {
      const it = d.items[d.hot];
      if (it && it.items) { const sub = dropdowns[dropdowns.length - 1]; if (sub !== d) hot(sub, 0, 1); }
      else openTop((openMenu + 1) % MENUS.length, true);
    } else if (k === 'ArrowLeft') {
      if (dropdowns.length > 1) dropdowns.pop().el.remove();
      else openTop((openMenu - 1 + MENUS.length) % MENUS.length, true);
    } else if (k === 'Enter') {
      const it = d.items[d.hot];
      if (it && it.items) { const sub = dropdowns[dropdowns.length - 1]; if (sub !== d) hot(sub, 0, 1); } else activate(d, d.hot);
    } else if (k.length === 1) {
      const idx = d.items.findIndex(it => it !== '-' && accelChar(it.label) === k.toLowerCase());
      if (idx >= 0) { hot(d, idx); activate(d, idx); }
    } else return true;
    return true;
  }
  document.addEventListener('mousedown', e => {
    if (openMenu !== null && !e.target.closest('.menu-dd, .menu-top')) closeMenus();
  }, true);

  // ---------------------------------------------------------------- keyboard
  const SHORTCUTS = {
    'ctrl+n': fileNew, 'ctrl+o': fileOpen, 'ctrl+s': fileSave, 'ctrl+p': filePrint,
    'ctrl+z': undo, 'ctrl+y': redo, 'f4': redo,
    'ctrl+x': cutSel, 'ctrl+c': copySel, 'ctrl+v': paste, 'delete': clearSelection, 'ctrl+a': selectAll,
    'ctrl+t': () => toggleView('toolbox'), 'ctrl+l': () => toggleView('colorbox'),
    'ctrl+pageup': () => setZoom(1), 'ctrl+pagedown': () => setZoom(4), 'ctrl+g': () => { if (state.zoom >= 4) toggleGrid(); },
    'ctrl+f': viewBitmap, 'ctrl+r': flipRotateDialog, 'ctrl+w': stretchSkewDialog, 'ctrl+i': () => transform(ops.invert),
    'ctrl+e': attributesDialog, 'ctrl+shift+n': clearImage, 'f1': helpDialog,
    'escape': () => { if (drag) { tools[state.tool].cancel?.(); drag = null; } else { tools.polygon.abort(); tools.curve.cancel(); } },
  };
  let altAlone = false;
  document.addEventListener('keydown', e => {
    altAlone = e.key === 'Alt' || e.key === 'F10';
    if (document.querySelector('.modal-back, .view-bitmap')) return;
    if (dropdowns.length) { if (menuKey(e)) e.preventDefault(); return; }
    if (e.altKey && !e.ctrlKey && e.key.length === 1) {
      const i = MENUS.findIndex(m => accelChar(m.label) === e.key.toLowerCase());
      if (i >= 0) { e.preventDefault(); openTop(i, true); }
      return;
    }
    if (e.key === 'Alt' || e.key === 'F10') { e.preventDefault(); return; }
    if (e.altKey) return; // leave Alt+F4 and friends to the system
    if (e.target.closest('textarea, input, select')) return;
    const combo = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + (e.shiftKey && e.key.length > 1 || e.shiftKey && (e.ctrlKey || e.metaKey) ? 'shift+' : '') + e.key.toLowerCase();
    const fn = SHORTCUTS[combo];
    if (fn) { e.preventDefault(); fn(); return; }
    if (sel && e.key.startsWith('Arrow')) { // nudge the selection
      e.preventDefault();
      if (!sel.lifted) liftSel(false);
      sel.x += e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      sel.y += e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      renderOverlay();
    }
  });
  document.addEventListener('keyup', e => {
    if ((e.key === 'Alt' || e.key === 'F10') && altAlone && !dropdowns.length && !document.querySelector('.modal-back')) {
      altAlone = false;
      e.preventDefault();
      openTop(0, true);
    }
  });

  // -------------------------------------------------------------- font bar
  function buildFontBar() {
    const fb = $('#fontbar');
    const fam = el('select', { title: 'Font' }, FONTS.map(f => el('option', { value: f, text: f })));
    fam.value = font.family;
    const size = el('select', { title: 'Size' }, FONT_SIZES.map(s => el('option', { value: String(s), text: String(s) })));
    size.value = String(font.size);
    const refocus = () => textEdit && textEdit.ta.focus();
    fam.addEventListener('change', () => { font.family = fam.value; styleText(); refocus(); });
    size.addEventListener('change', () => { font.size = +size.value; styleText(); refocus(); });
    const tog = (k, html, title) => {
      const b = el('button', { class: 'tbtn2' + (font[k] ? ' on' : ''), html, title, tabindex: '-1' });
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => { font[k] = !font[k]; b.classList.toggle('on', font[k]); styleText(); });
      return b;
    };
    const tb = el('div', { class: 'titlebar' }, el('span', { class: 'title-text', text: 'Fonts' }));
    fb.append(tb, el('div', { class: 'fb-row' }, fam, size, tog('bold', '<b>B</b>', 'Bold'), tog('italic', '<i>I</i>', 'Italic'), tog('underline', '<u>U</u>', 'Underline')));
    tb.addEventListener('pointerdown', e => {
      const main = $('#main').getBoundingClientRect();
      const sx = e.clientX - fb.offsetLeft, sy = e.clientY - fb.offsetTop;
      tb.setPointerCapture(e.pointerId);
      const mv = ev => {
        fb.style.right = 'auto';
        fb.style.left = clamp(ev.clientX - sx, 0, main.width - fb.offsetWidth) + 'px';
        fb.style.top = clamp(ev.clientY - sy, 0, main.height - fb.offsetHeight) + 'px';
      };
      const up = () => { tb.removeEventListener('pointermove', mv); tb.removeEventListener('pointerup', up); };
      tb.addEventListener('pointermove', mv);
      tb.addEventListener('pointerup', up);
    });
  }

  // ---------------------------------------------------------- window chrome
  function setupChrome() {
    if (!api) { document.body.classList.add('web'); return; }
    $('#btn-min').append(glyph('min'));
    const maxBtn = $('#btn-max');
    const setMax = m => {
      maxBtn.innerHTML = '';
      maxBtn.append(glyph(m ? 'restore' : 'max'));
      maxBtn.title = m ? 'Restore' : 'Maximize';
      document.body.classList.toggle('maximized', m);
    };
    setMax(false);
    $('#btn-close').append(glyph('close'));
    $('#btn-min').addEventListener('click', () => api.win('min'));
    maxBtn.addEventListener('click', () => api.win('max'));
    $('#btn-close').addEventListener('click', () => api.win('close'));
    api.onMaximized(setMax);
    api.onFocus(f => document.body.classList.toggle('inactive', !f));
    api.onCloseRequest(async () => {
      finishTool();
      if (await confirmDiscard()) api.forceClose();
    });
  }

  // ------------------------------------------------------------ drag & drop
  document.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  document.addEventListener('drop', async e => {
    e.preventDefault();
    const f = [...e.dataTransfer.files].find(file => file.type.startsWith('image/'));
    if (!f) return;
    if (!await confirmDiscard()) return;
    let p = null;
    try { p = api ? api.pathForFile(f) : null; } catch { p = null; }
    await openFromDataUrl(await readAsDataURL(f), p, f.name);
  });

  // ------------------------------------------------------------------- boot
  setSize(DEFAULT_W, DEFAULT_H);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, DEFAULT_W, DEFAULT_H);
  buildMenus();
  buildFontBar();
  renderPalette();
  renderCurColors();
  setTool('pencil');
  setupChrome();
  setTitle();
  status();
  if (api) {
    api.initialFile().then(f => { if (f && !f.error) openFromDataUrl(f.dataUrl, f.path, f.name); });
  }
  // Exposed for automated smoke tests.
  window.__mm = { state, opts, setTool, get sel() { return sel; }, canvas, undo, redo, setPrimary, setSecondary };
})();
