"""
backend.recode_candidates - product codes that may have been RE-CODED (Yuan's decision D5, 2026-12-02).

An old code stopped selling while a near-identical new code started around the same month (same brand and category;
names differ only by a variant token such as SOL/STR/SACH/L/S/3C, an abbreviation, or the case count). These are
CANDIDATES to confirm, never pairs: nothing here merges, re-points or re-scores a product. Until a pair is
confirmed the page only flags it: the Dashboard's "Changes in the top sellers" marks it "possible code change" and
leaves it out of the biggest-drop headline, and SKU Forecast says "stopped selling - possible code change to <new>".

Generated 2026-12-02 from the local copy of live (local/dashboard_fix_2026-12-02/recode/, git-ignored, which also holds
the pieces before and after each switch and the 626 LOW-confidence rows not listed here). The method and every pair are
in docs/RECODE_CANDIDATES.md.

MERGED (Yuan's decision R1, 2026-12-02): a pair listed in analytics/recode_pairs_confirmed.csv, the single source of merged
pairs (analytics/recode_pairs.py), reads status "merged" here whatever its stored status says: its old code's history is
counted under the new code everywhere, and the pages say "merged from <old code>" instead of "possible code change". The 38
HIGH pairs are merged; the MEDIUM candidates stay "unconfirmed" and flagged. A pair is merged or un-merged only by editing
that file, never here. The routes pass `in_force`, the pairs the DATABASE has applied (backend/recode_state.py), so a pair in the
file that the database has not merged yet reads as the candidate it still is (2026-12-03); with no `in_force` the file's pairs
are used.
"""
from __future__ import annotations

import re

from analytics import recode_pairs

