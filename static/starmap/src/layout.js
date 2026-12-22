// Map layout, computed in real screen pixels (the SVG is never scaled, so every label
// stays at its true font size).
//
//   +--------------------------------------------------------------+
//   | key row (LEGEND_H)                                           |
//   |   [goal card]  o o        [goal card]                        |  goal region:
//   |    o  o  o                  o o                              |  cards + the work
//   |              [goal card]          [goal card]                |  dots around them
//   +--------------------------------------------------------------+
//   | Not linked to a goal (31)   o o o o o o o o o o o            |  stray band
//   +--------------------------------------------------------------+
//
// Up to 6 goals sit on an ellipse (the spacious demo layout). More goals use a grid of
// equal cells, in their original order, so cards never jump when work gets linked.
// Work items are pulled towards a ring around their goal card; d3-force only resolves
// overlaps, and a custom force keeps every dot outside every card.

import { forceSimulation, forceX, forceY, forceCollide } from 'd3-force';

export const PAD = 16;
export const LEGEND_H = 40;
export const BAND_H = 84;

// Dot radii (px). Issues are 7px dots, epics a little larger with a border.
export const R = { epic: 5, issue: 3.5, done: 2.5, stray: 4 };

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 100000) / 100000;
}

// ---------- text measuring (to size goal cards for 1 or 2 name lines) ----------
let measureCtx = null;
function textWidth(text) {
  if (typeof document === 'undefined') return text.length * 7.6;
  if (!measureCtx) {
    measureCtx = document.createElement('canvas').getContext('2d');
    const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
    measureCtx.font = `600 14px ${family}`;
  }
  return measureCtx.measureText(text).width;
}

// How many lines (1 or 2, the CSS clamps at 2) a goal name needs in `width` px.
function nameLines(name, width) {
  const words = String(name || '').trim().split(/\s+/);
  let line = '';
  let lines = 1;
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (textWidth(next) <= width) line = next;
    else {
      lines += 1;
      line = w;
      if (lines >= 2) return 2;
    }
  }
  return lines;
}

// Card geometry (matches .sm-card in styles.css): 2 x 10px padding + 2 x 1px border,
// 20px per name line (beside a 24px owner avatar), 8px gap, 22px meta row (lozenge,
// count, Atlassian-goal mark), 8px gap + 4px work bar, plus the 3px colour stripe.
function cardHeight(goal, w, withOwner = true) {
  const lines = nameLines(goal.name, w - 26 - (withOwner && goal.owner ? 32 : 0));
  return 22 + lines * 20 + 8 + 22 + 12 + 3;
}

// Each goal gets an accent colour (ADS accent tokens, see .sm-acc-* in styles.css) so
// its card, links, dots and soft background zone read as one constellation. Red and
// yellow are left out: they mean danger and warning elsewhere.
export const ACCENTS = ['blue', 'purple', 'teal', 'magenta', 'lime', 'orange'];

