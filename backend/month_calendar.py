"""
backend.month_calendar - when a month's files may be run, and when the page reminds people to upload them (2026-11-30).

Every function takes `now`, a timezone-aware datetime, so a test fixes the date instead of reading the real one; the routes take it from
backend/routers/monthly_batch.CLOCK, which tests replace. Dates are Asia/Manila's (SSM's own calendar).

  A month CLOSES at the end of its last day, Manila time. Run analytics is refused for an open month and available from 00:00 on the 1st of the
  next month. Uploading while the month is open is allowed, with a note that its sales are still incomplete.
  The REMINDER shows from REMINDER_DAYS days before the month's last day until every required file is uploaded
  (e.g. 10 days before the end of a 31-day month is the 21st); after the close it keeps showing, in the past tense, until they are.
"""
from __future__ import annotations

import calendar
from datetime import date, datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    MANILA = ZoneInfo("Asia/Manila")
except Exception:  # noqa: BLE001 - no tz database on this machine: Manila keeps UTC+8 all year (no daylight saving)
    MANILA = timezone(timedelta(hours=8), "Asia/Manila")

REMINDER_DAYS = 10
TIMEZONE_NAME = "Asia/Manila"
MONTH_NAMES = ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")


def manila_now() -> datetime:
    return datetime.now(MANILA)


def month_label(month: str) -> str:
    return f"{MONTH_NAMES[int(month[5:7]) - 1]} {month[:4]}"


def day_label(day: date) -> str:
    return f"{day.day} {MONTH_NAMES[day.month - 1]} {day.year}"


def last_day(month: str) -> date:
    y, m = int(month[:4]), int(month[5:7])
    return date(y, m, calendar.monthrange(y, m)[1])


def available_from(month: str) -> date:
    return last_day(month) + timedelta(days=1)


def _today(now: datetime) -> date:
    if now.tzinfo is None:
        raise ValueError("now must carry its timezone")
    return now.astimezone(MANILA).date()


def is_closed(month: str, now: datetime) -> bool:
    return _today(now) >= available_from(month)


def days_to_close(month: str, now: datetime) -> int:
    """Days from today (Manila) to the month's last day: 0 on the last day, negative once it has closed."""
    return (last_day(month) - _today(now)).days


def state(month: str, required: list[dict], now: datetime) -> dict:
    """Where the month stands for the two buttons. `required` is [{kind, label, uploaded: bool}], one entry per file the month needs."""
    closed = is_closed(month, now)
    total = len(required)
    uploaded = sum(1 for r in required if r["uploaded"])
    missing = [r["label"] for r in required if not r["uploaded"]]
    name, closes, opens = month_label(month), last_day(month), available_from(month)
    blocked = []
    if missing:
        blocked.append({"code": "files_missing", "message": f"Still missing for {name}: {', '.join(missing)}. Upload {'it' if len(missing) == 1 else 'them'} first."})
    if not closed:
        blocked.append({"code": "month_open", "message": f"{name} has not closed yet. Run analytics is available from {day_label(opens)} ({TIMEZONE_NAME} time)."})
    left = days_to_close(month, now)
    reminder = None
    if missing and left <= REMINDER_DAYS:
        verb = "closes" if left >= 0 else "closed"
        reminder = f"{name} {verb} on {day_label(closes)}: {uploaded} of {total} files uploaded"
    note = None if closed else (f"{name} is still open (it closes on {day_label(closes)}, {TIMEZONE_NAME} time), so its sales are still incomplete. "
                                "A file uploaded now can be replaced by the full month's file after it closes.")
    return {"month": month, "timezone": TIMEZONE_NAME, "today": _today(now).isoformat(), "closes_on": closes.isoformat(),
            "available_from": opens.isoformat(), "closed": closed, "days_to_close": left, "uploaded": uploaded, "total": total, "missing": missing,
            "run_blocked": blocked, "reminder": reminder, "upload_note": note}
