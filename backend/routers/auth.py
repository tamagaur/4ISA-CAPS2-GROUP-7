"""
backend.routers.auth — sign-in, sessions, invites and password links.

  POST /auth/login            public  email + password -> JWT, or a second step
  POST /auth/login/verify     public  second step: the authenticator or a recovery code -> JWT
  POST /auth/login/setup      public  second step for a role that must use it: a new secret
  POST /auth/login/setup/confirm  public  its first code -> recovery codes + JWT
  POST /auth/heartbeat        user    keeps the session alive
  POST /auth/logout           user    ends the session
  POST /auth/register         admin   creates an account and its invite link
  GET  /auth/forgot-password  public  whether a reset link can be emailed at all
  POST /auth/forgot-password  public  emails a reset link, or 404 if no account uses the email
  POST /auth/link-info        public  who a set-password link is for
  POST /auth/set-password     public  sets the password through a link
  POST /auth/change-password  user    changes your own password; asks for the current one

Story #89: login with hashed credentials. There is deliberately no public
self-registration; the very first admin is seeded outside the API (see
backend/scripts/seed_admin.py).

SESSIONS (migration 0023, 2026-09-21): login opens a user_session row and
puts its id in the token ('sid'); heartbeat moves last_seen_at while the app
is open and logout closes it. That is what the Audit Log page's
longest-session figure is measured from. Since 2026-09-28 every request
checks that row (backend/deps.py), so a sign-in whose session can't be
recorded is refused (503) instead of let through unmeasured: a token without
a session could never be signed out.

INVITES AND RESETS (2026-09-28, migration 0031): an admin no longer types a
password for a new account. The account starts without one and its owner
sets it through a one-time link (backend/account_links.py), so no admin knows
anyone's password.

CHANGING YOUR OWN PASSWORD (2026-10-20, Audrey): My profile's Change
password asks for the current password first, and wrong guesses count toward
the same lock as wrong sign-ins. A new password that is the same as the
current one is refused, here and through a reset link (SAME_PASSWORD). The
browser that changed it stays signed in; every other one is signed out, and
"Remember me" ends with the old password (mfa.device_remembered). Someone
who has forgotten the current one uses Forgot password from the same dialog.
An administrator locked out on a server without email gets a link from
backend/scripts/reset_link.py.

FAILED SIGN-INS (2026-09-21): repeated wrong passwords lock the email (10 in
15 min) or the IP address (100 in 15 min) for 15 minutes (5 and 20 until 2026-11-18) — see
backend/login_limiter.py for the rules and why they are shaped that way.
Each lock is also written to the audit log, naming the limit that tripped
(per-email or per-IP, 2026-09-30). So is every failed sign-in (2026-09-30):
"Sign-in Failed" with the IP and the sha256 of the lower-cased email, never
the email as typed and never the password, at most
MAX_LOGGED_FAILURES_PER_WINDOW per 15 minutes so a flood can't fill the table.

TWO-STEP SIGN-IN (2026-10-02, migration 0035, backend/mfa.py): for an
account with an authenticator app set up, a correct password answers
mfa_step 'verify' and a 5-minute mfa_token instead of a sign-in token, and
/auth/login/verify takes the code. A role in MFA_REQUIRED_ROLES without it
gets mfa_step 'setup' and sets it up on the spot. Wrong codes count toward
the same lock as wrong passwords, and the email's count is only cleared once
the whole sign-in succeeds: clearing it at the password would let someone
who knows the password guess codes forever, 4 at a time.

REMEMBER ME (2026-10-11, backend/mfa.py): /auth/login/verify with
remember_device also returns a remember_token. The browser keeps it and
sends it with later sign-ins; for mfa.REMEMBER_DAYS (7) a right password
plus that token skips the code. A new password or a new authenticator setup
ends it. Both the remembering and each skipped code go to the audit log.
"""
from __future__ import annotations

