import React from 'react';
import { AbsoluteFill, Easing, Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { T, W, H } from './theme';

// ---------- camera ----------
// A key is { f, x, y, s }: at beat-relative frame f, centre the source point
// (x, y) (0..1 of the source) and zoom s (1 = source fills the frame width).
export type Key = { f: number; x: number; y: number; s: number };
const ease = Easing.bezier(0.45, 0, 0.25, 1);
export function cam(keys: Key[], f: number) {
  if (f <= keys[0].f) return keys[0];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (f <= b.f) {
      const t = ease((f - a.f) / Math.max(1, b.f - a.f));
      return { f, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: a.s + (b.s - a.s) * t };
    }
  }
  return keys[keys.length - 1];
}
function frameStyle(k: Key, aspect: number): React.CSSProperties {
  const dw = W * k.s, dh = (W / aspect) * k.s;
  let tx = W / 2 - k.x * dw, ty = H / 2 - k.y * dh;
  tx = Math.min(0, Math.max(W - dw, tx));
  ty = dh <= H ? (H - dh) / 2 : Math.min(0, Math.max(H - dh, ty));
  return { position: 'absolute', left: 0, top: 0, width: dw, height: dh, transform: `translate(${tx}px, ${ty}px)` };
}

/** A real recorded clip (app preview mode), framed by a camera. `from` is the source second at beat frame 0. */
export const Clip: React.FC<{ src: string; from: number; keys: Key[]; rate?: number }> = ({ src, from, keys, rate = 1 }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: T.paper, overflow: 'hidden' }}>
      <div style={frameStyle(cam(keys, f), 16 / 9)}>
        <OffthreadVideo src={staticFile(src)} startFrom={Math.round(from * 30)} playbackRate={rate} muted style={{ width: '100%', height: '100%' }} />
      </div>
    </AbsoluteFill>
  );
};

/** A still (live Jira screenshot), pushed in slowly. */
export const Still: React.FC<{ src: string; keys: Key[]; aspect?: number }> = ({ src, keys, aspect = 1220 / 724 }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: T.paper, overflow: 'hidden' }}>
      <div style={frameStyle(cam(keys, f), aspect)}>
        <Img src={staticFile(src)} style={{ width: '100%', height: '100%' }} />
      </div>
    </AbsoluteFill>
  );
};

// ---------- fades ----------
export const Fade: React.FC<{ dur: number; children: React.ReactNode; inF?: number; outF?: number }> = ({ dur, children, inF = 8, outF = 0 }) => {
  const f = useCurrentFrame();
  const o = Math.min(inF ? interpolate(f, [0, inF], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1,
    outF ? interpolate(f, [dur - outF, dur], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1);
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

// ---------- source label ----------
export type Src = 'preview' | 'live' | 'story' | 'none';
const LABEL: Record<Exclude<Src, 'none'>, { text: string; dot: string }> = {
  preview: { text: 'App preview · sample data', dot: '#8590A2' },
  live: { text: 'Live Jira site · development environment', dot: '#22A06B' },
  story: { text: 'Illustrative story', dot: '#8590A2' },
};
export const SourceLabel: React.FC<{ kind: Src }> = ({ kind }) => {
  if (kind === 'none') return null;
  const l = LABEL[kind];
  return (
    <div style={{ position: 'absolute', right: 36, top: 30, display: 'flex', alignItems: 'center', gap: 10, padding: '9px 16px', borderRadius: 999,
      background: 'rgba(23,43,77,0.82)', color: '#fff', font: `500 22px ${T.sans}`, letterSpacing: 0.1, whiteSpace: 'nowrap' }}>
      <span style={{ width: 10, height: 10, borderRadius: 5, background: l.dot }} />
      {l.text}
    </div>
  );
};

// ---------- API / proof tag ----------
export const Tag: React.FC<{ at: number; until?: number; x: number; y: number; children: React.ReactNode; tone?: 'blue' | 'dark' | 'green' }> = ({ at, until = 99999, x, y, children, tone = 'dark' }) => {
  const f = useCurrentFrame();
  if (f < at || f > until) return null;
  const p = interpolate(f, [at, at + 10], [0, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const q = interpolate(f, [until - 8, until], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const bg = tone === 'blue' ? T.blue : tone === 'green' ? T.green : 'rgba(23,43,77,0.92)';
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity: p * q, transform: `translateY(${(1 - p) * 14}px)`, background: bg, color: '#fff',
      padding: '14px 22px', borderRadius: 14, font: `600 30px ${T.sans}`, boxShadow: '0 12px 32px rgba(9,30,66,.25)', whiteSpace: 'nowrap' }}>
      {children}
    </div>
  );
};
export const Mono: React.FC<{ children: React.ReactNode }> = ({ children }) => <span style={{ font: `500 26px ${T.mono}`, opacity: 0.92 }}>{children}</span>;

// ---------- captions: the words appear as they are said ----------
export type Cap = { text: string; from: number; to: number };
export type Word = { w: string; f: number };
export const Captions: React.FC<{ caps: Cap[]; words: Word[] }> = ({ caps, words }) => {
  const f = useCurrentFrame();
  const c = caps.find((x) => f >= x.from && f < x.to);
  if (!c) return null;
  const ws = words.filter((w) => w.f >= c.from - 1 && w.f < c.to);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 46, display: 'flex', justifyContent: 'center' }}>
      <div style={{ background: 'rgba(9,20,40,0.84)', borderRadius: 16, padding: '14px 28px', maxWidth: 1500, font: `600 44px/1.25 ${T.sans}`, color: '#fff', textAlign: 'center' }}>
        {ws.map((w, i) => (
          <span key={i} style={{ opacity: f >= w.f ? 1 : 0.32 }}>{w.w}{i < ws.length - 1 ? ' ' : ''}</span>
        ))}
      </div>
    </div>
  );
};

// ---------- word-timed text helper ----------
export const at = (words: Word[], needle: string, nth = 0, fallback = 0) => {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9%]/g, '');
  const n = clean(needle);
  const hits = words.filter((w) => clean(w.w) === n);
  return hits[nth]?.f ?? fallback;
};

export const appear = (f: number, start: number, len = 12) =>
  interpolate(f, [start, start + len], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
