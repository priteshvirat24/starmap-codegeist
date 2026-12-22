// Faux-UI scenes, built to the stageshow rules: a believable screen in quiet greys,
// real words only on what the story is about, filler bars elsewhere, one thing happening.
// Used only where no real screen exists: the opening moment and the architecture.
import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { T } from './theme';
import { Word, appear, at } from './ui';

const Bar: React.FC<{ w: number; h?: number; c?: string }> = ({ w, h = 12, c = T.bar }) => (
  <span style={{ display: 'inline-block', width: w, height: h, borderRadius: h / 2, background: c }} />
);

// ---------- 1. The question (one object on a plain ground) ----------
export const Hook: React.FC<{ words: Word[] }> = ({ words }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ask = at(words, 'asks', 0, 40);
  const send = at(words, 'who', 0, 90) - 4;
  const typing = f >= ask && f < send;
  const pop = spring({ frame: f - send, fps, config: { damping: 16, stiffness: 140 } });
  const drift = interpolate(f, [0, 240], [1, 1.06]);
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg,#F4F5F7 0%,#ECEEF1 100%)', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ transform: `scale(${drift})`, width: 1040 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 18, opacity: appear(f, 6) }}>
          <div style={{ width: 64, height: 64, borderRadius: 32, background: '#5E4DB2', color: '#fff', font: `700 26px ${T.sans}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>JK</div>
          <div style={{ font: `700 30px ${T.sans}`, color: T.ink }}>CEO</div>
          <div style={{ font: `400 26px ${T.sans}`, color: T.dim }}>Monday 9:02</div>
        </div>
        {typing && (
          <div style={{ marginLeft: 80, display: 'inline-flex', gap: 10, padding: '24px 30px', background: '#fff', borderRadius: 26, boxShadow: '0 8px 30px rgba(9,30,66,.10)' }}>
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ width: 14, height: 14, borderRadius: 7, background: '#8590A2', opacity: 0.35 + 0.65 * Math.max(0, Math.sin((f - ask) / 5 - i)) }} />
            ))}
          </div>
        )}
        {f >= send && (
          <div style={{ marginLeft: 80, transformOrigin: 'left top', transform: `scale(${0.9 + 0.1 * pop})`, opacity: pop, display: 'inline-block',
            padding: '34px 44px', background: '#fff', borderRadius: 30, boxShadow: '0 16px 50px rgba(9,30,66,.14)', font: `600 62px/1.2 ${T.sans}`, color: T.ink }}>
            Who is working on the support goal?
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

// ---------- 2. Jira-like list: 140 open issues, no goal on any row ----------
const ROWS: [string, string | null, string][] = [
  ['SHOP-231', 'Retry failed payment webhooks', 'In Progress'],
  ['SHOP-229', null, 'To Do'],
  ['SHOP-228', 'Faster search on order history', 'In Review'],
  ['SHOP-226', null, 'To Do'],
  ['SHOP-224', 'Incident sprint follow-up', 'In Progress'],
  ['SHOP-221', null, 'To Do'],
  ['SHOP-219', 'Migrate cron jobs to scheduler', 'To Do'],
  ['SHOP-217', null, 'In Progress'],
  ['SHOP-214', null, 'To Do'],
  ['SHOP-212', 'Update onboarding emails', 'In Review'],
  ['SHOP-209', null, 'To Do'],
  ['SHOP-207', null, 'In Progress'],
  ['SHOP-205', null, 'To Do'],
  ['SHOP-203', null, 'To Do'],
];
const FILL = [420, 360, 470, 300, 390, 440, 330, 410];
export const JiraList: React.FC<{ words: Word[] }> = ({ words }) => {
  const f = useCurrentFrame();
  const notOne = at(words, 'not', 0, 100);
  const honest = at(words, 'honest', 0, 200);
  const scroll = interpolate(f, [0, 330], [0, -160], { easing: Easing.inOut(Easing.quad) });
  const hl = appear(f, notOne, 14);
  const card = appear(f, honest, 16);
  const pill = (s: string) => {
    const c = s === 'In Progress' ? ['#E9F2FF', T.blue] : s === 'In Review' ? ['#F3F0FF', '#5E4DB2'] : ['#F1F2F4', T.inkSoft];
    return <span style={{ font: `700 18px ${T.sans}`, padding: '5px 10px', borderRadius: 6, background: c[0], color: c[1], textTransform: 'uppercase', letterSpacing: 0.3 }}>{s}</span>;
  };
  return (
    <AbsoluteFill style={{ background: '#ECEEF1' }}>
      {/* window runs off the bottom and right edge */}
      <div style={{ position: 'absolute', left: 120, top: 96, width: 1900, height: 1100, background: '#fff', borderRadius: 18, boxShadow: '0 20px 60px rgba(9,30,66,.15)', overflow: 'hidden' }}>
        <div style={{ height: 64, borderBottom: `1px solid ${T.line}`, display: 'flex', alignItems: 'center', gap: 14, padding: '0 28px' }}>
          {['#E2E4E9', '#E2E4E9', '#E2E4E9'].map((c, i) => <span key={i} style={{ width: 14, height: 14, borderRadius: 7, background: c }} />)}
          <span style={{ marginLeft: 24 }}><Bar w={260} h={14} /></span>
        </div>
        <div style={{ padding: '30px 40px 0' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 22 }}>
            <div style={{ font: `700 40px ${T.sans}`, color: T.ink }}>All work</div>
            <div style={{ font: `600 30px ${T.sans}`, color: T.inkSoft }}>140 open</div>
          </div>
          <div style={{ display: 'flex', gap: 12, margin: '20px 0 18px' }}>
            {[150, 120, 140, 110].map((w, i) => <span key={i} style={{ height: 40, width: w, borderRadius: 8, border: `1px solid ${T.line}` }} />)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '180px 760px 230px 360px', font: `700 22px ${T.sans}`, color: T.dim, padding: '12px 0', borderBottom: `2px solid ${T.line}` }}>
            <span>Key</span><span>Summary</span><span>Status</span>
            <span style={{ color: hl > 0.5 ? T.orange : T.dim }}>Goal</span>
          </div>
          <div style={{ position: 'relative', height: 760, overflow: 'hidden' }}>
            <div style={{ transform: `translateY(${scroll}px)` }}>
              {ROWS.map(([k, s, st], i) => (
                <div key={k} style={{ display: 'grid', gridTemplateColumns: '180px 760px 230px 360px', alignItems: 'center', height: 74, borderBottom: `1px solid #EEF0F2` }}>
                  <span style={{ font: `500 24px ${T.sans}`, color: T.blue }}>{k}</span>
                  <span style={{ font: `500 27px ${T.sans}`, color: T.ink }}>{s ?? <Bar w={FILL[i % FILL.length]} h={14} />}</span>
                  <span>{pill(st)}</span>
                  <span style={{ font: `500 25px ${T.sans}`, color: hl > 0.5 ? T.orange : '#A5ADBA', background: hl > 0.5 ? 'rgba(255,243,235,.9)' : 'transparent', padding: '6px 12px', borderRadius: 8, justifySelf: 'start', transition: 'none' }}>
                    No goal
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* the column highlight */}
        <div style={{ position: 'absolute', left: 40 + 180 + 760 + 230 - 14, top: 250, width: 300, height: 900, border: `3px solid ${T.orange}`, borderRadius: 14, opacity: hl * 0.9 }} />
      </div>
      {/* the answer: a goal card that nobody serves */}
      <div style={{ position: 'absolute', left: 1180, top: 600, width: 620, padding: '28px 32px', background: '#fff', borderRadius: 20, boxShadow: '0 24px 70px rgba(9,30,66,.28)',
        opacity: card, transform: `translateY(${(1 - card) * 30}px)`, borderTop: `6px solid ${T.orange}` }}>
        <div style={{ font: `700 34px ${T.sans}`, color: T.ink }}>Reduce support load 30%</div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 16 }}>
          <span style={{ font: `700 22px ${T.sans}`, color: T.orange, background: T.orangeSoft, padding: '6px 12px', borderRadius: 8 }}>No work</span>
          <span style={{ font: `500 26px ${T.sans}`, color: T.inkSoft }}>for 5 weeks</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- 3. Contrast line ----------