import hashlib
import logging
import math
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from backend import account_links, audit, avatar, mailer, mfa
from backend import profile as user_profile
from backend.api_errors import ApiError
from backend.auth_utils import (
    create_access_token,
    hash_password,
    spend_password_check_time,
    verify_password,
)
from backend.deps import TokenPayload, get_current_user, get_db
from backend.error_redaction import mask_email
from backend.permissions import (
    CATALOG, NOT_READY, permissions_for, permissions_ready, require_admin_for, require_permission,
)
from backend.login_limiter import (
    MAX_FAILURES_PER_EMAIL,
    MAX_FAILURES_PER_IP,
    WINDOW_SECONDS,
    Lock,
    failure_log_budget,
    login_limiter,
    reset_limiter,
)
from backend.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordInfo,
    ForgotPasswordRequest,
    InviteResponse,
    LinkInfo,
    LoginRequest,
    LoginResponse,
    MessageResponse,
    MfaLoginRequest,
    MfaPendingRequest,
    MfaSetupDoneResponse,
    MfaSetupResponse,
    MfaVerifyRequest,
    RegisterRequest,
    SetPasswordRequest,
    TokenRequest,
)
from backend.schemas.permissions import MeResponse, ProfileUpdate
from backend.schemas.users import UserOut
from backend.sessions import (
    CLOSE_IF_IDLE_SQL, SESSION_IDLE_MINUTES, revoke_other_sessions, revoke_user_sessions,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

START_SESSION_SQL = """
    INSERT INTO user_session (session_id, user_id, user_email, user_name, role, started_at, last_seen_at)
    VALUES (:session_id, :user_id, :user_email, :user_name, :role, now(), now())
"""
HEARTBEAT_SQL = """
    UPDATE user_session SET last_seen_at = now()
     WHERE session_id = :session_id AND ended_at IS NULL
"""
LOGOUT_SQL = """
    UPDATE user_session SET last_seen_at = now(), ended_at = now(), end_reason = 'logout'
     WHERE session_id = :session_id AND ended_at IS NULL
"""

# Forgot password says plainly when no account uses the email (Audrey's
# decision, 2026-09-30), so a mistyped address is corrected on the spot
# instead of waiting for an email that never comes. Until then it answered
# the same either way. The trade-off: anyone can use the page to check
# whether an email has an account here. reset_limiter caps that at 5 tries
# per email and 20 per network address in 15 minutes (MAX_RESET_REQUESTS_PER_*, backend/login_limiter.py).
EMAIL_NOT_REGISTERED = (
    "No account uses this email. Enter the email address your account was created with."
)


def reset_link_sent_message(email: str) -> str:
    return (
        f"We've sent a link to {email} to set a new password. "
        f"It works once and expires in {account_links.SELF_RESET_MINUTES} minutes. "
        "Not in your inbox within 5 minutes? Check your spam folder, or ask your administrator."
    )
# Said instead when the server has no email set up, as on the live API: no
# link could reach anyone, so none is made, and every email gets this answer.
FORGOT_PASSWORD_NO_EMAIL_MESSAGE = (
    "Email isn't set up on this server, so we can't send you a reset link. "
    "Ask an administrator to send you one from User Management."
)


def _start_session(db: Session, *, user_id: int, email: str, full_name: str, role: str) -> str | None:
    """Opens this sign-in's user_session row and returns its id, or None if
    the write failed (the caller refuses the sign-in)."""
    session_id = str(uuid.uuid4())
    try:
        db.execute(
            text(START_SESSION_SQL),
            {"session_id": session_id, "user_id": user_id, "user_email": email,
             "user_name": full_name, "role": role},
        )
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.warning("Could not open a user_session row; refusing the sign-in.", exc_info=True)
        return None
    return session_id


def _touch_session(db: Session, session_id: str | None, final_sql: str) -> None:
    """Idle check, then `final_sql` (heartbeat or logout), in one commit."""
    if session_id is None:
        return
    params = {"session_id": session_id, "idle_minutes": SESSION_IDLE_MINUTES}
    try:
        db.execute(text(CLOSE_IF_IDLE_SQL), params)
        db.execute(text(final_sql), {"session_id": session_id})
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.warning("Could not update user_session %s.", session_id, exc_info=True)


def _too_many_attempts(seconds: int, what: str = "failed sign-in attempts", limits: tuple[str, ...] = ()) -> HTTPException:
    """The 429. When the lock is known to be the network's ("ip" in limits), the
    message says so and that a correct password is not accepted meanwhile: at a
    venue everyone shares one address, and "failed sign-in attempts" read as if
    this person had mistyped (2026-11-18). An account-only lock names the
    account. No limits given (reset requests): the plain sentence."""
    minutes = max(1, math.ceil(seconds / 60))
    wait = f"Try again in {minutes} minute{'' if minutes == 1 else 's'}."
    if "ip" in limits:
        detail = (
            f"Sign-in is paused on this network after too many failed attempts from it, which may not have been yours. "
            f"A correct password or code is not accepted until it ends. {wait}"
        )
    elif "email" in limits:
        detail = (
            f"Too many failed attempts on this account. A correct password or code is not accepted until the pause ends. {wait}"
        )
    else:
        detail = f"Too many {what}. {wait}"
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail=detail,
        headers={"Retry-After": str(seconds)},
    )


