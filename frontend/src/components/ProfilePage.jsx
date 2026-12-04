// My profile (/profile, 2026-10-16; laid out after Audrey's prototype the
// same day): the signed-in person's own display name and picture, opened
// from their name at the foot of the sidebar. Saves through PATCH /auth/me
// (api/profile.js); the sidebar reads the same /auth/me the permissions
// provider holds, so it follows a save at once. Email and role are shown,
// not edited: an admin changes those in User Management. The account
// security row reads GET /auth/mfa, as the sidebar's line does, and opens
// the same two-step sign-in dialog. Below it, Change password opens its own
// dialog (ChangePasswordModal: asks for the current password, Audrey
// 2026-10-20) — a dialog, since this whole page is one form.
//
// The picture never leaves the browser at full size: the person crops,
// zooms, turns and flips it in AvatarEditor (a dialog, Audrey 2026-10-18),
// which draws it at AVATAR_PX (canvas); it is sent as a small JPEG data
// URL, which the server keeps on the account row (migration 0058). On a server
// without that migration (/auth/me says profile_pictures: false) the
// button is disabled and says why; the name still saves.
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera, Check, Clock, Crop, KeyRound, Minus, MonitorSmartphone, ShieldAlert, ShieldCheck, Trash2, UserRound,
} from 'lucide-react';
import { usePermissions } from '../permissions/context';
import { permissionForPath } from '../permissions/keys';
import { actionAccess } from '../permissions/rules';
import { navSections } from '../navigation';
import { getPermissionCatalog } from '../api/permissions';
import { forgetDevice, getCurrentUser, isDeviceRemembered, REMEMBER_DAYS, signOutEverywhere } from '../auth';
import {
  IDLE_CHANGED_EVENT, IDLE_CHOICES, IDLE_DEFAULT, IDLE_KEY, IDLE_OFF, IDLE_PREVIEW_EVENT, getIdleMinutes, setIdleMinutes,
} from '../inactivity';
import { updateProfile } from '../api/profile';
import { getMfaStatus, MFA_STATUS_EVENT } from '../api/mfa';
import { useToast } from './ToastProvider';
import AccountSecurityModal from './AccountSecurityModal';
import AvatarEditor from './AvatarEditor';
import ChangePasswordModal from './ChangePasswordModal';
import './ProfilePage.css';

const AVATAR_PX = 192;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const NAME_MAX = 200;

const initialsOf = (name) => {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
};

const titleCase = (word) => (word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : '');

// The chosen file as a bitmap to frame. Throws a readable message for
// anything that isn't an image.
async function fileToBitmap(file) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (PNG, JPEG or WebP).');
  if (file.size > MAX_FILE_BYTES) throw new Error('That image is over 10 MB. Choose a smaller one.');
  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error("That file couldn't be read as an image.");
  }
}

// The picture on screen as a bitmap, to frame it again: the saved one (its
// Supabase Storage address since migration 0060) or one just cropped here (a
// data URL). The address is fetched (vite.config.js lets the page reach
// Storage). A data URL is decoded in place rather than fetched: fetch() is
// governed by connect-src too, and the page's policy has no reason to allow
// data: connections (audit NEW-SEC-2, 2026-10-21).
async function dataUrlToBitmap(src) {
  if (src.startsWith('data:')) {
    const [head, payload = ''] = src.split(',', 2);
    const type = head.slice(5).split(';')[0] || 'image/png';
    const bytes = head.includes(';base64')
      ? Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
      : new TextEncoder().encode(decodeURIComponent(payload));
    return createImageBitmap(new Blob([bytes], { type }));
  }
  const res = await fetch(src);
  if (!res.ok) throw new Error(`The picture could not be loaded (${res.status}).`);
  return createImageBitmap(await res.blob());
}

// What the security row says for each two-step sign-in state (GET
// /auth/mfa): on, off, paused on the server, or not loaded.
const SECURITY = {
  protected: {
    tone: 'good', icon: ShieldCheck, title: 'Protected',
    text: 'Two-step sign-in is on for your account.', action: 'Manage',
  },
  pending: {
    tone: 'warn', icon: ShieldAlert, title: 'Action required',
    text: 'Two-step sign-in is off. Turn it on to protect your account.', action: 'Set up',
  },
  unavailable: {
    tone: 'neutral', icon: ShieldAlert, title: 'Not available yet',
    text: "Two-step sign-in isn't turned on for this server.", action: null,
  },
  unknown: {
    tone: 'neutral', icon: ShieldAlert, title: 'Status unavailable',
    text: "Couldn't load your two-step sign-in status just now.", action: null,
  },
};

