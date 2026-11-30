# Archive index: bulky local outputs and where their figures live (2026-11-30)

Why this folder exists (2026-11-30): the project folder held 21.8 GB with 19 GB free on C:. Before any bulky output is removed, the figures
that matter from it are written here, small and readable, so the numbers survive without the bulk files. Nothing listed here is
git-tracked; every path is under the git-ignored local/ or backups/, or outside the project. Disk rules for later sessions: STATE.md,
DISK HYGIENE.

## Group C: proposed for removal, sizes measured 2026-11-30

Removal waits for Yuan's approval (brief of 2026-11-30, step 7). Each line says where the item's figures now live.

| Item | MB | Where its figures live |
|---|---|---|
| local/infra_capacity_2026-11-29/vm/disk.qcow2 + vm/dl/debian12.qcow2 (the VM disk and the base image it needs) | 9,402 | VM_TEST_BED_2026-11-29.md; STATE.md blocks MEMORY AND PLATFORM and MEMORY PASS |
| local/infra_capacity_2026-11-29/vm/ rest: portable QEMU, installers, 7-Zip, boot logs, seed, keys | 1,412 | VM_TEST_BED_2026-11-29.md (what each part was and how it started) |
| local/infra_capacity_2026-11-29/mem/snaps/ (31 table snapshots, one per memory run) | 2,744 | TABLE_SNAPSHOTS_2026-11-30.md (files, lines, checksum of each); the comparisons in STATE.md MEMORY PASS |
| Local databases ssm_rehearsal, ssm_http_rehearsal, ssm_spike, ssm_gate, ssm_grain, ssm_bundle, ssm_ui | 2,367 | LOCAL_DATABASES_2026-11-30.md (size, rows, newest migration, newest plans of each, what made it) |
| backups/: 65 database backups older than DATA_GOVERNANCE.md section 5 keeps | 817 | BACKUPS_2026-11-30.md (every item's date, size and reason) |
| local/page_shot_20261130/chrome_profile (headless Chrome's profile from the screenshots) | 149 | No figures. The screenshots and their logs stay in local/page_shot_20261130/ (2 MB); STATE.md TWO BUTTONS names them |
| Outside: C:\Users\kyuan\infra_capacity_2026-11-29_copies (two code copies moved out of the tree, with a stopped Postgres data folder) | 1,810 | VM_TEST_BED_2026-11-29.md, "Outside the project"; STATE.md MEMORY AND PLATFORM, CLEAN-UP |

Total group C (2026-11-30): 16,891 MB inside the project and 1,810 MB outside, 18,701 MB in all.

## Group D: unsure, kept until someone decides (2026-11-30)

| Item | MB | Why it is not C |
|---|---|---|
| Local databases ssm_challenger, ssm_deconly, ssm_gateonly, ssm_local, ssm_practice | 1,267 | ssm_challenger holds the only copy of the challenger forecast rows; the two *only copies have no reference anywhere; ssm_local and ssm_practice are the practice copy of CLAUDE.md rule 2 (LOCAL_DATABASES_2026-11-30.md) |
| backups/: 2 full backups cited by STATE.md or the Chapter 4 scripts, and 32 items that are not database backups | 68 | BACKUPS_2026-11-30.md, group D |
| local/walk (page-walk screenshots of 2026-11-06 and a generated March sales file, `Final copy (2).csv`) | 52 | Origin not recorded in any tracked file |
| local/worktree_ignored (ignored files saved from 10 removed worktrees, 2026-10-08) | 51 | Contents not reviewed file by file |
| Outside: 9 old checkouts (8 worktrees of this repository, dsd-* and ssm_old_undo, plus the clone dsd-clean-clone) | 1,926 | Clean, but they may hold ignored outputs; a worktree is removed with `git worktree remove`, not by deleting the folder |
| Outside: C:\Users\kyuan\AppData\Local\ms-playwright (Chromium builds of 2026-10-14 and 2026-11-15) | 1,296 | No tracked file uses Playwright; which session installed it is not recorded |
