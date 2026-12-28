# FilesVault: India compliance checklist (draft for review)

Checked: 2026-12-24. This is research, not legal advice, and it may miss rules. Payments, tax and company law are not covered. Much of it comes from law-firm and commentary pages, not the Gazette. Confirm each item against the official text before launch.

## 1. Dates

| Rule set | Status on 2026-12-24 |
|---|---|
| CERT-In directions (2022) | In force |
| IT Act, IT Rules 2021 (amended February 2026) | In force |
| SPDI Rules 2011 (section 43A) | In force until 13 May 2027 |
| DPDP Act and Rules, main duties | From **13 May 2027**. A shorter timeline was proposed in January 2026; reports dated up to 9 December 2026 found no notification |

## 2. Before any real user (rules in force now)

- [ ] Privacy policy: what is collected, why, who receives it (hosting, database, storage, email providers), security practices. (SPDI)
- [ ] Recorded consent before collecting sensitive data such as health or financial records. (SPDI)
- [ ] Terms of use with prohibited content, published. (IT Rules)
- [ ] Named grievance officer with contact details. Acknowledge complaints in 24 hours, resolve in 7 days; some content types have much shorter limits. (IT Rules)
- [ ] A way to act on a court order or official notice within 3 hours. (IT Rules)
- [ ] Remind users of the rules periodically (reported as every 3 months since 2026; confirm). (IT Rules)
- [ ] Keep registration details for 180 days after an account is closed, and removed content and its records for 180 days. (IT Rules 3(1)(g), (h)). **Today "Delete account" erases everything at once.**
- [ ] Report cyber incidents to CERT-In within 6 hours of noticing.
- [ ] Name a CERT-In point of contact.
- [ ] Keep system logs for 180 days. CERT-In's FAQ is reported to allow storage outside India if they can be produced in reasonable time. This corrects the earlier chat, which said "in India". Do not rely on free hosting logs; store security logs yourself.
- [ ] Sync clocks to a reliable time source (CERT-In names NIC and NPL; other accurate sources are allowed for servers abroad).
- [ ] Written incident plan covering who reports, to whom, and by when.

## 3. Before 13 May 2027 (DPDP)

- [ ] Plain notice and consent for each purpose; withdrawal as easy as giving it.
- [ ] Safeguards: encryption, access control, access logs and monitoring, backups, processor contracts. (Rule 6)
- [ ] Keep personal data, traffic data and processing logs for at least one year. (Rules 6 and 8(3))
- [ ] Breach: tell affected users and the Board without delay; detailed report to the Board in 72 hours. (Rule 7)
- [ ] Publish a contact person for data questions. (Rule 9)
- [ ] Rights: access, correction, erasure, grievance (answer within 90 days at most), nomination of another person. (Rule 14)
- [ ] Verifiable parental consent for anyone under 18. No tracking or targeted ads at children. A general document vault does not appear to fit the listed exemptions. (section 9, Rules 10 and 12)
- [ ] Check for any government restriction on transfers outside India before choosing regions. (Rule 15)

## 4. Aadhaar, PAN and naming

- [ ] No Aadhaar or PAN fields; remove the numbers from extracted text (design section 7).
- [ ] Suggest uploading a masked Aadhaar. UIDAI's 2025 amendment requires masking by registered verification entities. FilesVault does not verify anyone, so it may not be one.
- [ ] Do not call it DigiLocker or a Digital Locker, or say copies equal originals. The 2016 Digital Locker Rules set up a licence for providers. **The README and project overview say "DigiLocker-style" and "inspired by DigiLocker", and the README is meant for a public repo. Remove both.**

## 5. Publishing on Google Play (later)

- [ ] Account deletion inside the app and through a web link.
- [ ] Data safety form and privacy policy.
- [ ] If children are a target audience: Families policy, including a neutral age screen.

## 6. Free services: limits that affect these duties

| Service | What to know |
|---|---|
| Vercel Hobby | Non-commercial use only. Charging users needs a paid plan |
| Render free | Sleeps after 15 idle minutes; SMTP ports blocked (email over HTTPS API still works) |
| Resend free | Reported as 100 emails a day. Sending to other people needs your own domain, which costs money (confirm) |
| Cloudflare R2 | 10 GB free. Sources disagree on whether a card is needed to switch it on |
| MongoDB Atlas free | Check backups; you may have to run your own |

## 7. For a lawyer to confirm

1. **Deletion against retention.** After a user deletes their account, must we keep their encrypted documents for one year under Rule 8(3), or only account details and logs? This decides how deletion works.
2. **Decryption orders.** IT Act section 69 and the 2009 Decryption Rules require help from intermediaries, with up to seven years' imprisonment for failing. Is handing over encrypted data enough when we hold no key? Could we be ordered to change the web code to capture a passphrase?
3. Is a private vault an "intermediary", and which IT Rules duties and takedown limits apply when we cannot read content?
4. Does it need a Digital Locker licence?
5. Aadhaar: may we store users' own unmasked copies that we cannot see? Do any UIDAI rules apply to us?
6. Children: how must a parent's identity and age be verified? Can a minor accept the terms at all? What applies when a parent uploads a child's records?
7. Nomination and death: what must we give a nominee when only a key holder can open files?
8. Which SPDI duties, including consent form and security standard, apply to us until May 2027?
9. Who is the Data Fiduciary: you personally, or should there be a company first? What is your liability?
10. Is a "we cannot recover your files" term enforceable for non-technical users?
11. Do logs and backups need to be in India?
12. Is the name "FilesVault" free to use (trademark)?

## Sources

- DPDP Rules text: https://www.dpdpa.com/DPDP_Rules_2025_English_only.pdf
- DPDP timeline: https://emergelegal.in/dpdp-rules-2025-compliance-deadline-may-2027/
- SPDI until May 2027: https://www.taxmann.com/post/blog/spdi-rules-vs-dpdp-act
- IT Rules 2026 amendment: https://www.lexology.com/library/detail.aspx?g=7c960a2c-3c63-47da-9949-5cef5337a644 and https://advmriduljindal.com/blog/law/it-rules-2021/rule-3-takedown-grievance-officer-timelines/
- 180-day retention: https://counselandmachine.substack.com/p/61-post-taken-down-does-the-platform
- CERT-In FAQ summary: https://khaitanco.com/thought-leaderships/Decoding-the-new-CERT-In-Directions:-Government-releases-the-much-awaited-FAQs
- Aadhaar 2025 amendment: https://www.ikigailaw.com/article/658/aadhaar-authentication-and-offline-verification-amendment-rules
- Digital Locker Rules: https://www.latestlaws.com/bare-acts/central-acts-rules/laws/information-technology-act-2000/information-technology-preservation-and-retention-of-information-by-intermediaries-providing-digital-locker-facilities-rules-2016
- Section 69: https://sflc.in/s-69-information-technology-act-and-decryption-rules-absence-adequate-procedural-safeguards/
- Google Play deletion: https://support.google.com/googleplay/android-developer/answer/13327111
- Render: https://render.com/articles/do-render-apps-sleep-or-have-cold-starts
- Vercel Hobby: https://vercel.com/docs/plans/hobby
- OWASP: https://cheatsheetseries.owasp.org/