export const Contrast: React.FC<{ words: Word[] }> = ({ words }) => {
  const f = useCurrentFrame();
  const l1 = 0;
  const s1 = at(words, 'starmap', 0, 90);
  const s2 = at(words, 'explains', 0, 150);
  const s3 = at(words, 'shows', 0, 200);
  const line = (txt: React.ReactNode, start: number, style: React.CSSProperties) => {
    const p = appear(f, start, 14);
    return <div style={{ opacity: p, transform: `translateY(${(1 - p) * 18}px)`, ...style }}>{txt}</div>;
  };
  return (
    <AbsoluteFill style={{ background: T.paper, justifyContent: 'center', padding: '0 180px' }}>
      {line('Goal apps show the goals people remember to link.', l1 + 4, { font: `500 50px/1.3 ${T.sans}`, color: T.dim, marginBottom: 54 })}
      {line(<><span style={{ color: T.blue, fontWeight: 800 }}>Starmap</span> links the work itself,</>, s1, { font: `700 74px/1.2 ${T.sans}`, color: T.ink })}
      {line('explains every link,', s2, { font: `700 74px/1.2 ${T.sans}`, color: T.ink })}
      {line(<>and shows which goals <span style={{ color: T.orange }}>nobody is working on.</span></>, s3, { font: `700 74px/1.2 ${T.sans}`, color: T.ink })}
    </AbsoluteFill>
  );
};

