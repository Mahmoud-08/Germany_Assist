# Egypt process: attestation chain (GM-16, batch 1)

Status: **draft, owner has not verified yet.** Last researched 2026-10-26.
Every field is `yes`, `no` or `unknown`. "First-hand" means it comes from the owner's own experience and has no official page yet.

## Entry template

Matches `Step` and `Document` in `api/prisma/schema.prisma`.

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

Added 2026-10-26 after the owner reminded us. **Everything in this section is a draft and partly unconfirmed.** Do not treat it as verified, do not seed it, and do not build checklist rules from it yet. The owner knows little about this path (only a friend's H+/- case), and the official guide below is written for visas and work, not for university admission.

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
- **H-:** **unknown.** The anabin guide only names the status and says to click it in the database for more.
- **ZAB statement fee and time, now confirmed on the official ZAB sites:** "Die Zeugnisbewertung kostet 208 Euro" (replacement 104 Euro; cancellation up to 50 percent), fee regulation last adapted June 2024 (http://zab.kmk.org/de/zeugnisbewertung/gebuehren). Regular processing time **3 months**; fast-track 2 months; EU Blue Card 2 weeks (https://zab.kmk.org/en/statement-of-comparability/faq). Payment by PayPal, credit card or SEPA transfer. Checked 2026-10-26. An earlier search summary said EUR 200; that was wrong.
- **University admission:** the ZAB FAQ says: "A university may request a Statement of Comparability." and each university sets its own admission requirements. This supports the owner's note that the university asked for it, and confirms it is **per university**.
- **uni-assist side:** a search summary said uni-assist assesses Master's access by ZAB rules. I did not find that on a page I opened, so it is **unverified**. For private-university graduates in Egypt, the uni-assist Egypt page asks you to check the Supreme Council of Universities website for accreditation, and asks for the Ministry of Higher Education equivalence certificate in the cases described in S2b. Whether this is the same issue as the H+/- check is **unknown**.
- **Egyptian universities' actual ratings:** **unknown.** I found no official source. One commercial blog lists examples, not usable. The owner (or we) must look each university up in anabin by hand. Do not store a rating in the data without a screenshot or quote and a date, because ratings change.

### Data model idea (not decided)
`University` could get `anabin_status` (`H+`, `H+/-`, `H-`, `unknown`) plus a source and last-verified date. It could change what the checklist asks for (equivalence certificate, ZAB statement). Needs an ERD decision; do not do it inside GM-16.

### Owner's answers (first-hand, 2026-10-26, not official)
- A friend whose university was H+/- needed an extra step. The owner does not know the details.
- The owner thinks the **university** asked for the ZAB statement (not uni-assist or the embassy). Not certain.
- anabin applies to **every** university, not only private ones: the student searches their university in anabin and reads its status (H+, H+/- or H-). The owner mentioned private universities first because that is where they expect problems, but the check is the same for all.

### Still open
1. The extra step for H+/-: now probably explained by the official guide above (ZAB statement when the degree is not listed under the H+/- university). The owner can confirm with the friend.
2. Which party asks for it: stays `unknown`, probably per university. The data model should let a program say "asks for a ZAB statement: yes/no/unknown".
3. What H- means for admission: unknown.

## Other findings (not part of the chain yet)
- **APS:** uni-assist's glossary says "It exists in China, Vietnam and India" and that "For these countries, the APS certificate is a requirement for applying to a German university." Egypt is not listed, so APS is very likely not required for Egyptians, but I found no page that says so directly. Status: **unknown** until confirmed; check the DAAD admission database.
- **uni-assist route (verified on its pages 2026-10-26):** official certificates are those "bearing a signature and stamp from the issuing institution, a reference to their automatic issuance or a verification code". Translations come from "persons or institutions authorised to make translations under oath or that are admissible in court" or "a department of the issuing school or university that is authorised to issue such translations". Uploads are in the original language with a German or English translation, except where the certificate is already issued in German or English. The rules for **certified copies** (stamp, signature on every page) come from a search summary only and were not found on the page I opened, so treat them as **unverified**. The uni-assist Egypt page does not mention APS or anabin, and no page I opened says Egyptian papers need Foreign Ministry or embassy legalization to apply. That matches the owner's experience that the online application works without stamps. Still per university.
- **Processing times at the ministry, translators and embassy:** none published.

## Missing, to pick up later (GM-16 batch 2)
**From the owner**
- Fees paid for S1 (university), S2 or S2b, S4 (Foreign Ministry) and S5 (translator).
- Days for S5 and S7 (not done yet by the owner).
- Ask the friend with the H+/- university: what exactly was the extra step, and who asked for it.
- Look up the owner's own university in anabin (Latin spelling): university status and degree rating. Save a screenshot and the date.
- Does a private-university graduate need the Ministry of Higher Education equivalence certificate as well as the Supreme Council stamp?
- Which Foreign Ministry office the owner used (Maryland / Heliopolis) and its address.

**To research**
- Official Foreign Ministry fee for attesting a university certificate, and the Supreme Council and registrar stamp fees (none found officially).
- Whether Egypt is among the countries where anabin H+/- applies, and what H- means (open the status in anabin).
- Ask TLScontact or the embassy: are English-issued university certificates accepted? (the page contradicts itself); which fees apply to a university certificate (EUR 31 + EUR 5 only, or also the copy service?).
- Whether APS is required for Egyptians (DAAD admission database, per country).
- Whether any programs ask for legalized papers at application (not only at visa). Per program, during the data pilot.
- Whether the high-school certificate is needed for Master's applications, per program.
- Remaining groups from the board: uni-assist (VPD), language tests, blocked account, health insurance, visa, post-admission steps (GM-46).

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
1. Fees you paid for S1, S2 or S2b, S4 and S5. Owner will look them up and send them.
2. Days for S5 (translation) and S7 (embassy via TLScontact): not done yet, so unknown.
