# Egypt process: attestation chain (GM-16, batch 1)

Status: **draft, owner has not verified yet.** Last researched 2026-10-26.
Every field is `yes`, `no` or `unknown`. "First-hand" means it comes from the owner's own experience and has no official page yet.

**Newer facts (GM-65, 2026-12-14) are in `app/api/content/steps.yaml` and `documents.yaml`, each with its own source.** Where this file differs, the YAML wins: addresses, the Foreign Ministry fee (EGP 115) and office list, who endorses private-university certificates, and the TLScontact fees.

## Entry template

Matches `Step` and `Document` in `app/api/prisma/schema.prisma`.

- **Step:** title, phase, where, cost (min, max, currency), estimated days, depends on, source (URL, quote, date checked)
- **Document:** name, needs translation, needs attestation, notes, source

## The chain at a glance

```
University papers (English, addressed to Germany):
  S1 university stamp > S2 registrar stamp (public unis) or S2b Supreme Council of Universities stamp (private unis) > S4 Foreign Ministry > S6 TLScontact booking > S7 embassy legalization

High-school certificate (Arabic):
  S3 get from exams office > S4 Foreign Ministry > S5 German translation > S6 TLScontact booking > S7 embassy legalization
```

## Documents

| Doc | Needs attestation | Needs translation | Notes |
|---|---|---|---|
| Graduation certificate | yes | no | Must be issued in English by the university, not translated inside it |
| Transcript | yes | no | Same |
| Medium of instruction (MOI) | yes | no | Same |
| Course descriptions | yes | no | Same (first-hand; no official page lists it) |
| Grading system | yes | no | Same (first-hand) |
| High-school certificate | yes | yes (into German) | Arabic original |
| CV, language certificate, motivation letter, recommendation letters, experience certificates | no | no | First-hand: no stamps. Whether each is required depends on the program |

- Attestation for university papers: **yes**. Source: TLScontact page, verbatim: "Original certificates which are issued in English can be legalized without translation (e.g. university certificates)." Date checked 2026-10-26. https://legalization-de.tlscontact.com/en-us/country/eg/vac/egCAI2de/application-process
- English papers are accepted only if originally issued in English, verbatim: "University certificates and transcripts only are accepted in English if they are not translated inside the universities and issued originally in English." Same URL, same date.
- The same page also says "Documents issued in English by the competent Egyptian authorities will not be accepted" (in its translation paragraph). That sounds like it contradicts the university-certificate line above. The university-certificate line is explicit, so we follow it. The owner is "pretty sure" English is fine for university papers (first-hand, not certain), which matches that line. The contradiction on the page is still worth one question to TLScontact or the embassy before we call it verified.
- "Addressed to Germany" (موجهة لألمانيا): first-hand only, no official page. Owner says most Egyptian universities will not issue the paper without naming a recipient, so it is issued "for Germany" by default. Treat it as how the papers come out of the university, not a rule we need to enforce.
- Which papers count as "public documents": the embassy says only public documents or those with public credence can be legalised. Whether course descriptions and the grading system qualify: **unknown**.

## Steps

### S1 University stamp
- Where: the university. Cost: unknown. Days: about 7 to 14 (owner: "1 to 2 weeks"). Depends on: none.
- Source: first-hand. No official page.

### S2 University registrar stamp (public universities only)
- Where: the registrar's office (أمين الجامعة). Cost: unknown. Days: unknown. Depends on: S1.
- Source: first-hand. No official page.