_LIMITS = {
    "email": ("per-email", MAX_FAILURES_PER_EMAIL),
    "ip": ("per-IP", MAX_FAILURES_PER_IP),
}


def _lockout_details(email: str, client_ip: str, lock: Lock) -> str:
    """What was locked and which limit did it, e.g. '203.0.113.9 locked for 15
    minutes: per-IP limit (100 failed sign-ins within 15 minutes). Last
    attempt: a@x.com from 203.0.113.9'. Before 2026-09-30 every lock read as
    the email's, even when the per-IP limit tripped."""
    minutes = max(1, math.ceil(lock.seconds / 60))
    window = WINDOW_SECONDS // 60
    locked = " and ".join({"email": email, "ip": client_ip}[rule] for rule in lock.limits)
    why = " and ".join(
        f"{label} limit ({count} failed sign-ins within {window} minutes)"
        for label, count in (_LIMITS[rule] for rule in lock.limits)
    )
    return f"{locked} locked for {minutes} minutes: {why}. Last attempt: {email} from {client_ip}"


def _record_lockout(db: Session, email: str, client_ip: str, lock: Lock) -> None:
    """Puts the lock in the audit log. A failure to write it must not turn
    the 429 into a 500."""
    try:
        audit.record(db, "Sign-in Locked", _lockout_details(email, client_ip, lock), email=email)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.warning("Could not write the sign-in lock to audit_log.", exc_info=True)


def _email_digest(email: str) -> str:
    """How a failed sign-in names its email: sha256 of the address trimmed
    and lower-cased, the same normalisation as the limiter's key. Repeated
    tries on one account group together, without the log keeping every
    address someone typed."""
    return "sha256:" + hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()


def _record_failed_sign_in(db: Session, email: str, client_ip: str) -> None:
    """One audit entry per wrong email or password, within failure_log_budget
    (see backend/login_limiter.py). Never the password. A failure to write it
    must not turn the 401 into a 500."""
    decision = failure_log_budget.take()
    if decision == "skip":
        return
    if decision == "log":
        action, who, details = "Sign-in Failed", _email_digest(email), f"Wrong email or password from {client_ip}"
    else:
        action, who = "Sign-in Failure Logging Paused", "system"
        details = (
            f"{failure_log_budget.limit} failed sign-ins logged in this "
            f"{WINDOW_SECONDS // 60}-minute window; later ones still count toward "
            f"locks but are not logged until it ends"
        )
    try:
        audit.record(db, action, details, email=who)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        logger.warning("Could not write a failed sign-in to audit_log.", exc_info=True)


def _complete_sign_in(db: Session, *, user_id: int, email: str, full_name: str, role: str) -> dict:
    """Opens the session and returns the sign-in token's fields."""
    session_id = _start_session(db, user_id=user_id, email=email, full_name=full_name, role=role)
    if session_id is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Signing in isn't available right now. Please try again in a minute.",
        )
    token = create_access_token(
        user_id=user_id, email=email, role=role, full_name=full_name, session_id=session_id,
    )
    return {"access_token": token, "role": role, "full_name": full_name}


MFA_UNAVAILABLE = HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=mfa.NOT_CONFIGURED)


