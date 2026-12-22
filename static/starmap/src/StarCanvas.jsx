import Icon from './Icon.jsx';
import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useElementSize } from './hooks.js';
import { STATE_LABEL } from './model.js';
import { StateLozenge } from './GoalPanel.jsx';
import { initials } from './RescueCards.jsx';

// The map: goal cards (HTML, so text renders crisply at its real size) on top of an
// unscaled SVG layer holding the work dots, link lines and the "Not linked" band.
// The layout is computed by App in this element's pixel size (reported via onResize).

const GoalCard = memo(function GoalCard({ goal, card, state, dim, ghost, selected, ignite, onSelect, onHover }) {
  const atl = goal.source === 'atlassian';
  const active = goal.activeCount ?? 0;
  const total = goal.workCount ?? 0;
  const label = `Goal: ${goal.name}. ${STATE_LABEL[state]}. ${active} active of ${total} linked items.${goal.owner ? ` Owner ${goal.owner}.` : ''}${atl ? ' Atlassian goal from Teamwork Graph.' : ''}`;
  return (
    <button
      type="button"
      className={`sm-card sm-acc-${card.accent} sm-card-${state}${dim ? ' sm-dim' : ''}${ghost ? ' sm-ghost' : ''}${selected ? ' sm-selected' : ''}${ignite ? ' sm-ignite' : ''}`}
      style={{ left: card.x - card.w / 2, top: card.y - card.h / 2, width: card.w, height: card.h }}
      aria-pressed={selected}
      aria-label={label}
      title={goal.name}
      onMouseEnter={() => onHover(goal.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(goal.id)}
      onBlur={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(goal.id);
      }}
    >
      <span className="sm-card-top">
        <span className="sm-card-name">{goal.name}</span>
        {goal.owner && card.owner && (
          <span className="sm-card-avatar" aria-hidden="true">
            {initials(goal.owner)}
          </span>
        )}
      </span>
      <span className="sm-card-meta">
        <StateLozenge state={state} key={state} />
        {active > 0 && <span className="sm-card-count">{active} active</span>}
        {atl && (
          <span className="sm-card-atl" title="Atlassian goal, read from Teamwork Graph">
            <Icon name="goal" size={14} />
          </span>
        )}
      </span>
      {/* Share of this goal's linked work that is still active. */}
      <span className="sm-card-bar" aria-hidden="true">
        <span style={{ width: `${total ? Math.round((active / total) * 100) : 0}%` }} />
      </span>
    </button>
  );
});