// ---------- architecture: at most six boxes ----------
const Box: React.FC<{ x: number; y: number; w: number; h?: number; title: string; sub: string; p: number; accent?: string; strong?: boolean }> = ({ x, y, w, h = 170, title, sub, p, accent = T.blue, strong }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 22, background: strong ? T.ink : '#fff', border: `2px solid ${strong ? T.ink : T.line}`,
    boxShadow: '0 14px 40px rgba(9,30,66,.10)', padding: '26px 30px', boxSizing: 'border-box', opacity: p, transform: `translateY(${(1 - p) * 22}px)` }}>
    <div style={{ width: 44, height: 6, borderRadius: 3, background: accent, marginBottom: 16 }} />
    <div style={{ font: `700 36px/1.15 ${T.sans}`, color: strong ? '#fff' : T.ink }}>{title}</div>
    <div style={{ font: `500 25px/1.3 ${T.sans}`, color: strong ? '#C7D1DB' : T.inkSoft, marginTop: 8 }}>{sub}</div>
  </div>
);
const Arrow: React.FC<{ x1: number; y1: number; x2: number; y2: number; p: number }> = ({ x1, y1, x2, y2, p }) => {
  const x = x1 + (x2 - x1) * p, y = y1 + (y2 - y1) * p;
  const ang = Math.atan2(y2 - y1, x2 - x1);
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} width={1} height={1}>
      <line x1={x1} y1={y1} x2={x} y2={y} stroke="#8590A2" strokeWidth={4} strokeLinecap="round" />
      {p > 0.95 && <path d={`M ${x2} ${y2} l ${-18 * Math.cos(ang - 0.45)} ${-18 * Math.sin(ang - 0.45)} M ${x2} ${y2} l ${-18 * Math.cos(ang + 0.45)} ${-18 * Math.sin(ang + 0.45)}`} stroke="#8590A2" strokeWidth={4} strokeLinecap="round" />}
    </svg>
  );
};
export const Architecture: React.FC<{ words: Word[] }> = ({ words }) => {
  const f = useCurrentFrame();
  const a = (w: string, n = 0, fb = 0) => appear(f, at(words, w, n, fb) - 4, 14);
  const twg = a('teamwork', 0, 10), app = a('plus', 0, 50), eng = a('links', 0, 100), prop = a('issue', 0, 140), rovo = a('rovo', 0, 220), mcp = a('mcp', 0, 260);
  const trg = a('engine', 0, 200);
  return (
    <AbsoluteFill style={{ background: T.bg }}>
      <div style={{ position: 'absolute', left: 120, top: 70, font: `700 46px ${T.sans}`, color: T.ink, opacity: appear(f, 0) }}>How it fits together</div>
      <Box x={120} y={200} w={500} title="Teamwork Graph" sub="Atlassian Goals, read live" p={twg} accent={T.purple} />
      <Box x={120} y={420} w={500} title="Jira work + requests" sub="Epics, issues, JSM customer requests" p={app} accent={T.blue} />
      <Arrow x1={630} y1={285} x2={760} y2={420} p={eng} />
      <Arrow x1={630} y1={505} x2={760} y2={505} p={eng} />
      <Box x={770} y={390} w={520} h={230} title="Starmap engine" sub="Forge functions · shared words (TF-IDF) + epic structure" p={eng} strong accent="#4C9AFF" />
      <Arrow x1={1300} y1={460} x2={1420} y2={300} p={prop} />
      <Box x={1430} y={200} w={420} title="Issue property" sub="The link lives on the Jira issue" p={prop} accent={T.green} />
      <Arrow x1={1300} y1={560} x2={1420} y2={700} p={trg} />
      <Box x={1430} y={640} w={420} h={200} title="Map · Rovo · MCP" sub="Forge trigger + Realtime; Rovo agent; MCP tools" p={Math.max(rovo, mcp)} accent={T.orange} />
      <Box x={770} y={700} w={520} h={150} title="Goals made in the app" sub="Forge storage" p={app} accent={T.purple} />
    </AbsoluteFill>
  );
};