@router.post("/login", response_model=LoginResponse, response_model_exclude_none=True)
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)) -> LoginResponse:
    client_ip = request.client.host if request.client else "unknown"
    # Checked before the password so that nothing about a locked account's
    # password can be learned while the lock lasts.
    held = login_limiter.locked(body.email, client_ip)
    if held is not None:
        raise _too_many_attempts(held.seconds, limits=held.limits)

    row = db.execute(
        # lower() on both sides, like register and forgot-password (users_email_lower_key, migration 0034): an account created as
        # "Ana@x.com" is the same account when the person types "ana@x.com" (scenario audit 2026-11-18).
        text("SELECT user_id, password_hash, role, full_name FROM users WHERE lower(email) = lower(:email)"),
        {"email": body.email},
    ).mappings().first()

    # Same error for "no such user", "invite not accepted yet" and "wrong
    # password" — do not reveal which one it was; that would let an attacker
    # enumerate valid emails.
    invalid_credentials = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Incorrect email or password.",
    )
    if row is None or row["password_hash"] is None:
        # Still pay for one bcrypt check, so this answer takes as long as a
        # wrong password; skipping it made unknown emails answer ~0.2s faster.
        spend_password_check_time(body.password)
        password_ok = False
    else:
        password_ok = verify_password(body.password, row["password_hash"])
    if not password_ok:
        # Counted the same whether or not the email exists, so the lock
        # can't reveal which emails have accounts either.
        lock = login_limiter.record_failure(body.email, client_ip)
        _record_failed_sign_in(db, body.email, client_ip)
        if lock is not None:
            logger.warning(
                "Sign-in locked (%s limit) for %s from %s after repeated failures.",
                "+".join(lock.limits), mask_email(body.email), client_ip,
            )
            _record_lockout(db, body.email, client_ip, lock)
            raise _too_many_attempts(lock.seconds, limits=lock.limits)
        raise invalid_credentials

    # Two-step sign-in: the password was right, but no session yet, and the
    # email's failure count is kept until the code is right too.
    try:
        step = mfa.sign_in_step(db, row["user_id"], row["role"])
    except mfa.MfaUnavailable:
        logger.error("Account %s has two-step sign-in on but the server can't check codes "
                     "(MFA_ENCRYPTION_KEY).", row["user_id"])
        raise MFA_UNAVAILABLE from None
    # "Remember me": a browser that passed the code step in the last
    # mfa.REMEMBER_DAYS days, for this password and this authenticator
    # setup, is not asked again. Only 'verify' can be skipped, never 'setup'.
    if step == "verify" and mfa.device_remembered(
        db, row["user_id"], row["password_hash"], body.remember_token
    ):
        audit.record(db, "Two-Step Code Skipped", f"Remembered device, from {client_ip}",
                     email=body.email, name=row["full_name"], role=row["role"])
        step = None
    if step is not None:
        return LoginResponse(mfa_step=step, mfa_token=mfa.issue_pending_token(row["user_id"], step))

    login_limiter.record_success(body.email)
    return LoginResponse(**_complete_sign_in(
        db, user_id=row["user_id"], email=body.email, full_name=row["full_name"], role=row["role"]
    ))


# ── The second step ────────────────────────────────────────────────────────
STEP_EXPIRED = "This sign-in took too long. Please sign in again."
# Says plainly that the code is invalid and what to enter instead (Audrey,
# 2026-10-16). The same box takes a recovery code, which gets its own words.
WRONG_CODE = "Invalid code. Please enter a valid 6-digit code from your authenticator app."
WRONG_RECOVERY_CODE = "Invalid recovery code. Please enter one of your unused recovery codes."


def wrong_code_message(code: str) -> str:
    """WRONG_CODE when digits were typed (an app code), WRONG_RECOVERY_CODE
    otherwise (the recovery box: letters, digits and a dash)."""
    return WRONG_CODE if mfa.normalize_code(code).isdigit() else WRONG_RECOVERY_CODE


def _pending_account(db: Session, mfa_token: str, step: str):
    """The account a second-step token was issued for, read fresh. 401
    mfa_expired (the page goes back to the password) if the token is
    expired, forged or for the other step, or the account is gone."""
    user_id = mfa.read_pending_token(mfa_token, step)
    row = None
    if user_id is not None:
        row = db.execute(
            text("SELECT user_id, email, full_name, role FROM users WHERE user_id = :user_id"),
            {"user_id": user_id},
        ).mappings().first()
    if row is None:
        raise ApiError(401, STEP_EXPIRED, code="mfa_expired")
    return row


def _check_not_locked(email: str, client_ip: str) -> None:
    held = login_limiter.locked(email, client_ip)
    if held is not None:
        raise _too_many_attempts(held.seconds, limits=held.limits)


