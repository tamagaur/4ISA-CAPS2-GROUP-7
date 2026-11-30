"""scripts.egress_fence - keep a routine check, or a rehearsal, on this machine (2026-11-30).

    local_env(url, log, seen) -> dict     the variables that point every process at the local copy `url` and switch the fence on in each
    pin_here(url, log, seen)              the same, applied to this process and the children it starts (the rehearsal drivers call it first)

The fence itself is ./sitecustomize.py: this folder goes on PYTHONPATH, so Python loads it in every process. Every value in the repo's .env that
names a database is blanked, and the three database variables the code reads name the local copy, so .env (which names live) cannot
fill one in: python-dotenv's load_dotenv never overrides a variable that is already set, even to "".
"""
from __future__ import annotations

import os
import re
from pathlib import Path

from . import sitecustomize as fence

FOLDER = Path(__file__).resolve().parent
REPO = FOLDER.parents[1]
DB_VARS = ("SUPABASE_DB_URL", "SUPABASE_DIRECT_URL", "DATABASE_URL")
# A database destination: the only kind a routine check could read live data through. Anything else (an SMTP host, a CORS origin) is left as it
# was, and the fence refuses a connection to it all the same.
_DESTINATION = re.compile(r"(supabase|pooler|postgres(ql)?://)", re.I)


def _dotenv_destinations(dotenv: Path) -> list[str]:
    """The .env keys whose value names a database. Read as text: a malformed line is skipped, never printed."""
    if not dotenv.is_file():
        return []
    keys = []
    for line in dotenv.read_text(encoding="utf-8", errors="replace").splitlines():
        if "=" not in line or line.lstrip().startswith("#"):
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        if key and _DESTINATION.search(value):
            keys.append(key)
    return keys


def local_env(url: str, log: str | Path, seen: str | Path | None = None, dotenv: Path = REPO / ".env") -> dict[str, str]:
    from urllib.parse import urlparse
    host = urlparse(url).hostname
    if host not in ("127.0.0.1", "localhost"):
        raise SystemExit(f"REFUSED: the local copy must be on this machine, not {host}")
    env = {k: "" for k in _dotenv_destinations(dotenv)}
    env.update({k: url for k in DB_VARS})
    pythonpath = os.pathsep.join(p for p in (str(FOLDER), os.environ.get("PYTHONPATH", "")) if p)
    env.update({fence.ENV: "local", fence.LOG: str(log), "PYTHONPATH": pythonpath})
    if seen is not None:
        env[fence.SEEN] = str(seen)
    return env


def pin_here(url: str, log: str | Path, seen: str | Path | None = None) -> dict[str, str]:
    """This process and every child it starts: the local copy under every database variable, the fence on. Returns what was set."""
    env = local_env(url, log, seen)
    os.environ.update(env)
    fence.install()
    return env


def attempts(log: str | Path) -> list[str]:
    path = Path(log)
    return [ln for ln in path.read_text(encoding="utf-8").splitlines() if ln.strip()] if path.is_file() else []