// ---------- the insight, over the real map ----------
export const Insight: React.FC<{ words: Word[] }> = ({ words }) => {
  const f = useCurrentFrame();
  const p2 = appear(f, at(words, 'we', 0, 80), 14);
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ background: 'rgba(255,255,255,0.94)', borderRadius: 28, padding: '56px 70px', boxShadow: '0 30px 80px rgba(9,30,66,.25)', maxWidth: 1400 }}>
        <div style={{ font: `600 50px/1.3 ${T.sans}`, color: T.inkSoft, opacity: appear(f, 6) }}>Teamwork Graph was built to show what is connected.</div>
        <div style={{ font: `800 66px/1.25 ${T.sans}`, color: T.ink, marginTop: 24, opacity: p2, transform: `translateY(${(1 - p2) * 16}px)` }}>
          We use it to find what is <span style={{ color: T.orange }}>not</span>.
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- eval table (numbers from HACKATHON.md, run 22 Dec 2026) ----------
export const EvalTable: React.FC<{ words: Word[] }> = ({ words }) => {
  const f = useCurrentFrame();
  const r1 = at(words, 'eight', 0, 120), r1b = at(words, 'one', 0, 170), r2 = at(words, 'twentythree', 0, at(words, 'twenty-three', 0, 230)), r2b = at(words, 'fourteen', 0, 280);
  const rows: [string, React.ReactNode, React.ReactNode, number][] = [
    ['Automatic links', <><b>8</b> <span style={{ color: T.inkSoft }}>(7 right,</span> <b style={{ color: T.red }}>1 wrong</b><span style={{ color: T.inkSoft }}>)</span></>, <><b>23</b> <span style={{ color: T.inkSoft }}>(9 right,</span> <b style={{ color: T.red }}>14 wrong</b><span style={{ color: T.inkSoft }}>)</span></>, r1],
    ['Wrong links on items that serve no goal', <b>0 of 8</b>, <b>7 of 8</b>, r2b + 18],
    ['Asked a person instead of guessing', <b>11</b>, 'never asks', r2b + 36],
    ['Missed (had a goal, left alone)', <b>3</b>, <b>2</b>, r2b + 54],
  ];
  const hl = f >= r2 ? 2 : f >= r1 ? 1 : 0;
  return (
    <AbsoluteFill style={{ background: T.bg, padding: '70px 120px' }}>
      <div style={{ font: `700 50px ${T.sans}`, color: T.ink, opacity: appear(f, 2) }}>Does it link the right things?</div>
      <div style={{ font: `500 30px ${T.sans}`, color: T.inkSoft, marginTop: 12, opacity: appear(f, 10) }}>
        Fresh set: 26 synthetic Jira items, written by our team before any run. Not customer data.
      </div>
      <div style={{ marginTop: 44, background: '#fff', borderRadius: 22, boxShadow: '0 14px 40px rgba(9,30,66,.08)', overflow: 'hidden', opacity: appear(f, 16) }}>
        <div style={{ display: 'grid', gridTemplateColumns: '640px 1fr 1fr', padding: '24px 40px', font: `700 30px ${T.sans}`, color: T.dim, borderBottom: `2px solid ${T.line}` }}>
          <span />
          <span style={{ color: hl === 1 ? T.blue : T.ink }}>Starmap engine</span>
          <span style={{ color: hl === 2 ? T.blue : T.ink }}>Keyword baseline</span>
        </div>
        {rows.map(([k, a, b, s], i) => {
          const p = appear(f, 20 + i * 5, 12);
          const v = appear(f, s, 10);
          return (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '640px 1fr 1fr', padding: '26px 40px', alignItems: 'center', borderBottom: i < rows.length - 1 ? `1px solid #EEF0F2` : 'none',
              font: `500 36px ${T.sans}`, color: T.ink, opacity: p, background: i === 0 && f >= r1 && f < r2b + 18 ? '#F5F9FF' : 'transparent' }}>
              <span style={{ font: `500 30px/1.25 ${T.sans}`, color: T.inkSoft }}>{k}</span>
              <span style={{ opacity: i === 0 ? appear(f, r1, 10) : v }}>{a}</span>
              <span style={{ opacity: i === 0 ? appear(f, r2, 10) : v }}>{b}</span>
            </div>
          );
        })}
      </div>
      <div style={{ font: `500 26px ${T.sans}`, color: T.dim, marginTop: 26, opacity: appear(f, r1b) }}>
        Raw results in the repo: eval/results/. Dev set (42 cases, used while building) is reported separately.
      </div>
    </AbsoluteFill>
  );
};