def _wrong_code(db: Session, email: str, client_ip: str, message: str = WRONG_CODE) -> HTTPException:
    """Counts a wrong code like a wrong password; the exception to raise."""
    db.rollback()
    # record_failure returns a Lock (its length and which limit tripped)
    # since kelvin-etl's limiter change, as in login() above.
    lock = login_limiter.record_failure(email, client_ip)
    if lock is not None:
        logger.warning(
            "Sign-in locked (%s limit) for %s from %s after repeated wrong codes.",
            "+".join(lock.limits), mask_email(email), client_ip,
        )
        _record_lockout(db, email, client_ip, lock)
        return _too_many_attempts(lock.seconds, limits=lock.limits)
    return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=message)


@router.post("/login/verify", response_model=LoginResponse, response_model_exclude_none=True)
def login_verify(body: MfaVerifyRequest, request: Request, db: Session = Depends(get_db)) -> LoginResponse:
    """The code from the authenticator app, or one recovery code. With
    remember_device, also a remember_token for this browser to send with
    its next sign-ins (mfa.REMEMBER_DAYS)."""
    account = _pending_account(db, body.mfa_token, "verify")
    client_ip = request.client.host if request.client else "unknown"
    _check_not_locked(account["email"], client_ip)
    try:
        method = mfa.verify(db, account["user_id"], body.code)
    except mfa.MfaUnavailable:
        db.rollback()
        logger.error("Can't check a code for account %s (MFA_ENCRYPTION_KEY).", account["user_id"])
        raise MFA_UNAVAILABLE from None
    if method is None:
        raise _wrong_code(db, account["email"], client_ip, wrong_code_message(body.code))
    if method == "recovery":
        left = mfa.status(db, account["user_id"])["recovery_left"]
        audit.record(db, "Recovery Code Used", f"{left} recovery code{'' if left == 1 else 's'} left",
                     email=account["email"], name=account["full_name"], role=account["role"])
    remember_token = None
    if body.remember_device:
        password_hash = db.execute(
            text("SELECT password_hash FROM users WHERE user_id = :user_id"), {"user_id": account["user_id"]}
        ).scalar()
        remember_token = mfa.issue_remember_token(db, account["user_id"], password_hash)
        if remember_token is not None:
            audit.record(db, "Device Remembered", f"No code asked on it for {mfa.REMEMBER_DAYS} days, from {client_ip}",
                         email=account["email"], name=account["full_name"], role=account["role"])
    db.commit()
    login_limiter.record_success(account["email"])
    return LoginResponse(remember_token=remember_token, **_complete_sign_in(
        db, user_id=account["user_id"], email=account["email"],
        full_name=account["full_name"], role=account["role"],
    ))


@router.post("/login/setup", response_model=MfaSetupResponse)
def login_setup(body: MfaPendingRequest, db: Session = Depends(get_db)) -> MfaSetupResponse:
    """A new authenticator secret, for an account whose role must use
    two-step sign-in (MFA_REQUIRED_ROLES) and hasn't set it up."""
    account = _pending_account(db, body.mfa_token, "setup")
    try:
        started = mfa.start_setup(db, account["user_id"], account["email"])
    except mfa.MfaUnavailable:
        db.rollback()
        raise MFA_UNAVAILABLE from None
    if started is None:
        # Set up from another tab since the password step: sign in again.
        db.rollback()
        raise ApiError(401, STEP_EXPIRED, code="mfa_expired")
    db.commit()
    secret, uri = started
    return MfaSetupResponse(secret=secret, otpauth_uri=uri)


@router.post("/login/setup/confirm", response_model=MfaSetupDoneResponse, response_model_exclude_none=True)
def login_setup_confirm(
    body: MfaLoginRequest, request: Request, db: Session = Depends(get_db)
) -> MfaSetupDoneResponse:
    """The first code from the app turns two-step sign-in on and signs in."""
    account = _pending_account(db, body.mfa_token, "setup")
    client_ip = request.client.host if request.client else "unknown"
    _check_not_locked(account["email"], client_ip)
    try:
        codes = mfa.confirm_setup(db, account["user_id"], body.code)
    except mfa.MfaUnavailable:
        db.rollback()
        raise MFA_UNAVAILABLE from None
    if codes is None:
        raise _wrong_code(db, account["email"], client_ip)
    audit.record(db, "Two-Step Sign-In On", "Set up at sign-in (required for the role)",
                 email=account["email"], name=account["full_name"], role=account["role"])
    db.commit()
    login_limiter.record_success(account["email"])
    return MfaSetupDoneResponse(recovery_codes=codes, **_complete_sign_in(
        db, user_id=account["user_id"], email=account["email"],
        full_name=account["full_name"], role=account["role"],
    ))


