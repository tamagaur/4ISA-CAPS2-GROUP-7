// "Today" per principal and the ranges that move with it (2026-10-20): the
// latest month with real data comes from GET /data-mode's coverage, Del
// Monte's view ends at its own latest month, and "Last N months" follows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as coverageModule from './dataCoverage.js';
import { latestFor, staleCoverageNotice } from './dataCoverage.js';
import {
  COMPARE_MODES, COMPARE_OPTIONS, calendarYearRange, compareOptionLabel, comparisonRange, endAtLatest, lastNRange, quickRanges,
} from './periodFilter.js';

const coverage = {
  first_data_period: '2023-01',
  latest_data_period: '2026-03',
  latest_data_period_by_principal: { unilever: '2026-03', delmonte: '2026-01' },
};

test('latestFor reads each principal from the API, the later of the two for all', () => {
  assert.deepEqual(latestFor(coverage, 'unilever'), { month: 'Mar', year: '2026' });
  assert.deepEqual(latestFor(coverage, 'delmonte'), { month: 'Jan', year: '2026' });
  assert.deepEqual(latestFor(coverage, 'all'), { month: 'Mar', year: '2026' });
});

// 2026-11-13: no constant month stands in for the API's answer (a Feb 2026 / Dec 2025 fallback did, and was shown
// whenever GET /data-mode failed). Without an answer there is no month; the layout shows a loading state or a retry.
test('latestFor has no fallback month: null without an answer, the overall month for an unlisted principal', () => {
  assert.equal(latestFor(null, 'all'), null);
  assert.equal(latestFor(null, 'delmonte'), null);
  assert.deepEqual(latestFor({ latest_data_period: '2026-03', latest_data_period_by_principal: {} }, 'unilever'),
    { month: 'Mar', year: '2026' });
  assert.equal(coverageModule.LATEST_DATA_PERIOD, undefined);
  assert.equal(coverageModule.LATEST_BY_PRINCIPAL, undefined);
});

test('quick ranges are empty, not guessed, without a latest month', () => {
  assert.deepEqual(quickRanges(2023, null), []);
});

test('rolling ranges end at the principal’s own latest month', () => {
  assert.deepEqual(lastNRange(12, { month: 'Feb', year: '2026' }),
    { startMonth: 'Mar', startYear: '2025', endMonth: 'Feb', endYear: '2026' });
  assert.deepEqual(lastNRange(12, { month: 'Dec', year: '2025' }),
    { startMonth: 'Jan', startYear: '2025', endMonth: 'Dec', endYear: '2025' });
  assert.deepEqual(lastNRange(6, { month: 'Feb', year: '2026' }),
    { startMonth: 'Sep', startYear: '2025', endMonth: 'Feb', endYear: '2026' });
});

test('calendar-year ranges lead and include the latest year even when it is incomplete', () => {
  const unilever = quickRanges(2023, { month: 'Feb', year: '2026' });
  const delmonte = quickRanges(2023, { month: 'Dec', year: '2025' });
  assert.deepEqual(unilever.slice(0, 4).map((q) => q.label), ['2026', '2025', '2024', '2023']);
  assert.deepEqual(unilever[0].range, calendarYearRange(2026));
  assert.equal(unilever[0].subtitle, 'Jan–Dec · overall data through Feb');
  assert.equal(unilever[1].subtitle, 'Jan–Dec');
  assert.deepEqual(unilever.slice(4).map((q) => q.key), ['last6', 'last12', 'last24']);
  assert.deepEqual(unilever.find((q) => q.key === 'last12').range.endMonth, 'Feb');
  assert.deepEqual(delmonte.find((q) => q.key === 'last12').range,
    { startMonth: 'Jan', startYear: '2025', endMonth: 'Dec', endYear: '2025' });
  assert.deepEqual(delmonte.filter((q) => q.key.startsWith('y')).map((q) => q.label), ['2025', '2024', '2023']);
});

