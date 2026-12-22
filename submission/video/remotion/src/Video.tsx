// Starmap demo video, Codegeist 2026. Picture is cut to the per-beat narration in timeline.json
// (built by scripts/timeline.py from the ElevenLabs clips and their word timings).
//
// Footage: clips/preview.mp4 is the app's local preview mode (`?lumen&demo`, the real engine over the
// same Lumen sample data the seeder loads into Jira); live/*.jpg are screenshots of our Jira development site.
import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import tl from './timeline.json';
import { T } from './theme';
import { Captions, Clip, Fade, Key, Mono, SourceLabel, Src, Still, Tag, Word } from './ui';
import { Architecture, Contrast, EndCard, EvalTable, Hook, Insight, JiraList, Limit } from './faux';

const S = (s: number) => Math.round(s * 30);
const PV = 'clips/preview.mp4';
const L = (n: string) => `live/${n}.jpg`;
const k = (t: number, x: number, y: number, s: number): Key => ({ f: S(t), x, y, s });

type Shot = { at: number; src: Src; el: React.ReactNode };
const Shots: React.FC<{ shots: Shot[]; dur: number }> = ({ shots, dur }) => (
  <>
    {shots.map((s, i) => {
      const from = S(s.at), to = i + 1 < shots.length ? S(shots[i + 1].at) : dur;
      return (
        <Sequence key={i} from={from} durationInFrames={Math.max(1, to - from)}>
          <Fade dur={to - from} inF={i === 0 ? 8 : 6}>{s.el}<SourceLabel kind={s.src} /></Fade>
        </Sequence>
      );
    })}
  </>
);

const Blur: React.FC<{ children: React.ReactNode; px?: number }> = ({ children, px = 7 }) => (
  <AbsoluteFill style={{ filter: `blur(${px}px) saturate(0.8)`, transform: 'scale(1.03)' }}>{children}</AbsoluteFill>
);

