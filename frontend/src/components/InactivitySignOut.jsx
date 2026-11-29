// Sign out after inactivity (Audrey, 2026-11-30; the choice is made on
// Account & settings, src/inactivity.js keeps it). Mounted once in the
// signed-in layout: it watches for activity (pointer, keyboard, scrolling,
// touch), shares the last activity with the browser's other tabs, shows a
// one-minute "Still there?" warning, then signs out the same way the
// sidebar's Log out does and opens the sign-in page with the reason.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Modal from './Modal';
import { getToken, logout } from '../auth';
import {
  IDLE_CHANGED_EVENT, IDLE_KEY, IDLE_OFF, IDLE_PREVIEW_EVENT, IDLE_WARNING_MS, getIdleMinutes, idlePhase,
  readLastActive, writeLastActive,
} from '../inactivity';
import './InactivitySignOut.css';

const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'];
// Activity is shared with the other tabs at most this often (a write to
// localStorage on every pointer move would be wasteful).
const SHARE_EVERY_MS = 5000;
const PREVIEW_SECONDS = IDLE_WARNING_MS / 1000;

const InactivitySignOut = () => {
  const navigate = useNavigate();
  const [minutes, setMinutes] = useState(getIdleMinutes);
  // Seconds left while the warning shows, else null; the same for a preview.
  const [warning, setWarning] = useState(null);
  const [preview, setPreview] = useState(null);
  const lastActive = useRef(Date.now());
  const lastShared = useRef(0);
  const done = useRef(false);

  const markActive = useCallback(() => {
    const now = Date.now();
    lastActive.current = now;
    if (now - lastShared.current >= SHARE_EVERY_MS) {
      lastShared.current = now;
      writeLastActive(now);
    }
  }, []);

  // Activity anywhere on the page. Opening the app counts as activity too.
  useEffect(() => {
    markActive();
    ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, markActive, { capture: true, passive: true }));
    return () => ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, markActive, { capture: true }));
  }, [markActive]);

  const signOut = useCallback(() => {
    if (done.current) return;
    done.current = true;
    // Another tab of this browser may have signed out a moment earlier; the
    // server session is then closed already and the token gone.
    if (getToken()) logout();
    navigate('/login', { replace: true, state: { notice: `You were signed out after ${minutes} minutes without activity.` } });
  }, [minutes, navigate]);

  // The check: every second, and at once when the tab comes back into view
  // (a hidden tab's timers slow down, but the times are wall-clock). Off: no check.
  useEffect(() => {
    if (minutes === IDLE_OFF) {
      setWarning(null);
      return undefined;
    }
    const check = () => {
      if (done.current) return;
      const state = idlePhase(Math.max(lastActive.current, readLastActive() ?? 0), Date.now(), minutes);
      if (state.phase === 'expired') {
        signOut();
        return;
      }
      setWarning(state.phase === 'warning' ? state.secondsLeft : null);
    };
    check();
    const timer = setInterval(check, 1000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [minutes, signOut]);

  // A new choice (from this tab, or another tab of this browser) and the
  // preview Account & settings asks for.
  useEffect(() => {
    const reread = () => setMinutes(getIdleMinutes());
    const onStorage = (event) => { if (event.key === IDLE_KEY) reread(); };
    const onPreview = () => setPreview(PREVIEW_SECONDS);
    window.addEventListener(IDLE_CHANGED_EVENT, reread);
    window.addEventListener('storage', onStorage);
    window.addEventListener(IDLE_PREVIEW_EVENT, onPreview);
    return () => {
      window.removeEventListener(IDLE_CHANGED_EVENT, reread);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(IDLE_PREVIEW_EVENT, onPreview);
    };
  }, []);

  // The preview counts down on its own and closes at 0; it never signs out.
  useEffect(() => {
    if (preview == null) return undefined;
    if (preview <= 0) {
      setPreview(null);
      return undefined;
    }
    const timer = setTimeout(() => setPreview((s) => (s == null ? null : s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [preview]);

  const stay = () => {
    lastShared.current = 0;
    markActive();
    setWarning(null);
    setPreview(null);
  };

  const previewing = preview != null;
  const seconds = previewing ? preview : warning;
  return (
    <Modal
      isOpen={warning != null || previewing}
      onClose={stay}
      label="Still there?"
      overlayClassName="idle-overlay"
      containerClassName="idle-card"
    >
      <span className="idle-count" aria-hidden="true">{seconds}</span>
      <h3 className="idle-title">Still there?</h3>
      <p className="idle-text">
        {previewing
          ? 'This is the warning shown one minute before this browser signs you out. It is a preview: nothing happens when it reaches 0 or when you choose a button.'
          : `You'll be signed out in ${seconds} seconds: this browser signs out after ${minutes} minutes without activity. Move the mouse, press a key or choose Stay signed in to keep working.`}
      </p>
      {/* Stay signed in comes first, so the button the dialog focuses (and
          Enter presses) keeps the person signed in; CSS shows it on the right. */}
      <div className="idle-actions">
        <button type="button" className="btn btn-primary" onClick={stay}>Stay signed in</button>
        <button type="button" className="btn btn-secondary" onClick={previewing ? stay : signOut}>Sign out now</button>
      </div>
    </Modal>
  );
};

export default InactivitySignOut;
