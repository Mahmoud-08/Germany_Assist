# Egyptian bachelor vs ECTS: research (GM-28c follow-up)

Question: how does an Egyptian bachelor (credit-hour system, 4 or 5 years) count in ECTS? Why: the
degree-credits row ("at least 180 ECTS") is only a "Check yourself" note, because we hold no rule
(`docs/decisions.md`, GM-28c). Research done with Claude in Chrome (Run A, official sources, 2026-11-02;
raw answer in `_inbox/runA_egypt_ects_official.json`, gitignored). Claude Code re-checked quotes
against the real pages. Run B (universities' own statements, raw answer in
`_inbox/runB_universities_ects.json`) is in the second table.

Status column: **verified** = Claude Code found the exact text itself on 2026-11-02; **pending** = only
the browser assistant saw it; the source was offline or unreadable for us.

## Findings

| # | Fact | Source (rank) | Status |
|---|---|---|---|
| 1 | anabin rates an Egyptian 4-year bachelor ("Bakaluriyus 4 / Bachelor", class A4) "Entspricht", corresponding German type **"Bachelor 3j"** | anabin degree types, Ägypten (1) | pending (anabin in maintenance 2026-11-02) |
| 2 | anabin rates the 5-year bachelor (class A5, includes Cairo and Ain Shams engineering) "Entspricht" **"Bachelor 4j"** | anabin degree types, Ägypten (1) | pending |
| 3 | anabin has no ECTS value, credits or credit-hour rule for any Egyptian degree or institution | anabin, searched by the assistant (1) | pending |
| 4 | Private universities are H +/-: recognition also depends on the programme being accredited when the degree was earned | anabin institution comment (1) | pending |
| 5 | DAAD: "Am EU Bologna-Prozess nimmt Ägypten nicht teil." (Bildungssystemanalyse 2021, p. 12) | DAAD BSA (1) | pending (daad.de in maintenance) |
| 6 | uni-assist's Egypt page has no ECTS or credit information | uni-assist Egypt (1) | pending |
| 7 | No Egyptian official body (SCU, Ministry, NAQAAE) was found online that defines a credit hour, sets degree totals or links credit hours to ECTS. The SCU engineering "2014 Terms of Reference for the design of Credit-Hour Programs" (3 May 2014) exists, but the document was not found | searches (2) | blocker: ask SCU or the faculty |
| 8 | Ain Shams Engineering 2018 bylaw, Art. 14: "One ECTS credit corresponds to 25 hours of total student working, and each 15-weeks academic semester should meet 30 ECTS." and "One Hour weekly lecture for a semester of 15 weeks." | https://eng.asu.edu.eg/265839 (3) | **verified** |
| 9 | Same bylaw: "These articles are based on the 2014 Terms of Reference for the design of Credit-Hour Programs for undergraduate level ... Supreme Council of Universities on 3rd of May 2014" (Part C intro); "Whenever the student completes 20% of the Program requirements (34 Credit Hours)" (Art. 15); "The minimum allowed study duration is nine main semesters." (Art. 17). The total credit hours are in Table 8, an image: not readable | https://eng.asu.edu.eg/265833, /265842, /265851 (3) | **verified** |
| 10 | Mansoura Engineering (credit hours, 2020): "The student must successfully pass at least (160 credit hours)."; ten main semesters; "One credit hour is calculated for everyone hour per week lecture during one semester." | regulation-e.pdf, engfac.mans.edu.eg (3) | **verified** (PDF text) |
| 11 | Mansoura Science: "Graduation requirements for a Bachelor's Degree in Science are at least (146) credit hours" (Art. 10, decree of 17/07/2012; the 2008 text said 144); "one credit hour is counted for each one hour lecture per week during the single semester" (Art. 9) | Science Bylaws Credit Hours.pdf, scifac.mans.edu.eg (3) | **verified** (PDF text) |
| 12 | Assiut Computers and Information: 144 credit hours over at least eight semesters, four years | https://aun.edu.eg/fci/apply (4) | pending (certificate error on our side) |
| 13 | No source found for a Diploma Supplement with ECTS issued by an Egyptian university (checked in Run A and Run B: 10 universities) | searches (all) | not found |

