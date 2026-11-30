"""python -m scripts.egress_fence exports URL     shell `export` lines: the local copy under every database variable, the fence on (scripts/check.sh)
python -m scripts.egress_fence report          how many Python processes ran inside the fence, and every connection it refused; exits 1 on any
"""
from __future__ import annotations

import os
import shlex
import sys
import time
from pathlib import Path

from . import REPO, attempts, local_env
from .sitecustomize import LOG, SEEN


def main(argv: list[str]) -> int:
    if argv[:1] == ["exports"] and len(argv) == 2:
        folder = REPO / "local" / "check_runs" / time.strftime("%Y%m%dT%H%M%S")      # git-ignored
        folder.mkdir(parents=True, exist_ok=True)
        for key, value in local_env(argv[1], folder / "egress_refused.log", folder / "egress_processes.log").items():
            print(f"export {key}={shlex.quote(value)}")
        return 0
    if argv == ["report"]:
        log, seen = os.environ.get(LOG), os.environ.get(SEEN)
        if not log:
            print("FAIL: the fence was not switched on for this run (SSM_EGRESS_FENCE_LOG is not set)")
            return 1
        tried = attempts(log)
        processes = len(set(attempts(seen))) if seen else 0
        print(f"{processes} Python processes ran inside the fence (scripts/egress_fence); {len(tried)} tried to connect beyond this machine")
        for line in tried[:20]:
            print(f"  REFUSED {line}")
        print(f"  evidence: {Path(log).parent}")
        return 1 if tried or processes == 0 else 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
