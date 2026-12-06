import React, { useState, useEffect } from 'react';
import { AlertTriangle, ClipboardCheck, Download, History, Search, Users } from 'lucide-react';
import { getAuditLog, getAuditUserSummary } from '../api/auditLog';
import { formatDate, formatDateTime } from '../utils/formatDate';
import { LoadingStatus, SkeletonTable } from './Skeleton';
import LoadError, { describeLoadError } from './ui/LoadError';
import SlowLoadNotice from './ui/SlowLoadNotice';
import PageHeader from './ui/PageHeader';
import { KpiTile } from './KpiTiles';
import './AuditLog.css';
import { localeOrDash } from '../utils/formatNumber';
import { UNRECOGNISED_EMAIL, isHashedActor } from '../utils/auditActor';

// The log shows RECENT_CHANGES_LIMIT entries and grows by the same step with
// "Show more". GET /audit-log has a limit (at most 1000) and no offset or date
// filter, so the page reads the whole log, up to that cap, in one request.
// Sign-ins (and sign-ins on a remembered device, which crowded out everything
// else: audit #17, 2026-10-24) are their own filter, out of "All changes".
const RECENT_CHANGES_LIMIT = 10;
const API_MAX_LIMIT = 1000;

// Plain words for every action the app records (backend/audit.py's list, plus
// the pipeline's data_fill). Anything not listed falls back to readableAction.
const ACTION_LABELS = {
  'Add User': 'User added',
  'Edit User': 'User edited',
  'Delete User': 'User deleted',
  'Invite Resent': 'Invite sent again',
  'Change Access': 'Access changed',
  'Edit Profile': 'Profile edited',
  'Password Reset Requested': 'Reset requested',
  'Reset Link Sent': 'Password reset link sent',
  'Password Set': 'Password set',
  'Password Reset': 'Password reset',
  'Password Changed': 'Password changed',
  'Sign-in Failed': 'Sign-in failed',
  'Sign-in Locked': 'Sign-in locked',
  'Sign-in Failure Logging Paused': 'Failed sign-in logging paused',
  Login: 'Signed in',
  Logout: 'Signed out',
  'Two-Step Sign-In On': 'Two-step sign-in turned on',
  'Two-Step Sign-In Off': 'Two-step sign-in turned off',
  'Two-Step Sign-In Reset': 'Two-step sign-in reset',
  'Two-Step Code Skipped': 'Two-step code skipped (remembered device)',
  'Device Remembered': 'Device remembered',
  'Signed Out Everywhere': 'Signed out everywhere',
  'Recovery Codes Replaced': 'Recovery codes replaced',
  'Recovery Code Used': 'Recovery code used',
  'Add SKU': 'SKU added',
  'Edit SKU': 'SKU edited',
  'Reorder Recommendation Accepted': 'Reorder accepted',
  'Reorder Recommendation Dismissed': 'Reorder dismissed',
  'Reorder Decision Reversed': 'Reorder decision reversed',
  'Reorder Quantity Change Proposed': 'Order quantity change proposed',
  'Reorder Quantity Change Approved': 'Order quantity change approved',
  'Reorder Quantity Change Rejected': 'Order quantity change rejected',
  'Reorder Quantity Change Closed': 'Order quantity change closed',
  'Direct Apply Granted': 'Direct apply granted',
  'Direct Apply Revoked': 'Direct apply removed',
  data_fill: 'Data filled by the pipeline',
};

