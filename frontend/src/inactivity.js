// Sign out after inactivity (Account & settings, Audrey 2026-11-30: Version A
// of the mockup, "for a shared warehouse computer"). Each browser keeps its
// own choice, and every tab of it shares one "last activity" time, so working
// in one tab keeps the others signed in. A one-minute warning comes first;
// components/InactivitySignOut.jsx runs the watch and the warning.
//
// This is on top of the server's own rule (backend/sessions.py: a session
// with no heartbeat for SESSION_IDLE_MINUTES ends), which still applies.

// The choices, in minutes, and the one a browser starts with: 60 (Audrey,
// 2026-11-30; the mockup started at 15). Off (null, stored as 'off'; Audrey,
// the same day) runs no timer here; the server's own rule still applies.
export const IDLE_OPTIONS = [5, 10, 15, 30, 60];
export const IDLE_DEFAULT = 60;
export const IDLE_OFF = null;
// Every choice in the order Account & settings shows them, Off first.
export const IDLE_CHOICES = [IDLE_OFF, ...IDLE_OPTIONS];
const OFF_VALUE = 'off';
// The warning shows for the last minute before signing out.
export const IDLE_WARNING_MS = 60 * 1000;

export const IDLE_KEY = 'dsd_idle_minutes';
export const LAST_ACTIVE_KEY = 'dsd_last_active';
// Fired when this tab changes the choice (other tabs hear the storage event),
// and when Account & settings asks to preview the warning.
export const IDLE_CHANGED_EVENT = 'dsd:idle-minutes-changed';
export const IDLE_PREVIEW_EVENT = 'dsd:idle-preview';

const storage = () => (typeof window !== 'undefined' ? window.localStorage : null);

// A stored value back to a choice (null for Off), or the default for anything else.
export function parseIdleMinutes(raw) {
  if (raw === OFF_VALUE) return IDLE_OFF;
  const minutes = Number.parseInt(raw, 10);
  return IDLE_OPTIONS.includes(minutes) ? minutes : IDLE_DEFAULT;
}

export function getIdleMinutes() {
  try {
    return parseIdleMinutes(storage()?.getItem(IDLE_KEY));
  } catch {
    return IDLE_DEFAULT;
  }
}

// minutes: one of IDLE_OPTIONS, or IDLE_OFF.
export function setIdleMinutes(minutes) {
  if (minutes !== IDLE_OFF && !IDLE_OPTIONS.includes(minutes)) return;
  try {
    storage()?.setItem(IDLE_KEY, minutes === IDLE_OFF ? OFF_VALUE : String(minutes));
  } catch { /* storage unavailable: the default stays */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(IDLE_CHANGED_EVENT, { detail: minutes }));
}

export function readLastActive() {
  try {
    const ms = Number(storage()?.getItem(LAST_ACTIVE_KEY));
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  } catch {
    return null;
  }
}

export function writeLastActive(ms) {
  try {
    storage()?.setItem(LAST_ACTIVE_KEY, String(ms));
  } catch { /* storage unavailable: this tab still counts its own activity */ }
}

// Where a browser stands `now`, with its last activity at `lastActive` and
// `minutes` chosen: 'active', 'warning' (the last minute; `secondsLeft` until
// sign-out) or 'expired' (sign out now). With Off it is always 'active'.
export function idlePhase(lastActive, now, minutes) {
  if (minutes === IDLE_OFF) return { phase: 'active', secondsLeft: null };
  const limit = minutes * 60 * 1000;
  const idle = Math.max(0, now - lastActive);
  if (idle >= limit) return { phase: 'expired', secondsLeft: 0 };
  if (idle >= limit - IDLE_WARNING_MS) return { phase: 'warning', secondsLeft: Math.ceil((limit - idle) / 1000) };
  return { phase: 'active', secondsLeft: null };
}
