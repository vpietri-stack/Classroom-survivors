# Study-content audit corrections — 30 December 2026

Candidate based on production `c25d685a7616308e5e72929939301197855c488a`. Not deployed. No real student records were edited.

## Confirmed fixes

- Think1 U9 p84 M11: leave the impossible one-letter answer hint blank. Same typed SR ID; Study/Game accept `a` + `look`, not blank or wrong responses.
- 31 exercise/content findings: identical prompts, avoidable crossover answers, spelling/punctuation/plural/possessive errors and three undersized same-page matching pools. Corrected text retains history through exact compatibility aliases. Same-day and resumed-run records do not double-count. Typed exercises retain authored IDs. Each matching board still only draws from one page; interchangeable identical displayed answers remain valid.
- 173 missing Chinese gloss placements (172 distinct source keys) repaired in source and all generated groups; all 7,209 active ordinary vocabulary/scramble occurrences checked. Eight incorrect grandfather gloss placements, broken Chinese, traditional character and contextual word senses repaired.
- Eight cross-unit review issues fixed by resolving translations, pictures and audio from the most recent eligible supplying lesson. Verified in grouped and legacy Study/Game flows including recovery; assigned previews still use their own lesson. Four exact recording filename case mismatches fixed, without duplicating files. A spelling-only correction reuses the existing calendar illustration.
- Eleven versioned contextual square files (320 x 320 WebP, ~170 KB total) use existing approved app art: PU3 hard, rubber, card, glass, copy, paste, over, tour; Think Starter play computer games, ride my bike, read comics. The source images are aspect-ratio preserved and padded, and no answer text is visible in these crops. PU2 cool uses the existing correct U6 weather image. The PU3 Study tour item uses the performance sense from the active sentence, whereas its preview also teaches sightseeing. The generic silver color image stays associated with the U5 p57 color item, not the p60 material preview.
- Teacher history popup reads corrected/legacy SR identities using the same shared resolver. Stale PU1 p100 documentation corrected, manifests regenerated, cache tags refreshed.

## Deliberate exclusions

The audit's 483 rows include recurring placements, measured tap size risks and editorial proposals, not 483 distinct bugs. Leave repeated/interchangeable replies, intentional cumulative placements, curriculum boundaries, humor, and other subjective wording for teacher review. Existing small preview targets are reachable and zoom is available; do not redesign preview layouts without a separate decision. Optional sports/shelves/family/genre art can be added later; missing optional images are not a blocking defect. Youdao-only audio and an unlinked clip were not proven faulty. New text whose spoken words genuinely changed may use the existing speech fallback until an exact recording is made; an older mismatched recording must not be substituted. No password, sign-in or backend change.

## Validation

The focused browser tests cover active Study/Game, legacy and grouped delivery, all corrected M11 responses, 3-pair board selection, saved SR aliases, and supplying-lesson asset paths. The new source invariants examine all 732 active Missing Word boards and 1,857 matching pairs. `node scripts/build-lesson-groups.cjs --check` validates the compiled groups; `node test_audit_translations.js --built` verifies gloss continuity. The asset manifest's 171 checks pass. Live release and physical devices remain unchanged until separately authorized.