### S2b Supreme Council of Universities stamp (private universities only)
- Where: the Supreme Council of Universities (المجلس الأعلى للجامعات). Cost: unknown. Days: unknown. Depends on: S1.
- Replaces S2 for private universities; everything else in the chain is the same. S4 depends on S2 or S2b, depending on the university type.
- Source: first-hand (owner's knowledge, 2026-10-26), not yet confirmed by an official page. A third-party site also mentions this council as a step before the Foreign Ministry, which fits.
- Related, official: uni-assist's Egypt page says graduates of private universities may need "a certificate of equivalence from the Ministry of Higher Education and Scientific Research in Egypt" (when the program is not on the Supreme Council of Universities accreditation list, or studies ended more than 5 years ago). This is a separate document from the S2b stamp, issued by the Ministry of Higher Education. Checked 2026-10-26. https://www.uni-assist.de/en/tools/info-country-by-country/details-country/country/eg
- Cost and days of S2b: no official source found.

### S3 Get the high-school certificate
- Where: General Exams Administration, Sayeda Zeinab. Cost: unknown. Days: about 1 (owner: same day). Depends on: none.
- Source: first-hand. No official page.

### S4 Egyptian Foreign Ministry pre-authentication
- Where: ministry legalization offices. The embassy says offices exist in several Cairo districts and outside Cairo. The Maryland (Heliopolis) office is first-hand. Cost: unknown. Days: about 1 (owner: same day). Depends on: S2 or S2b (university papers) or S3 (high-school certificate).
- Rules, all from the embassy page, date shown 30.06.2026, checked 2026-10-26: https://kairo.diplo.de/eg-de/service/1495790-1495790
  - The note must not be older than one year. The embassy wording is soft ("soll nicht älter als ein Jahr sein", should not be older); TLScontact says "must not be older than one year". Treat it as a hard limit.
  - It must be legible and contain: registry number, date, reference to the issuing authority, signature and seal of the ministry official, name and title of the original issuer.
  - The embassy can only legalise if it holds a signature and seal specimen for that official. If not, the document cannot be legalised and you must go back to the ministry.
  - An incomplete or illegible note is rejected and you need a new appointment at the ministry.
- Timeline effect: if the embassy step is delayed, the one-year validity can run out.
- Fee: unknown. One 2026 third-party guide cites 115 EGP per document, but it is about the UAE route and is not official. Do not use it. Another says fees vary by document type and destination. No official ministry fee page found.

### S5 German translation (high-school certificate only)
- Where: a translator recognised by the German Embassy in Cairo. Cost: unknown. Days: unknown. Depends on: S4.
- Source: embassy page above: Arabic documents must be translated into German by an embassy-recognised translator, or by a German sworn or court-recognised translator. The embassy does not translate documents itself.
- The embassy's list ("Anerkannte Übersetzer", PDF dated 05.07.2026 per the embassy page): https://kairo.diplo.de/eg-de/service/1496312-1496312. Read 2026-10-26: an alphabetical list by region (Greater Cairo, Alexandria, Nile Delta, South Sinai, Upper Egypt, Hurghada), with address, phone and working hours per translator, and the line "Die Botschaft übernimmt keine Haftung für die Richtigkeit der Übersetzungen" (the embassy takes no liability for the translations). The list gives **no prices**; each translator sets their own. Appointments are mostly by phone or WhatsApp.
- Cost: unknown (not published). Days: unknown.
- TLScontact, verbatim: "However Arabic certificates that were translated into English cannot be legalized, in this case they need to be translated into German from the certified translators."
- The embassy no longer adds a translator confirmation ("Eine sogenannte Übersetzerbestätigung wird zur Vereinfachung des Verfahrens nicht mehr durch die Botschaft angebracht"). The translator's own recognised stamp is what counts.

### S6 Book the TLScontact appointment
- Where: online, then the TLScontact legalization centre. The fees page and the centre page name it as the **El-Sheikh Zayed document legalization centre** (Building B9, 3rd floor, Capital Business Park, Western Periphery of El-Sheikh Zayed City, 6th of October), open Sunday to Thursday 08:00-14:00 for standard appointments. Earlier I wrote "Cairo"; the centre is in 6th of October / El-Sheikh Zayed. Re-check the address when booking. Depends on: S4 (and S5 for the high-school certificate).
- Steps, from the TLScontact page: create an account, enter the data of the person whose documents are submitted, book and print the confirmation, submit at the centre, collect later by courier.
- Booking rules: allocated appointments must be paid within 24 hours, calendar bookings within 3 hours. Arriving more than 15 minutes late means a new booking. The page also says "maximum lateness is 29 minutes"; the stricter 15-minute rule is the safe one.
- A representative can submit with a signed authorization letter plus original and copy of their ID.
- Appointment availability: unknown. The page says to check regularly.

### S7 German Embassy legalization
- Where: the German Embassy in Cairo, submitted through TLScontact. Depends on: S6.
- Cost per document: **EUR 31 legalisation (EGP 1,820)**, collected for the embassy, EGP only, plus a **EUR 5 (EGP 300) TLScontact service fee**, paid online or at Fawry during booking. Source: TLScontact fees page, checked 2026-10-26, https://legalization-de.tlscontact.com/en-us/country/eg/vac/egCAI2de/application-fees, and the embassy page (EUR 31 and EUR 5, date shown 30.06.2026).
- The fee "may change as a result of currency fluctuation", so the EGP figure moves. Show the date checked.
- Other fees on the page: authentication of copies EUR 25 (EGP 1,470); translator certification EUR 36 (EGP 2,120), which the process page describes as certification of an Arabic translation of a **German** document, so it does not apply to our applicants; service fee for certified documents EUR 21 (EGP 1,240); copy certification service EUR 21 per original (from 19 March 2022). Applicants cannot bring their own copies; TLScontact makes all copies inside the centre. Mixed Latin and Arabic documents: Arabic-character fees apply to the whole document.
- The fees page did not say which of these apply to a university certificate. We do not know yet if the plain EUR 31 + EUR 5 is all you pay per paper, or whether the copy service (EUR 21 per original) is added.
- Courier return: **unknown.** An earlier search snippet said "from EGP 125", but the centre page does not show it. Not used. Extras shown on the centre page: SMS notification EGP 60, photocopy EGP 10.
- Processing time: unknown. Neither official page states one, and the owner has not done this step yet.
- Egypt is not part of the Hague Apostille Convention, so an apostille is not enough (embassy page).

## University status check: anabin (H+, H+/-, H-) and ZAB (DRAFT, UNSURE)

Added 2026-10-26 after the owner reminded us. **Everything in this section is a draft and partly unconfirmed.** **Update 2026-10-29:** the check is now three checklist steps (phase 5, a1 to a3 in steps.yaml) that teach the student to read anabin themselves. They stay unverified for admission: the guide is written for visas and work, and only the ZAB statement's own fee and time are confirmed. Do not treat the rest as verified. The owner knows little about this path (only a friend's H+/- case), and the official guide below is written for visas and work, not for university admission.