const ItemDot = memo(function ItemDot({ node, accent, x, y, fromX, fromY, delay, dim, ghost, auto, spawn, focusable, onHover, onPin }) {
  const [pos, setPos] = useState(fromX != null ? { x: fromX, y: fromY } : { x, y });
  useEffect(() => {
    if (pos.x === x && pos.y === y) return undefined;
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setPos({ x, y })));
    return () => cancelAnimationFrame(raf);
  }, [x, y]); // eslint-disable-line react-hooks/exhaustive-deps

  const it = node.item;
  const k = node.kind;
  const label =
    k === 'stray'
      ? `${it.type === 'epic' ? 'Epic' : 'Work item'} ${it.key}: ${it.summary}. Not linked to a goal.${it.suggestion?.goalName ? ` Best match: ${it.suggestion.goalName}.` : ''}`
      : `${it.type === 'epic' ? 'Epic' : 'Work item'} ${it.key}: ${it.summary}.${it.active ? '' : ' Done.'}${auto ? ' Linked automatically.' : ''}`;
  return (
    <g
      className={`sm-node${accent ? ` sm-acc-${accent}` : ''} sm-${k}${it.active ? '' : ' sm-done'}${dim ? ' sm-dim' : ''}${ghost ? ' sm-ghost' : ''}${auto ? ' sm-auto' : ''}${spawn ? ' sm-spawn' : ''}${node.hidden ? ' sm-hidden' : ''}`}
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)`, transitionDelay: delay ? `${delay}ms` : undefined }}
      tabIndex={focusable && !node.hidden ? 0 : -1}
      role="button"
      aria-label={label}
      onMouseEnter={() => onHover(node.key)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(node.key)}
      onBlur={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation();
        onPin(node.key);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPin(node.key);
        }
      }}
    >
      <circle r={Math.max(8, node.r + 4)} className="sm-hit" />
      <circle r={node.r + 2.5} className="sm-ring" />
      <circle r={node.r} className="sm-core" />
      {spawn && <circle r={node.r} className="sm-pulse" />}
    </g>
  );
});

// Details for one work item: hover shows it, click pins it. Never leaves the map.
function Popover({ node, meta, bounds, onClose, onUndo, onOpen, onLink, pinned }) {
  const ref = useRef(null);
  const [top, setTop] = useState(null);
  const sx = node?.x ?? 0;
  const sy = node?.y ?? 0;
  useLayoutEffect(() => {
    if (!node || !ref.current) return;
    const ph = ref.current.offsetHeight;
    setTop(Math.max(8, Math.min(bounds.height - ph - 8, sy - 24)));
  }, [node, sy, bounds.height, meta, pinned]);
  if (!node) return null;
  const left = sx > bounds.width - 340 ? Math.max(8, sx - 316) : sx + 16;
  const it = node.item;
  const sug = it.suggestion;
  return (
    <div
      ref={ref}
      className="sm-popover"
      style={{ left, top: top ?? Math.max(8, sy - 24), maxHeight: bounds.height - 16 }}
      role={pinned ? 'dialog' : 'tooltip'}
      aria-label={`${it.key} details`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="sm-pop-head">
        <span className="sm-key">{it.key}</span>
        <span className="sm-pop-type">{it.type === 'epic' ? 'Epic' : 'Work item'}{it.active ? '' : ' \u00B7 Done'}</span>
        {pinned && (
          <button className="sm-icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={12} />
          </button>
        )}
      </div>
      <div className="sm-pop-title">{it.summary}</div>
      {meta ? (
        <>
          <div className="sm-pop-line">
            <span className="sm-dot sm-dot-auto" aria-hidden="true" /> Linked automatically to <strong>{meta.goalName}</strong>
          </div>
          <Confidence value={meta.confidence} />
          {meta.reasons?.length > 0 && (
            <ul className="sm-reasons">
              {meta.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </>
      ) : node.kind === 'stray' ? (
        <>
          <div className="sm-pop-line">
            <span className="sm-dot sm-dot-stray" aria-hidden="true" /> Not linked to a goal
          </div>
          {sug && sug.goalName && (
            <>
              <div className="sm-pop-line">
                Best match: <strong>{sug.goalName}</strong>
              </div>
              <Confidence value={sug.confidence} />
              {sug.reasons?.length > 0 && (
                <ul className="sm-reasons">
                  {sug.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      ) : (
        <div className="sm-pop-line">
          {it.via === 'epic' ? `Serves its goal through epic ${it.epicKey || node.parent}` : 'Linked directly to its goal'}
        </div>
      )}
      <div className="sm-pop-actions">
        {meta && (
          <button className="sm-btn sm-btn-sm" onClick={() => onUndo(it.key, meta.goalId)}>
            Undo link
          </button>
        )}
        {!meta && node.kind === 'stray' && sug?.goalId && sug.action !== 'none' && (
          <button className="sm-btn sm-btn-sm" onClick={() => onLink(it.key, sug.goalId, sug)}>
            Link to goal
          </button>
        )}
        <button className="sm-btn sm-btn-link sm-btn-sm" onClick={() => onOpen(it.key)}>
          Open in Jira <Icon name="external" size={12} />
        </button>
      </div>
    </div>
  );
}

export function Confidence({ value }) {
  if (value == null) return null;
  const pct = Math.round(value * 100);
  return (
    <div className="sm-conf" aria-label={`${pct}% confidence`}>
      <div className="sm-conf-bar">
        <span style={{ width: `${pct}%` }} />
      </div>
      <span className="sm-conf-num">{pct}% confidence</span>
    </div>
  );
}

export default function StarCanvas({
  layout,
  onResize,
  goals,
  goalStates,
  selectedGoalId,
  onSelectGoal,
  autoMeta,
  delays,
  spawnFrom,
  spawnKeys,
  ghost,
  evidence,
  igniteGoalId,
  onUndoLink,
  onOpenIssue,
  onLinkStray,
  healCount = 0,
  totalItems = 0,
  children,
}) {
  const wrapRef = useRef(null);
  const size = useElementSize(wrapRef);
  const [hoverKey, setHoverKey] = useState(null);
  const [pinKey, setPinKey] = useState(null);
  // Hovering or focusing a goal card highlights its whole constellation.
  const [hoverGoal, setHoverGoal] = useState(null);

  useEffect(() => {
    if (size.width && size.height) onResize?.({ width: Math.round(size.width), height: Math.round(size.height) });
  }, [size.width, size.height, onResize]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setPinKey(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const goalOrder = useMemo(() => new Map(goals.map((g, i) => [g.id, i])), [goals]);
  const goalById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);
  const ghostSet = ghost?.keys;

  const itemNodes = useMemo(() => {
    if (!layout) return [];
    const arr = layout.nodes.filter((n) => n.kind !== 'goal');
    const rank = { epic: 0, issue: 1, stray: 2 };
    return arr.sort((a, b) => {
      const ga = a.goalId ? goalOrder.get(a.goalId) ?? 99 : 100;
      const gb = b.goalId ? goalOrder.get(b.goalId) ?? 99 : 100;
      return ga - gb || rank[a.kind] - rank[b.kind];
    });
  }, [layout, goalOrder]);

  // Customer-request evidence for a goal being rescued: a few rows of dots under its card.
  const evidenceDots = useMemo(() => {
    if (!evidence || !layout) return null;
    const c = layout.cards.get(evidence.goalId);
    if (!c) return null;
    const per = 12;
    const step = 11;
    const dots = evidence.keys.map((k, i) => {
      const row = Math.floor(i / per);
      const inRow = Math.min(per, evidence.keys.length - row * per);
      return { k, i, x: c.x + (i % per - (inRow - 1) / 2) * step, y: c.y + c.h / 2 + 16 + row * step };
    });
    const rows = Math.ceil(evidence.keys.length / per);
    return { dots, label: { x: c.x, y: c.y + c.h / 2 + 16 + rows * step + 12 } };
  }, [evidence, layout]);

  if (!layout) {
    return (
      <div className="sm-map" ref={wrapRef}>
        {children}
      </div>
    );
  }

  const activeKey = pinKey || hoverKey;
  const activeNode = activeKey ? layout.byId.get(activeKey) : null;
  const activeMeta = activeNode
    ? autoMeta.get(activeNode.key) ||
      (activeNode.src?.linkedBy === 'auto' && activeNode.goalId
        ? { goalId: activeNode.goalId, goalName: goalById.get(activeNode.goalId)?.name, confidence: activeNode.src.linkConfidence ?? activeNode.src.confidence, reasons: activeNode.src.linkReasons ?? activeNode.src.reasons }
        : null)
    : null;

  const isAuto = (n) => autoMeta.has(n.key) || n.src?.linkedBy === 'auto';
  const focusGoal = selectedGoalId || hoverGoal;
  const isDim = (n) => {
    if (!focusGoal) return false;
    if (n.kind === 'goal') return n.goalId !== focusGoal;
    return !n.goalIds.includes(focusGoal);
  };
  const accentOf = (gid) => (gid ? layout.cards.get(gid)?.accent : null);
  // A gentle curve from an item to its goal (or epic): bow sideways by 12% of the length.
  const curve = (a, b) => {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return `M${a.x},${a.y} Q${mx - dy * 0.12},${my + dx * 0.12} ${b.x},${b.y}`;
  };

  // "auto" tag at the middle of the hovered auto-linked line.
  let autoTag = null;
  if (activeNode && activeNode.kind !== 'stray' && isAuto(activeNode)) {
    const e = layout.edges.find((x) => x.from === activeNode.key);
    const b = e && layout.byId.get(e.to);
    if (b) autoTag = { x: (activeNode.x + b.x) / 2, y: (activeNode.y + b.y) / 2 };
  }

  const { band } = layout;
  const strayCount = band.count;

  return (
    <div
      className="sm-map"
      ref={wrapRef}
      onClick={() => {
        setPinKey(null);
        if (selectedGoalId) onSelectGoal(null);
      }}
    >
      {/* Scrolls only when many goals do not fit a short window. */}
      <div className="sm-scroll">
      <div className="sm-canvas" style={{ height: layout.height }}>
      <svg width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`} className="sm-svg" role="group" aria-label="Map of goals and the work linked to them">
        {/* One soft zone per goal: its constellation. Goals with no work get a dashed outline. */}
        <g className="sm-zones" aria-hidden="true">
          {goals.map((g) => {
            const z = layout.zones.get(g.id);
            if (!z) return null;
            const empty = !(g.workCount > 0);
            return (
              <rect
                key={g.id}
                x={z.x}
                y={z.y}
                width={z.w}
                height={z.h}
                rx={18}
                className={`sm-zone sm-acc-${layout.cards.get(g.id).accent}${empty ? ' sm-zone-empty' : ''}${focusGoal && focusGoal !== g.id ? ' sm-dim' : ''}${focusGoal === g.id ? ' sm-zone-on' : ''}`}
              />
            );
          })}
        </g>

        {/* The "Not linked to a goal" holding tray */}
        <g className="sm-band" aria-hidden="true">
          <rect x={band.x} y={band.y} width={band.w} height={band.h} rx={8} className="sm-band-bg" />
          {totalItems > 0 && (
          <text x={band.x + 16} y={band.y + 24} className="sm-band-title">
            Not linked to a goal
          </text>
          )}
          {totalItems > 0 && (
          <g transform={`translate(${band.x + 172} ${band.y + 11})`}>
            <rect width={String(strayCount).length * 8 + 16} height={20} rx={10} className="sm-band-badge" />
            <text x={(String(strayCount).length * 8 + 16) / 2} y={14.5} textAnchor="middle" className="sm-band-badge-text">{strayCount}</text>
          </g>
          )}
          {!strayCount && (
            <text x={band.x + 16} y={band.y + 56} className="sm-band-hint">
              {totalItems ? 'Every active work item serves a goal.' : ''}
            </text>
          )}
          {strayCount > 0 && healCount > 0 && !band.hidden && (
            <text x={band.x + band.w - 16} y={band.y + 24} textAnchor="end" className="sm-band-hint">
              {`${healCount} can be linked automatically \u00B7 hover a dot for details`}
            </text>
          )}
          {band.hidden > 0 && (
            <text x={band.x + band.w - 16} y={band.y + 24} textAnchor="end" className="sm-band-hint">
              {`+${band.hidden} more not shown`}
            </text>
          )}
        </g>

        <g className="sm-edges" aria-hidden="true">
          {layout.edges.map((e) => {
            const a = layout.byId.get(e.from);
            const b = layout.byId.get(e.to);
            if (!a || !b) return null;
            const d = delays.get(e.from);
            const auto = isAuto(a);
            const hot = activeKey === e.from;
            return (
              <path
                key={e.id}
                d={curve(a, b)}
                pathLength={1}
                className={`sm-edge sm-acc-${accentOf(e.goalId)}${auto ? ' sm-edge-auto' : ''}${d != null ? ' sm-draw' : ''}${isDim(a) ? ' sm-dim' : ''}${ghostSet?.has(e.from) ? ' sm-ghost' : ''}${hot ? ' sm-hot' : ''}`}
                style={d != null ? { animationDelay: `${d + 700}ms` } : undefined}
              />
            );
          })}
        </g>

        {/* Invisible wide hit-lines so an auto-linked line itself can be hovered. */}
        <g className="sm-edge-hits">
          {layout.edges.map((e) => {
            const a = layout.byId.get(e.from);
            if (!a || !isAuto(a)) return null;
            const b = layout.byId.get(e.to);
            return (
              <path
                key={`h${e.id}`}
                d={curve(a, b)}
                className="sm-edge-hit"
                onMouseEnter={() => setHoverKey(a.key)}
                onMouseLeave={() => setHoverKey(null)}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setPinKey(a.key);
                }}
              />
            );
          })}
        </g>

        {evidenceDots && (
          <g className="sm-evidence">
            {evidenceDots.dots.map((d) => (
              <circle key={d.k} cx={d.x} cy={d.y} r={3.5} className="sm-request" style={{ animationDelay: `${d.i * 30}ms` }}>
                <title>{`Customer request ${d.k}`}</title>
              </circle>
            ))}
            <text x={evidenceDots.label.x} y={evidenceDots.label.y} textAnchor="middle" className="sm-ev-label">
              {`${evidence.keys.length} customer request${evidence.keys.length === 1 ? '' : 's'}`}
            </text>
          </g>
        )}

        <g className="sm-items">
          {itemNodes.map((n) => {
            const from = spawnFrom.get(n.key);
            const focusable = n.kind === 'stray' || (selectedGoalId && n.goalIds.includes(selectedGoalId));
            return (
              <ItemDot
                key={n.key}
                node={n}
                accent={accentOf(n.goalId)}
                x={n.x}
                y={n.y}
                fromX={from?.x}
                fromY={from?.y}
                delay={delays.get(n.key)}
                dim={isDim(n)}
                ghost={!!ghostSet?.has(n.key)}
                auto={isAuto(n)}
                spawn={spawnKeys.has(n.key)}
                focusable={!!focusable}
                onHover={setHoverKey}
                onPin={setPinKey}
              />
            );
          })}
        </g>

        {autoTag && (
          <g className="sm-auto-tag" transform={`translate(${autoTag.x} ${autoTag.y})`} aria-hidden="true">
            <rect x={-19} y={-10} width={38} height={20} rx={4} />
            <text y={4} textAnchor="middle">auto</text>
          </g>
        )}
      </svg>

      <div className="sm-cards">
        {goals.map((g) => {
          const card = layout.cards.get(g.id);
          if (!card) return null;
          return (
            <GoalCard
              key={g.id}
              goal={g}
              card={card}
              state={goalStates.get(g.id) || g.state}
              dim={!!focusGoal && focusGoal !== g.id}
              ghost={ghost?.goalId === g.id}
              selected={selectedGoalId === g.id}
              ignite={igniteGoalId === g.id}
              onSelect={onSelectGoal}
              onHover={setHoverGoal}
            />
          );
        })}
      </div>

      <Popover
        node={activeNode && activeNode.kind !== 'goal' ? activeNode : null}
        meta={activeMeta}
        bounds={{ width: layout.width, height: layout.height }}
        pinned={!!pinKey}
        onClose={() => setPinKey(null)}
        onUndo={(key, goalId) => {
          setPinKey(null);
          setHoverKey(null);
          onUndoLink(key, goalId);
        }}
        onOpen={onOpenIssue}
        onLink={(key, goalId, sug) => {
          setPinKey(null);
          setHoverKey(null);
          onLinkStray(key, goalId, sug);
        }}
      />
      </div>
      </div>
      {children}
    </div>
  );
}