### Run B: universities' own statements (rank 3 and 4)

| # | Fact | Source (rank) | Status |
|---|---|---|---|
| 14 | GIU, for its MSc admission: "This corresponds to having accumulated 180 to 240 ECTS points." and "These points are equivalent to 108 to 144 Credit Hours in other academic systems." GIU's own rule, it does not name Egypt | https://pilot.giu-uni.de/Admission/RequirementsPostGrad (4) | **verified** |
| 15 | GUC: ECTS "with 30 credits corresponding to one semester"; its international engineering bachelor "lasts for 8 semesters" and "the law in Egypt demand[s] at least 10 semesters" for the Egyptian engineering bachelor | GUC postgraduate page and MET degrees page (4) | first sentence **verified**; the 8 and 10 semester sentences pending (certificate error on our side) |
| 16 | Ain Shams Engineering 2013 plan, Art. 29: "the student must successfully complete 180 credit hours"; Art. 25: "The minimum allowed study duration is nine main semesters." No ECTS in that document. The 2018 bylaw (rows 8 and 9) states no total (Table 8 is an image) | https://eng.asu.edu.eg/archive/download/320862 (3) | **verified** (PDF text) |
| 17 | Totals in credit hours, no ECTS: MSA Computer Science "a minimum of 140 credit hours normally completed in four academic years (eight semesters)"; MIU Computer Sciences "Total Credit Hours = 132 credit hours equivalent to 40 courses"; Benha Industrial Systems Engineering "156 credit hours"; ECU Engineering 180 (160 in the new plan); Capital University Science 136 | university pages (4) | MSA, MIU, Benha **verified**; ECU and Capital pending |
| 18 | TUM: "applicants with a bachelor's degree from Egypt must prove a GMAT score of at least 640 points" for some School of Management master's programmes. Nothing about ECTS, bachelor length or credits for Egypt | https://www.tum.de/en/studies/application/application-info-portal/special-conditions-for-certain-countries (4) | **verified** |
| 19 | **No German university or programme page was found that states an ECTS minimum or a conversion rule for Egyptian degrees** (1 of 12 asked for had anything Egypt-specific, and it is about GMAT). About 15 searches are listed in the run's blockers | Run B blockers | not found |

### Run C: focused re-check (2026-11-02, raw answer pasted in chat, not saved)

| # | Fact | Source (rank) | Status |
|---|---|---|---|
| 20 | **Ain Shams Faculty of Engineering, 2018 bylaw, Table 9: all 22 programmes show CH 170 (172 for programmes 9, 10 and 11), ECTS 300 and SWL 7500.** Table 8 (distribution of credit hours) shows no total. Together with Art. 14 (30 ECTS per 15-week semester) and Art. 17 (at least nine main semesters), a full engineering degree here is stated as 300 ECTS | https://eng.asu.edu.eg/265931 (images 265124 and 265120) (3) | **verified** (I read the Table 9 and Table 7 images myself). It covers ASU Engineering only |
| 21 | anabin again rates "Bakaluriyus 4 / Bachelor" (A4) "Entspricht" "Bachelor 3j" and "Bakaluriyus 5 / Bachelor" (A5) "Entspricht" "Bachelor 4j"; no ECTS or credits mentioned (second reading, same as rows 1 to 3) | anabin Ägypten degree types (1) | pending (anabin in maintenance for us) |
| 22 | anabin, Ain Shams University: H+, "Universität staatlich". **No degree from the Faculty of Computer and Information Sciences (FCIS) is listed.** The closest listed is "Bachelor of Science in Pure Mathematics and Computer Science" (Bakaluriyus 4); Architectural Engineering is also Bakaluriyus 4; Civil, Mechanical and Electrical Engineering and Architecture are Bakaluriyus 5 | anabin institutions (1) | pending |
| 23 | anabin Egypt country chapters (public): "Grundständige Studiengänge haben eine Regelstudiendauer von vier, fünf oder sechs Jahren." / "Grundständige Studiengänge des Ingenieurwesens, der Informatik, Pharmazie und der Zahnmedizin haben eine Mindestdauer von fünf Studienjahren." / "Alle weiteren Studiengänge sind in der Regel vierjährig." No ECTS anywhere | anabin Bildungswesen, Ägypten (1) | pending. **Worth a question to uni-assist or ZAB: it says Informatik degrees take at least five years, while FCIS and several credit-hour CS programmes are four** |
| 24 | GUC MET: "This program lasts for 8 semesters." and the Egyptian law "demanding at least 10 semesters as requirement for the Egyptian Bachelor in Engineering" (row 15 confirmed by a second reading); ECU: "180 credit hours ... (160 HRs in the new plan)"; Capital: "136 credit hours" (sentence cut off on the page itself) | university pages (4) | pending (certificate errors on our side) |
| 25 | DAAD Bildungssystemanalyse and the Assiut page were still offline for the assistant | | blocked |