**Draft summary**
- Search your university in anabin (Latin spelling). H+ = recognised in Germany. H+/- = recognition not ruled out, extra checks may be needed, e.g. whether your specific program is recognised.
- Search your degree too, even at an H+ university. The proof is complete only if the degree is rated "entspricht" or "gleichwertig".
- If the university is H+/- and your degree is not listed under it, a ZAB statement (Zeugnisbewertung) is required. A university or degree missing from anabin also needs one. This is very likely the friend's extra step.
- The two positive anabin print-outs can serve as the equivalence proof for the visa, so this is a checklist step, not only an admission check.
- Official ZAB: statement costs EUR 208, takes 3 months; "a university may request" one, so it is per university.
- Unknown: what H- means; whether Egypt is among the countries where H+/- applies; Egyptian universities' ratings (no official list, each student looks theirs up).

- **What it is:** anabin is a database to find out how your certificate is evaluated in Germany and whether your university is recognised (uni-assist glossary: https://www.uni-assist.de/en/tools/glossary-of-terms/description/term/anabin/). ZAB (Zentralstelle für ausländisches Bildungswesen) is the central office for assessing non-German certificates and the office behind anabin. The anabin "about" page returned "not found" when I checked, so it is not cited.
- **H+:** official anabin guide: "Ausländische Hochschulabschlüsse können in Deutschland in der Regel nur dann anerkannt werden, wenn sie an einer staatlichen oder staatlich anerkannten Institution erworben wurden", and such institutions are marked H+ ("Diese Hochschulen sind in der Datenbank anabin mit dem Status H+ gekennzeichnet."). https://anabin.kmk.org/rechercheanleitung-hochschule (checked 2026-10-26).
- **Egypt and H+/-:** the anabin guide says H+/- applies to degrees "aus manchen Staaten" (from some countries) and does not name any country. **We do not know whether Egypt is one of them.**
- **Two-step check, official federal guide (Make it in Germany, Bundesministerium für Wirtschaft und Energie, "Stand: Juli 2025"):**
  1. Search the **university**. Status H+: "Die Hochschule ist in Deutschland anerkannt." Status H+/-: "eine Anerkennung ist nicht ausgeschlossen, aber zusätzliche Prüfungen können nötig sein – zum Beispiel, ob der konkrete Studiengang ebenfalls anerkannt ist."
  2. Search the **degree**, even at an H+ university: "Nur wenn auch der Abschluss in anabin mit „entspricht" oder „gleichwertig" zu einem deutschen Hochschulabschluss bewertet ist, gilt der Nachweis als vollständig." The result "entspricht Fachschule" means the degree is not equivalent to a German university degree.
  - If the university is H+/-: "muss der Abschluss in der Detailanzeige aufgeführt sein. Ansonsten ist ebenfalls eine Zeugnisbewertung für ausländische Hochschulabschlüsse vorzulegen." So for H+/-, if your degree is **not listed** under the university, you need the ZAB statement. This is very likely your friend's extra step.
  - If the university or degree is not in anabin at all: a ZAB statement is required.
  - The print-outs of both positive results "können dann zusammen als Äquivalenznachweis bei der Beantragung des Visums verwendet werden." So the anabin print-outs are also a **visa document**.
  - Arabic names are stored in Latin transliteration, so search with the Latin spelling.
  - Source: https://www.make-it-in-germany.com/fileadmin/1_Rebrush_2022/a_Fachkraefte/PDF-Dateien/1_Arbeiten_in_DE/2023_Jan_MiiG_Anleitung_anabin-Datenbank_DE.pdf (checked 2026-10-26). Written for visas and work, so admission rules at a university may differ.
- **H+/-:** "Für Hochschulabschlüsse aus manchen Staaten sind für die Anerkennung in Deutschland zudem weitere Kriterien zu erfüllen." Same anabin page. The government portal Anerkennung in Deutschland (BIBB, a different site from Make it in Germany; page undated) adds: if the university is rated H+/-, the degree must also be listed under the university. https://www.anerkennung-in-deutschland.de/html/en/pro/assessment-higher-education-qualifications.php. That page is about professional recognition and skilled-worker entry, not study admission.
- **H-:** anabin comment on the institution type "Non-accredited university" (owner copied it 2026-10-29, example Akadimiyya sayns): "Private institutions not recognized by the Egyptian Supreme Council. It is not possible to evaluate degrees from these institutions." So a degree from an H- institution cannot be evaluated. Now in step a1.
- **ZAB statement fee and time, now confirmed on the official ZAB sites:** "Die Zeugnisbewertung kostet 208 Euro" (replacement 104 Euro; cancellation up to 50 percent), fee regulation last adapted June 2024 (http://zab.kmk.org/de/zeugnisbewertung/gebuehren). Regular processing time **3 months**; fast-track 2 months; EU Blue Card 2 weeks (https://zab.kmk.org/en/statement-of-comparability/faq). Payment by PayPal, credit card or SEPA transfer. Checked 2026-10-26. An earlier search summary said EUR 200; that was wrong.
- **University admission (owner, first-hand 2026-10-29: German universities do require the ZAB statement; no official page found yet):** the ZAB FAQ says: "A university may request a Statement of Comparability." and each university sets its own admission requirements. This supports the owner's note that the university asked for it, and confirms it is **per university**.
- **uni-assist side:** a search summary said uni-assist assesses Master's access by ZAB rules. I did not find that on a page I opened, so it is **unverified**. For private-university graduates in Egypt, the uni-assist Egypt page asks you to check the Supreme Council of Universities website for accreditation, and asks for the Ministry of Higher Education equivalence certificate in the cases described in S2b. Whether this is the same issue as the H+/- check is **unknown**.
- **Egyptian universities' actual ratings:** **unknown.** I found no official source. One commercial blog lists examples, not usable. The owner (or we) must look each university up in anabin by hand. Do not store a rating in the data without a screenshot or quote and a date, because ratings change.

### Data model idea (not decided)
`University` could get `anabin_status` (`H+`, `H+/-`, `H-`, `unknown`) plus a source and last-verified date. It could change what the checklist asks for (equivalence certificate, ZAB statement). Needs an ERD decision; do not do it inside GM-16.

### Owner's answers (first-hand, 2026-10-26, not official)
- A friend whose university was H+/- needed an extra step. The owner does not know the details.
- The owner thinks the **university** asked for the ZAB statement (not uni-assist or the embassy). Not certain.
- anabin applies to **every** university, not only private ones: the student searches their university in anabin and reads its status (H+, H+/- or H-). The owner mentioned private universities first because that is where they expect problems, but the check is the same for all.

### Worked example from the owner's screenshot (2026-10-26)
anabin "Institutions" search, country Egypt, text "Ain Shams University": result **Ain Shams University (Kairo), institution type "Universität staatlich", status H+**. The screenshot showed "Results 2", but only the first row is visible. It is **one example only**: the owner did not check any degree rating, and this says nothing about private universities, which is where H+/- would matter. It shows that a public Egyptian university can be H+. The owner's own university is not needed for the project. Better examples to add later: one private Egyptian university and one degree detail page. The screenshot stays with the owner and is not committed.

### Still open
1. The extra step for H+/-: now probably explained by the official guide above (ZAB statement when the degree is not listed under the H+/- university). The owner can confirm with the friend.
2. Which party asks for it: stays `unknown`, probably per university. The data model should let a program say "asks for a ZAB statement: yes/no/unknown".
3. What H- means for admission: unknown.

## uni-assist and VPD (GM-16 batch 2, step 1)

Researched 2026-10-26 on uni-assist's own pages. The owner's description (two paths: the university admits via uni-assist, or uni-assist only issues a VPD that you take to the university's site) is **confirmed**. Whether a program uses uni-assist at all is a per-university fact, so it belongs on the university or program record, not here.

**How to know which path a program uses**
- Check the uni-assist universities list. A VPD note appears below the university's address for VPD universities. Otherwise check the list or ask the university. Source: https://www.uni-assist.de/en/faqs/plan-your-application/ (checked 2026-10-26).
- A university that is not on the list does not use uni-assist: **unknown** from our side until we open the list per university. Do it per program during the data pilot.

### U1 uni-assist application, standard path
- Where: online, My assist. Cost: **EUR 75 for the first course in a semester, EUR 30 for each further one** (per course, Master's included). Days: **4 to 6 weeks** from submission, longer in individual cases. Depends on: documents ready (uni attestation steps are not required by uni-assist, see the note at the end).
- Result: "Okay" means uni-assist forwards the application to the university. **The university decides on admission**, not uni-assist. Other results: faulty (not all criteria met) and case-by-case (the university reviews and contacts you).
- Sources, checked 2026-10-26: fees https://www.uni-assist.de/en/how-to-apply/pay-all-fees/handling-fees/ ("Cost for the first chosen course of study: EUR 75.00", "For each additional chosen course of study: EUR 30.00", "You pay per chosen study course."); time and admission https://www.uni-assist.de/en/how-to-apply/send-track/status-evaluation-result-admission/ ("You will usually receive your evaluation result in 4 to 6 weeks"; "the university's admissions office is responsible for the further evaluation of your application").
- Some universities pay the handling fee for applicants (from a search summary, not found on a page I opened: **unverified**).

### U2 uni-assist VPD, then apply to the university
- Where: online, My assist, then the university's own application site. Cost: the **same fees as U1**, verbatim: "The costs are the same for all forms of application, whether standard or VPD procedure." Days: VPD usually **4 to 6 weeks**; uni-assist advises asking at least 8 weeks before the deadline. Depends on: documents ready.
- uni-assist does **not** forward the application in this path. You download the VPD from My Inbox and upload it with your documents to the university "before the deadline". The VPD is valid **one year** from its date of issue, whichever semester you pick.
- Sources, checked 2026-10-26: https://www.uni-assist.de/en/how-to-apply/plan-your-application/vpd/ ("A certificate issued by uni-assist which you submit directly to the university when you apply there."; "It is valid for one year from its date of issue, no matter which semester you select in My assist."; "usually takes 4 to 6 weeks after you have submitted your online application form"). Fees: link above.
- Whether the VPD path exists for Master's at a given university: the VPD page does not say. It is per university. **Unknown** in general.
- Dependency note for the checklist: U2 adds a second step after U1-style processing, so the timeline is VPD (4 to 6 weeks) then the university's own deadline. Deadlines stay per program.

### Note: stamps and uni-assist
- uni-assist asks for "official certificates": "those bearing a signature and stamp from the issuing institution" (or an automatic-issuance reference or verification code), as PDF scans. https://www.uni-assist.de/en/how-to-apply/send-track/uploading-documents/ (checked 2026-10-26).
- Certified copies (stamp on every page, sent by post, only where the university requires them): this came from a search summary. **Still unverified**: I opened the certified-copies, uploading and Egypt pages and none states it. Check the uni-assist universities list per university, or ask uni-assist.
- Foreign Ministry or embassy legalization is not mentioned for applying through uni-assist. No page I opened requires it. It stays "first-hand: not needed to apply online", per program.

## Visa, blocked account and health insurance (GM-16 batch 2, steps 2 to 4)

Scope decision (owner, 2026-10-26): the guide ends at the visa appointment and the flight booking. Anything after booking the flight (registration, residence permit, enrolment, housing) is **out of scope for now**, unless the visa appointment needs it.

**Main source:** German Embassy Cairo, "Study visa for Germany" fact sheet, header "STAND 02/2025" (the same PDF also prints "Stand: Mai 2022" on its first line, an embassy leftover). https://kairo.diplo.de/resource/blob/2573898/8ad1d8de5b6d7cbe9309f3fbd6d3af18/240714-studium-englisch-data.pdf , read 2026-10-26. It replaces the older 08/2022 sheet, which still shows 934 EUR per month (outdated). Quotes below are from the 02/2025 sheet. The sheet can be old by the time a student reads it, so re-check it before relying on any number.

### What the visa needs (the embassy's list)
Passport; VIDEX application form; 2 biometric photos (not older than 6 months); health insurance; CV; motivation letter; last high-school or university diploma "with performance record"; admission letter; B1 German proof; proof of funds. Originals plus one single-sided photocopy of each.
- **Legalization is required at this stage, verbatim:** "High school diplomas, university diplomas, etc. have to be presented in original with legalization." and "You must legalize your university degrees and diplomas before you submit your documents!" So the batch 1 chain (S1 to S7) is a **visa** requirement. Whether a *university* needs it to apply is a separate, per-program question.
- Only the **last** degree is needed: "You only have to submit your last obtained high school degree or university degree with performance record. You need to translate and legalize your degree." For a Master's applicant this is the bachelor's degree, so the high-school certificate may not be needed at the visa. **Unknown** whether the embassy still asks for it; ask the embassy or TLScontact (open item from batch 1). Owner (first-hand, 2026-10-26, not official): the high-school certificate is "100%" needed when applying to the university, and probably for the visa too, not sure. So keep S3 to S5 in the chain for now. The embassy wording ("last obtained high school degree or university degree") points the other way for the visa only.
- **Admission letter** shows the lecture start date, with the language of instruction ("Zulassungsbescheid"). The travel date may not be more than two weeks before the start.
- **Language:** "The embassy only accepts B1 language certificates of recognized testing center" (ALTE standards). Alternative for English-taught studies: "proof that the language of instruction at school or university was English is also sufficient". This is why the Medium of Instruction (MOI) paper from batch 1 matters. Language-test booking links: see the language tests section later.

### V1 Book and attend the visa appointment
- Where: TLScontact visa application centre (not the embassy): "You must submit your visa application for a study visa in the visa application center of our external service provider TLScontact. You need to book an appointment on the TLS internet page." Depends on: admission letter, legalized documents, blocked account confirmation, health insurance.
- Cost, from the TLScontact Egypt visa fees page (text pasted by the owner from the page, 2026-10-26; I could not open it myself, 403): **long-stay visa fee EUR 75 = EGP 4,410**, collected for the embassy, EGP only, and it "may change as a result of currency fluctuation"; the receipt shows only the EGP amount. Plus a **mandatory TLScontact service fee of EGP 1,470**, "payable 'online' or by 'Fawry stores' during the appointment booking process". Both fees are non-refundable and non-transferable if the application is denied or withdrawn. The page also says paying gives no guarantee of a visa. Page title: "Visa Application Fees" on TLScontact (visas-de, Egypt). Show the date checked, since the EGP figures move.
- Not on that page, so still **unverified**: a search summary said the visa fee is paid in cash at the centre, and that a queue-based appointment allocation applies to student visas at the Sheikh Zayed centre from 10 August 2026. The owner should check the TLScontact "Application Process" page.
- Days: **about 4 to 5 weeks**, "but can take longer in individual cases" (the German immigration authority must approve first).
- Do not contact the embassy about status during normal processing (sheet, point 9).
- Source: the sheet above, 2026-10-26.

### B1 Blocked account (Sperrkonto)
- **Required amount, Cairo sheet:** "at least 992 Euro per month", proven for one year, "at least 11.904 Euro". Accepted proofs: a blocked account; a scholarship letter from an official German institution or program (e.g. DAAD, Erasmus); or a formal obligation (Verpflichtungserklärung) by a person living in Germany. Source: the Cairo sheet, 2026-10-26.
- **Timing and paper:** "Open the blocked account in good time BEFORE you apply for a visa." "only the official confirmation of the opening of the account including information on the amount paid in and the amount available per month will be accepted."
- Other missions' pages show the same 992 / 11,904 (for example Tashkent, "992 Euro/netto pro Monat"; applicants without admission 1091). These only support the number. Applicants (Studienbewerber, no admission letter) pay more per month, so the 992 figure is for someone who **has the admission letter**, as in our flow.
- **Fintiba (provider, checked 2026-10-26):** https://www.fintiba.com/blocked-account-germany . The page says the amount is EUR 11,904 for 12 months and that the account is "acknowledged by all embassies". That is the provider's own claim, **not** an embassy statement; the Cairo sheet does not name providers, so which providers Cairo accepts is **unknown**. On that product page the setup and monthly fees were placeholders ("€XX"); the real figures come from the help article in the next bullet. Funds take about 1 to 5 business days to arrive (the page also says 2 to 4); confirmation is issued after the money arrives. Fintiba's help pages blocked automated access (403).
- **Fintiba fees, now from Fintiba's own help article** (owner pasted the page text, 2026-10-26; I could not open it, 403). Article "How much does the blocked account cost?", help.fintiba.com, shows the date 14 March 2017 (that is when the article was created, not when it was last checked, and the page shows no update date). Verbatim: "Initial account setup fee: € 159" and "Monthly administration fee: € 9.90", both charged "when you transfer your blocked amount". Status: **sourced to Fintiba, date of the figures unclear**, so it is worth re-checking before we show it to students. Not stated in the article: the buffer, when the monthly fee starts (a separate article covers it). A search summary said the EUR 100 buffer is refundable and not a fee: **unverified**. Fintiba also recommends "Fintiba Plus" (blocked account plus insurance) for students. That is the provider's marketing, so we do not repeat it as advice. Insurance prices in that bundle: **unverified**, not used.
- **Fintiba in Egypt:** owner (first-hand): "widely used in Egypt". That is usage, not embassy acceptance. The official page in the next bullet settles the acceptance question: any provider is allowed, so Fintiba is a valid choice, and the embassy checks the confirmation document, not the provider.
- **Official rules for the blocked account, Federal Foreign Office** ("Opening and closing a blocked account", article dated October 21, 2024; text pasted by the owner 2026-10-26, copyright 1995 to 2026 on the page, I could not open it myself): 
  - "You are free to choose your provider." The Foreign Office "does not issue recommendations", and it deleted its old provider list (published until mid-2022), which was never a recommendation.
  - "The fees for the blocked account must be paid in addition to the blocked amount." So the student pays 11,904 plus the provider's fees.
  - The required amount "is based on the maximum BAföG funding rates", differs by purpose of stay, and is found on the mission's website (for us the Cairo sheet: 992 per month). The account is "generally opened for one year".
  - Only a fixed amount can be withdrawn each month, so the money lasts the whole stay.
  - When opening, you name a **beneficiary**: the German embassy or consulate where you applied for the visa (before the visa is issued or used), then the immigration authority (after you enter Germany). The beneficiary cannot touch the money.
  - **Closing it:** the block can only be lifted if the beneficiary agrees. If a national visa is rejected, "the rejection notice is sufficient". If you never applied, withdrew, got a visa but did not use it, or left again before getting a residence permit, the mission can issue a consular certificate to lift the block. Inside Germany, the immigration office does it.
  - Source: https://www.auswaertiges-amt.de/de/sperrkonto/375488 (German version, "Ein Sperrkonto eröffnen und schließen", dated 21.10.2024). I opened it on 2026-10-26 and checked three points against the German text: free choice of provider ("Sie sind in der Wahl Ihres Anbieters frei."), fees on top of the blocked amount, and the rejection notice lifting the block ("reicht der Ablehnungsbescheid aus"). The rest follows the owner's English paste.
- The sheet's English fee wording agrees with the Arabic version of the study-visa sheet the owner added (`_inbox/241120-merkblatt-studium-arab-data.pdf`, dated 2024/11, 992 and 11.904 EUR, visa fee 75). The Arabic text did not extract cleanly, but the numbers match.
- The amount changes with German rules (it was 934 in 2022). Show the date checked.
- Owner has **not** opened a blocked account yet, so no first-hand facts.

### H1 Health insurance
- **For the visa (Cairo sheet):** proof of adequate cover: valid for all Schengen countries; minimum coverage EUR 30,000 (or the US dollar equivalent); "no limit or exclusion of treatment (Covid19, pregnancy, age restriction etc.)"; valid from the day of entry into Germany.
- **Statutory insurance starts late, verbatim:** "this insurance can only begin when you take up residence in Germany and after enrolment at the university." So a student arriving earlier needs private insurance in between: "private health insurance is required for the period between entry into Germany and enrolment and registering for statutory health insurance." Travel health insurance "can exclude protection if a long-term or permanent stay is planned"; so-called incoming insurance can too. So check the policy terms before buying one for the visa.
- **After arrival (DAAD, https://www.daad.de/en/studying-in-germany/living-in-germany/health-insurance/, checked 2026-10-26):** "every person in Germany is required to have health insurance." There are two types, private and statutory. Students under 30 get "a reduced student rate of about 120-130 euros per month"; "As soon as you have reached 30, you will have to pay the standard contribution." International students "have to prove equivalent health insurance coverage that meets German health insurance standards" by enrolment. Keeping home-country cover applies only with a social insurance agreement, which is unlikely to apply to Egypt (**unknown**, not checked).
- Not researched yet: which insurers' plans satisfy the Cairo requirements (we give no brand advice), whether you can switch from private to statutory after enrolment (one summary said that private cannot be switched back during studies: **unverified**).
- Cost of the visa-period insurance: **unknown**.

### Files the owner saved (2026-10-26)
- `docs/student visa requirements.pdf`: **byte-identical** to the 02/2025 Cairo study-visa sheet used above, so it adds no new facts. It confirms that the sheet is what the owner saw on the embassy site. The embassy page lists it as the study guidance dated 15.07.2024 (file name `240714-...`), while the PDF itself says "STAND 02/2025": the embassy's dates are inconsistent, so show "as read 2026-10-26".
- `docs/sworn translators.pdf`: the embassy's recognised-translator list already cited in S5 (alphabetical, by region, address, phone, hours). No prices in it. The Arabic text is mixed into the German in the PDF, which makes it hard to read by machine. Nothing new for the chain.
- `_inbox/visa info german embassy site.html`: the embassy's Arabic page "تعليم / Bildung" (article date 16.11.2023). It shows the five visa steps (documents list, embassy fee, book via TLScontact or the embassy depending on visa type, processing at the embassy, collecting the visa) and the download list. **The details inside each step were collapsed when the page was saved, so only the headings are in the file.** Two things it does say (my translation): the visa fee is set in euros and paid in Egyptian pounds; and national visas often take "from several weeks to months", because some local authorities in Germany take part, and the embassy cannot influence the time or the authorities' decision. That is longer than the "4 to 5 weeks" on the sheet, so show both and treat 4 to 5 weeks as the best case.
- `_inbox/visa info fintiba.html`: Fintiba's own Arabic student-visa guide (marketing, not an authority). It repeats 11,904 EUR a year and 992 a month. Its page script holds the same prices as the help article: 159 setup, 9.90 monthly. It also says a scholarship confirmation covering the full 992 per month means no blocked account is needed, and a smaller scholarship only needs the blocked account for the gap. It says the visa fee is 75 EUR for adults and 37.50 for minors, and that processing is 4 to 6 weeks, which matches TLScontact and the embassy. Other claims on it (about 90% approval in 2024, "recognised by all embassies", advice to book the visa appointment before the admission letter arrives) are Fintiba's, **unverified**, and the appointment advice conflicts with the embassy sheet, which lists the admission letter as a required document. Do not copy.

### Owner's answers on the visa (first-hand, 2026-10-26, not official)
- The owner booked their TLScontact appointment for a different purpose, not the visa. They do not think there is cash payment and call it unimportant, so the cash and queue details are dropped from the guide.
- Fintiba is accepted and used in Egypt (first-hand).
- Visa insurance, switching from private to statutory, and the social security agreement: owner does not know. Left as unknown.

## Language tests: links only (GM-16 batch 2, step 5)

Owner's decision: no descriptions, no fees, just links to the official booking pages. Which test and level a program wants is per program (from its page, later data pilot). The only thing the embassy asks is in the visa section above (B1 German, or proof of English-language instruction for English-taught studies). Links collected 2026-10-26.

| Test | Where to book | Status of the link |
|---|---|---|
| IELTS (IDP Egypt) | https://ielts.idp.com/egypt/test-dates | opened, it is IDP Egypt's dates and booking page ("Book Now" links exist) |
| IELTS (British Council Egypt) | https://www.britishcouncil.org.eg/en/exam/ielts/why-take | seen in search results, page timed out when opened |
| TOEFL iBT | https://www.ets.org/toefl/test-takers/ibt/register.html | official ETS URL from search results, could not be opened (parse error). Egypt is on ETS's country list per a search summary |
| Goethe-Zertifikat B1 (Cairo, Hurghada) | https://www.goethe.de/ins/eg/de/sta/kai/prf/gzb1.cfm | seen in search results, blocked automated access (403) |

- The owner should click each link once and fix any that are wrong or moved. Fees on those pages change and are **not** copied here.
- Other German tests (for example TestDaF, telc, DSH) and other levels (B2, C1) are **not researched**. Add the links later if programs ask for them.

## Other findings (not part of the chain yet)
- **APS:** uni-assist's glossary says "It exists in China, Vietnam and India" and that "For these countries, the APS certificate is a requirement for applying to a German university." Egypt is not listed, so APS is very likely not required for Egyptians, but I found no page that says so directly. Status: **unknown** until confirmed; check the DAAD admission database.
- **uni-assist route (verified on its pages 2026-10-26):** official certificates are those "bearing a signature and stamp from the issuing institution, a reference to their automatic issuance or a verification code". Translations come from "persons or institutions authorised to make translations under oath or that are admissible in court" or "a department of the issuing school or university that is authorised to issue such translations". Uploads are in the original language with a German or English translation, except where the certificate is already issued in German or English. The rules for **certified copies** (stamp, signature on every page) come from a search summary only and were not found on the page I opened, so treat them as **unverified**. The uni-assist Egypt page does not mention APS or anabin, and no page I opened says Egyptian papers need Foreign Ministry or embassy legalization to apply. That matches the owner's experience that the online application works without stamps. Still per university.
- **Processing times at the ministry, translators and embassy:** none published.

## Owner's final answers (first-hand, 2026-10-26, not official)
- **Translation (S5):** took "a few days, less than a week". Fee not remembered. Legalization (S7) days: not done yet.
- **English university papers at TLScontact:** accepted with no translation. This matches the TLScontact line quoted in the Documents section, so the contradiction on their page is treated as settled for university papers.
- **APS:** not needed. No program the owner has seen ever listed Egypt. (Official page still silent, so first-hand.)
- **Certified copies by post:** some universities want papers sent by post. That is an extra step and path, details unknown. It fits the uni-assist note (certified copies only where the university asks).
- **VPD:** several universities use it. The owner applied to one that required it, got the VPD through uni-assist, waited for uni-assist to send it, then used it.
- **What is needed when:** programs need the papers only to apply (not legalized). Legalization is for the visa.
- **High-school certificate:** needed for all programs the owner has seen.
- **Language requirement varies per program**, three patterns: (a) IELTS, TOEFL or Duolingo; (b) a medium-of-instruction letter instead, no test; (c) an English test **and** a German level. The data model should allow "one of these, or both".

## Still unknown (decided not to chase for now)
Scope decision (owner): the guide holds only what students need, not every small detail. So these stay `unknown`, and nobody researches them in GM-16:
- Fees and days for the university, registrar and Supreme Council stamps, the Foreign Ministry attestation fee, the translator price, and the embassy legalization days.
- Whether course descriptions and the grading system count as "public documents"; whether private-university graduates also need the Ministry of Higher Education certificate.
- Whether Egypt falls under anabin H+/-, and what H- means; ratings of private Egyptian universities; the friend's extra step (owner will ask later). Example found: Ain Shams is H+.
- Whether the embassy wants the high-school certificate for the visa (the sheet says only the last degree; the owner thinks it is needed). Confirm at the appointment or with TLScontact.
- Visa-period insurance plans, private-to-statutory switching, social security agreement with Egypt.
- Fintiba buffer refund and exact fee start date; the fee figures come from an article dated 2017 (re-check before showing students).
- Whether some universities pay the uni-assist fee (then the application is free). Minor, dropped.
- Per program, in the data pilot: certified copies by post, VPD yes or no, and the language requirement pattern.
- Dropped as unimportant: HHU semester fee note, TLScontact cash and queue details, which Foreign Ministry office.
- Out of scope: everything after booking the flight (GM-46).

**Decisions for later tickets**
- `University.anabin_status` plus source and date? (ERD decision, not in GM-16.)
- A "program asks for a ZAB statement: yes/no/unknown" field.
- Turn this file into YAML or JSON for GM-17.

## Verification pass (2026-10-26)
Every quote and number above was re-checked against the page it came from. Corrections made in this pass: quotes made verbatim; the TLScontact centre is in El-Sheikh Zayed, not "Cairo"; the courier price was dropped; the ZAB fee confirmed as EUR 208 on the official ZAB site; a dead source link removed; two sites that had been mixed up (Make it in Germany and Anerkennung in Deutschland) separated; the translator list regions fixed; the uni-assist claim about "certified copies" marked unverified. Not verifiable from here: anything marked first-hand, every Egyptian ministry or university fee, and processing times.

## Differences from the owner's notes
- Order confirmed by the embassy page: ministry pre-authentication, then translation, then embassy.
- Translation: confirmed that it must be into German (not English) by an embassy-recognised translator.
- Stamps needed to apply online: no official source found either way. The TLScontact page talks only about German authorities accepting documents. **Unknown, first-hand only.**
- Fees: the owner did not know them. The embassy page gives EUR 31 and EUR 5 per document. The ministry and university fees are still unknown.

## Open questions for the owner
None blocking. The owner may add stamp fees, the friend's H+/- step and the unconfirmed language links later; see "Still unknown".
