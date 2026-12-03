// The LP's three priorities and where their weights come from, in words (moved out of Charts.jsx 2026-12-04, when
// the Suggested orders widget that used them there was removed; a component file that exports constants breaks
// fast refresh). Read by the What to order tab's Orders card (components/OrderCards.jsx).

// Keys match GET /dashboard's reorder_preview.lp_weights exactly (backend/
// routers/dashboard.py's LP_WEIGHT_* constants, themselves a mirror of
// analytics/optimization/lp.py's W1/W2/W3 — the weights the LP solver
// actually used for every currently-pending recommendation).
//
// Shown, never controls (they were sliders once): the API never re-solves
// the LP, so a control that moved would change nothing underneath it.
//
// `blurb` says what each weight actually does in the LP since the
// 2026-09-30 rework (analytics/optimization/lp.py's docstring). The LP
// first orders every SKU up to its target stock, in layers (this month's
// demand, then safety stock, then the rest of the target, which carries
// SSM's 3-week rule). The weights (w1·TC − w2·SL + w3·SC) only decide
// anything when the supplier allocation can't cover every order: then they
// pick which SKUs come up short within the layer being cut. With enough
// allocation they change nothing. The old blurbs described the retired
// model — "reorder-point demand", and storage keeping orders "within what
// the warehouse can affordably hold" — and storage has no effect at all
// today: every SKU carries the same placeholder storage cost per piece
// (analytics/params.py storage_cost_per_unit), so h cancels out of the
// normalised term (h·ΣQ / h·Σneed) and it scores every SKU alike.
//
// One colour for all three rows (CHART_COLORS.lpWeight, the model-output
// indigo): they are co-equal weights of a single objective, not three
// categories, so three hues implied a difference in kind that isn't
// there — and the labels carry identity on their own.
export const LP_PRIORITY_ROWS = [
  {
    key: 'cost',
    label: 'Purchase cost',
    blurb: 'Only matters when the supplier allocation can’t cover every order and the plan still meets SSM’s 3-week rule. Then SKUs that cost more per piece are cut first. When the rule can’t be met, the rule decides instead and keeps the costlier SKUs. With enough allocation it changes nothing.',
  },
  {
    key: 'service_level',
    label: 'Need met (by sales value)',
    blurb: 'Only matters when the supplier allocation can’t cover every order and the plan still meets SSM’s 3-week rule. Then SKUs that bring in more revenue keep their orders longest, so the best sellers are the last to come up short.',
  },
  {
    key: 'storage',
    label: 'Storage',
    blurb: 'Meant to cut SKUs that are costly to store first. It has no effect today: every SKU has the same placeholder storage cost per piece until SSM gives real per-SKU costs, so it can’t tell one SKU from another.',
  },
];

// Where the LP weights come from is not on record: analytics/params.py
// LP_WEIGHTS marks them asserted, in no scribe note (2026-10-22).
export const LP_WEIGHTS_SOURCE_NOTE = 'a team setting; source not yet confirmed';