// An unlisted code in readable form, never blank: "stock_sync" -> "Stock sync".
const readableAction = (code) => {
  const words = String(code ?? '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!words) return 'Unnamed action';
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const actionLabel = (code) => ACTION_LABELS[code] || readableAction(code);

const getInitials = (name) => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
};

// One neutral tile for every avatar (UI pass): a column of six strong
// colours competed with the one badge on the page that means something.
const getAvatarColor = () => 'var(--badge-neutral-bg)';

// A span of days as the page states periods: "Aug 23, 2026 – Oct 2, 2026", or
// one day when both ends fall on it. Every count on this page says the span
// it covers (Technical Adviser, 2026-10-03): a bare "90 sign-ins" read as
// "ever", while the record only starts at the first tracked sign-in.
const daySpan = (from, to) => {
  if (!from || !to) return null;
  const a = formatDate(from);
  const b = formatDate(to);
  return a === b ? a : `${a} \u2013 ${b}`;
};

// 5400 -> "1h 30m", 600 -> "10m", 42 -> "42s".
const formatDuration = (seconds) => {
  if (seconds == null) return '—';
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

const longestSessionTitle = (row) => {
  if (row.longest_session_seconds == null) {
    return row.login_count > 0
      ? 'No measured session yet — these sign-ins predate session tracking'
      : 'Never signed in';
  }
  return `Started ${formatDateTime(row.longest_session_started_at)} · ` +
    `${row.timed_session_count} of ${row.login_count} sign-ins have a measured length`;
};

const UserBadge = ({ name, email }) => {
  // An entry from a signed-out page (a "Forgot password?" request, a sign-in
  // lockout) may carry no user at all.
  if (!name) return '—';
  return (
    <div className="audit-user-info">
      <div className="audit-avatar" style={{ backgroundColor: getAvatarColor(name) }} aria-hidden="true">
        {getInitials(name)}
      </div>
      <div className="audit-user-details">
        <span className="audit-user-name">{name}</span>
        {email && email !== name && <span className="audit-user-handle">{email}</span>}
      </div>
    </div>
  );
};

// The "Who" cell of one entry: a known user as before; a hashed actor as muted text, with the full value in the tooltip.
export const WhoCell = ({ entry }) => {
  if (!entry.user_name && isHashedActor(entry.user_email)) {
    return (
      <span className="audit-user-unrecognised" title={`Recorded as ${entry.user_email}`}>
        {UNRECOGNISED_EMAIL}
      </span>
    );
  }
  return <UserBadge name={entry.user_name || entry.user_email} />;
};

// Loads one section's data; each section fails or loads on its own, so a
// problem with one never blanks the other.
// `meta` keeps the rest of the response (GET /audit-log/users' sign-in span).
const useSection = (load) => {
  const [state, setState] = useState({ loading: true, error: null, items: [], meta: {} });
  // Try again re-runs this section's request only.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    load()
      .then((res) => {
        if (!cancelled) setState({ loading: false, error: null, items: res.items || [], meta: res || {} });
      })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, error: describeLoadError(err), items: [], meta: {} });
      });
    return () => { cancelled = true; };
  }, [load, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
};

const loadUsers = () => getAuditUserSummary();

// While loading, the section's table as a skeleton in the same wrapper, sized
// to that table's own column count.
const SectionStatus = ({ loading, error, label, columns, rows = 4, onRetry }) => {
  if (loading) {
    return (
      <>
        <LoadingStatus>Loading {label}…</LoadingStatus>
        <SlowLoadNotice />
        <div className="audit-table-wrapper ui-card-table">
          <SkeletonTable rows={rows} columns={columns} />
        </div>
      </>
    );
  }
  if (error) return <div className="ui-card-foot"><LoadError what={label} message={error} onRetry={onRetry} /></div>;
  return null;
};

// The mockup's page (2026-11-30, Audrey: match the mockup's Audit Log): the
// period's tiles and activity per day, then the log with search, kind
// filters and CSV export, then sign-ins by user. Every count is a count of
// the served entries (GET /audit-log, newest first, at most 1000): the page
// reads the whole log in one request, and a period's counts are shown only
// while the entries read reach back past the period's start.
const PERIODS = [
  { days: 30, label: 'Last 30 days' },
  { days: 7, label: 'Last 7 days' },
];