// The two-step card's tag, one word per state (SECURITY above).
const MFA_TAG = { protected: 'On', pending: 'Off', unavailable: 'Not available', unknown: 'Unknown' };

const Avatar = ({ src, name, className }) => (
  <div className={`profile-avatar ${className || ''}`} aria-hidden="true">
    {src ? <img src={src} alt="" className="profile-avatar-img" /> : initialsOf(name)}
  </div>
);

export default function ProfilePage() {
  const { profile, refresh, hasPermission } = usePermissions();
  const toast = useToast();
  const navigate = useNavigate();
  const token = getCurrentUser();
  // What the server has now (the provider's /auth/me), with the login
  // token as the fallback on a backend without /auth/me.
  const savedName = profile?.fullName ?? token?.fullName ?? '';
  const savedAvatar = profile?.avatar ?? null;
  const email = profile?.email ?? token?.email ?? '';
  const role = profile?.role ?? token?.role ?? '';
  const picturesAvailable = Boolean(profile?.profilePictures);

  const [name, setName] = useState(savedName);
  const [avatar, setAvatar] = useState(savedAvatar);
  const [avatarTouched, setAvatarTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  // The picture being adjusted: the bitmap (the chosen file at full size,
  // or the saved picture) and the editor's last settings for it, so
  // Adjust reopens where the person left off. `editing` opens the dialog.
  const [source, setSource] = useState(null);
  const sourceRef = useRef(null);
  sourceRef.current = source;
  const [editing, setEditing] = useState(false);
  const dropSource = () => {
    sourceRef.current?.bitmap.close();
    setSource(null);
    setEditing(false);
  };
  useEffect(() => () => sourceRef.current?.bitmap.close(), []);
  const openEditor = (bitmap, settings = null) => {
    if (sourceRef.current && sourceRef.current.bitmap !== bitmap) sourceRef.current.bitmap.close();
    setSource({ bitmap, settings, fresh: !settings });
    setEditing(true);
  };
  const applyEdit = ({ dataUrl, settings }) => {
    setSource((src) => (src ? { ...src, settings, fresh: false } : src));
    setAvatar(dataUrl);
    setAvatarTouched(true);
    setEditing(false);
  };
  // Cancel on a picture just chosen drops it; on Adjust it keeps the
  // picture as it was.
  const cancelEdit = () => {
    if (source?.fresh) dropSource();
    else setEditing(false);
  };

  // A fresh /auth/me (a save, or a re-check) resets what hasn't been
  // touched, so the form never shows a stale saved value.
  useEffect(() => { setName((current) => (current === savedName || saving ? current : savedName)); }, [savedName]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!avatarTouched) setAvatar(savedAvatar); }, [savedAvatar, avatarTouched]);

  // Two-step sign-in, as the sidebar's line reads it; the dialog (and any
  // other opener of it) announces every status it loads.
  const [mfa, setMfa] = useState(undefined);
  const [showSecurity, setShowSecurity] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getMfaStatus()
      .then((status) => { if (!cancelled) setMfa(status); })
      .catch(() => { if (!cancelled) setMfa(null); });
    const onStatus = (event) => setMfa(event.detail);
    window.addEventListener(MFA_STATUS_EVENT, onStatus);
    return () => {
      cancelled = true;
      window.removeEventListener(MFA_STATUS_EVENT, onStatus);
    };
  }, []);
  const securityKey = mfa === undefined ? null
    : mfa === null ? 'unknown'
      : !mfa.available ? 'unavailable'
        : mfa.enabled ? 'protected' : 'pending';
  const security = securityKey ? SECURITY[securityKey] : null;

  // Sign out after inactivity: this browser's choice (src/inactivity.js), kept
  // in step with another tab changing it.
  const [idleMinutes, setIdleChoice] = useState(getIdleMinutes);
  useEffect(() => {
    const reread = () => setIdleChoice(getIdleMinutes());
    const onStorage = (event) => { if (event.key === IDLE_KEY) reread(); };
    window.addEventListener(IDLE_CHANGED_EVENT, reread);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(IDLE_CHANGED_EVENT, reread);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  const chooseIdle = (minutes) => {
    setIdleMinutes(minutes);
    setIdleChoice(minutes);
  };

  // Sign out everywhere: admin accounts only (the server refuses others).
  const isAdmin = role === 'admin';
  const [confirmAll, setConfirmAll] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [allError, setAllError] = useState('');
  const signOutAll = async () => {
    setSigningOutAll(true);
    setAllError('');
    try {
      await signOutEverywhere();
      navigate('/login', { replace: true, state: { notice: 'You signed out of every browser. Sign in again to continue.' } });
    } catch (err) {
      // A TypeError is the browser's own "Failed to fetch": the server was not reached.
      setAllError(err instanceof TypeError
        ? "Couldn't reach the server. Try again."
        : err.message || 'Could not sign out everywhere. Try again.');
      setSigningOutAll(false);
    }
  };

  // This browser's remembered state for the two-step code (auth.js).
  const [remembered, setRemembered] = useState(() => isDeviceRemembered(email));
  useEffect(() => { setRemembered(isDeviceRemembered(email)); }, [email]);
  const forgetThisDevice = () => {
    forgetDevice(email);
    setRemembered(isDeviceRemembered(email));
    toast.success('This browser will ask for your code at the next sign-in');
  };

  // What the account can do: every page in the sidebar's order and names
  // (navigation.js) against the permission that opens it, and the changes the
  // permission catalog allows, in its own words (permissions/rules.js
  // actionAccess). The catalog comes with /auth/me for every account, staff too
  // (2026-12-04); a backend without it falls back to GET
  // /admin/permissions/catalog, which only users.manage can read. Nothing here
  // is typed in.
  const pageAccess = navSections.flatMap((section) => section.items)
    .map((item) => ({ path: item.path, name: item.name, open: hasPermission(permissionForPath(item.path)) }));
  const pageKeys = new Set(pageAccess.map((p) => permissionForPath(p.path)));
  const meCatalog = profile?.catalog || null;
  const [adminCatalog, setAdminCatalog] = useState(null);
  const askAdminCatalog = !meCatalog && hasPermission('users.manage');
  useEffect(() => {
    if (!askAdminCatalog) return undefined;
    let cancelled = false;
    getPermissionCatalog()
      .then((res) => { if (!cancelled) setAdminCatalog(res?.permissions || null); })
      .catch(() => { if (!cancelled) setAdminCatalog(null); });
    return () => { cancelled = true; };
  }, [askAdminCatalog]);
  const changeAccess = actionAccess(meCatalog || adminCatalog, pageKeys, hasPermission);

  const cleanName = name.replace(/\s+/g, ' ').trim();
  const nameChanged = cleanName !== savedName;
  const avatarChanged = avatarTouched && avatar !== savedAvatar;
  const dirty = nameChanged || avatarChanged;
  const canSave = !saving && dirty && cleanName.length > 0 && cleanName.length <= NAME_MAX;

  const choosePicture = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    try {
      openEditor(await fileToBitmap(file));
    } catch (err) {
      setError(err.message);
    }
  };

  // Adjust the picture that is there: the chosen file at full size while it
  // is at hand, else the saved picture.
  const adjustPicture = async () => {
    if (!avatar) return;
    setError('');
    if (source && !source.fresh) {
      setEditing(true);
      return;
    }
    try {
      openEditor(await dataUrlToBitmap(avatar));
    } catch {
      setError("Couldn't open the picture to adjust it.");
    }
  };

  const removePicture = () => {
    dropSource();
    setAvatar(null);
    setAvatarTouched(true);
    setError('');
  };

  // Back to what was last loaded or saved.
  const cancel = () => {
    dropSource();
    setName(savedName);
    setAvatar(savedAvatar);
    setAvatarTouched(false);
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSave) return;
    setError('');
    setSaving(true);
    const body = {};
    if (nameChanged) body.full_name = cleanName;
    if (avatarChanged) body.avatar_data_url = avatar;
    try {
      await updateProfile(body);
      await refresh();
      setAvatarTouched(false);
      toast.success('Profile saved');
    } catch (err) {
      setError(err.message || 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  const SecurityIcon = security?.icon;

  return (
    <div className="profile-page">
      {/* Version A of the mockup's Account & settings (2026-11-30, Audrey: "use
          Version A"): two columns of cards. Every control works as before; the
          mockup's cards for things the app does not do yet (sign out after
          inactivity, sign out everywhere, a motion setting) are not drawn. */}
      <div className="page-header">
        <div className="page-header-text">
          <h1 className="page-header-title">Account &amp; <span className="page-title-accent">settings</span></h1>
          <p className="page-header-subtitle">Your profile, how you sign in, and what this browser remembers.</p>
        </div>
      </div>

      <div className="profile-columns">
        <div className="profile-column">
          <form className="profile-card" onSubmit={handleSubmit} noValidate aria-labelledby="profile-card-title">
            <div className="profile-card-head">
              <span className="profile-card-icon" aria-hidden="true"><UserRound size={18} /></span>
              <div>
                <h2 id="profile-card-title" className="profile-card-title">Profile</h2>
                <p className="profile-card-sub">How you appear in the dashboard and the audit log.</p>
              </div>
            </div>

            <div className="profile-picture-row">
              <Avatar src={avatar} name={cleanName || savedName} className="is-preview" />
              <div className="profile-picture-controls">
                <div className="profile-picture-buttons">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => fileRef.current?.click()}
                    disabled={!picturesAvailable}
                  >
                    <Camera size={16} aria-hidden="true" />
                    {avatar ? 'Change picture' : 'Choose a picture'}
                  </button>
                  {picturesAvailable && avatar && (
                    <button type="button" className="btn btn-secondary" onClick={adjustPicture}>
                      <Crop size={16} aria-hidden="true" />
                      Adjust
                    </button>
                  )}
                  {picturesAvailable && avatar && (
                    <button type="button" className="btn btn-secondary" onClick={removePicture}>
                      <Trash2 size={16} aria-hidden="true" />
                      Remove
                    </button>
                  )}
                </div>
                <p className="profile-help">
                  {picturesAvailable
                    ? `PNG, JPEG or WebP. Crop, zoom, rotate or flip it before saving; it is saved as a ${AVATAR_PX} px square.`
                    : "Picture uploads aren't available on this server yet; your initials are shown instead."}
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="visually-hidden"
                  onChange={choosePicture}
                  disabled={!picturesAvailable}
                  aria-label="Choose a profile picture"
                />
              </div>
            </div>

            <div className="profile-field">
              <label htmlFor="profile-name" className="profile-label">Display name</label>
              <input
                id="profile-name"
                className={`profile-input${cleanName.length === 0 ? ' is-invalid' : ''}`}
                type="text"
                value={name}
                maxLength={NAME_MAX}
                autoComplete="name"
                aria-invalid={cleanName.length === 0 || undefined}
                aria-describedby="profile-name-help"
                onChange={(e) => { setName(e.target.value); setError(''); }}
              />
              <p id="profile-name-help" className={`profile-help${cleanName.length === 0 ? ' is-error' : ''}`}>
                {cleanName.length === 0 ? 'Enter a display name.' : `Up to ${NAME_MAX} characters.`}
              </p>
            </div>

            <dl className="profile-facts">
              <div>
                <dt className="profile-label">Email</dt>
                <dd>{email || '—'}</dd>
              </div>
              <div>
                <dt className="profile-label">Role</dt>
                <dd>{role ? <span className="profile-role-tag">{titleCase(role)}</span> : '—'}</dd>
              </div>
            </dl>

            {error && <div className="form-api-error" role="alert">{error}</div>}

            <div className="profile-card-foot">
              <span className="profile-card-sub">Email and role are set by an administrator in User Management.</span>
              <span className="profile-actions">
                <button type="button" className="btn btn-secondary" onClick={cancel} disabled={!dirty || saving}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={!canSave}>
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </span>
            </div>
          </form>

          <section className="profile-card" aria-labelledby="password-card-title">
            <div className="profile-card-head">
              <span className="profile-card-icon" aria-hidden="true"><KeyRound size={18} /></span>
              <div>
                <h2 id="password-card-title" className="profile-card-title">Password</h2>
                <p className="profile-card-sub">Change the password you sign in with. You&apos;ll need your current one.</p>
              </div>
            </div>
            <div className="profile-card-foot is-end">
              <button type="button" className="btn btn-primary" onClick={() => setShowPassword(true)}>
                Change password
              </button>
            </div>
          </section>

          <section className="profile-card" aria-labelledby="idle-card-title">
            <div className="profile-card-head">
              <span className="profile-card-icon" aria-hidden="true"><Clock size={18} /></span>
              <div>
                <h2 id="idle-card-title" className="profile-card-title">Sign out after inactivity</h2>
                <p className="profile-card-sub">For a shared warehouse computer. On this browser only, for whoever signs in here.</p>
              </div>
            </div>
            <div className="profile-idle-options" role="group" aria-label="Minutes without activity before signing out">
              {IDLE_CHOICES.map((minutes) => (
                <button
                  key={minutes ?? 'off'}
                  type="button"
                  className={`profile-idle-option${idleMinutes === minutes ? ' is-on' : ''}`}
                  aria-pressed={idleMinutes === minutes}
                  onClick={() => chooseIdle(minutes)}
                >
                  <span className="profile-idle-value">{minutes === IDLE_OFF ? 'Off' : minutes}</span>
                  <span className="profile-idle-unit">
                    {minutes === IDLE_OFF ? 'no timer' : minutes === IDLE_DEFAULT ? 'min · default' : 'min'}
                  </span>
                </button>
              ))}
            </div>
            <p className="profile-card-sub">
              {idleMinutes === IDLE_OFF
                ? 'This browser stays signed in however long it is left. The server still ends a session after 4 hours without activity.'
                : 'A one-minute warning comes first. Whatever you pick, Off included, the server still ends a session after 4 hours without activity.'}
            </p>
            <div className="profile-card-foot">
              <button type="button" className="btn btn-secondary" onClick={() => window.dispatchEvent(new Event(IDLE_PREVIEW_EVENT))}>
                Preview the warning
              </button>
            </div>
          </section>
        </div>

        <div className="profile-column">
          <section className="profile-card" aria-labelledby="mfa-card-title">
            <div className="profile-card-head">
              <span className={`profile-card-icon is-${security?.tone ?? 'neutral'}`} aria-hidden="true">
                {SecurityIcon ? <SecurityIcon size={18} /> : <ShieldAlert size={18} />}
              </span>
              <div className="profile-card-head-text">
                <h2 id="mfa-card-title" className="profile-card-title">Two-step sign-in</h2>
                <p className="profile-card-sub">A code from your authenticator app after your password.</p>
              </div>
              {security && <span className={`profile-status-tag is-${security.tone}`}>{MFA_TAG[securityKey]}</span>}
            </div>
            <p className="profile-card-text" role="status">{security ? security.text : 'Checking your two-step sign-in…'}</p>
            {security?.action && (
              <div className="profile-card-foot">
                <button type="button" className={`btn ${securityKey === 'pending' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setShowSecurity(true)}>
                  {security.action}
                </button>
              </div>
            )}
          </section>

          {/* This browser and your sessions (Version A's card): what this
              browser remembers for the two-step code (auth.js; only while
              two-step is on), and for an admin, signing out of every browser
              (POST /auth/logout?everywhere=true). */}
          {(securityKey === 'protected' || isAdmin) && (
            <section className="profile-card" aria-labelledby="device-card-title">
              <div className="profile-card-head">
                <span className="profile-card-icon" aria-hidden="true"><MonitorSmartphone size={18} /></span>
                <div>
                  <h2 id="device-card-title" className="profile-card-title">This browser and your sessions</h2>
                  <p className="profile-card-sub">
                    {securityKey === 'protected'
                      ? 'What this browser remembers, and your sign-ins on other devices.'
                      : 'Your sign-ins on this and other devices.'}
                  </p>
                </div>
              </div>
              {securityKey === 'protected' && (
                <div className="profile-row">
                  <div>
                    <div className="profile-row-title">{remembered ? 'Remembered for the two-step code' : 'Asks for the code every time'}</div>
                    <div className="profile-card-sub">
                      {remembered
                        ? `Signing in here skips the code for up to ${REMEMBER_DAYS} days from your last code.`
                        : `Tick "Remember me" when you sign in to skip the code here for ${REMEMBER_DAYS} days.`}
                    </div>
                  </div>
                  {remembered && (
                    <button type="button" className="btn btn-secondary" onClick={forgetThisDevice}>Forget this browser</button>
                  )}
                </div>
              )}
              {securityKey === 'protected' && isAdmin && <hr className="profile-divider" />}
              {isAdmin && (
                <div className="profile-signout-all">
                  <div className="profile-row">
                    <div>
                      <div className="profile-row-title">Sign out of all devices</div>
                      <div className="profile-card-sub">For a lost or shared device. Ends every session of your account, this one too.</div>
                    </div>
                    {!confirmAll && (
                      <button type="button" className="btn profile-danger-btn" onClick={() => { setAllError(''); setConfirmAll(true); }}>
                        Sign out everywhere
                      </button>
                    )}
                  </div>
                  {confirmAll && (
                    <div className="profile-confirm" role="alertdialog" aria-labelledby="signout-all-confirm">
                      <p id="signout-all-confirm" className="profile-confirm-text">
                        Every browser signed in to your account, this one included, is signed out and asks for your password again.
                        {securityKey === 'protected'
                          ? ` A browser remembered for the two-step code still skips the code for up to ${REMEMBER_DAYS} days; change your password to end that too.`
                          : ''}
                      </p>
                      {allError && <p className="form-api-error" role="alert">{allError}</p>}
                      <div className="profile-confirm-actions">
                        <button type="button" className="btn btn-secondary" onClick={() => setConfirmAll(false)} disabled={signingOutAll}>
                          Cancel
                        </button>
                        <button type="button" className="btn profile-danger-solid" onClick={signOutAll} disabled={signingOutAll}>
                          {signingOutAll ? 'Signing out…' : 'Yes, sign out everywhere'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="profile-card" aria-labelledby="access-card-title">
            <div className="profile-card-head">
              <span className="profile-card-icon" aria-hidden="true"><ShieldCheck size={18} /></span>
              <div>
                <h2 id="access-card-title" className="profile-card-title">What your account can do</h2>
                <p className="profile-card-sub">From your permissions, so you know why a page or a button is there or not.</p>
              </div>
            </div>
            <div className="profile-access">
              <div>
                <h3 className="profile-label">Pages you can open</h3>
                <ul className="profile-access-list">
                  {pageAccess.map((p) => (
                    <li key={p.path} className={p.open ? 'is-on' : 'is-off'}>
                      <span className="profile-access-mark" aria-hidden="true">{p.open ? <Check size={12} strokeWidth={3} /> : <Minus size={12} strokeWidth={3} />}</span>
                      <span>{p.name}<span className="visually-hidden">{p.open ? ': open to you' : ': not open to you'}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
              {changeAccess.length > 0 && (
                <div>
                  <h3 className="profile-label">What you can change</h3>
                  <ul className="profile-access-list">
                    {changeAccess.map((a) => (
                      <li key={a.key} className={a.open ? 'is-on' : 'is-off'} title={a.description || undefined}>
                        <span className="profile-access-mark" aria-hidden="true">{a.open ? <Check size={12} strokeWidth={3} /> : <Minus size={12} strokeWidth={3} />}</span>
                        <span>{a.label}<span className="visually-hidden">{a.open ? ': yes' : ': no'}</span></span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <p className="profile-card-sub">Need more? Ask an administrator in User Management.</p>
          </section>
        </div>
      </div>

      <AvatarEditor
        isOpen={editing}
        bitmap={source?.bitmap ?? null}
        initial={source?.settings ?? null}
        outputPx={AVATAR_PX}
        onCancel={cancelEdit}
        onApply={applyEdit}
      />
      <AccountSecurityModal isOpen={showSecurity} onClose={() => setShowSecurity(false)} onStatusChange={setMfa} />
      <ChangePasswordModal isOpen={showPassword} onClose={() => setShowPassword(false)} email={email} />
    </div>
  );
}
