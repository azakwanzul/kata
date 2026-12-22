// A small SVG map you can drag, pinch, scroll and tap. Tiny countries get a dot that stays finger sized.
const NS = 'http://www.w3.org/2000/svg', el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e; };
export function mapView(box, map, { view, cls = () => '', onTap, dots = true, label = 'Map' } = {}) {
  const svg = el('svg', { class: 'm' + (onTap ? ' tap' : ''), role: 'img', 'aria-label': label, preserveAspectRatio: 'xMidYMid slice' }, box), gC = el('g', {}, svg), P = {}, D = {};
  for (const id in map.c) P[id] = el('path', { d: map.c[id].d, class: 'c ' + cls(id), 'data-id': id }, gC); if (map.lakes) el('path', { d: map.lakes, class: 'lake' }, svg);
  const gO = el('g', {}, svg), gD = el('g', {}, svg), gT = el('g', {}, svg), scalers = []; let V, W = 1, H = 1;
  // a dot marks a tiny country until it is big enough to see
  if (dots) for (const id in map.c) if (map.c[id].t && !map.c[id].x) { const c = D[id] = el('circle', { cx: map.c[id].c[0], cy: map.c[id].c[1], class: 'dot ' + cls(id), 'data-id': id }, gD); const b = map.c[id].b, size = Math.max(b[2] - b[0], b[3] - b[1]); scalers.push(u => c.setAttribute('r', size / u > 11 ? 0 : u * (V[2] < 700 ? (W < 600 ? 4.5 : 6) : 3.5))); }
  const widest = () => Math.max(map.w, map.h * W / H);
  const unit = () => Math.max(V[2] / W, 0) || 1;
  function draw() { // keep the view inside the map and the same shape as the box
    const a = H / W; V[2] = Math.min(Math.max(V[2], map.w / 160), widest()); V[3] = V[2] * a; const keep = (v, size, all) => size >= all ? (all - size) / 2 : Math.min(Math.max(v, 0), all - size); V[0] = keep(V[0], V[2], map.w); V[1] = keep(V[1], V[3], map.h);
    svg.setAttribute('viewBox', V.map(v => v.toFixed(2)).join(' ')); const u = unit(); for (const f of scalers) f(u);
  }
  function fit([x0, y0, x1, y1]) { const r = box.getBoundingClientRect(); W = r.width || 360; H = r.height || 300; const a = H / W, w = Math.max(x1 - x0, (y1 - y0) / a, 4); V = [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - w * a / 2, w, w * a]; draw(); }
  const zoomAt = (k, px, py) => { const r = svg.getBoundingClientRect(), fx = (px - r.left) / r.width, fy = (py - r.top) / r.height, x = V[0] + fx * V[2], y = V[1] + fy * V[3], a = H / W, w = Math.min(Math.max(V[2] * k, map.w / 160), widest()); V = [x - fx * w, y - fy * w * a, w, w * a]; draw(); };
  const pts = new Map(); let moved = 0, pinch = 0, multi = false;
  svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); if (!pts.size) { moved = 0; multi = false; } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size > 1) { multi = true; const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  svg.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.hypot(dx, dy); if (pts.size === 1) { if (moved > 6) { V[0] -= dx * unit(); V[1] -= dy * unit(); draw(); } } else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 10 && pinch) zoomAt(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; V[0] -= dx * unit() / 2; V[1] -= dy * unit() / 2; draw(); } });
  const up = e => { const had = pts.delete(e.pointerId); if (e.type === 'pointerup' && had && !pts.size && moved <= 8 && !multi && onTap) { const id = hit(e.clientX, e.clientY); if (id) onTap(id); } };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up); svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .006), e.clientX, e.clientY); }, { passive: false });
  function hit(px, py) { // a tiny country within a finger's width wins, unless the finger is clearly inside its neighbour and far from the dot
    const r = svg.getBoundingClientRect(), u = unit(), x = V[0] + (px - r.left) * u, y = V[1] + (py - r.top) * u, under = document.elementsFromPoint(px, py).find(n => n.dataset?.id && svg.contains(n))?.dataset.id; let best = null, bd = 1e9;
    for (const id in map.c) { const c = map.c[id]; if (c.x) continue; const w = (c.b[2] - c.b[0]) / u, h = (c.b[3] - c.b[1]) / u; if (Math.max(w, h) > 30 && !c.t) continue; const d = Math.hypot(c.c[0] - x, c.c[1] - y) / u; if (d < bd) { bd = d; best = id; } }
    const real = under && !map.c[under].x; const bb = best && map.c[best].b, seen = bb && Math.max(bb[2] - bb[0], bb[3] - bb[1]) / u > 11; if (real && (under === best || !map.c[best]?.t || seen)) return under; if (best && bd < (real ? (V[2] < 700 ? 8 : 5) : 24)) return best; return real ? under : null;
  }
  const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = '<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button>'; box.append(z); const mid = () => { const r = svg.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }; z.children[0].onclick = () => zoomAt(.6, ...mid()); z.children[1].onclick = () => zoomAt(1.7, ...mid());
  const api = {
    fit, svg, mark(id, c, on = true) { P[id]?.classList.toggle(c, on); D[id]?.classList.toggle(c, on); if (on && P[id]) gC.append(P[id]); },
    ring(id) { const c = map.c[id]; if (!c) return; const e = el('circle', { cx: c.c[0], cy: c.c[1], class: 'ring' }, gO); scalers.push(u => e.setAttribute('r', Math.max((Math.max(c.b[2] - c.b[0], c.b[3] - c.b[1]) / 2) * 1.5, u * 15))); draw(); },
    text(xy, s, size = 13) { const t = el('text', { x: xy[0], y: xy[1] }, gT); t.textContent = s; scalers.push(u => { t.setAttribute('font-size', u * size); t.setAttribute('stroke-width', u * 3.5); t.setAttribute('dy', u * size * .35); }); draw(); return t; },
    pin(xy, s = '') { const g = el('g', { class: 'pin' }, gT), c = el('circle', { cx: xy[0], cy: xy[1] }, g), t = el('text', { x: xy[0], y: xy[1] }, g); t.textContent = s; scalers.push(u => { c.setAttribute('r', u * (s ? 13 : 8)); t.setAttribute('font-size', u * 15); t.setAttribute('dy', u * 5.2); }); draw(); },
    path(d, c) { el('path', { d, class: c }, gO); }, get view() { return V; }
  };
  fit(view || [0, 0, map.w, map.h]); new ResizeObserver(() => { if (!V) return; const r = box.getBoundingClientRect(); if (!r.width || (Math.abs(r.width - W) < 1 && Math.abs(r.height - H) < 1)) return; const v = [...V]; fit([v[0], v[1], v[0] + v[2], v[1] + v[3]]); }).observe(box);
  return api;
}
/** A view around something, wide enough to recognise the area. jitter moves it off centre so the middle is not a hint. */
export function around(c, b, map, { min = 230, times = 3.2, jitter = 0, rng = Math.random } = {}) { const s = Math.max(b[2] - b[0], b[3] - b[1]), w = Math.min(map.w, 1100, Math.max(min, s * times)), h = w * .7, jx = (rng() - .5) * jitter * w, jy = (rng() - .5) * jitter * h; return [c[0] - w / 2 + jx, c[1] - h / 2 + jy, c[0] + w / 2 + jx, c[1] + h / 2 + jy]; }
