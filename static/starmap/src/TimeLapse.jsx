import Icon from './Icon.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useElementSize } from './hooks.js';

// Biggest 7-day fall in the history, for the annotation.
export function biggestDrop(history) {
  let best = null;
  for (let i = 7; i < history.length; i++) {
    const fall = history[i - 7].score - history[i].score;
    if (fall >= 8 && (!best || fall > best.fall)) best = { index: i, fall };
  }
  if (!best) return null;
  return { ...best, week: Math.floor(best.index / 7) + 1 };
}

function fmt(date) {
  try {
    return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  } catch {
    return date;
  }
}

// Plot geometry (px). Left gutter holds the y-axis labels, bottom gutter the dates.
const CH = 92;
const GL = 40;
const GR = 12;
const GT = 10;
const GB = 22;

// Alignment over the last days as an area chart. Scrub with the slider, the arrow keys
// on the slider, or by clicking the chart; the map shows that day's goal states.
export default function TimeLapse({ history, index, onChange, reduced, liveScore }) {
  const n = history.length;
  const last = n - 1;
  const cur = index == null ? last : index;
  const [playing, setPlaying] = useState(false);
  const timer = useRef(null);
  const chartRef = useRef(null);
  const { width } = useElementSize(chartRef);
  const drop = useMemo(() => biggestDrop(history), [history]);

  const pw = Math.max(10, width - GL - GR);
  const ph = CH - GT - GB;
  const xAt = (i) => GL + (last ? (i / last) * pw : 0);
  const yAt = (v) => GT + (1 - v / 100) * ph;

  const paths = useMemo(() => {
    if (n < 2 || !width) return null;
    const pts = history.map((h, i) => `${xAt(i).toFixed(1)},${yAt(h.score).toFixed(1)}`);
    return { line: `M${pts.join('L')}`, area: `M${xAt(0)},${yAt(0)}L${pts.join('L')}L${xAt(last)},${yAt(0)}Z` };
  }, [history, n, width]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing) return undefined;
    timer.current = setInterval(() => {
      onChange((prev) => {
        const p = prev == null ? 0 : prev;
        if (p >= last) {
          setPlaying(false);
          return null;
        }
        return p + 1;
      });
    }, reduced ? 250 : 70);
    return () => clearInterval(timer.current);
  }, [playing, last, onChange, reduced]);

  if (n < 2) {
    return (
      <footer className="sm-timelapse sm-timelapse-empty">
        <span className="sm-muted">The alignment trend appears after Starmap has recorded a few daily snapshots.</span>
      </footer>
    );
  }

  const h = history[cur];
  const viewingPast = index != null && index < last;
  const pick = (clientX) => {
    const r = chartRef.current.getBoundingClientRect();
    const i = Math.round(((clientX - r.left - GL) / pw) * last);
    const v = Math.max(0, Math.min(last, i));
    setPlaying(false);
    onChange(v >= last ? null : v);
  };
  const dateTicks = [0, Math.round(last / 2), last];
  const callout = drop && width ? { x: xAt(drop.index), y: yAt(history[drop.index].score) } : null;

  return (
    <footer className="sm-timelapse" aria-label={`Alignment over the last ${n} days`}>
      <button
        className="sm-btn sm-play"
        onClick={() => {
          if (!playing && (index == null || index >= last)) onChange(0);
          setPlaying((p) => !p);
        }}
        aria-label={playing ? 'Pause time-lapse' : 'Play time-lapse'}
      >
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <div className="sm-tl-chart" ref={chartRef}>
        {width > 0 && paths && (
          <svg width={width} height={CH} className="sm-tl-svg" onClick={(e) => pick(e.clientX)} aria-hidden="true">
            <defs>
              <linearGradient id="sm-tl-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" className="sm-tl-stop-top" />
                <stop offset="100%" className="sm-tl-stop-bottom" />
              </linearGradient>
            </defs>
            {[0, 50, 100].map((v) => (
              <g key={v}>
                <line x1={GL} x2={GL + pw} y1={yAt(v)} y2={yAt(v)} className="sm-tl-grid" />
                <text x={GL - 8} y={yAt(v) + 4} textAnchor="end" className="sm-tl-axis">{`${v}%`}</text>
              </g>
            ))}
            {dateTicks.map((i, k) => (
              <text key={i} x={xAt(i)} y={CH - 4} textAnchor={k === 0 ? 'start' : k === 2 ? 'end' : 'middle'} className="sm-tl-axis">
                {i === last ? 'Today' : fmt(history[i].date)}
              </text>
            ))}
            <path d={paths.area} className="sm-tl-area" fill="url(#sm-tl-grad)" />
            <path d={paths.line} className="sm-tl-line" />
            {callout && <circle cx={callout.x} cy={callout.y} r={4} className="sm-tl-drop" />}
            <line x1={xAt(cur)} x2={xAt(cur)} y1={GT} y2={GT + ph} className="sm-tl-cursor" />
            <circle cx={xAt(cur)} cy={yAt(h.score)} r={4.5} className="sm-tl-point" />
          </svg>
        )}
        {callout && (
          <button
            className="sm-tl-note"
            style={{ left: Math.min(width - 230, Math.max(0, callout.x + 10)), top: Math.max(0, callout.y - 34) }}
            onClick={() => {
              setPlaying(false);
              onChange(drop.index);
            }}
          >
            <Icon name="risk" size={14} /> Week {drop.week}: alignment fell {drop.fall} points
          </button>
        )}
        <input
          type="range"
          min={0}
          max={last}
          value={cur}
          onChange={(e) => {
            setPlaying(false);
            const v = Number(e.target.value);
            onChange(v >= last ? null : v);
          }}
          aria-label="Day to show on the map"
          aria-valuetext={`${fmt(h.date)}, alignment ${h.score}%`}
          className="sm-range"
          style={{ left: GL - 8, width: pw + 16 }}
        />
      </div>
      <div className="sm-tl-read" aria-live="polite">
        <span className="sm-tl-date">{viewingPast ? fmt(h.date) : 'Today'}</span>
        <span className="sm-tl-score">{viewingPast || liveScore == null ? h.score : liveScore}%</span>
        <button
          className="sm-btn sm-btn-sm"
          style={viewingPast ? undefined : { visibility: 'hidden' }}
          aria-hidden={!viewingPast}
          tabIndex={viewingPast ? 0 : -1}
          onClick={() => {
            setPlaying(false);
            onChange(null);
          }}
        >
          Back to today
        </button>
      </div>
    </footer>
  );
}