@router.post("/heartbeat", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def heartbeat(
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
) -> None:
    """Marks the caller's session as still active (sent every 60s while the
    app is visible)."""
    _touch_session(db, current_user.session_id, HEARTBEAT_SQL)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def logout(
    request: Request,
    everywhere: bool = Query(
        False,
        description="Admins only: end every open session of the account, this one included, instead of this one.",
    ),
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
) -> None:
    """Closes the caller's session. The browser discards the token too, but
    closing the session is what makes the server refuse it from now on.

    everywhere=true (Account & settings, admin accounts only; Audrey,
    2026-11-30) ends every open session of the account instead, this one
    included, so every browser signed in to it must sign in again, and records
    it in the audit log. It is an option of this route rather than a route of
    its own, so the API's route count (pinned in docs/CHAPTER4_CODE_FIGURES.json)
    is unchanged. A browser remembered for the two-step code still skips the
    code at its next sign-in with the right password: those tokens are kept
    nowhere on the server (backend/mfa.py), so only a new password or a new
    authenticator setup ends them."""
    if not everywhere:
        _touch_session(db, current_user.session_id, LOGOUT_SQL)
        return
    # The role is the database's (get_current_user), so a demoted admin is refused at once.
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an admin account can sign out everywhere.",
        )
    client_ip = request.client.host if request.client else "unknown"
    try:
        revoke_user_sessions(db, current_user.user_id)
        audit.record(db, "Signed Out Everywhere", f"Every open session of the account ended, from {client_ip}",
                     actor=current_user)
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Couldn't sign out everywhere just now. Nothing was changed; try again.",
        )


@router.get("/me", response_model=MeResponse)
def me(
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
) -> MeResponse:
    """Who is signed in, and what they may open and do (Yuan's permissions
    proposal). Read fresh on every call; the frontend loads it at sign-in
    and again after any 403 missing_permission.

    Until migration 0034 is applied this answers 404 permissions_not_ready,
    which the frontend treats as "keep today's behaviour" (backend/
    permissions.py, BEFORE MIGRATION 0034 IS APPLIED)."""
    return _me_response(db, current_user)


def _me_response(db: Session, current_user: TokenPayload) -> MeResponse:
    if not permissions_ready(db):
        raise ApiError(404, NOT_READY, code="permissions_not_ready")
    return MeResponse(
        user_id=current_user.user_id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        permissions=sorted(permissions_for(db, current_user)),
        catalog=CATALOG,
        avatar_path=user_profile.read_avatar_path(db, current_user.user_id),
        profile_pictures=user_profile.pictures_ready(db),
    )


@router.patch("/me", response_model=MeResponse)
def update_me(
    body: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
) -> MeResponse:
    """The signed-in person's own display name and picture (the My profile
    page; backend/profile.py has the rules). The picture runs through the
    SAME validation, resize and Supabase Storage upload as POST
    /users/me/avatar (backend/avatar.py) -- only the resulting object path
    is ever stored, never the bytes. Audited as "Edit Profile"."""
    fields = body.model_dump(exclude_unset=True)
    if not fields:
        raise ApiError(422, "Nothing to change.", code="nothing_to_change")
    name = user_profile.clean_name(fields["full_name"]) if "full_name" in fields else None
    set_avatar = "avatar_data_url" in fields
    object_name = None
    old_avatar_path = None
    if set_avatar:
        if not user_profile.pictures_ready(db):
            raise ApiError(503, user_profile.NOT_READY, code="profile_pictures_not_ready")
        old_avatar_path = user_profile.read_avatar_path(db, current_user.user_id)
        if fields["avatar_data_url"] is not None:
            raw = user_profile.decode_avatar_data_url(fields["avatar_data_url"])
            webp = avatar.to_avatar_webp(raw)
            object_name = avatar.new_object_name(current_user.user_id)
            avatar.upload(object_name, webp)
    user_profile.update(db, current_user.user_id, full_name=name, avatar_path=object_name, set_avatar=set_avatar)
    changes = []
    if name is not None and name != current_user.full_name:
        changes.append(f"Display name: {current_user.full_name} -> {name}")
    if set_avatar:
        changes.append("Picture changed" if object_name else "Picture removed")
    audit.record(db, "Edit Profile", "; ".join(changes) or "No change", actor=current_user)
    db.commit()
    # Each upload gets a fresh random object name, so the old one is now an
    # orphan in Storage -- deleted only after the new path is durably
    # committed, same ordering as POST /users/me/avatar.
    if set_avatar and old_avatar_path:
        avatar.delete(old_avatar_path)
    me = _me_response(db, current_user)
    updates = {}
    if name is not None:
        updates["full_name"] = name
    if set_avatar:
        updates["avatar_path"] = object_name
    return me.model_copy(update=updates) if updates else me