// ---------- goal cards ----------
function placeGoals(goals, region) {
  const n = goals.length;
  const out = new Map();
  const cx = region.x + region.w / 2;
  const cy = region.y + region.h / 2;
  if (!n) return { cards: out, mode: 'ellipse' };

  if (n <= 6) {
    const w = Math.max(168, Math.min(232, region.w / 4.4));
    const heights = goals.map((g) => cardHeight(g, w));
    const hMax = Math.max(...heights);
    // Leave room for the ring of work around each card.
    const rx = Math.max(0, region.w / 2 - w / 2 - 70);
    const ry = Math.max(0, region.h / 2 - hMax / 2 - 52);
    // 2 goals side by side, 4 goals in the corners, otherwise start at the top.
    const offset = n === 2 ? Math.PI / 2 : n === 4 ? Math.PI / 4 : 0;
    goals.forEach((g, i) => {
      const a = -Math.PI / 2 + offset + (i / n) * Math.PI * 2;
      const x = n === 1 ? cx : cx + Math.cos(a) * rx;
      const y = n === 1 ? cy : cy + Math.sin(a) * ry;
      out.set(g.id, { x, y, w, h: heights[i], mx: 64, my: 46, accent: ACCENTS[i % ACCENTS.length], owner: true });
    });
    return { cards: out, mode: 'ellipse' };
  }

  // Grid: try each column count; a layout "fits" when every row has room for the
  // tallest card plus a band of work dots above and below it. Among layouts that fit,
  // pick the one whose cells are closest to a 1.5 : 1 shape. If none fits (a short
  // window), use the widest grid and let the map scroll vertically.
  const cardW = (cw) => Math.max(156, Math.min(224, cw - 28));
  let best = null;
  let widest = null;
  for (let cols = 2; cols <= n; cols++) {
    const cw = region.w / cols;
    if (cw < 176 && cols > 2) break;
    const rows = Math.ceil(n / cols);
    const w = cardW(cw);
    const hMax = Math.max(...goals.map((g) => cardHeight(g, w, false)));
    const need = hMax + 28;
    const ch = region.h / rows;
    const option = { cols, rows, cw, w, need, ch: Math.max(ch, need), fits: ch >= need, score: Math.abs(Math.log(cw / Math.max(ch, need) / 1.5)) };
    widest = option;
    if (option.fits && (!best || option.score < best.score)) best = option;
  }
  const pickd = best || widest;
  const { cols, cw, ch, w } = pickd;
  const usedH = pickd.fits ? region.h : pickd.rows * ch;
  goals.forEach((g, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    // Last row is centred.
    const inRow = Math.min(cols, n - r * cols);
    const x = region.x + (c + 0.5 + (cols - inRow) / 2) * cw;
    const y = region.y + (r + 0.5) * ch;
    // Dense grid: the owner avatar is left out (it is in the goal panel) to keep names readable.
    const h = cardHeight(g, w, false);
    out.set(g.id, {
      x,
      y,
      w,
      h,
      mx: Math.max(10, Math.min(40, (cw - w) / 2 - 6)),
      my: Math.max(12, Math.min(40, (ch - h) / 2 - 6)),
      cell: { x: x - cw / 2, y: y - ch / 2, w: cw, h: ch },
      accent: ACCENTS[i % ACCENTS.length],
      owner: false,
    });
  });
  return { cards: out, mode: 'grid', usedH };
}

// A point on the rectangle around a card (card half-size + margin), t in [0, 1).
// Top and bottom edges are longer, so most dots land above and below the card.
function ringPoint(card, t, extra = 0) {
  const A = card.w / 2 + card.mx * 0.55 + extra;
  const B = card.h / 2 + card.my * 0.55 + extra;
  const P = 4 * (A + B);
  let d = ((t % 1) + 1) % 1 * P;
  if (d < 2 * A) return { x: card.x - A + d, y: card.y - B };
  d -= 2 * A;
  if (d < 2 * B) return { x: card.x + A, y: card.y - B + d };
  d -= 2 * B;
  if (d < 2 * A) return { x: card.x + A - d, y: card.y + B };
  d -= 2 * A;
  return { x: card.x - A, y: card.y + B - d };
}

// d3 force: push any dot that is inside a card (plus its radius + gap) to the nearest edge.
function forceAvoidCards(rects) {
  let nodes = [];
  const force = () => {
    for (const n of nodes) {
      if (n.fx != null) continue;
      const pad = n.r + 5;
      for (const c of rects) {
        const dx = n.x - c.x;
        const dy = n.y - c.y;
        const hx = c.w / 2 + pad;
        const hy = c.h / 2 + pad;
        if (Math.abs(dx) >= hx || Math.abs(dy) >= hy) continue;
        const px = hx - Math.abs(dx);
        const py = hy - Math.abs(dy);
        if (px < py) n.x = c.x + Math.sign(dx || 1) * hx;
        else n.y = c.y + Math.sign(dy || 1) * hy;
      }
    }
  };
  force.initialize = (ns) => {
    nodes = ns;
  };
  return force;
}

