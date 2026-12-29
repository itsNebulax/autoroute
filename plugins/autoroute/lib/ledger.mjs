// Token and cost telemetry. Estimates are computed from the routed tier and the
// session model. They are not Claude billing. /usage remains the source of truth
// for real usage; this ledger compares each launched worker with the session's own model.

export const TOKEN_TABLE = {
  lookup: { haiku: 1800, sonnet: 3200, opus: 9000, fable: 9000 },
  boilerplate: { haiku: 2500, sonnet: 4200, opus: 11000, fable: 11000 },
  light: { haiku: 4000, sonnet: 7000, opus: 16000, fable: 16000 },
  implement: { haiku: 18000, sonnet: 22000, opus: 36000, fable: 36000 },
  standard: { haiku: 18000, sonnet: 22000, opus: 36000, fable: 36000 },
  architecture: { haiku: 40000, sonnet: 45000, opus: 50000, fable: 50000 },
  heavy: { haiku: 40000, sonnet: 45000, opus: 50000, fable: 50000 },
};

// Relative list prices (Dec 2026: Haiku 5.5 under 100k, Sonnet 5.6, Opus 5.6, Fable 5.2),
// used only to turn token estimates into a cost index.
export const COST_WEIGHT = { haiku: 1, sonnet: 20, opus: 40, fable: 80 };

const row = (lane, tier) => TOKEN_TABLE[lane] ?? TOKEN_TABLE[tier] ?? TOKEN_TABLE.standard;

/**
 * Estimate what one launched worker saved compared with doing the task on the
 * session's model (`from`). Negative when the worker is the stronger model.
 */
export function estimate({ lane, tier, alias, from }) {
  const prices = row(lane, tier);
  const baseline = prices[from];
  const estimated = prices[alias];
  return {
    baseline,
    estimated,
    saved: baseline - estimated,
    savedCost: baseline * COST_WEIGHT[from] - estimated * COST_WEIGHT[alias],
  };
}

/** Roll a list of ledger events into the numbers `stats` prints. */
export function summarizeLedger(events) {
  const routes = events.filter((e) => e.e === 'route');
  const escalations = events.filter((e) => e.e === 'launch' && e.from).length;
  const launches = events.filter((e) => e.e === 'launch').length;
  const circuits = events.filter((e) => e.e === 'circuit').length;
  const oss = routes.filter((e) => e.oss).length;
  const byTier = {};
  const byModel = {};
  let baseline = 0;
  let estimated = 0;
  let saved = 0;
  let savedCost = 0;
  for (const r of routes) {
    byTier[r.tier ?? 'unknown'] = (byTier[r.tier ?? 'unknown'] ?? 0) + 1;
    byModel[r.alias ?? 'unknown'] = (byModel[r.alias ?? 'unknown'] ?? 0) + 1;
  }
  // Only a worker that launched can save anything; prompts alone do not.
  for (const l of events.filter((e) => e.e === 'launch')) {
    baseline += l.baseline ?? 0;
    estimated += l.estimated ?? 0;
    saved += l.saved ?? 0;
    savedCost += l.savedCost ?? 0;
  }
  return {
    tasks: routes.length,
    byTier,
    byModel,
    baseline,
    estimated,
    saved,
    savedCost,
    launches,
    escalations,
    escalationRate: launches ? escalations / launches : 0,
    circuits,
    oss,
  };
}

export function formatLedger(summary, scope = 'all') {
  if (!summary.tasks && !summary.launches && !summary.circuits) return null;
  const pct = summary.baseline ? Math.round((summary.saved / summary.baseline) * 100) : 0;
  const tiers = Object.entries(summary.byTier).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
  const models = Object.entries(summary.byModel).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
  return [
    `AutoRoute savings ledger, ${scope === 'session' ? 'this session' : 'all sessions'}`,
    '',
    `  Tasks routed:     ${summary.tasks}`,
    `  Tiers:            ${tiers}`,
    `  Models:           ${models}`,
    `  Without workers:  ${summary.baseline.toLocaleString('en-US')} tokens`,
    `  With workers:     ${summary.estimated.toLocaleString('en-US')} tokens`,
    `  Tokens saved:     ${summary.saved.toLocaleString('en-US')} (${pct}%, negative means workers cost more)`,
    `  Cost index saved: ${summary.savedCost.toLocaleString('en-US')} (relative units: 1 = one Haiku token)`,
    `  Escalation rate:  ${summary.launches ? `${Math.round(summary.escalationRate * 100)}% (${summary.escalations}/${summary.launches})` : 'no workers yet'}`,
    `  Circuit trips:    ${summary.circuits}`,
    `  OSS delegations:  ${summary.oss}`,
    '',
    'Estimates come from the routed tier and the models used, not from Claude billing. Run /usage for real usage.',
  ].join('\n');
}