EMAIL_TAKEN = "A user with this email already exists."


@router.post("/register", response_model=InviteResponse, status_code=status.HTTP_201_CREATED)
def register(
    body: RegisterRequest,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(require_permission("users.manage")),
) -> InviteResponse:
    require_admin_for(current_user, body.role)
    # Any capitalisation counts as the same email: Ana@x.com and ana@x.com
    # are one person (migration 0034 adds the matching unique index).
    existing = db.execute(
        text("SELECT 1 FROM users WHERE lower(email) = lower(:email)"), {"email": body.email}
    ).first()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=EMAIL_TAKEN)

    # No password: the account stays "invite pending" until its owner sets one.
    try:
        row = db.execute(
            text(
                "INSERT INTO users (email, password_hash, full_name, role) "
                "VALUES (:email, NULL, :full_name, :role) "
                "RETURNING user_id, email, full_name, role, created_at"
            ),
            {"email": body.email, "full_name": body.full_name, "role": body.role},
        ).mappings().first()
    except IntegrityError:
        # Two invites for the same address at once: the unique index wins.
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=EMAIL_TAKEN) from None
    token, expires_at = account_links.issue(
        db, user_id=row["user_id"], purpose="invite", minutes=account_links.INVITE_MINUTES,
        created_by=current_user.user_id,
    )
    audit.record(db, "Add User", f"Invited {row['email']} as {row['role']}", actor=current_user)
    db.commit()

    # Sent after the commit: an email that fails must not undo the account.
    # The admin gets the link to pass on instead.
    problem = account_links.send_link_email(
        purpose="invite", email=row["email"], full_name=row["full_name"], token=token,
        minutes=account_links.INVITE_MINUTES, expires_at=expires_at,
        invited_by=current_user.full_name, role=row["role"],
    )
    return InviteResponse(
        user=UserOut(**dict(row), status="invited"),
        email_sent=problem is None,
        setup_link=account_links.link_url_or_none(token) if problem else None,
        expires_at=expires_at,
        email_problem=problem,
    )


@router.get("/forgot-password", response_model=ForgotPasswordInfo)
def forgot_password_info() -> ForgotPasswordInfo:
    """Whether "Forgot password?" can email a link, so the page can say to ask
    an administrator up front instead of promising an email that can't come."""
    if mailer.is_configured():
        return ForgotPasswordInfo(email_enabled=True)
    return ForgotPasswordInfo(email_enabled=False, detail=FORGOT_PASSWORD_NO_EMAIL_MESSAGE)


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED, response_model=MessageResponse)
def forgot_password(
    body: ForgotPasswordRequest,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
) -> MessageResponse:
    if not mailer.is_configured():
        # No link could reach anyone: the same answer for every email.
        return MessageResponse(detail=FORGOT_PASSWORD_NO_EMAIL_MESSAGE)
    client_ip = request.client.host if request.client else "unknown"
    wait = reset_limiter.retry_after(body.email, client_ip)
    if wait is not None:
        raise _too_many_attempts(wait, "reset requests")
    # Every request counts, found or not: this is what limits checking
    # which emails have accounts (see EMAIL_NOT_REGISTERED).
    reset_limiter.record_failure(body.email, client_ip)
    # Any capitalisation: Ana@x.com and ana@x.com are one account.
    row = db.execute(
        text("SELECT user_id, email, full_name, role FROM users WHERE lower(email) = lower(:email)"),
        {"email": body.email},
    ).mappings().first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=EMAIL_NOT_REGISTERED)
    token, _ = account_links.issue(
        db, user_id=row["user_id"], purpose="reset", minutes=account_links.SELF_RESET_MINUTES
    )
    audit.record(
        db, "Password Reset Requested", None,
        email=row["email"], name=row["full_name"], role=row["role"],
    )
    db.commit()
    # Sent after the response, so the page doesn't wait on the mail server.
    background.add_task(
        account_links.send_link_email, purpose="reset", email=row["email"],
        full_name=row["full_name"], token=token, minutes=account_links.SELF_RESET_MINUTES,
    )
    return MessageResponse(detail=reset_link_sent_message(row["email"]))


