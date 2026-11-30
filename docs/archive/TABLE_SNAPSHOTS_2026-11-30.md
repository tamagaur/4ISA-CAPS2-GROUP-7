# Table snapshots of the memory runs (local/infra_capacity_2026-11-29/mem/snaps), archived 2026-11-30

What they were (2026-11-30): one folder per load run of the memory and platform work of 2026-11-29 and 2026-11-30, each a CSV dump
of the app, public, mart and demo tables after the load, written by `local/infra_capacity_2026-11-29/mem/snap.py` (git-ignored, kept)
inside the run scripts `runpair.sh` / `startpair.sh` (kept). The comparisons drawn from them (0 tables differ, timestamps, the recorded
commit and the ABC run id excluded) are in STATE.md, blocks MEMORY PASS and MEMORY AND PLATFORM. The combined checksum below covers
every byte, timestamps included, so two runs that STATE.md calls identical still have different checksums.

## Each snapshot (measured 2026-11-30, read only)

| Snapshot | Files | MB | Lines | Newest file | sha256 of the sorted (file, sha256) list |
|---|---|---|---|---|---|
| base | 19 | 87.8 | 411,896 | 2026-11-29 16:36 | `18219353a1543fbb07c21576ed0dcdc557bd2257854c165ffc84a1e5020a5124` |
| base_again | 19 | 87.8 | 411,896 | 2026-11-29 19:11 | `fb665f6736f63da38c0438ef2b4c0f6f811e0ee49967d681997b8e9f741d528d` |
| identity_new_2026-03 | 19 | 88.5 | 414,404 | 2026-11-30 19:05 | `34cfad5ffe8c1caf344633aff364f5e6318f67f9e39004b8c06cd5947d12dafd` |
| identity_new_2026-04 | 19 | 89.2 | 417,331 | 2026-11-30 19:07 | `325660ff48c7271b627d7d9b0228fe72d63a92ae3e58f9b909d16c45ebdce851` |
| identity_old_2026-03 | 19 | 88.5 | 414,404 | 2026-11-30 18:59 | `3cef1991bb2c2544ef61b6217c26b30622bc1e774b96c1ca8defa8240742fa3a` |
| identity_old_2026-04 | 19 | 89.2 | 417,331 | 2026-11-30 19:02 | `922d566627394e05243f4c0d4d171c060192bbaa66e5df7666fe0e275042bdc0` |
| lin_base0 | 19 | 87.8 | 411,896 | 2026-11-30 15:30 | `fe0ffd22dd2b4916dfce08e4e1f7ab038692d7d9f0ed38a9e1555f866ce495dc` |
| lin_base0_1129 | 19 | 87.8 | 411,896 | 2026-11-30 03:11 | `de5a8e20ffa751f70ec17e5e6d168163a1e55e5ee184407e3896b18cd09bedde` |
| lin_base_apr_1129 | 19 | 89.2 | 417,329 | 2026-11-30 03:18 | `eac1a4941bc9315f26fd33fed7f87d6e2f8704082260e24d34b50c54e2f338f8` |
| lin_base_mar_1129 | 19 | 88.5 | 414,406 | 2026-11-30 03:14 | `9c178e31614de3da2b65f70a634230febb46de5eedf86c7250188645d0227e9c` |
| lin_c1_again | 19 | 88.5 | 414,406 | 2026-11-29 16:34 | `4ebf363f98693a2cb4a60f142d3c843c4a6d481d46a8b39fe6d494413b915eff` |
| lin_c1_blas1 | 19 | 88.5 | 414,406 | 2026-11-29 16:41 | `e6809255db14584c61caa89243593df7cac3bda869b6fc784a793770600c762c` |
| lin_c2 | 19 | 88.5 | 414,406 | 2026-11-29 16:52 | `aff9e0104d85c9b4c9bcf387b053761fa9f48059e4f58e29f2482b45ceb3f9ac` |
| lin_c5 | 19 | 88.5 | 414,406 | 2026-11-29 17:07 | `ff2450b61dbea30045bc0192fd1cf891163aa126ad5134d3e43c7f5a42c0d0c4` |
| lin_c5_450 | 19 | 88.5 | 414,406 | 2026-11-29 17:10 | `d085247bf007b0e14adb50f6778afe1f602ee93a14d3079e487be3df330e3b88` |
| lin_final_512_1 | 19 | 88.5 | 414,406 | 2026-11-29 17:38 | `470b7786697d561be4aba0d66ba2c26f1f81d1910838c0494cdd5261e330e5f1` |
| lin_final_512_2 | 19 | 88.5 | 414,406 | 2026-11-29 17:42 | `b84b5753aa09715bf5465d0d517e890e29b62e126fb2776bbbd8b8c49e802f54` |
| lin_final_512_3 | 19 | 88.5 | 414,406 | 2026-11-29 19:02 | `2d7fdd8307a68354a52476676c1acff16fc186746af8ae932aafea92579c462f` |
| lin_final_cpu01 | 19 | 88.5 | 414,406 | 2026-11-29 19:10 | `2f23d73b762c07b0df34a104e5f578b9dc10e2884e9ab1d996d0a1f6709d7765` |
| lin_hoststart | 19 | 87.8 | 411,896 | 2026-11-30 15:38 | `878830105c1858d2ccd89962323744eeccef2a5da3f20843df65b71e2e407907` |
| lin_mmap10 | 19 | 87.8 | 411,896 | 2026-11-30 03:39 | `026422ed69dfca6fabbbbe549cf01e86cfebece0f3c76509573bb25d9da2aa49` |
| lin_mmap1_mar | 19 | 88.5 | 414,406 | 2026-11-30 03:42 | `ab0f5b1e371b5451a634be607bdd9a09102c6d5bae48f00da3ffbf71a2813c9c` |
| lin_prof0 | 19 | 87.8 | 411,896 | 2026-11-30 03:20 | `470140bf5392329d69b5c4b7c9610f9f6b0b112e7b68163857b405aedcfd1807` |
| lin_prof_apr | 19 | 89.2 | 417,329 | 2026-11-30 03:25 | `4aafe091fd4c2a12eabc63841eaeaf2711deb5811db581c8a408d3c0782bf3fa` |
| lin_prof_mar | 19 | 88.5 | 414,406 | 2026-11-30 03:22 | `cbd49a09b9a9495212d8e7617169d60bb23fcc56023c44d7cbdc1c9e55cd42e8` |
| lin_ref | 19 | 88.5 | 414,406 | 2026-11-29 16:34 | `4ebf363f98693a2cb4a60f142d3c843c4a6d481d46a8b39fe6d494413b915eff` |
| lin_theil0 | 19 | 87.8 | 411,896 | 2026-11-30 15:22 | `b3cb350abfa3abcee0e13be27930c40c36cbccbd79c2cce478390b17ea6b6ee7` |
| lin_theil_apr | 19 | 89.2 | 417,329 | 2026-11-30 15:28 | `be6aeb5452170e1c960a87e0ca7e84abd03128987fcedb40c188c57e49855315` |
| lin_theil_mar | 19 | 88.5 | 414,406 | 2026-11-30 15:25 | `e9463335181fc555c255005bcbff0cf2adf881ea3ecff8b869db7b6925289ee0` |
| win_march_ref | 18 | 88.5 | 414,333 | 2026-11-29 16:11 | `0a600ece0d6903713735ae5103991e5402c987eb2236e3366470323018ea078c` |
| win_new | 19 | 88.5 | 414,404 | 2026-11-29 19:13 | `48e801804372ef717bc3b5cd71764fc1fab11c19c45e0a2ae60f1b36799de697` |

Total (2026-11-30): 31 snapshots, 2,741 MB. Command that measured this table: a read-only pass hashing each file
(sha256 per file, then sha256 over the sorted `name NUL hash` lines); per-file hashes are kept beside the freeze lists in
local/disk_hygiene_2026-11-30/snap_sums.json (git-ignored).