# (old_code, old_name, new_code, new_name, switch_month, confidence, status)
CANDIDATES: tuple[tuple[str, str, str, str, str, str, str], ...] = (
    ('68178538', 'SURF POWDER PURPLE BLOOMS S 12X1100G', '69668144', 'SURF POWDER PURPLE BLOOMS L 12X1100G', '2023-07', 'HIGH', 'unconfirmed'),
    ('68178540', 'SURF POWDER SUN FRESH S 12X1100G', '69668150', 'SURF POWDER SUN FRESH L 12X1100G', '2023-07', 'HIGH', 'unconfirmed'),
    ('68178542', 'SURF POWDER SUN FRESH S 6X2200G', '69668151', 'SURF POWDER SUN FRESH L 6X2200G', '2023-07', 'HIGH', 'unconfirmed'),
    ('68937959', 'SURF POWDER CHERRY BLOSSOM 12X1100G', '69668142', 'SURF POWDER CHERRY BLOSSOM L 12X1100G', '2023-07', 'HIGH', 'unconfirmed'),
    ('68944227', 'SURF POWDER ROSE FRESH 288X65G', '69668148', 'SURF POWDER ROSE FRESH L 288X65G', '2023-07', 'HIGH', 'unconfirmed'),
    ('68178531', 'SURF POWDER PURPLE BLOOMS S 288X65G', '69668145', 'SURF POWDER PURPLE BLOOMS L 288X65G', '2023-08', 'HIGH', 'unconfirmed'),
    ('68178536', 'SURF POWDER SUN FRESH S 288X65G', '69668149', 'SURF POWDER SUN FRESH L 288X65G', '2023-08', 'HIGH', 'unconfirmed'),
    ('68178537', 'SURF POWDER PURPLE BLOOMS S 6X2200G', '69668146', 'SURF POWDER PURPLE BLOOMS L 6X2200G', '2023-08', 'HIGH', 'unconfirmed'),
    ('68414421', 'SURF POWDER ANTIBAC 288X60G', '69668130', 'SURF POWDER ANTIBAC L 288X60G', '2023-08', 'HIGH', 'unconfirmed'),
    ('68864880', 'SURF PWD CB+ LP 6(1+6)X(2200G+25ML)', '69767337', 'SURF PWD CB+ LP L 6(1+6)X(2200G+25ML)', '2023-08', 'HIGH', 'unconfirmed'),
    ('68944226', 'SURF POWDER CHERRY BLOSSOM 288X65G', '69668140', 'SURF POWDER CHERRY BLOSSOM L 288X65G', '2023-08', 'HIGH', 'unconfirmed'),
    ('68705297', 'BREEZE POWDER ANTIBACTERIAL 144X60G', '64342781', 'BREEZE POWDER ANTIBACTERIAL B 144X60G', '2024-07', 'HIGH', 'unconfirmed'),
    ('68852387', 'VITAKERATIN TMT BRZLN STRAIGHT 288X24ML', '64817204', 'VITAKERATIN TMT BRZLN STRGHT R 288X24ML', '2025-01', 'HIGH', 'unconfirmed'),
    ('68852389', 'VITAKERATIN TMT DEEP REPAIR 288X24ML', '64817163', 'VITAKERATIN TMT DEEP REPAIR R 288X24ML', '2025-01', 'HIGH', 'unconfirmed'),
    ('68852391', 'VITAKERATIN TMT COLOR SHINE 288X24ML', '64817164', 'VITAKERATIN R TMT COLOR SHINE R 288X24ML', '2025-01', 'HIGH', 'unconfirmed'),
    ('68917713', 'VITAKERATIN TMT DEEP RPAIR 24(11+1)X24ML', '64862380', 'VITAKERATIN TMT DEEP RPR R 24(11+1)X24ML', '2025-01', 'HIGH', 'unconfirmed'),
    ('68830543', 'KNORR SOUP CRAB&CORN 72X37G', '64830406', 'KNORR SOUP CRAB & CORN 72X37G', '2025-03', 'HIGH', 'unconfirmed'),
    ('68854475', 'CREAM SILK TMT REBOND STRAIGHT 288X18ML', '64900488', 'CREAM SILK TMT REBOND STRT 288X18ML', '2025-06', 'HIGH', 'unconfirmed'),
    ('68854478', 'CREAM SILK TMT DAMAGE REPAIR 288X18ML', '64900492', 'CREAM SILK TMT DAMAGE REP 288X18ML', '2025-06', 'HIGH', 'unconfirmed'),
    ('67818990', 'SURF FABCON CHARCOAL FRESH SACH 360X25ML', '64860720', 'SURF FABCON CHARCOAL FRESH STR 360X25ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('67882537', 'SURF FABCON MAGIC BLOOM SACHET 360X25ML', '64856586', 'SURF FABCON MAGIC BLOOM STR SAC 360X25ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('68426734', 'SURF FABCON MAGIC BLOOM SACHET 120X69ML', '64856590', 'SURF FABCON MAGIC BLOOM STR SAC120X69ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('68426736', 'SURF FABCON LUXE PERFUME SACH 120X69ML', '64856642', 'SURF FABCON LUXE PERFUME STR 120X69ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('68928291', 'SURF FABCON CHARCOAL FRESH POU 12X670ML', '64860728', 'SURF FABCON CHARCOAL FRESH STR 12X670ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('68928292', 'SURF FABCON ANTIBAC W MINT POU 12X670ML', '64856512', 'SURF FABCON ANTIBAC W MINT STR 12X670ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('68928293', 'SURF FABCON BLOSSOM FRESH PCH 12X670ML', '64856628', 'SURF FABCON BLOSSOM FRESH STR 12X670ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('68928295', 'SURF FABCON LUXE PERFUME PCH 12X670ML', '64856646', 'SURF FABCON LUXE PERFUME STR 12X670ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('69984792', 'SURF FABCON ANTIBAC SACHET 120X69ML', '64856508', 'SURF FABCON ANTIBAC SACHET STR 120X69ML', '2025-07', 'HIGH', 'unconfirmed'),
    ('62695741', 'SUNSILK SH AD HLTHY&STRONG (1+1)12X170ML', '65064583', 'SUNSILK SH AD HLTHY&STRNG (1+1)12X170ML', '2025-08', 'HIGH', 'unconfirmed'),
    ('64373260', 'SURF FABCON BLOSSOM FRESH SOL 360X28ML', '64856620', 'SURF FABCON BLOSSOM FRESH STR 360X28ML', '2025-08', 'HIGH', 'unconfirmed'),
    ('64417172', 'SURF FBCN FRESH & BLOOM 360X28ML', '64952090', 'SURF FBCN FRESH & BLOOM STR 360X28ML', '2025-08', 'HIGH', 'unconfirmed'),
    ('67818998', 'SURF FABCON ANTIBAC W MINT SACH 360X25ML', '64856504', 'SURF FABCON ANTIBAC W MINT STR 360X25ML', '2025-08', 'HIGH', 'unconfirmed'),
    ('64327018', 'SURF FABCON LP18(6+1)69ML', '65071342', 'SURF FABCON LP STR 18(6+1)69ML', '2025-09', 'HIGH', 'unconfirmed'),
    ('67834798', 'CLEAR SH COOL SPRT MENTHOL MEN 288X12ML', '65244853', 'CLEAR SH COOL SPRT MNTHL MEN3C 288X12ML', '2025-11', 'HIGH', 'unconfirmed'),
    ('67834803', 'CLEAR SH COMPLETE SOFT CARE 288X13ML', '65244857', 'CLEAR SH COMPLETE SOFT CARE 3C 288X13ML', '2025-11', 'HIGH', 'unconfirmed'),
    ('64957373', 'KNORR SINGLES CHKN + CHKN 48(12+2)X10G', '65247609', 'KNORR SINGLES CHKN + CHKN 48(12+2)X10G', '2026-01', 'HIGH', 'unconfirmed'),
    ('64971076', 'KNORR SIN GABI+SINGABI 48(6+1)X11G', '65247617', 'KNORR SIN GABI+SINGABI 48(6+1)X11G', '2026-01', 'HIGH', 'unconfirmed'),
    ('68176942', 'CLEAR CP SH CL SPRT MNTHL 24(11+1)12ML', '65494416', 'CLEAR CP SH CLSPRT MNTHL 3C 24(11+1)12ML', '2026-01', 'HIGH', 'unconfirmed'),
    ('21015691', 'AXE RO APOLLO 24X40ML', '68736102', 'AXE DEO RO APOLLO 24X40ML', '2023-04', 'MEDIUM', 'unconfirmed'),
    ('67068107', 'AXE RO BLACK 24X40ML', '68736097', 'AXE DEO RO BLACK 24X40ML', '2023-04', 'MEDIUM', 'unconfirmed'),
    ('67556626', 'DOVE RO ORIGINAL N 24X40ML', '69668123', 'DOVE RO DV ORIGINAL N 24X40ML', '2023-04', 'MEDIUM', 'unconfirmed'),
    ('67784537', 'SURF BAR SUN FRESH 36X360G', '69731886', 'SURF BAR SUN FRESH SXFL 36X360G', '2023-04', 'MEDIUM', 'unconfirmed'),
    ('68535775', 'DOVE RO ULT REPAIR LILY 24X40ML', '69668122', 'DOVE RO DV ULT REPAIR LILY 24X40ML', '2023-04', 'MEDIUM', 'unconfirmed'),
    ('68535776', 'DOVE RO ULT REPAIR JASMINE 24X40ML', '69668121', 'DOVE RO DV ULT REPAIR JASMINE 24X40ML', '2023-04', 'MEDIUM', 'unconfirmed'),
    ('67556624', 'DOVE RO UNSCENTED WOMEN N 24X40ML', '69659669', 'DOVE RO DV UNSCENTED WOMEN N 24X40ML', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784534', 'SURF BAR PURPLE BLOOMS 96X120G', '69726526', 'SURF BAR PURPLE BLOOMS SXFL 96X120G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784535', 'SURF BAR BLOSSOM FRESH 96X120G', '69725987', 'SURF BAR BLOSSOM FRESH SXFL 96X120G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784536', 'SURF BAR BLOSSOM FRESH 36X360G', '69731876', 'SURF BAR BLOSSOM FRESH SXFL 36X360G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784539', 'SURF BAR SUN FRESH 96X120G', '69726539', 'SURF BAR SUN FRESH SXFL 96X120G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784540', 'SURF BAR BLUE 36X360G', '69731882', 'SURF BAR BLUE SXFL 36X360G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784541', 'SURF BAR PURPLE BLOOMS 36X360G', '69731868', 'SURF BAR PURPLE BLOOMS SXFL 36X360G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784542', 'SURF BAR TAWAS 36X360G', '69731880', 'SURF BAR TAWAS SXFL 36X360G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784544', 'SURF BAR CHERRY BLOSSOM 96X120G', '69725979', 'SURF BAR CHERRY BLOSSOM SXFL 96X120G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784545', 'SURF BAR KALAMANSI 36X360G', '69731884', 'SURF BAR KALAMANSI SXFL 36X360G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('67784546', 'SURF BAR CHERRY BLOSSOM 36X360G', '69731878', 'SURF BAR CHERRY BLOSSOM SXFL 36X360G', '2023-05', 'MEDIUM', 'unconfirmed'),
    ('68692325', 'DOVE SH SOOTHNG MSTRE AD (1+1)12X170ML', '62675046', 'DOVE SH SOOTHNG MSTR AD MP (1+1)12X170ML', '2023-07', 'MEDIUM', 'unconfirmed'),
    ('68937961', 'SURF POWDER CHERRY BLOSSOM 6X2200G', '69668143', 'SURF POWDER CHERRY BLOSSOM L 6X2200G', '2023-07', 'MEDIUM', 'unconfirmed'),
    ('68400962', 'SURF POWDER SUNFRESH 40(6+1)65G', '69767336', 'SURF POWDER SUNFRESH L 40(6+1)65G', '2023-08', 'MEDIUM', 'unconfirmed'),
    ('68530135', 'VASELINE HB FRESH&BRGHT UV LOT 4X3X350ML', '69646331', 'VASELINE HB FRSH&BGHT UV LOT 4X3X350ML', '2024-04', 'MEDIUM', 'unconfirmed'),
    ('68397645', 'SURF POWDER ANTIBAC 4X3.6KG', '69668129', 'SURF POWDER ANTIBAC L 4X3.6KG', '2024-05', 'MEDIUM', 'unconfirmed'),
    ('67102815', 'ESKINOL CLSR MILD FOR TEENS 144X75ML', '62715303', 'ESKINOL CLSR MILD FOR TEENS 24X75ML', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('67958848', 'CLOSE UP MENTHOL FRESH PROMO 48X2X120G', '64395914', 'CLOSE UP MNTHL FRSH PRM DUA2 48X2X120G', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('68532818', 'ESKINOL CLSR CLASSIC GLOW 144X75ML', '62715267', 'ESKINOL CLSR CLASSIC GLOW 24X75ML', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('68532819', 'ESKINOL CLSR CLASSIC GLOW WG 144X75ML', '62715276', 'ESKINOL CLSR CLASSIC GLOW WG 24X75ML', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('68532820', 'ESKINOL CLSR CLASSIC GLOW 72X135ML', '62715264', 'ESKINOL CLSR CLASSIC GLOW 12X135ML', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('68532822', 'ESKINOL CLSR CLASSIC GLOW 72X225ML', '62715261', 'ESKINOL CLSR CLASSIC GLOW 12X225ML', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('68532830', 'ESKINOL CLSR PIMPLE FIGHTNG 144X75ML', '69773829', 'ESKINOL CLSR PIMPLE FIGHTING 24X75ML', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('68532831', 'ESKINOL CLSR PIMPLE FIGHTNG 72X135ML', '69773826', 'ESKINOL CLSR PIMPLE FIGHTING 12X135ML', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('68532860', 'ESKINOL CLSR PIMPLE FIGHTNG 72X225ML', '69773823', 'ESKINOL CLSR PIMPLE FIGHTING 12X225ML', '2024-07', 'MEDIUM', 'unconfirmed'),
    ('68532821', 'ESKINOL CLSR CLASSIC GLOW WG 72X135ML', '62715273', 'ESKINOL CLSR CLASSIC GLOW WG 12X135ML', '2024-08', 'MEDIUM', 'unconfirmed'),
    ('68532823', 'ESKINOL CLSR CLASSIC GLOW WG 72X225ML', '62715270', 'ESKINOL CLSR CLASSIC GLOW WG 12X225ML', '2024-08', 'MEDIUM', 'unconfirmed'),
    ('67102817', 'ESKINOL CLSR MILD FOR TEENS 72X135ML', '62715300', 'ESKINOL CLSR MILD FOR TEENS 12X135ML', '2024-09', 'MEDIUM', 'unconfirmed'),
    ('68657921', 'SURF LIQUID ROSE FRESH 288X64ML', '64791993', 'SURF LIQUID ROSE FRESH ID 288X64ML', '2024-09', 'MEDIUM', 'unconfirmed'),
    ('68657925', 'SURF LIQUID CHERRY BLOSSOM 288X64ML', '64791995', 'SURF LIQUID CHERRY BLOSSOM ID 288X64ML', '2024-12', 'MEDIUM', 'unconfirmed'),
    ('68917711', 'VITAKERATIN TMT BRZLN STRT 24(11+1)X24ML', '64862379', 'VITAKERATIN TMT BRZLNSRT R 24(11+1)X24ML', '2025-01', 'MEDIUM', 'unconfirmed'),
    ('64417174', 'SURF FBCN FRESH & BLOOM 120X69ML', '64952089', 'SURF FBCN FRESH & BLOOM STR 120X69ML', '2025-07', 'MEDIUM', 'unconfirmed'),
    ('64417176', 'SURF FBCN FRESH & BLOOM 12X670ML', '64915515', 'SURF FABCON FRESH & BLOOM STR 12X670ML', '2025-07', 'MEDIUM', 'unconfirmed'),
    ('67949336', 'SURF FABCON BLOSSOM FRESH SACH 360X40ML', '64880250', 'SURF FABCON BLOSSOM FRESH STR 360X40ML', '2025-07', 'MEDIUM', 'unconfirmed'),
    ('67949338', 'SURF FABCON LUXE PERFUME SACHET 360X40ML', '64880258', 'SURF FABCON LUXE PERF STR SACH 360X40ML', '2025-07', 'MEDIUM', 'unconfirmed'),
    ('64314338', 'DOVE SH KERATIN STRAIGHT&SILKY 12X340ML', '64383415', 'DOVE SH KRTN STRAIGHT&SILKY (1+1)6X340ML', '2025-08', 'MEDIUM', 'unconfirmed'),
    ('67553009', 'SUNSILK SH SMOOTH&MNGBL (1+1) 12X180ML', '65064587', 'SUNSILK SH SMOOTH&MNGBLE (1+1)12X180ML', '2025-08', 'MEDIUM', 'unconfirmed'),
    ('67882539', 'SURF FABCON LUXE PERFUME SACH 360X25ML', '64856638', 'SURF FABCON LUXE PERFUME STR 360X25ML', '2025-08', 'MEDIUM', 'unconfirmed'),
    ('68426738', 'SURF FABCON BLOSSOM FRESH SACH 120X69ML', '64856624', 'SURF FABCON BLOSSOM FRESH STR 120X69ML', '2025-08', 'MEDIUM', 'unconfirmed'),
    ('68676089', 'SUNSILK SH SMOOTH&MNGBL (1+1) 6X350ML', '65064581', 'SUNSILK SH SMOOTH&MNGBLE (1+1)6X350ML', '2025-08', 'MEDIUM', 'unconfirmed'),
    ('64315844', 'DOVE S-CON CERAMIDE INTENSE REP 12X300ML', '64910120', 'DOVE S-CON CERAMDE INTENSE REP 12X300ML', '2025-09', 'MEDIUM', 'unconfirmed'),
    ('64342777', 'BREEZE POWDER ROSE GOLD PERFUME 144X64G', '64918075', 'BREEZE POWDER ROSE GOLD PERF ATL144X64G', '2025-09', 'MEDIUM', 'unconfirmed'),
    ('64774062', 'SURF FABCON F&B 18(6+1)69ML', '65071348', 'SURF FABCON F&B STR 18(6+1)69ML', '2025-09', 'MEDIUM', 'unconfirmed'),
    ('68395710', 'KNORR LIQUID SEASONING ORIGINAL 12X500ML', '64985753', 'KNORR LIQUID SSONING ORIG TPR 12X500ML', '2025-09', 'MEDIUM', 'unconfirmed'),
    ('69998446', 'SURF FABCON BF18(6+1)69ML', '65071337', 'SURF FABCON BF STR 18(6+1)69ML', '2025-09', 'MEDIUM', 'unconfirmed'),
    ('64342781', 'BREEZE POWDER ANTIBACTERIAL B 144X60G', '64918043', 'BREEZE POWDER ANTIBACTERIAL ATL 144X60G', '2025-10', 'MEDIUM', 'unconfirmed'),
    ('68535279', 'MASTER CLEANSER ACTIVE BRGHTNG 144X70ML', '64882899', 'MASTER CLEANSER ACTIVE BRGHTNG 24X70ML', '2025-11', 'MEDIUM', 'unconfirmed'),
    ('20292810', 'MASTER CLEANSER OIL CONTROL 72X225ML', '64882896', 'MASTER CLEANSER OIL CONTROL 12X225ML', '2025-12', 'MEDIUM', 'unconfirmed'),
    ('68535280', 'MASTER CLEANSER ACTIVE BRGHTNG 72X135ML', '64882902', 'MASTER CLEANSER ACTIVE BRGHTNG 12X135ML', '2025-12', 'MEDIUM', 'unconfirmed'),
    ('68535283', 'MASTER CLEANSER BRGHTNG PLUS 72X135ML', '64882911', 'MASTER CLEANSER BRGHTNG PLUS 12X135ML', '2025-12', 'MEDIUM', 'unconfirmed'),
    ('64387143', 'KNORR LIQUID SEASONING CHILI 6X1L', '64985768', 'KNORR LIQUID SSONING CHILI TPR 6X1L', '2026-01', 'MEDIUM', 'unconfirmed'),
    ('64387147', 'KNORR LIQUID SEASONING CHILI 12X500ML', '64985764', 'KNORR LIQUID SSONING CHILI TPR 12X500ML', '2026-01', 'MEDIUM', 'unconfirmed'),
    ('64957375', 'KNORR SINGLES PORK + PORK 48(12+2)X10G', '65247611', 'KNORR SINGLES PORK + PORK 48(12+2)X10G', '2026-01', 'MEDIUM', 'unconfirmed'),
    ('64957377', 'KNORR SINGLES BEEF + BEEF 48(12+2)X10G', '65247607', 'KNORR SINGLES BEEF + BEEF 48(12+2)X10G', '2026-01', 'MEDIUM', 'unconfirmed'),
    ('69617845', 'KNORR SINIGANG GABI+KOPIKOTP 24(6+1)X22G', '65459782', 'KNORR SINIGANG GABI+KOPIKOTP 24(6+1)22G', '2026-01', 'MEDIUM', 'unconfirmed'),
    ('67655817', 'SUNSILK SH STRONG&LONG 24X180ML', '64888507', 'SUNSILK SH STRONG & LONG SP 24X180ML', '2026-02', 'MEDIUM', 'unconfirmed'),
    ('67655819', 'SUNSILK SH STRONG&LONG(SKYRISE) 12X350ML', '64888538', 'SUNSILK SH STRONG & LONG SP 12X350ML', '2026-02', 'MEDIUM', 'unconfirmed'),
    # TOP-SELLER REVIEW (2026-12-03, Kelvin's brief): pairs the 2026-12-02 detector did not list as HIGH or MEDIUM, found on the
    # Dashboard's "Changes in the top sellers" (2025-03..2026-02 vs 2024-03..2025-02, the local copy of live): the same name once a
    # brand written short (REXONA ~ REX, CREAMSILK ~ CREAM SILK) and the detector's abbreviations are allowed, the case count kept, the
    # unit size the same or changed a little (10 -> 15 ML, 24 -> 22 ML, 66 -> 64 G). The detector dropped them before scoring (brand word
    # differs; one added word at name similarity under 0.85) or scored them LOW (pack size differs). Flagged only, like every
    # candidate here; nothing merges them. docs/RECODE_CANDIDATES.md, "Top-seller review".
    ('68705296', 'BREEZE POWDER ROSE GOLD PERFUME 144X66G', '64342777', 'BREEZE POWDER ROSE GOLD PERFUME 144X64G', '2024-05', 'LOW', 'unconfirmed'),
    ('68889260', 'BREEZE PWD ACBLCH 24X(6+1)X(70G+70G)', '64387299', 'BREEZE PWD ACBLCH 24X(6+1)X(66G+66G)', '2024-07', 'LOW', 'unconfirmed'),
    ('68889261', 'BREEZE PWD ROSE GOLD 24X(6+1)X(66G+66G)', '64387300', 'BREEZE PWD ROSE GOLD 24X(6+1)X(64G+64G)', '2024-08', 'LOW', 'unconfirmed'),
    ('68562304', 'REXONA DLN POWDER DRY BRGHT 360X3ML', '64824382', 'REX WMN DLN POWDER DRY + BRGHT 360X3ML', '2024-10', 'LOW', 'unconfirmed'),
    ('68555457', 'REXONA W MRO PWDR DRY + BRGHTNNG 24X25ML', '64824378', 'REX W MRO PWDR DRY + BRGHTENING 24X25ML', '2024-10', 'LOW', 'unconfirmed'),
    ('69695565', 'REXONA WMN RO PWDR DRY BRT 72H 24X45ML', '64824374', 'REX WMN RO POWDER DRY BRIGHT 72H 24X45ML', '2024-10', 'LOW', 'unconfirmed'),
    ('67462919', 'CREAM SILK TRI-KRATIN REP SHINE 288X10ML', '64356043', 'CREAM SILK TRI-KRTN SCD REP SHN 288X15ML', '2024-11', 'LOW', 'unconfirmed'),
    ('68830544', 'KNORR SOUP CRAB&CORN 60X55G', '64830409', 'KNORR SOUP CRAB & CORN 60X55G', '2024-11', 'LOW', 'unconfirmed'),
    ('67462921', 'CREAM SILK TRI-KERATIN STRAIGHT 288X10ML', '64356034', 'CREAM SILK TRI-KRTN SCD STRT 288X15ML', '2025-01', 'LOW', 'unconfirmed'),
    ('64356034', 'CREAM SILK TRI-KRTN SCD STRT 288X15ML', '64900598', 'CREAM SILK TRI-KRTN SCD STRT 288X14ML', '2025-05', 'LOW', 'unconfirmed'),
    ('64356043', 'CREAM SILK TRI-KRTN SCD REP SHN 288X15ML', '64900602', 'CREAM SILK TRI-KRTN SCD REP SHN 288X14ML', '2025-05', 'LOW', 'unconfirmed'),
    ('64356037', 'CREAMSILK TR-KRTN SCD STRT 24(11+1)X15ML', '64900613', 'CREAMSILK TR-KRTN SCD STRT 24(11+1)X14ML', '2025-06', 'LOW', 'unconfirmed'),
    ('64817204', 'VITAKERATIN TMT BRZLN STRGHT R 288X24ML', '64926066', 'VITAKERATIN TMT BRZLN STRAIGHT 288X22ML', '2025-06', 'LOW', 'unconfirmed'),
    ('67809400', 'SUNSILK SH STRNG&LONG SR (1+1) 12X180ML', '65064585', 'SUNSILK SH STRNG&LONG (1+1)12X180ML', '2025-08', 'LOW', 'unconfirmed'),
    ('64817163', 'VITAKERATIN TMT DEEP REPAIR R 288X24ML', '64926070', 'VITAKERATIN TMT DEEP REPAIR 288X22ML', '2025-10', 'LOW', 'unconfirmed'),
    ('68395711', 'KNORR LIQUID SEASONING ORIGINAL 6X1L', '64985759', 'KNORR LIQUID SSONING ORIG TPR 6X1L', '2025-11', 'LOW', 'unconfirmed'),
    ('64387300', 'BREEZE PWD ROSE GOLD 24X(6+1)X(64G+64G)', '65086431', 'BREEZE PWD ROSEGOLD ATL 24(6+1)(64G+64G)', '2026-01', 'LOW', 'unconfirmed'),
    ('64971078', 'KNORR SIN ORIG+SINORIG 48(6+1)X11G', '65247615', 'KNORR SIN ORIG+SINORIG 48(6+1)X11G', '2026-02', 'LOW', 'unconfirmed'),
    ('69617844', 'KNORR SINIGANG ORIG+KOPIKOTP 24(6+1)X22G', '65459780', 'KNORR SINIGANG ORIG+KOPIKOTP 24(6+1)22G', '2026-02', 'LOW', 'unconfirmed'),
    # UI SWEEP P2 (2026-12-03, Yuan's D-P2: flag, never merge): pairs still read as a drop plus a rise on "Changes in the top
    # sellers" (cal. 2026). Switch month = the new code's first month with a sale (local copy ssm_check, the demand view, read
    # 2026-12-03: old 64820649 2024-11..2025-07, new 65071340 2025-09..; 64820651 ..2025-08, 65071335 2025-08..; 64395913
    # ..2025-08, 64953874 2025-08..; 64395926 ..2025-10, 64953872 2025-10..). The CLOSEUP pairs are promo packs.
    ('64820649', 'SURF FABCON LP 60(25ML 6PHP30)', '65071340', 'SURF FABCON LP STR 60(5+1)25ML', '2025-09', 'LOW', 'unconfirmed'),
    ('64820651', 'SURF FABCON BF 60(28ML 6PHP30)', '65071335', 'SURF FABCON BF STR 60(5+1)28ML', '2025-08', 'LOW', 'unconfirmed'),
    ('64395913', 'CLOSE UP RED HOT BYC PRM DUA2 48X2X120G', '64953874', 'CLOSEUP RED HOT PROMO HL 48X2X120G', '2025-08', 'LOW', 'unconfirmed'),
    ('64395926', 'CLOSE UP RED HOT PRMO DUA2 36X2X175G', '64953872', 'CLOSEUP RED HOT PROMO HL 36X2X173G', '2025-10', 'LOW', 'unconfirmed'),
    # UI sweep F1 (2026-12-03, local copy ssm_resume_test, 9 ranges): the headline drop of cal. 2025 / last 12 / last 24 / custom.
    # 64320191 sold 2024-01..2025-01, 64971078 (same name, 48(6+1) packing) from 2025-05 (ssm_check, the demand view).
    ('64320191', 'KNORR SIN ORIG+SINORIG 24(12+1)X11G', '64971078', 'KNORR SIN ORIG+SINORIG 48(6+1)X11G', '2025-05', 'LOW', 'unconfirmed'),
)

# D-P2 (Yuan, 2026-12-03): a pair whose unit size changed (CREAM SILK 15ML -> 14ML, VITAKERATIN 24ML -> 22ML) is shown as
# "Replaced by a new size", not "Possible code change". Read from the names: the unit sizes (a number before ML, G, L or KG)
# differ. The case count (288X, 48X2X) is not a unit size.
_SIZE = re.compile(r"(\d+(?:\.\d+)?)\s*(KG|ML|G|L)(?![A-Z])")


def unit_sizes(name: str) -> list[tuple[str, str]]:
    return sorted(_SIZE.findall(name.upper()))


def pair_kind(old_name: str, new_name: str) -> str:
    """'new_size' when the unit sizes in the two names differ, else 'code_change'."""
    return "new_size" if unit_sizes(old_name) != unit_sizes(new_name) else "code_change"

_BY_OLD = {c[0]: c for c in CANDIDATES}
_BY_NEW = {c[2]: c for c in CANDIDATES}


def _in_force(in_force) -> set[tuple[str, str]]:
    return set(recode_pairs.code_pairs() if in_force is None else in_force)


def _status(c: tuple, in_force=None) -> str:
    """'merged' when the pair is merged (in_force: the database's pairs, backend/recode_state; default the file's), else the
    stored status."""
    return "merged" if (c[0], c[2]) in _in_force(in_force) else c[6]


def _entry(c: tuple, in_force=None) -> dict:
    return {"old_code": c[0], "old_name": c[1], "new_code": c[2], "new_name": c[3], "switch_month": c[4],
            "confidence": c[5].lower(), "status": _status(c, in_force), "kind": pair_kind(c[1], c[3])}


def _details(old_code: str, new_code: str) -> dict:
    """Names and switch month of a merged pair: the pairs file's row, else the candidate list's, else the codes alone."""
    r = recode_pairs.merged_into(old_code)
    if r and r["new_code"] == new_code:
        return {"old_name": r["old_name"], "new_name": r["new_name"], "switch_month": r["switch_month"]}
    c = _BY_OLD.get(old_code)
    if c and c[2] == new_code:
        return {"old_name": c[1], "new_name": c[3], "switch_month": c[4]}
    return {"old_name": None, "new_name": None, "switch_month": None}


def merged_pair(sku_code: str | None, in_force=None) -> dict | None:
    """The merged pair `sku_code` is in, either side, with its role ('new' = the code the history is counted under), or None.
    in_force: the pairs the database has merged (backend/recode_state.code_pairs_in_force); default the file's pairs."""
    if sku_code is None:
        return None
    code = str(sku_code)
    for old, new in sorted(_in_force(in_force)):
        if code in (old, new):
            return {"old_code": old, "new_code": new, **_details(old, new), "status": "merged",
                    "role": "new" if code == new else "old"}
    return None


def as_old_code(sku_code: str | None, in_force=None) -> dict | None:
    """The UNMERGED candidate pair in which `sku_code` is the code that stopped selling, or None (a merged pair: merged_pair)."""
    c = _BY_OLD.get(str(sku_code)) if sku_code is not None else None
    return _entry(c, in_force) if c and c[6] != "rejected" and _status(c, in_force) != "merged" else None


def as_new_code(sku_code: str | None, in_force=None) -> dict | None:
    """The UNMERGED candidate pair in which `sku_code` is the code that started selling, or None (a merged pair: merged_pair)."""
    c = _BY_NEW.get(str(sku_code)) if sku_code is not None else None
    return _entry(c, in_force) if c and c[6] != "rejected" and _status(c, in_force) != "merged" else None