@router.post("/link-info", response_model=LinkInfo)
def link_info(body: TokenRequest, db: Session = Depends(get_db)) -> LinkInfo:
    """Who a set-password link is for, so the page can greet them. A POST
    body rather than a GET path keeps the token out of access logs."""
    row = account_links.peek(db, body.token)
    if row is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=account_links.LINK_INVALID)
    return LinkInfo(**dict(row))


SAME_PASSWORD = "That's your current password. Choose a different one."
WRONG_CURRENT_PASSWORD = "Your current password is incorrect."


@router.post("/set-password", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def set_password(body: SetPasswordRequest, db: Session = Depends(get_db)) -> None:
    # Checked before the link is used up, so the person can try another
    # password with the same link. An invite has no password to compare.
    current_hash = account_links.current_password_hash(db, body.token)
    if current_hash is not None and verify_password(body.password, current_hash):
        raise ApiError(422, SAME_PASSWORD, code="same_password")
    claimed = account_links.claim(db, body.token)
    if claimed is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=account_links.LINK_INVALID)
    user = db.execute(
        text(
            "UPDATE users SET password_hash = :password_hash WHERE user_id = :user_id "
            "RETURNING email, full_name, role"
        ),
        {"password_hash": hash_password(body.password), "user_id": claimed["user_id"]},
    ).mappings().first()
    # Any other link still open for the account dies with this one, and
    # sessions signed in with the old password end.
    account_links.retire_all(db, claimed["user_id"])
    revoke_user_sessions(db, claimed["user_id"])
    audit.record(
        db, "Password Set" if claimed["purpose"] == "invite" else "Password Reset", None,
        email=user["email"], name=user["full_name"], role=user["role"],
    )
    db.commit()


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT, response_model=None)
def change_password(
    body: ChangePasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: TokenPayload = Depends(get_current_user),
) -> None:
    """The signed-in person's own password (My profile). A wrong current
    password is a 400, not a 401: the app signs out on any 401."""
    client_ip = request.client.host if request.client else "unknown"
    held = login_limiter.locked(current_user.email, client_ip)
    if held is not None:
        raise _too_many_attempts(held.seconds, limits=held.limits)
    row = db.execute(
        text("SELECT password_hash FROM users WHERE user_id = :user_id"),
        {"user_id": current_user.user_id},
    ).mappings().first()
    current_hash = row["password_hash"] if row else None
    if current_hash is None or not verify_password(body.current_password, current_hash):
        lock = login_limiter.record_failure(current_user.email, client_ip)
        if lock is not None:
            _record_lockout(db, current_user.email, client_ip, lock)
            raise _too_many_attempts(lock.seconds, limits=lock.limits)
        raise ApiError(400, WRONG_CURRENT_PASSWORD, code="wrong_current_password")
    login_limiter.record_success(current_user.email)
    if verify_password(body.new_password, current_hash):
        raise ApiError(422, SAME_PASSWORD, code="same_password")
    db.execute(
        text("UPDATE users SET password_hash = :password_hash WHERE user_id = :user_id"),
        {"password_hash": hash_password(body.new_password), "user_id": current_user.user_id},
    )
    # As with a reset link: any open link for the account dies, and other
    # browsers signed in with the old password are signed out.
    account_links.retire_all(db, current_user.user_id)
    revoke_other_sessions(db, current_user.user_id, current_user.session_id)
    audit.record(db, "Password Changed", None, actor=current_user)
    db.commit()
