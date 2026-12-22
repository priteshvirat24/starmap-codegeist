// Starmap "Why this matters" panel (jira:issuePanel, UI Kit, render: native).
//
// Shows, for the open work item:
//   * the company goal it serves, and the chain  IS-12 -> EP-3 Faster checkout -> Goal
//   * how that goal is doing (state, owner, days left, active/total work)
//   * how many customer requests are waiting on that goal
//   * "Your impact": your tickets this month and how many goals they moved
// When the item is not linked it shows Starmap's suggestion with confidence and
// reasons, one-click "Link", alternatives, and a goal picker when confidence is low.
// When Starmap linked it automatically it says so, with reasons and Undo.
//
// UI Kit rule: ONLY components from @forge/react (no HTML tags). Data comes from the
// app's resolver (src/index.js `handler`) via @forge/bridge `invoke`.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  Heading,
  Inline,
  Link,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  Tooltip,
  useProductContext,
  xcss,
} from '@forge/react';
import { invoke, realtime, rovo, router, showFlag } from '@forge/bridge';

// Module key of the Starmap global page in manifest.yml (used for "Open Starmap").
const GLOBAL_PAGE_KEY = 'starmap-page';
// Rovo agent key in manifest.yml (used for "Ask Starmap").
const AGENT_KEY = 'starmap-agent';
const AGENT_NAME = 'Starmap';

// ---------------------------------------------------------------------------
// Styles (design tokens only, so the panel looks native in light and dark mode)
// ---------------------------------------------------------------------------
const cardStyle = xcss({
  padding: 'space.150',
  borderRadius: 'border.radius.200',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderColor: 'color.border',
  backgroundColor: 'elevation.surface.raised',
});
const impactStyle = xcss({
  padding: 'space.100',
  borderRadius: 'border.radius.100',
  backgroundColor: 'color.background.discovery',
});

// ---------------------------------------------------------------------------
// Small pure helpers
// ---------------------------------------------------------------------------

/** Goal state -> lozenge appearance + label. Matches the star map colours. */
const STATE = {
  lit: { appearance: 'success', label: 'On track' },
  atRisk: { appearance: 'moved', label: 'At risk' },
  dark: { appearance: 'removed', label: 'Dark: no active work' },
};

const pct = (n) => (typeof n === 'number' ? `${Math.round(n * 100)}%` : '');

/** Whole days from today to an ISO date (negative = overdue). */
function daysLeft(iso) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  return Math.ceil(ms / 86400000);
}

function dueText(iso) {
  const d = daysLeft(iso);
  if (d === null) return null;
  const date = String(iso).slice(0, 10);
  if (d < 0) return `Due ${date} · ${-d} days overdue`;
  if (d === 0) return `Due today`;
  return `Due ${date} · ${d} days left`;
}

/** The resolver contract: every call returns data or { error: { message } }. Never throws to the UI. */
async function call(name, payload) {
  try {
    const res = await invoke(name, payload);
    if (res && res.error) return { error: res.error.message || String(res.error) };
    return { data: res };
  } catch (e) {
    return { error: e?.message || 'Something went wrong talking to Starmap.' };
  }
}