// ---------- the limit, spoken with its weakness ----------
export const Limit: React.FC<{ words: Word[] }> = ({ words }) => {
  const f = useCurrentFrame();
  const m = at(words, 'missed', 0, 120), w = at(words, 'why', 0, 180);
  const item = (txt: React.ReactNode, s: number) => {
    const p = appear(f, s, 12);
    return <div style={{ display: 'flex', gap: 18, alignItems: 'baseline', opacity: p, transform: `translateX(${(1 - p) * 16}px)`, font: `500 34px/1.35 ${T.sans}`, color: T.ink, marginTop: 18 }}><span style={{ color: T.red }}>●</span><span>{txt}</span></div>;
  };
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'flex-start', padding: '0 0 0 110px' }}>
      <div style={{ background: 'rgba(255,255,255,0.97)', borderRadius: 26, padding: '46px 56px', width: 980, boxShadow: '0 30px 80px rgba(9,30,66,.22)' }}>
        <div style={{ font: `800 50px/1.2 ${T.sans}`, color: T.ink, opacity: appear(f, 4) }}>Matching is lexical: shared words, not meaning.</div>
        <div style={{ font: `600 28px ${T.sans}`, color: T.dim, marginTop: 26, opacity: appear(f, m - 10) }}>Known failures on the fresh set</div>
        {item(<>3 paraphrases with no shared words were missed</>, m)}
        {item(<>1 wrong link: “same day” sent a leaver-account task to the shipping goal</>, m + 18)}
        {item(<>4 “no goal” items were asked about, not left alone</>, m + 36)}
        <div style={{ font: `700 32px ${T.sans}`, color: T.blue, marginTop: 30, opacity: appear(f, w) }}>So close calls go to a person.</div>
      </div>
    </AbsoluteFill>
  );
};

// ---------- end card ----------
export const EndCard: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: T.paper, padding: '110px 150px', justifyContent: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 26, opacity: appear(f, 0) }}>
        {/* the app's own product mark (static/starmap/src/App.jsx, Logo) */}
        <svg width="84" height="84" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill={T.blue} /><path d="M9 22 16 12l7 9" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" /><rect x="11.5" y="8.5" width="9" height="7" rx="2" fill="#fff" /><circle cx="9" cy="22.5" r="2.2" fill="#fff" /><circle cx="23" cy="21.5" r="2.2" fill="#fff" /></svg>
        <div>
          <div style={{ font: `800 84px ${T.sans}`, color: T.ink, lineHeight: 1 }}>Starmap</div>
          <div style={{ font: `500 36px ${T.sans}`, color: T.inkSoft, marginTop: 10 }}>Every task, mapped to why it matters.</div>
        </div>
      </div>
      <div style={{ font: `600 40px/1.35 ${T.sans}`, color: T.ink, marginTop: 56, maxWidth: 1500, opacity: appear(f, 8) }}>
        Goal apps show the goals people remember to link. Starmap links the work itself, explains every link, and shows which goals nobody is working on.
      </div>
      <div style={{ font: `600 38px ${T.mono}`, color: T.blue, marginTop: 44, opacity: appear(f, 16) }}>github.com/priteshvirat24/starmap-codegeist</div>
      <div style={{ font: `500 30px ${T.sans}`, color: T.inkSoft, marginTop: 14, opacity: appear(f, 20) }}>Forge app for Jira · install link on the Devpost page · “Load demo data” builds the sample company</div>
      <div style={{ font: `500 28px ${T.sans}`, color: T.ink, marginTop: 34, opacity: appear(f, 24) }}>Teamwork Graph · Forge triggers · Forge Realtime · Rovo agent · MCP tools</div>
      <div style={{ font: `400 23px/1.45 ${T.sans}`, color: T.dim, marginTop: 40, maxWidth: 1600, opacity: appear(f, 30) }}>
        Maya is an illustrative persona. Preview clips are the app’s local preview mode with sample data; live shots are from our Jira development site, 22 Dec 2026.
        Eval cases are synthetic and written by the team. Voice: AI-generated (ElevenLabs). Music: original, generated for this video.
      </div>
    </AbsoluteFill>
  );
};