function scene(id: string, dur: number, w: Word[]): React.ReactNode {
  switch (id) {
    case 'b01_hook':
      return <Shots dur={dur} shots={[{ at: 0, src: 'story', el: <Hook words={w} /> }]} />;
    case 'b02_turn':
      return <Shots dur={dur} shots={[{ at: 0, src: 'story', el: <JiraList words={w} /> }]} />;
    case 'b03_contrast':
      return <Shots dur={dur} shots={[{ at: 0, src: 'none', el: <Contrast words={w} /> }]} />;
    case 'b04_map':
      return (
        <Shots dur={dur} shots={[{ at: 0, src: 'preview', el: (
          <Clip src={PV} from={0} rate={0.5} keys={[k(0, 0.5, 0.5, 1), k(1.6, 0.5, 0.5, 1.05), k(2.6, 0.2, 0.07, 2.1), k(5.2, 0.2, 0.07, 2.1), k(5.9, 0.36, 0.76, 1.7), k(7.8, 0.36, 0.76, 1.7), k(8.4, 0.56, 0.52, 1.9)]} />
        ) }]} />
      );
    case 'b05_heal':
      return (
        <>
          <Shots dur={dur} shots={[
            { at: 0, src: 'preview', el: <Clip src={PV} from={4.7} keys={[k(0, 0.62, 0.25, 1.35), k(1.4, 0.5, 0.5, 1.0), k(3.0, 0.45, 0.42, 1.12)]} /> },
            { at: 7.4, src: 'preview', el: <Clip src={PV} from={23.5} rate={0.7} keys={[k(0, 0.45, 0.42, 1.12), k(2.2, 0.3, 0.13, 1.75)]} /> },
          ]} />
          <Tag at={S(8.6)} until={dur - 4} x={980} y={800} tone="dark">14 links written · <Mono>Jira REST · PUT issue property</Mono></Tag>
        </>
      );
    case 'b06_why':
      return (
        <Shots dur={dur} shots={[
          { at: 0, src: 'live', el: <Still src={L('03b-linked-dot-reason-SHOP-53')} keys={[k(0, 0.62, 0.6, 1.1), k(2.0, 0.74, 0.72, 1.45)]} /> },
          { at: 6.1, src: 'preview', el: <Clip src={PV} from={12.6} keys={[k(0, 0.4, 0.24, 1.7)]} /> },
        ]} />
      );
    case 'b07_questions':
      return <Shots dur={dur} shots={[{ at: 0, src: 'live', el: <Still src={L('04-questions-panel')} keys={[k(0, 0.62, 0.5, 1.12), k(4.8, 0.62, 0.52, 1.3)]} /> }]} />;
    case 'b08_live89':
      return <Shots dur={dur} shots={[{ at: 0, src: 'live', el: <Still src={L('02b-after-heal-89')} keys={[k(0, 0.6, 0.5, 1.0), k(1.0, 0.6, 0.5, 1.0), k(4.4, 0.4, 0.22, 1.5)]} /> }]} />;
    case 'b09_rovo':
      return (
        <>
          <Shots dur={dur} shots={[
            { at: 0, src: 'preview', el: <Still src="images/preview-89.png" aspect={16 / 9} keys={[k(0, 0.5, 0.5, 1.15), k(2.2, 0.56, 0.52, 1.9)]} /> },
            { at: 2.7, src: 'live', el: <Still src={L('11a-rovo-starmap-agent-answer')} keys={[k(0, 0.75, 0.4, 1.15), k(3.5, 0.82, 0.48, 1.4)]} /> },
          ]} />
          <Tag at={S(4.3)} until={dur} x={90} y={150} tone="blue">Rovo · Starmap agent</Tag>
        </>
      );
    case 'b10_rescue':
      return (
        <Shots dur={dur} shots={[
          { at: 0, src: 'preview', el: <Clip src={PV} from={33.4} keys={[k(0, 0.8, 0.5, 1.6), k(1.6, 0.8, 0.5, 1.6), k(3.4, 0.7, 0.58, 1.45), k(5.8, 0.7, 0.58, 1.45), k(6.8, 0.84, 0.5, 2.0)]} /> },
          { at: 8.8, src: 'live', el: <Still src={L('05d-rescue-evidence')} keys={[k(0, 0.8, 0.3, 1.3), k(4.0, 0.8, 0.34, 1.45), k(7.5, 0.8, 0.42, 1.45)]} /> },
        ]} />
      );
    case 'b11_create':
      return (
        <Shots dur={dur} shots={[{ at: 0, src: 'preview', el: <Clip src={PV} from={44.3} rate={1.6} keys={[k(0, 0.84, 0.62, 1.7), k(1.5, 0.84, 0.62, 1.7), k(2.3, 0.52, 0.38, 1.35)]} /> }]} />
      );
    case 'b12_trigger':
      return (
        <>
          <Shots dur={dur} shots={[
            { at: 0, src: 'preview', el: <Clip src={PV} from={50.1} keys={[k(0, 0.42, 0.36, 1.3), k(6.0, 0.4, 0.3, 1.45)]} /> },
            { at: 10.0, src: 'live', el: <Still src={L('07-live-link-toast-SHOP-102')} keys={[k(0, 0.55, 0.45, 1.05), k(2.6, 0.6, 0.47, 1.5)]} /> },
          ]} />
          <Tag at={S(2.2)} until={S(9.8)} x={90} y={150}>New Jira issue: “Page on-call when platform uptime drops below 99.95%”</Tag>
          <Tag at={S(4.5)} until={S(9.8)} x={90} y={235} tone="blue"><Mono>Forge trigger · avi:jira:created:issue</Mono></Tag>
          <Tag at={S(7.3)} until={S(9.8)} x={90} y={320} tone="blue"><Mono>Forge Realtime · publishGlobal</Mono></Tag>
        </>
      );
    case 'b13_activity':
      return <Shots dur={dur} shots={[{ at: 0, src: 'live', el: <Still src={L('08-activity-panel')} keys={[k(0, 0.62, 0.5, 1.1), k(2.6, 0.69, 0.6, 1.45), k(9.4, 0.69, 0.62, 1.45), k(11.4, 0.69, 0.95, 1.45)]} /> }]} />;
    case 'b14_normal':
      return (
        <Shots dur={dur} shots={[
          { at: 0, src: 'preview', el: <Still src="images/preview-89.png" aspect={16 / 9} keys={[k(0, 0.4, 0.4, 1.1), k(5.6, 0.42, 0.42, 1.3)]} /> },
          { at: 5.6, src: 'live', el: <Still src={L('10-issue-panel-why-this-matters-SHOP-53')} keys={[k(0, 0.5, 0.55, 1.15), k(4.0, 0.49, 0.6, 1.4)]} /> },
          { at: 10.0, src: 'preview', el: <Clip src={PV} from={70.0} keys={[k(0, 0.4, 0.62, 1.2)]} /> },
        ]} />
      );
    case 'b15_arch':
      return <Shots dur={dur} shots={[{ at: 0, src: 'none', el: <Architecture words={w} /> }]} />;
    case 'b16_insight':
      return <Shots dur={dur} shots={[{ at: 0, src: 'live', el: <><Blur><Still src={L('02b-after-heal-89')} keys={[k(0, 0.6, 0.55, 1.05), k(6.6, 0.6, 0.55, 1.12)]} /></Blur><Insight words={w} /></> }]} />;
    case 'b17_eval':
      return <Shots dur={dur} shots={[{ at: 0, src: 'none', el: <EvalTable words={w} /> }]} />;
    case 'b18_limit':
      return <Shots dur={dur} shots={[{ at: 0, src: 'preview', el: <><Still src="images/preview-questions.png" aspect={16 / 9} keys={[k(0, 0.75, 0.42, 1.2), k(9, 0.8, 0.42, 1.3)]} /><AbsoluteFill style={{ background: 'rgba(23,43,77,0.18)' }} /><Limit words={w} /></> }]} />;
    case 'b19_close':
      return <Shots dur={dur} shots={[{ at: 0, src: 'preview', el: <Still src="images/preview-close.png" aspect={16 / 9} keys={[k(0, 0.5, 0.5, 1.0), k(2.6, 0.5, 0.5, 1.0), k(4.6, 0.72, 0.42, 1.6)]} /> }]} />;
  }
  return null;
}

export const StarmapDemo: React.FC = () => (
  <AbsoluteFill style={{ background: T.paper, fontFamily: T.sans }}>
    <AbsoluteFill style={{ background: '#F4F5F7' }} />
    <Audio src={staticFile('audio/bed.wav')} volume={0.16} />
    {tl.beats.map((b) => {
      const w = b.words.map((x) => ({ w: x.w, f: x.f - b.from }));
      return (
        <Sequence key={b.id} from={b.from} durationInFrames={b.dur}>
          {scene(b.id, b.dur, w)}
          <Captions caps={b.caps.map((c) => ({ ...c, from: c.from - b.from, to: c.to - b.from }))} words={w} />
          <Sequence from={b.vo - b.from}><Audio src={staticFile(`vo/${b.id}.mp3`)} /></Sequence>
        </Sequence>
      );
    })}
    <Sequence from={tl.endcard} durationInFrames={tl.total - tl.endcard}>
      <Fade dur={tl.total - tl.endcard} inF={10}><EndCard /></Fade>
    </Sequence>
  </AbsoluteFill>
);