function flag(title, appearance = 'success', description) {
  try {
    showFlag({ id: `starmap-${Date.now()}`, title, description, type: appearance, isAutoDismiss: true });
  } catch (e) {
    /* flags are cosmetic */
  }
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** "IS-12 -> EP-3 Faster checkout -> Goal name" */
function Chain({ issueKey, via, epic, goal }) {
  return (
    <Inline space="space.050" alignBlock="center" shouldWrap>
      <Lozenge>{issueKey}</Lozenge>
      {via === 'epic' && epic ? (
        <>
          <Text color="color.text.subtlest">→</Text>
          <Tooltip content={epic.summary || epic.key}>
            <Lozenge appearance="inprogress" maxWidth={220}>{`${epic.key} ${epic.summary || ''}`}</Lozenge>
          </Tooltip>
        </>
      ) : null}
      <Text color="color.text.subtlest">→</Text>
      <Lozenge appearance="discovery" isBold maxWidth={240}>{goal.name}</Lozenge>
    </Inline>
  );
}

/** Bullet-like reasons ("Shares "checkout" with this goal"). */
function Reasons({ reasons }) {
  if (!reasons || !reasons.length) return null;
  return (
    <Stack space="space.025">
      {reasons.slice(0, 3).map((r) => (
        <Text key={r} size="small" color="color.text.subtle">{`· ${r}`}</Text>
      ))}
    </Stack>
  );
}

/** Emotional moment: "Your 7 tickets this month moved 2 company goals." */
function Impact({ myImpact }) {
  if (!myImpact || !myImpact.ticketsThisMonth) return null;
  const t = myImpact.ticketsThisMonth;
  const g = myImpact.goalsMoved || 0;
  return (
    <Box xcss={impactStyle}>
      <Text size="small">
        {g > 0
          ? `★ Your impact: your ${t} ticket${t === 1 ? '' : 's'} this month moved ${g} company goal${g === 1 ? '' : 's'}.`
          : `★ Your impact: ${t} ticket${t === 1 ? '' : 's'} this month. Link them to goals to see what they move.`}
      </Text>
    </Box>
  );
}

// ---------------------------------------------------------------------------
// Main panel
// ---------------------------------------------------------------------------
function Panel() {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key || null;

  const [state, setState] = useState({ loading: true, error: null, ctx: null });
  const [busy, setBusy] = useState(null); // which button is working
  const [picking, setPicking] = useState(false); // goal picker open
  const [allGoals, setAllGoals] = useState(null); // [{ label, value }] for the picker
  const [rovoOn, setRovoOn] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(
    async (quiet = false) => {
      if (!issueKey) return;
      if (!quiet) setState((s) => ({ ...s, loading: true, error: null }));
      const { data, error } = await call('getIssueContext', { issueKey });
      if (!mounted.current) return;
      setState({ loading: false, error, ctx: data || null });
    },
    [issueKey],
  );

  useEffect(() => {
    mounted.current = true;
    load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  // Live: when Starmap links THIS item in the background (trigger path), refresh.
  useEffect(() => {
    if (!issueKey) return undefined;
    let sub = null;
    realtime
      .subscribeGlobal('starmap-events', (msg) => {
        try {
          const evt = typeof msg === 'string' ? JSON.parse(msg) : msg;
          // Refresh when the event concerns THIS item, or when it can change any item's
          // goal at once (a heal batch, an undo of one, or a goal being edited/removed).
          const global = evt && (evt.type === 'heal' || evt.type === 'undo' || evt.type === 'goal');
          if (evt && (evt.key === issueKey || global)) load(true);
        } catch (e) {
          /* ignore malformed events */
        }
      })
      .then((s) => {
        sub = s;
      })
      .catch(() => {});
    return () => {
      if (sub) sub.unsubscribe().catch(() => {});
    };
  }, [issueKey, load]);

  // Offer "Ask Starmap" only where Rovo is switched on.
  useEffect(() => {
    rovo
      .isEnabled()
      .then((on) => mounted.current && setRovoOn(Boolean(on)))
      .catch(() => {});
  }, []);

  // ---- actions ------------------------------------------------------------

  const link = async (goalId, goalName) => {
    setBusy(`link:${goalId}`);
    const { error } = await call('linkItem', { key: issueKey, goalId });
    setBusy(null);
    if (error) return flag('Could not link', 'error', error);
    flag(`Linked to ${goalName}`, 'success', 'This work item now shows up on the star map.');
    setPicking(false);
    load(true);
  };

  const unlink = async (goalId, goalName) => {
    setBusy('unlink');
    const { error } = await call('unlinkItem', { key: issueKey, goalId });
    setBusy(null);
    if (error) return flag('Could not undo', 'error', error);
    flag(`Unlinked from ${goalName}`, 'info', 'Starmap will not link it to this goal again on its own.');
    load(true);
  };

  const openPicker = async () => {
    setPicking(true);
    if (allGoals) return;
    // Prefer the goal list shipped with the issue context; otherwise fetch the full map once.
    const fromCtx = state.ctx?.goals;
    if (Array.isArray(fromCtx) && fromCtx.length) {
      setAllGoals(fromCtx.map((g) => ({ label: g.name, value: g.id })));
      return;
    }
    const { data } = await call('getStarmap', {});
    const goals = data?.goals || data?.analysis?.goals || [];
    setAllGoals(goals.map((g) => ({ label: g.name, value: g.id })));
  };

  const openStarmap = () => router.navigate({ target: 'module', moduleKey: GLOBAL_PAGE_KEY }).catch(() => {});

  const askRovo = () =>
    rovo
      .open({ type: 'forge', agentKey: AGENT_KEY, agentName: AGENT_NAME, prompt: `Why does ${issueKey} matter, and what should I know about the goal it serves?` })
      .catch(() => {});

  // ---- render states --------------------------------------------------------

  if (!issueKey || state.loading) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Loading Starmap" />
        <Text color="color.text.subtle">Finding the goal this work serves…</Text>
      </Inline>
    );
  }

  if (state.error) {
    return (
      <SectionMessage appearance="error" title="Starmap could not load this work item">
        <Stack space="space.100">
          <Text>{state.error}</Text>
          <Inline>
            <Button appearance="subtle" iconBefore="refresh" onClick={() => load()}>Try again</Button>
          </Inline>
        </Stack>
      </SectionMessage>
    );
  }

  const ctx = state.ctx || {};
  const { goal, via, epic, suggestion, goalWork, waitingRequests, myImpact } = ctx;
  // How the item was linked (issue property `starmap`). Backend may expose it as ctx.link or on ctx.item.
  const linkInfo = ctx.link || ctx.item || {};
  const linkedBy = linkInfo.linkedBy || null;
  // Field names differ between the link summary (confidence/reasons) and raw items
  // (linkConfidence/linkReasons); accept either.
  const linkConfidence = linkInfo.linkConfidence ?? linkInfo.confidence;
  const linkReasons = linkInfo.linkReasons ?? linkInfo.reasons;
  // Only epics and standard issues can be linked to goals. Sub-tasks come back with
  // item === null (they inherit through their parent) and customer requests are
  // evidence for goals, not work that serves them, so we hide link actions for both.
  const itemType = ctx.item?.type || null;
  const linkable = itemType === 'epic' || itemType === 'issue';
  const isRequest = itemType === 'request';
  const noGoals = ctx.noGoals === true || (!goal && !suggestion?.goalId && Array.isArray(ctx.goals) && ctx.goals.length === 0);

  const footer = (
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Button appearance="subtle" spacing="compact" iconBefore="star" onClick={openStarmap}>Open star map</Button>
      {rovoOn ? (
        <Button appearance="subtle" spacing="compact" iconBefore="comment" onClick={askRovo}>Ask Starmap</Button>
      ) : null}
    </Inline>
  );

  // Empty state: the company has no goals in Starmap yet.
  if (noGoals) {
    return (
      <Stack space="space.150">
        <SectionMessage appearance="discovery" title="No goals yet">
          <Text>Starmap maps every work item to the company goal it serves. Create your first goal, or load the demo universe to see it in action.</Text>
        </SectionMessage>
        <Inline>
          <Button appearance="primary" iconBefore="star" onClick={openStarmap}>Open Starmap</Button>
        </Inline>
      </Stack>
    );
  }

  // ---- Linked: show why this matters ----------------------------------------
  if (goal) {
    const st = STATE[goal.state] || null;
    const total = goalWork?.total || 0;
    const active = goalWork?.active || 0;
    const due = dueText(goal.targetDate);
    return (
      <Stack space="space.150">
        <Box xcss={cardStyle}>
          <Stack space="space.100">
            <Text size="small" color="color.text.subtlest">{isRequest ? 'Customers are asking for' : 'This work serves'}</Text>
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Heading size="small">{goal.name}</Heading>
              {st ? <Lozenge appearance={st.appearance}>{st.label}</Lozenge> : null}
            </Inline>
            <Inline space="space.150" shouldWrap>
              {goal.owner ? <Text size="small" color="color.text.subtle">{`Owner: ${goal.owner}`}</Text> : null}
              {due ? <Text size="small" color={daysLeft(goal.targetDate) < 0 ? 'color.text.danger' : 'color.text.subtle'}>{due}</Text> : null}
            </Inline>
            {isRequest ? (
              <Text size="small" color="color.text.subtle">{`This customer request is evidence for "${goal.name}". Requests are not linked to goals directly; they show which goals customers are waiting on.`}</Text>
            ) : (
              <Chain issueKey={issueKey} via={via} epic={epic} goal={goal} />
            )}
            {via === 'epic' && epic ? (
              <Text size="small" color="color.text.subtlest">{`Inherited through its epic ${epic.key}.`}</Text>
            ) : null}
          </Stack>
        </Box>

        <Stack space="space.075">
          <Inline spread="space-between" alignBlock="center">
            <Text size="small" weight="medium">Goal work in progress</Text>
            <Text size="small" color="color.text.subtle">{`${active} active of ${total}`}</Text>
          </Inline>
          <ProgressBar value={total ? active / total : 0} appearance={goal.state === 'dark' ? 'default' : 'success'} ariaLabel={`${active} of ${total} work items active`} />
          <Inline space="space.075" alignBlock="center">
            <Badge appearance={waitingRequests ? 'important' : 'default'}>{waitingRequests || 0}</Badge>
            <Text size="small">{waitingRequests === 1 ? 'customer request is waiting on this goal' : 'customer requests are waiting on this goal'}</Text>
          </Inline>
        </Stack>

        {linkable && linkedBy === 'auto' && via === 'direct' ? (
          <SectionMessage appearance="information">
            <Stack space="space.075">
              <Text size="small">
                {`Linked automatically by Starmap${typeof linkConfidence === 'number' ? ` · ${pct(linkConfidence)} confident` : ''}`}
              </Text>
              <Reasons reasons={linkReasons} />
              <Inline>
                <Button appearance="subtle" spacing="compact" iconBefore="undo" isDisabled={busy === 'unlink'} onClick={() => unlink(goal.id, goal.name)}>
                  {busy === 'unlink' ? 'Undoing…' : 'Undo'}
                </Button>
              </Inline>
            </Stack>
          </SectionMessage>
        ) : null}

        <Impact myImpact={myImpact} />
        {footer}
      </Stack>
    );
  }

  // ---- Not linkable: sub-task or customer request with no goal ---------------
  if (!linkable) {
    return (
      <Stack space="space.150">
        <SectionMessage appearance="information" title={isRequest ? 'Customer request' : 'Sub-tasks follow their parent'}>
          <Text>
            {isRequest
              ? 'Customer requests are evidence for goals, not work that serves them. No goal matches this request yet; Starmap uses it when suggesting features for goals with no work.'
              : 'Starmap links epics and standard work items to goals. This item inherits its goal from its parent, so link the parent instead.'}
          </Text>
        </SectionMessage>
        <Impact myImpact={myImpact} />
        {footer}
      </Stack>
    );
  }

  // ---- Not linked: suggest -------------------------------------------------
  const strong = suggestion && suggestion.goalId && suggestion.action !== 'none';
  const alternatives = (suggestion?.alternatives || []).filter((a) => a.goalId);

  return (
    <Stack space="space.150">
      {strong ? (
        <SectionMessage appearance="warning" title="Not linked to a goal yet">
          <Stack space="space.100">
            <Inline space="space.075" alignBlock="center" shouldWrap>
              <Text>Starmap thinks this serves</Text>
              <Lozenge appearance="discovery" isBold>{suggestion.goalName}</Lozenge>
              <Badge appearance="primary">{pct(suggestion.confidence)}</Badge>
            </Inline>
            <Reasons reasons={suggestion.reasons} />
            <Inline space="space.100" shouldWrap>
              <Button appearance="primary" isDisabled={Boolean(busy)} onClick={() => link(suggestion.goalId, suggestion.goalName)}>
                {busy === `link:${suggestion.goalId}` ? 'Linking…' : `Link to ${suggestion.goalName}`}
              </Button>
              {alternatives.map((a) => (
                <Tooltip key={a.goalId} content={(a.reasons || []).join(' · ') || `${pct(a.confidence)} match`}>
                  <Button appearance="default" isDisabled={Boolean(busy)} onClick={() => link(a.goalId, a.goalName)}>
                    {`${a.goalName} (${pct(a.confidence)})`}
                  </Button>
                </Tooltip>
              ))}
              {!picking ? (
                <Button appearance="subtle" onClick={openPicker}>Other goal…</Button>
              ) : null}
            </Inline>
          </Stack>
        </SectionMessage>
      ) : (
        <SectionMessage appearance="warning" title="This work doesn't serve a goal yet">
          <Stack space="space.100">
            <Text>
              {suggestion?.goalName
                ? `No confident match. Closest is "${suggestion.goalName}" (${pct(suggestion.confidence)}). Pick the goal it serves, or ask whether it should be done now.`
                : 'Starmap found no matching goal. Pick the goal it serves, or ask whether it should be done now.'}
            </Text>
            {!picking ? (
              <Inline>
                <Button appearance="primary" onClick={openPicker}>Pick a goal</Button>
              </Inline>
            ) : null}
          </Stack>
        </SectionMessage>
      )}

      {picking ? (
        allGoals ? (
          <Stack space="space.075">
            <Text size="small" weight="medium">Which goal does this work serve?</Text>
            <Select
              inputId="starmap-goal-picker"
              placeholder="Choose a goal"
              options={allGoals}
              isDisabled={Boolean(busy)}
              onChange={(opt) => opt && link(opt.value, opt.label)}
            />
            <Inline>
              <Button appearance="subtle" spacing="compact" onClick={() => setPicking(false)}>Cancel</Button>
            </Inline>
          </Stack>
        ) : (
          <Spinner size="small" label="Loading goals" />
        )
      ) : null}

      <Impact myImpact={myImpact} />
      {footer}
    </Stack>
  );
}

ForgeReconciler.render(<Panel />);