test('calendar years use overall coverage while rolling ranges stay principal-specific', () => {
  const ranges = quickRanges(2023, { month: 'Dec', year: '2025' }, { month: 'Feb', year: '2026' });
  assert.deepEqual(ranges.filter((q) => q.key.startsWith('y')).map((q) => q.label), ['2026', '2025', '2024', '2023']);
  assert.equal(ranges[0].subtitle, 'Jan–Dec · overall data through Feb');
  assert.deepEqual(ranges.find((q) => q.key === 'last12').range,
    { startMonth: 'Jan', startYear: '2025', endMonth: 'Dec', endYear: '2025' });
});

test('a whole year before SSM records start is offered only as sample data, and says so (F3)', () => {
  const preview = quickRanges(2021, { month: 'Feb', year: '2026' });
  assert.deepEqual(preview.filter((q) => q.key.startsWith('y')).map((q) => q.label),
    ['2026', '2025', '2024', '2023', '2022 (sample data)', '2021 (sample data)']);
});

test('the stale notice fires only when the payload knows a newer month than the filters end on', () => {
  assert.equal(staleCoverageNotice('2026-02', { month: 'Feb', year: '2026' }), null);
  assert.deepEqual(staleCoverageNotice('2026-03', { month: 'Feb', year: '2026' }), { live: 'Mar 2026', pinned: 'Feb 2026' });
  assert.equal(staleCoverageNotice(null, { month: 'Feb', year: '2026' }), null);
  assert.equal(staleCoverageNotice('2026-03', null), null);
});

// Adviser A5 and the 30 Nov screenshot: "Jan - Dec 2026" with sales to Feb was compared with all of 2025 ("-83.5%").
test('a range past the latest month ends there before it is compared', () => {
  const year2026 = calendarYearRange(2026);
  const latest = { month: 'Feb', year: '2026' };
  const clipped = endAtLatest(year2026, latest);
  assert.deepEqual(clipped, { startMonth: 'Jan', startYear: '2026', endMonth: 'Feb', endYear: '2026' });
  assert.equal(comparisonRange(clipped, 'year').label, 'Jan 2025 – Feb 2025');
  assert.equal(comparisonRange(clipped, 'previous').label, 'Nov 2025 – Dec 2025');
  // a range already inside the data, or wholly after it, is left alone
  assert.deepEqual(endAtLatest(calendarYearRange(2025), latest), calendarYearRange(2025));
  assert.deepEqual(endAtLatest(calendarYearRange(2027), latest), calendarYearRange(2027));
  assert.equal(endAtLatest(year2026, null), year2026);
});

// The Compare options' wording (2026-12-03, Kelvin's screenshot): renamed only. The values links carry
// (?compare=both|year|previous|none) and what each one compares are unchanged.
test('the Compare options read as the screenshot, in its order, on the old values', () => {
  assert.deepEqual(COMPARE_OPTIONS.map((o) => [o.value, o.label]), [
    ['both', 'Month-over-month and year-over-year'],
    ['year', 'Year-over-year'],
    ['previous', 'Prior period (same duration)'],
    ['none', 'No comparison'],
  ]);
  assert.equal(compareOptionLabel(COMPARE_MODES.YEAR), 'Year-over-year');
  assert.equal(compareOptionLabel('nonsense'), '');
  // unchanged comparisons: both and year a year back, previous the range's own length back
  const range = { startMonth: 'Jan', startYear: '2025', endMonth: 'Jun', endYear: '2025' };
  assert.equal(comparisonRange(range, COMPARE_MODES.BOTH).label, 'Jan 2024 – Jun 2024');
  assert.equal(comparisonRange(range, COMPARE_MODES.YEAR).label, 'Jan 2024 – Jun 2024');
  assert.equal(comparisonRange(range, COMPARE_MODES.PREVIOUS).label, 'Jul 2024 – Dec 2024');
  assert.equal(comparisonRange(range, COMPARE_MODES.NONE), null);
});