// ---------- full layout ----------
export function layout(analysis, data, prev = new Map(), size = { width: 1200, height: 700 }) {
  const width = Math.max(320, Math.round(size.width));
  let height = Math.max(300, Math.round(size.height));
  const goals = analysis.goals || [];
  const region = { x: PAD, y: LEGEND_H, w: width - PAD * 2, h: height - PAD - BAND_H - 12 - LEGEND_H };
  const { cards, mode, usedH } = placeGoals(goals, region);
  // A short window with many goals: the content grows taller and the map scrolls.
  if (usedH && usedH > region.h) {
    region.h = usedH;
    height = LEGEND_H + usedH + 12 + BAND_H + PAD;
  }
  const band = { x: PAD, y: height - PAD - BAND_H, w: width - PAD * 2, h: BAND_H };
  const goalIds = new Set(goals.map((g) => g.id));

  const srcByKey = new Map();
  for (const e of data?.epics || []) srcByKey.set(e.key, e);
  for (const i of data?.issues || []) srcByKey.set(i.key, i);

  const items = analysis.items || [];
  const itemByKey = new Map(items.map((it) => [it.key, it]));
  const nodes = [];
  const byId = new Map();

  // Goals are nodes too (fixed), so edges and spawn animations can find them.
  for (const g of goals) {
    const c = cards.get(g.id);
    const n = { id: `g:${g.id}`, kind: 'goal', goalId: g.id, x: c.x, y: c.y, fx: c.x, fy: c.y, card: c };
    nodes.push(n);
    byId.set(n.id, n);
  }

  // Epics of each goal are spread evenly around its card.
  const epicsByGoal = new Map();
  for (const it of items) {
    const gid = (it.goalIds || []).find((x) => goalIds.has(x));
    if (it.type === 'epic' && gid) {
      if (!epicsByGoal.has(gid)) epicsByGoal.set(gid, []);
      epicsByGoal.get(gid).push(it.key);
    }
  }
  const epicTarget = new Map();
  for (const [gid, keys] of epicsByGoal) {
    const card = cards.get(gid);
    const start = hash(gid);
    keys.forEach((k, i) => epicTarget.set(k, ringPoint(card, start + (i + 0.5) / keys.length)));
  }

  // Stray (unlinked, active) work: a fixed grid inside the band, in a stable order.
  const strays = items.filter((it) => it.active && !(it.goalIds || []).some((x) => goalIds.has(x)));
  const labelH = 42;
  let gap = 16;
  const cols = () => Math.max(1, Math.floor((band.w - 32) / gap) + 1);
  const rows = () => Math.max(1, Math.floor((band.h - labelH - 12) / gap) + 1);
  while (gap > 9 && cols() * rows() < strays.length) gap -= 1;
  const capacity = cols() * rows();
  const strayPos = new Map();
  strays.forEach((it, i) => {
    const slot = Math.min(i, capacity - 1);
    strayPos.set(it.key, {
      x: band.x + 16 + (slot % cols()) * gap,
      y: band.y + labelH + Math.floor(slot / cols()) * gap,
      hidden: i >= capacity,
    });
  });
  band.count = strays.length;
  band.hidden = Math.max(0, strays.length - capacity);

  for (const it of items) {
    const gid = (it.goalIds || []).find((x) => goalIds.has(x)) || null;
    const src = srcByKey.get(it.key);
    let t;
    let parent = null;
    let kind;
    if (!gid) {
      if (!it.active) continue; // finished, unlinked work is not part of the map
      kind = 'stray';
      t = strayPos.get(it.key);
    } else if (it.type === 'epic') {
      kind = 'epic';
      t = epicTarget.get(it.key);
    } else {
      kind = 'issue';
      const ek = it.epicKey || src?.epicKey;
      const epic = ek && itemByKey.get(ek);
      if (epic && (epic.goalIds || []).includes(gid) && epicTarget.has(ek)) {
        parent = ek;
        const e = epicTarget.get(ek);
        const a = hash(it.key) * Math.PI * 2;
        const rr = 12 + hash(`${it.key}r`) * 16;
        t = { x: e.x + Math.cos(a) * rr, y: e.y + Math.sin(a) * rr };
      } else {
        t = ringPoint(cards.get(gid), hash(it.key), hash(`${it.key}r`) * 14);
      }
    }
    const old = prev.get(it.key);
    const r = kind === 'epic' ? R.epic : kind === 'stray' ? R.stray : it.active ? R.issue : R.done;
    const n = {
      id: it.key,
      key: it.key,
      kind,
      type: it.type,
      goalId: gid,
      goalIds: it.goalIds || [],
      parent,
      active: it.active,
      item: it,
      src,
      r,
      hidden: kind === 'stray' && t.hidden,
      x: old ? old.x : t.x + (hash(`${it.key}x`) - 0.5) * 4,
      y: old ? old.y : t.y + (hash(`${it.key}y`) - 0.5) * 4,
      tx: t.x,
      ty: t.y,
      cell: gid ? cards.get(gid).cell : null,
    };
    if (kind === 'stray') {
      n.x = n.fx = t.x;
      n.y = n.fy = t.y;
    }
    nodes.push(n);
    byId.set(n.id, n);
  }

  // Resolve overlaps: pull to target, keep apart, stay out of cards.
  const rects = [...cards.values()];
  const free = nodes.filter((n) => n.kind !== 'goal' && n.kind !== 'stray');
  const sim = forceSimulation(free)
    .force('x', forceX((d) => d.tx).strength(0.3))
    .force('y', forceY((d) => d.ty).strength(0.3))
    .force('collide', forceCollide((d) => d.r + (d.kind === 'epic' ? 4 : 2.5)).iterations(2))
    .force('cards', forceAvoidCards(rects))
    .stop();
  for (let i = 0; i < 120; i++) {
    sim.tick();
    for (const n of free) {
      const b = n.cell || region;
      n.x = Math.max(b.x + 6, Math.min(b.x + b.w - 6, n.x));
      n.y = Math.max(b.y + 6, Math.min(b.y + b.h - 6, n.y));
    }
  }

  const edges = [];
  for (const n of nodes) {
    if (n.kind === 'goal' || n.kind === 'stray') continue;
    if (n.parent) edges.push({ id: `${n.id}>${n.parent}`, from: n.id, to: n.parent, goalId: n.goalId });
    else for (const gid of n.goalIds) if (byId.has(`g:${gid}`)) edges.push({ id: `${n.id}>g:${gid}`, from: n.id, to: `g:${gid}`, goalId: gid });
  }
  // Soft background zone per goal: the bounding box of its card and its work dots.
  const zones = new Map();
  for (const g of goals) {
    const c = cards.get(g.id);
    let x0 = c.x - c.w / 2;
    let x1 = c.x + c.w / 2;
    let y0 = c.y - c.h / 2;
    let y1 = c.y + c.h / 2;
    for (const n of nodes) {
      if (n.kind === 'goal' || n.kind === 'stray' || n.goalId !== g.id) continue;
      x0 = Math.min(x0, n.x - n.r);
      x1 = Math.max(x1, n.x + n.r);
      y0 = Math.min(y0, n.y - n.r);
      y1 = Math.max(y1, n.y + n.r);
    }
    const p = 12;
    let z = { x: x0 - p, y: y0 - p, w: x1 - x0 + 2 * p, h: y1 - y0 + 2 * p };
    const b = c.cell ? { x: c.cell.x + 4, y: c.cell.y + 4, w: c.cell.w - 8, h: c.cell.h - 8 } : null;
    if (b) {
      const zx0 = Math.max(z.x, b.x);
      const zy0 = Math.max(z.y, b.y);
      z = { x: zx0, y: zy0, w: Math.min(z.x + z.w, b.x + b.w) - zx0, h: Math.min(z.y + z.h, b.y + b.h) - zy0 };
    }
    zones.set(g.id, z);
  }
  // Zones must not overlap: split each overlapping pair at the middle of the overlap,
  // along the axis where they overlap least, leaving an 8px gap.
  const zl = [...zones.values()];
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < zl.length; i++) {
      for (let j = i + 1; j < zl.length; j++) {
        const a = zl[i];
        const b = zl[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox <= -8 || oy <= -8) continue;
        const [l, r] = a.x + a.w / 2 <= b.x + b.w / 2 ? [a, b] : [b, a];
        const [t, d] = a.y + a.h / 2 <= b.y + b.h / 2 ? [a, b] : [b, a];
        if (ox < oy) {
          const mid = (Math.max(l.x, r.x) + Math.min(l.x + l.w, r.x + r.w)) / 2;
          l.w = Math.max(20, mid - 4 - l.x);
          const re = r.x + r.w;
          r.x = mid + 4;
          r.w = Math.max(20, re - r.x);
        } else {
          const mid = (Math.max(t.y, d.y) + Math.min(t.y + t.h, d.y + d.h)) / 2;
          t.h = Math.max(20, mid - 4 - t.y);
          const de = d.y + d.h;
          d.y = mid + 4;
          d.h = Math.max(20, de - d.y);
        }
      }
    }
  }
  return { nodes, byId, edges, cards, zones, band, region, mode, width, height };
}