// What kind of entry each action is, for the filters and the tags. A failed
// or refused step is a warning whatever it was; the rest by what it changed.
const SIGN_IN_SET = new Set(['Login', 'Logout', 'Two-Step Code Skipped', 'Device Remembered', 'Recovery Code Used']);
const ACCOUNT_SET = new Set([
  'Add User', 'Edit User', 'Delete User', 'Invite Resent', 'Change Access', 'Edit Profile', 'Password Reset Requested',
  'Reset Link Sent', 'Password Set', 'Password Reset', 'Password Changed', 'Two-Step Sign-In On', 'Two-Step Sign-In Off',
  'Two-Step Sign-In Reset', 'Recovery Codes Replaced', 'Direct Apply Granted', 'Direct Apply Revoked',
  'Signed Out Everywhere',
]);
const kindOf = (action) => {
  const a = String(action || '');
  if (a === 'Sign-in Failed' || a === 'Sign-in Locked' || a === 'Sign-in Failure Logging Paused' || / Failed$/.test(a)) return 'warning';
  if (SIGN_IN_SET.has(a)) return 'signin';
  if (a.startsWith('Reorder ') || a === 'Waiting Orders Accepted') return 'decision';
  if (ACCOUNT_SET.has(a)) return 'account';
  return 'data';
};
// An entry that removed something gets the red tag.
const REMOVING_ACTIONS = new Set(['Delete User', 'Month Rolled Back']);
const FILTERS = [
  { key: 'changes', label: 'All changes', test: (k) => k !== 'signin' },
  { key: 'signin', label: 'Sign-ins', test: (k) => k === 'signin' },
  { key: 'decision', label: 'Decisions', test: (k) => k === 'decision' },
  { key: 'data', label: 'Data', test: (k) => k === 'data' },
  { key: 'account', label: 'Accounts', test: (k) => k === 'account' },
  { key: 'warning', label: 'Warnings', test: (k) => k === 'warning' },
];

// A local day's key, "2026-11-29".
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shortDay = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// One CSV cell, quoted when it holds a comma, a quote or a line break.
const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const loadAll = () => getAuditLog({ limit: API_MAX_LIMIT });
// The changes list reads its own entries with the sign-in actions left out by the server (audit FE-3, 2026-12-05): from
// one read of every kind, sign-ins pushed changes out of the newest 1,000 that search and the export cover. The
// backend's exclude_action was there for this and was never sent. The tiles and the Sign-ins filter read loadAll.
const loadChanges = () => getAuditLog({ excludeActions: [...SIGN_IN_SET], limit: API_MAX_LIMIT });

