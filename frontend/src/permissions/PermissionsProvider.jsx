// frontend/src/permissions/PermissionsProvider.jsx — what the signed-in
// person may open and do, from GET /auth/me (Kelvin's permissions proposal).
//
// Loaded each time the signed-in app mounts (sign-in, or a page reload), and
// again whenever the backend refuses a request with 403 missing_permission:
// an admin may just have changed this person's access, so the tab or button
// they used disappears on that click, not at their next sign-in. Pages only
// hide what the backend would refuse anyway; the backend is the real control.
//
// Replaces reading the role off the login token (auth.getCurrentUser), which
// stayed stale after a role change until the token expired.
//
// Until the backend has /auth/me (a 404 today), `legacy` is true and access
// is what the app gave before: the token's role, with LEGACY_STAFF_ACCESS
// for staff. So this can deploy ahead of the backend without changing
// anyone's access, and it switches over by itself once /auth/me exists.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { getMe } from '../api/permissions';
import { PERMISSION_DENIED_EVENT, getCurrentUser, logout } from '../auth';
import { PermissionsContext } from './context';
import { LEGACY_STAFF_ACCESS } from './keys';
import './AccessGate.css';

const PermissionsProvider = ({ children }) => {
  const navigate = useNavigate();
  const [state, setState] = useState({ status: 'loading', role: null, permissions: [], legacy: false, error: '', profile: null });

  const refresh = useCallback(async () => {
    try {
      const me = await getMe();
      const role = me?.role ?? null;
      const permissions = Array.isArray(me?.permissions) ? me.permissions : [];
      // Who this is, for the sidebar and the My profile page (ProfilePage.jsx).
      const profile = {
        userId: me?.user_id ?? null,
        email: me?.email ?? null,
        fullName: me?.full_name ?? null,
        role,
        // The stored picture's public URL (MeResponse.avatar_url, built from
        // avatar_path); avatar_data_url is no longer a column (migration 0060).
        avatar: me?.avatar_url ?? null,
        profilePictures: Boolean(me?.profile_pictures),
        // Every permission's label (MeResponse.catalog, 2026-12-04), for My
        // profile's "What you can change"; null from a backend without it.
        catalog: Array.isArray(me?.catalog) && me.catalog.length > 0 ? me.catalog : null,
      };
      // Unchanged access and details keep the same state, so a re-check
      // (below) doesn't re-render the whole app.
      setState((prev) => (prev.status === 'ready' && !prev.legacy && prev.role === role
        && prev.permissions.length === permissions.length && prev.permissions.every((k, i) => k === permissions[i])
        && prev.profile && prev.profile.fullName === profile.fullName && prev.profile.avatar === profile.avatar
        && prev.profile.email === profile.email && prev.profile.profilePictures === profile.profilePictures
        && (prev.profile.catalog?.length ?? 0) === (profile.catalog?.length ?? 0)
        ? prev
        : { status: 'ready', role, permissions, legacy: false, error: '', profile }));
    } catch (err) {
      // No /auth/me on this backend yet: keep the access the app gave before.
      if (err?.status === 404) {
        const role = getCurrentUser()?.role ?? null;
        setState({
          status: 'ready',
          role,
          permissions: role === 'staff' ? LEGACY_STAFF_ACCESS : [],
          legacy: true,
          error: '',
          profile: null,
        });
        return;
      }
      // A failed refresh keeps what was already loaded: the backend still
      // refuses anything this person lost. Only a first load, with nothing
      // to show yet, stops at the error.
      setState((prev) => (prev.status === 'ready'
        ? prev
        : { status: 'error', role: null, permissions: [], legacy: false, error: err.message, profile: null }));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Re-checked while signed in (2026-10-16): an admin's change in User
  // Management applies on the server at once, so the menu and buttons follow
  // within a page change, a return to the tab, or a minute, not only after a
  // reload or a refused request.
  const location = useLocation();
  const ready = state.status === 'ready';
  useEffect(() => {
    if (ready) refresh();
    // A path change is the trigger; ready/refresh only guard it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const timer = setInterval(onVisible, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      clearInterval(timer);
    };
  }, [refresh]);

  useEffect(() => {
    const onDenied = () => refresh();
    window.addEventListener(PERMISSION_DENIED_EVENT, onDenied);
    return () => window.removeEventListener(PERMISSION_DENIED_EVENT, onDenied);
  }, [refresh]);

  const value = useMemo(() => {
    const granted = new Set(state.permissions);
    return {
      role: state.role,
      permissions: state.permissions,
      // True while the backend has no /auth/me: hide what needs it (the
      // Permissions screen).
      legacy: state.legacy,
      // An admin always has everything (the proposal's rule); anyone else
      // has what /auth/me lists. No key means no access.
      hasPermission: (key) => state.role === 'admin' || (Boolean(key) && granted.has(key)),
      // { userId, email, fullName, role, avatar, profilePictures, catalog }
      // from /auth/me; null on a backend without it.
      profile: state.profile,
      refresh,
    };
  }, [state.role, state.permissions, state.legacy, state.profile, refresh]);

  if (state.status === 'loading') {
    return (
      <div className="access-gate" role="status">
        <Loader2 size={22} className="access-gate-spin" aria-hidden="true" />
        <span>Loading your access…</span>
      </div>
    );
  }

  if (state.status === 'error') {
    const retry = () => {
      setState((prev) => ({ ...prev, status: 'loading' }));
      refresh();
    };
    const signOut = () => {
      logout();
      navigate('/login');
    };
    return (
      <div className="access-gate" role="alert">
        <div className="access-gate-card">
          <ShieldAlert size={26} className="access-gate-icon" aria-hidden="true" />
          <h2 className="access-gate-title">Couldn&apos;t load what your account can open</h2>
          <p className="access-gate-text">{state.error}</p>
          <div className="access-gate-actions">
            <button type="button" className="access-gate-btn primary" onClick={retry}>Try again</button>
            <button type="button" className="access-gate-btn" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </div>
    );
  }

  return <PermissionsContext.Provider value={value}>{children}</PermissionsContext.Provider>;
};

export default PermissionsProvider;
