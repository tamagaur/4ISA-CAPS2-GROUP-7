# The QEMU Linux test bed (local/infra_capacity_2026-11-29/vm), archived 2026-11-30

## What it was (built 2026-11-29, used through 2026-11-30)

A Debian 12 virtual machine run by a portable QEMU under Windows' hypervisor (WHPX), because Docker and WSL need administrator rights this
machine lacks. Inside it: Docker 20.10, an image of python:3.13-slim plus requirements.txt, and from 2026-11-30 a Postgres 17 container
(`pgdb`, SSL on) restored from a dump of ssm_rehearsal at the start state (= backups/full_backup_20261117T083516Z, 115 / 330,212).
So the disk image holds SSM rows, like backups/.

It measured the memory of one month load plus the API inside one container capped like Render's plan (512 MB, 0.5 CPU), from the
container's own cgroup (memory.peak, memory.stat anon, memory.events), and showed that XGBoost 3.4.1 draws different samples on Linux
than on Windows (Linux plans 132 / 1,031,430 after March, Windows 131 / 1,016,754).

## Where the figures live now (2026-11-30)

| What | Where |
|---|---|
| Baseline, the five cuts, the platform finding, every memory figure of 2026-11-29 | STATE.md block MEMORY AND PLATFORM |
| The memory pass of 2026-11-30 (baseline 512.1 MB peak, after 424.7 / 420.7 working set, 400 MB and 350 MB hard caps, 0 tables differ) | STATE.md block MEMORY PASS |
| Per-run outputs: runpair_*.out, startpair_*.out, probe_*.out, check logs, sheet_linux.json / sheet_windows.json, sheet_diff.txt | local/infra_capacity_2026-11-29/mem/ (git-ignored, 27 MB, KEPT: seven code comments cite it) |
| The runner and the container recipe: mem/vm/vmrun.py, mem/vm/Dockerfile, pairvm.sh, pgrestore.sh, pgstart.sh, the profiler | local/infra_capacity_2026-11-29/mem/vm/ (KEPT) |
| Table snapshots of each run, with checksums | docs/archive/TABLE_SNAPSHOTS_2026-11-30.md |
| The deploy sheet's Linux and Windows "after March" cells | docs/DEPLOY_AND_TEST_2026-11-13.md rows 5, 7, 8 |

## What is in the folder (measured 2026-11-30)

| Path under vm/ | KB | Newest file | What it is |
|---|---|---|---|
| disk.qcow2 | 9,285,312 | 2026-11-30 | the VM's disk: an overlay (virtual size 30 GiB, 8.86 GiB used, `qemu-img info`) on dl/debian12.qcow2, which it needs |
| qemu/ | 1,235,659 | 2026-11-29 | portable QEMU, unpacked from dl/qemu-setup.exe with 7-Zip |
| dl/ | 546,004 | 2026-11-29 | downloads: debian12.qcow2 (the Debian cloud image, the overlay's base), qemu-setup.exe, 7z-x64.exe, 7zr.exe |
| 7z/ | 5,909 | 2023-06-20 | 7-Zip, unpacked |
| serial*.log, qemu*.log, seed_http.log | under 1,000 | 2026-11-30 | console and QEMU logs of each boot |
| keys/, seed/, seedfat/ | under 100 | 2026-11-29 | the VM's SSH key pair and its cloud-init seed |

How it started (2026-11-29): `qemu/qemu-system-x86_64.exe` on disk.qcow2 (its warnings are in vm/qemu*.log; the full command line was not
saved), with the cloud-init seed and the key pair in keys/; every load ran through `python3 vmrun.py LABEL --memory 512m --cpus 0.5`
(mem/vm/vmrun.py's own usage line) inside the guest. Rebuilding it from nothing means
downloading QEMU and the Debian image again, installing Docker in the guest and building the image (roughly an hour; UNTRACEABLE (settle:
time a rebuild) as a measured figure).

## Outside the project (measured 2026-11-30)

C:\Users\kyuan\infra_capacity_2026-11-29_copies (1,810 MB): the two code copies moved out of the tree on 2026-11-29 because
tests/forecasting/test_router.py scans every .py file under the repo (STATE.md, MEMORY AND PLATFORM, CLEAN-UP): repo\ (1,650 MB, a copy
of the repository with its own stopped Postgres data, local/pg_throwaway 1,556 MB), wcode\ (87 MB) and wcode_20261130\ (92 MB). No script
reads them.