const AuditLog = () => {
  const users = useSection(loadUsers);
  const log = useSection(loadAll);
  const changesLog = useSection(loadChanges);
  const [periodDays, setPeriodDays] = useState(30);
  const [filter, setFilter] = useState('changes');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(RECENT_CHANGES_LIMIT);
  const [hoverDay, setHoverDay] = useState(null);

  // The period: today and the days before it, local time.
  const today = new Date();
  const periodStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (periodDays - 1));
  const entries = log.items;
  const oldest = entries.length ? new Date(entries[entries.length - 1].created_at) : null;
  // Every entry of the period was read: the log ended before the cap, or the
  // entries read reach back past the period's start.
  const complete = entries.length < API_MAX_LIMIT || (oldest != null && oldest < periodStart);
  const inPeriod = entries.filter((e) => new Date(e.created_at) >= periodStart);
  const periodLabel = PERIODS.find((p) => p.days === periodDays)?.label.toLowerCase() ?? `last ${periodDays} days`;
  const tileReason = log.error ? 'The log could not be loaded.'
    : log.loading ? 'Loading…'
      : 'The log holds more entries than one request reads, so this period cannot be counted.';
  const tileValue = (n) => (log.loading || log.error || !complete ? null : localeOrDash(n));
  const people = new Set(inPeriod.map((e) => e.user_email).filter(Boolean)).size;
  const decisions = inPeriod.filter((e) => kindOf(e.action) === 'decision').length;
  const warnings = inPeriod.filter((e) => kindOf(e.action) === 'warning').length;

  // Activity per day: one count per day of the period.
  const days = Array.from({ length: periodDays }, (_, i) => {
    const d = new Date(periodStart.getFullYear(), periodStart.getMonth(), periodStart.getDate() + i);
    return { key: dayKey(d), date: d, count: 0 };
  });
  const dayIndex = new Map(days.map((d, i) => [d.key, i]));
  inPeriod.forEach((e) => {
    const i = dayIndex.get(dayKey(new Date(e.created_at)));
    if (i != null) days[i].count += 1;
  });
  const maxDay = Math.max(0, ...days.map((d) => d.count));
  const busiest = maxDay > 0 ? days.find((d) => d.count === maxDay) : null;
  const entriesText = (n) => `${localeOrDash(n)} ${n === 1 ? 'entry' : 'entries'}`;
  const hoverText = hoverDay != null && days[hoverDay]
    ? `${shortDay(days[hoverDay].date)}: ${entriesText(days[hoverDay].count)}`
    : busiest ? `Busiest: ${shortDay(busiest.date)}, ${entriesText(busiest.count)}` : 'No entries in this period';

  // The log under its filter and search, newest first: sign-ins from the whole log, every other kind from the changes read.
  const listLog = filter === 'signin' ? log : changesLog;
  // At the cap, older entries were not read: search, the filters and the export say from when they cover.
  const listOldest = listLog.items.length ? listLog.items[listLog.items.length - 1].created_at : null;
  const listCapped = listLog.items.length >= API_MAX_LIMIT;
  const q = query.trim().toLowerCase();
  const filterTest = (FILTERS.find((f) => f.key === filter) || FILTERS[0]).test;
  const filtered = listLog.items.filter((e) => filterTest(kindOf(e.action)) && (!q || [
    e.user_name, isHashedActor(e.user_email) ? UNRECOGNISED_EMAIL : null, e.user_email, actionLabel(e.action), e.action, e.details,
  ].some((t) => String(t || '').toLowerCase().includes(q))));
  const rows = filtered.slice(0, shown);
  const rowTimes = rows.map((r) => r.created_at).filter(Boolean).sort();
  const rowsSpan = daySpan(rowTimes[0], rowTimes[rowTimes.length - 1]);
  const pickFilter = (key) => { setFilter(key); setShown(RECENT_CHANGES_LIMIT); };
  const search = (text) => { setQuery(text); setShown(RECENT_CHANGES_LIMIT); };
  // The entries under the filter and search, every one of them, as a CSV file. The file keeps the stored values: a
  // hashed actor stays "sha256:..." in the Email column (the page shows "Unrecognised email" instead).
  const exportCsv = () => {
    const lines = [['When', 'Who', 'Email', 'What', 'Action code', 'Detail'],
      ...filtered.map((e) => [e.created_at, e.user_name || '', e.user_email || '', actionLabel(e.action), e.action, e.details || ''])]
      .map((cells) => cells.map(csvCell).join(','));
    const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-log-${dayKey(today)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const totalLogins = users.items.reduce((sum, u) => sum + u.login_count, 0);
  const longestSeconds = users.items[0]?.longest_session_seconds ?? null;
  // The span the sign-in counts cover: the first recorded sign-in (session
  // tracking plus the sign-ins backfilled from the audit log) to the latest.
  const signInSpan = daySpan(users.meta.first_login_at, users.meta.last_login_at);

  return (
    <div className="audit-page">
      <div className="audit-content">
        {/* Entries are never removed, a rollback included: app.audit_log is
            append-only and left out of every rollback (scripts/demo_session.py). */}
        <PageHeader
          title="Audit"
          accent="Log"
          subtitle="Who did what, and when. Entries are never removed, not even by a rollback."
          actions={(
            <label className="audit-period">
              <span>Period</span>
              <select value={periodDays} onChange={(e) => { setPeriodDays(Number(e.target.value)); setHoverDay(null); }}>
                {PERIODS.map((p) => <option key={p.days} value={p.days}>{p.label}</option>)}
              </select>
            </label>
          )}
        />

        <div className="kpi-tiles audit-tiles">
          <KpiTile
            label="Actions"
            Icon={History}
            value={tileValue(inPeriod.length)}
            unit="entries"
            context={`in the ${periodLabel}`}
            reason={tileReason}
            tooltip="Every entry the app logged in the period, sign-ins included."
          />
          <KpiTile
            label="People active"
            Icon={Users}
            value={tileValue(people)}
            unit={people === 1 ? 'person' : 'people'}
            context={`with an entry in the ${periodLabel}`}
            reason={tileReason}
            tooltip="Different people with at least one entry in the period: a sign-in or a change."
          />
          <KpiTile
            label="Order decisions"
            Icon={ClipboardCheck}
            iconTone="plan"
            value={tileValue(decisions)}
            unit="entries"
            context="reorders accepted, dismissed or changed"
            reason={tileReason}
            tooltip="Entries for decisions on the Reorder page in the period: an order accepted, dismissed or reversed, or a change to its quantity."
          />
          <KpiTile
            label="Warnings"
            Icon={AlertTriangle}
            iconTone="watch"
            accent={warnings > 0 ? 'watch' : null}
            value={tileValue(warnings)}
            context="failed or refused sign-ins and steps"
            reason={tileReason}
            tooltip="Failed or locked sign-ins, and any step the app logged as failed (a file check, a monthly run, a rollback)."
          />
        </div>

        {/* Activity per day: one bar per day of the period, each axis named
            (the Technical Adviser's rule, 2 Oct 2026). */}
        <section className="audit-card audit-activity" aria-labelledby="audit-activity-heading">
          <div className="audit-card-head">
            <h3 id="audit-activity-heading" className="audit-card-title">Activity per day</h3>
            <span className="audit-card-hint" aria-live="polite">{log.loading || log.error || !complete ? '' : hoverText}</span>
          </div>
          {log.loading && <LoadingStatus>Loading the log…</LoadingStatus>}
          {log.error && <LoadError what="the log" message={log.error} onRetry={log.retry} />}
          {!log.loading && !log.error && !complete && <p className="audit-card-note">{tileReason}</p>}
          {!log.loading && !log.error && complete && (
            <>
              <div
                className="audit-activity-frame"
                role="img"
                aria-label={`Entries per day, ${shortDay(days[0].date)} to ${shortDay(days[days.length - 1].date)}. ${busiest ? `Busiest: ${shortDay(busiest.date)}, ${busiest.count}.` : 'No entries.'}`}
              >
                <span className="audit-axis-title is-y" aria-hidden="true">Entries (count)</span>
                <span className="audit-axis-tick" style={{ top: 0 }} aria-hidden="true">{maxDay}</span>
                <span className="audit-axis-tick" style={{ top: '100%' }} aria-hidden="true">0</span>
                <div
                  className="audit-activity-bars"
                  style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
                  onMouseLeave={() => setHoverDay(null)}
                >
                  {days.map((d, i) => (
                    <div key={d.key} className="audit-activity-col" onMouseEnter={() => setHoverDay(i)} title={`${shortDay(d.date)}: ${d.count}`}>
                      <span
                        className={`audit-activity-bar${hoverDay === i ? ' is-hover' : busiest && d.key === busiest.key ? ' is-busiest' : ''}`}
                        style={{ height: maxDay > 0 ? `${(d.count / maxDay) * 100}%` : 0 }}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div className="audit-activity-x" aria-hidden="true">
                <span>{shortDay(days[0].date)}</span>
                <span className="audit-axis-title">Day</span>
                <span>{shortDay(days[days.length - 1].date)} (today)</span>
              </div>
            </>
          )}
        </section>

        <section className="audit-card audit-log-card" aria-labelledby="audit-log-heading">
          <div className="audit-card-head">
            <h3 id="audit-log-heading" className="audit-card-title">The log</h3>
            {!listLog.loading && !listLog.error && (
              <span className="audit-card-hint">
                {`${rows.length.toLocaleString()} of ${filtered.length.toLocaleString()} ${filtered.length === 1 ? 'entry' : 'entries'}`}
                {rowsSpan ? `, ${rowsSpan}` : ''}
              </span>
            )}
          </div>
          <div className="audit-log-tools">
            <label className="audit-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder="Search who or what"
                aria-label="Search the log"
              />
            </label>
            <div className="audit-pills" role="group" aria-label="Kinds of entry">
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`audit-pill${filter === f.key ? ' is-on' : ''}`}
                  aria-pressed={filter === f.key}
                  onClick={() => pickFilter(f.key)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button type="button" className="audit-pill audit-export" onClick={exportCsv} disabled={listLog.loading || Boolean(listLog.error) || filtered.length === 0}>
              <Download size={13} aria-hidden="true" />
              Export CSV
            </button>
          </div>
          {!listLog.loading && !listLog.error && listCapped && (
            <p className="audit-cap-note" role="note">
              {`Only the newest ${API_MAX_LIMIT.toLocaleString()} ${filter === 'signin' ? 'entries' : 'changes'} are read, the most one request returns, so search, the filters and the export cover ${listOldest ? `${formatDateTime(listOldest)} onward` : 'those entries only'}.`}
            </p>
          )}
          <SectionStatus loading={listLog.loading} error={listLog.error} label="the log" columns={4} rows={6} onRetry={listLog.retry} />
          {!listLog.loading && !listLog.error && (
            <div className="audit-table-wrapper">
              <table className="audit-table audit-table-stack audit-log-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Who</th>
                    <th>What</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length > 0 ? rows.map((e) => {
                    const kind = REMOVING_ACTIONS.has(e.action) ? 'removing' : kindOf(e.action);
                    return (
                      <tr key={e.audit_log_key}>
                        <td className="audit-stack-head audit-timestamp-cell">{formatDateTime(e.created_at)}</td>
                        <td data-label="Who"><WhoCell entry={e} /></td>
                        <td data-label="What"><span className={`audit-kind-tag is-${kind}`}>{actionLabel(e.action)}</span></td>
                        <td data-label="Detail" className="audit-desc-cell">{e.details || '—'}</td>
                      </tr>
                    );
                  }) : (
                    <tr>
                      <td colSpan="4" className="audit-no-results">{q ? 'Nothing matches.' : 'No entries of this kind yet.'}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {!listLog.loading && !listLog.error && filtered.length > rows.length && (
            <div className="audit-load-more">
              <button type="button" className="audit-pill" onClick={() => setShown((n) => n + RECENT_CHANGES_LIMIT)}>
                Show {Math.min(RECENT_CHANGES_LIMIT, filtered.length - rows.length)} more
              </button>
            </div>
          )}
        </section>

        <section className="audit-card audit-users-card" aria-labelledby="audit-users-heading">
          <div className="audit-card-head">
            <h3 id="audit-users-heading" className="audit-card-title">Sign-ins by user</h3>
            {!users.loading && !users.error && (
              <span className="audit-card-hint">
                {users.items.length.toLocaleString()} user{users.items.length === 1 ? '' : 's'} ·{' '}
                {localeOrDash(totalLogins)} sign-in{totalLogins === 1 ? '' : 's'}
                {signInSpan ? `, ${signInSpan}` : ''}
              </span>
            )}
          </div>
          <p className="audit-card-note">
            Sign-ins are counted from the first recorded sign-in
            {users.meta.first_login_at ? ` (${formatDate(users.meta.first_login_at)})` : ''}; nothing earlier is
            on record. A session lasts from sign-in until the user&apos;s last activity or sign-out, and ends after
            4 hours without activity. Older sign-ins have no measured length.
          </p>
          <SectionStatus loading={users.loading} error={users.error} label="sign-ins by user" columns={5} onRetry={users.retry} />
          {!users.loading && !users.error && (
            <div className="audit-table-wrapper">
              <table className="audit-table audit-table-stack">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th className="audit-num-cell" title="Since the user's first recorded sign-in">Sign-ins (count)</th>
                    <th className="audit-num-cell">Longest session</th>
                    <th>Last sign-in</th>
                  </tr>
                </thead>
                <tbody>
                  {users.items.length > 0 ? (
                    users.items.map((row) => {
                      const name = row.user_name || row.user_email;
                      const isLongest =
                        longestSeconds != null && row.longest_session_seconds === longestSeconds;
                      return (
                        <tr key={row.user_email}>
                          <td className="audit-stack-head"><UserBadge name={name} email={row.user_email} /></td>
                          <td data-label="Role" className="audit-role-cell">{row.role || '—'}</td>
                          <td
                            data-label="Sign-ins"
                            className="audit-num-cell"
                            title={row.first_login_at ? `Since ${formatDateTime(row.first_login_at)}` : undefined}
                          >
                            {localeOrDash(row.login_count)}
                          </td>
                          <td data-label="Longest session" className="audit-num-cell" title={longestSessionTitle(row)}>
                            <span className="audit-duration">
                              {isLongest && <span className="pill pill-planned audit-longest-badge">Longest</span>}
                              {formatDuration(row.longest_session_seconds)}
                            </span>
                          </td>
                          <td data-label="Last sign-in" className="audit-timestamp-cell">
                            {row.last_login_at ? formatDateTime(row.last_login_at) : 'Never'}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="5" className="audit-no-results">No users found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default AuditLog;
