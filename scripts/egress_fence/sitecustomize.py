"""scripts/egress_fence/sitecustomize.py - every Python process of a routine check stays on this machine (2026-11-30).

scripts/check.sh puts this folder on PYTHONPATH (unless --live is given), so Python imports this file at start-up in EVERY process it runs: the
check's own steps, pytest, and every child a test or a script starts. With SSM_EGRESS_FENCE=local set, it

  1. refuses any socket connection to a host that is not this machine (127.0.0.1, localhost, ::1; any port), and
  2. refuses any psycopg2.connect to such a host (libpq opens its own socket, which 1 cannot see), patched the moment psycopg2 is imported,

and writes each refused attempt (process id, host and port, never a password) to the file SSM_EGRESS_FENCE_LOG names, because code under test may
catch the error: check.sh's last step fails if that file holds a line. Each fenced process also adds its id to SSM_EGRESS_FENCE_SEEN, so the
check can say how many processes ran inside the fence. Without SSM_EGRESS_FENCE this file does nothing at all.

The same idea as scripts/optin_guard.py, which fences the opt-in tests to one port; this one allows any port on this machine (the HTTP
rehearsal's API, a test server) and only refuses leaving it.
"""
from __future__ import annotations

import os
import socket
import sys

LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1", "", None}
ENV, LOG, SEEN = "SSM_EGRESS_FENCE", "SSM_EGRESS_FENCE_LOG", "SSM_EGRESS_FENCE_SEEN"


class LeftThisMachine(ConnectionRefusedError):
    """A connection to another host, refused by the routine check's fence."""


def _append(var: str, line: str) -> None:
    path = os.environ.get(var)
    if path:
        try:
            with open(path, "a", encoding="utf-8") as fh:
                fh.write(line + "\n")
        except OSError:
            pass


def refuse(host, port, how: str) -> None:
    _append(LOG, f"pid {os.getpid()} {how} {host}:{port}")
    raise LeftThisMachine(f"REFUSED by scripts/egress_fence: a routine check stays on this machine ({how} to {host}:{port}). "
                          "Run scripts/check.sh --live to check against the live database.")


def _is_local(host) -> bool:
    if host in LOCAL_HOSTS:
        return True
    text = str(host)
    return text.startswith("/") or text.startswith("127.")      # a Unix socket path, or the loopback range


def _patch_psycopg2(module) -> None:
    if getattr(module.connect, "_egress_fenced", False):
        return
    from psycopg2.extensions import parse_dsn
    real = module.connect

    def connect(dsn=None, *args, **kwargs):
        target = {**(parse_dsn(dsn) if dsn else {}), **kwargs}
        hosts = str(target.get("host") or "").split(",")
        for host in hosts:
            if not _is_local(host.strip() or None):
                refuse(host, target.get("port"), "psycopg2.connect")
        return real(dsn, *args, **kwargs)

    connect._egress_fenced = True
    module.connect = connect


class _Psycopg2Hook:
    """Patches psycopg2.connect as soon as psycopg2 is imported, so a process that never uses it pays nothing."""

    def find_spec(self, name, path=None, target=None):
        if name != "psycopg2":
            return None
        import importlib.machinery
        for finder in sys.meta_path:
            if finder is self or not hasattr(finder, "find_spec"):
                continue
            spec = finder.find_spec(name, path, target)
            if spec is not None and spec.loader is not None:
                loader = spec.loader
                real_exec = loader.exec_module

                def exec_module(module, _real=real_exec):
                    _real(module)
                    _patch_psycopg2(module)
                loader.exec_module = exec_module
                return spec
        return None


def install() -> None:
    real = socket.socket.connect
    if getattr(real, "_egress_fenced", False):
        return

    def connect(self, address):
        if self.family in (socket.AF_INET, socket.AF_INET6) and not _is_local(address[0]):
            refuse(address[0], address[1], "socket")
        return real(self, address)

    connect._egress_fenced = True
    socket.socket.connect = connect
    real_ex = socket.socket.connect_ex

    def connect_ex(self, address):
        if self.family in (socket.AF_INET, socket.AF_INET6) and not _is_local(address[0]):
            refuse(address[0], address[1], "socket")
        return real_ex(self, address)

    socket.socket.connect_ex = connect_ex
    if "psycopg2" in sys.modules:
        _patch_psycopg2(sys.modules["psycopg2"])
    else:
        sys.meta_path.insert(0, _Psycopg2Hook())
    _append(SEEN, str(os.getpid()))


if os.environ.get(ENV) == "local":
    install()