## Egyptian totals side by side (credit hours, as stated by each)

132 (MIU CS), 136 (Capital Science), 140 (MSA CS), 144 (Assiut CI, Mansoura Science 146), 156 (Benha ISE), 160 (Mansoura Engineering, ten semesters), 180 (Ain Shams Engineering 2013, ECU). The totals run from 132 to 180 for degrees of 4 to 5 years, so **no single credit-hour-to-ECTS ratio fits them**. GIU's 180 to 240 ECTS for 108 to 144 credit hours is the only stated ratio, and it is one university's own.

## What it means

- **No official credit-hour-to-ECTS conversion exists** in anything reachable. The totals differ by faculty (144, 146, 160 and more), so one ratio would be wrong for some students.
- **The useful official signal is the anabin comparison (rows 1 and 2, pending):** a 4-year Egyptian bachelor is rated like a German 3-year bachelor, a 5-year one like a German 4-year bachelor. anabin gives no ECTS number. German 3-year bachelors are normally 180 ECTS, which would meet a 180 minimum but not a 210 or 240 minimum. That last step is my reasoning, not a quoted rule.
- The Ain Shams ECTS definition (row 8) is one faculty's bylaw. It says how that faculty counts a semester (30 ECTS), not what any German university accepts. Row 20 shows the result: for ASU Engineering, 170 credit hours over ten semesters are stated as **300 ECTS** (about 1.76 ECTS per credit hour). GIU's own ratio (row 14) is about 1.67. Both are one institution's statement each, and credit-hour totals differ elsewhere (rows 10 to 17), so this is no general rule.
- **Not covered: FCIS.** No ECTS statement was found for the user's own faculty (Computers and Information, four years), and anabin lists no FCIS degree (row 22). Do not apply the engineering figure to it.
- **A recognition question, not an ECTS one:** anabin's chapter says Informatik bachelor programmes have a minimum of five years (row 23). A four-year Egyptian CS degree may be rated differently from the engineering and Mathematics-and-CS entries. This needs asking uni-assist or ZAB; do not guess.

## Next

1. Re-check rows 1 to 6, 12, 21, 22, 23 and 24 when anabin, DAAD, Assiut and the certificates on GUC, ECU and Capital are working (Claude Code, or open them by eye). anabin was in maintenance for us on 2026-11-02, so its rows are two readings by the browser assistant and nothing more.
2. Decide whether the credits note should also show the anabin comparison, with its source, as a hint (never a decider). It would need one profile question (was your bachelor 4 or 5 years?). Only after row 1 and 2 are verified.
3. The rule that counts for a program is that program's own regulation (who decides, minimum ECTS, make-up rules). The university pipeline (GM-30, GM-31) reads it per program; no German university publishes an Egypt-specific rule on its own page.
4. Optional: ask SCU or the ASU Faculty of Engineering for the 2014 Terms of Reference and Table 8.
