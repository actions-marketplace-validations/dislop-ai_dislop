# Work Docs, Technical Specs & Regulated Comms

Scope: READMEs, PRDs, RFCs, PR descriptions, postmortems, release notes, CLI help and error copy, emails, and regulated notices.
CLI check: `dislop check <path> --genre tech-doc --no-llm --format agent` (verify edits via `dislop verify --git HEAD <path>`).

## Rules & Fixes

1. **Resolve chatbot replies and missing information.** Start with the decision or action. Move the subject into the first sentence if it appeared only in the introduction. Verify citations and missing fields against the source. Ask about unresolved owners, dates or measurements separately.
2. **Turn filler into useful information.** Find the task or fact behind a stock phrase. Keep the deadline, scope and exception together. Cut the whole sentence only if it adds nothing.
3. **Break low-fact buzzword clusters (`cooccurrence-hype-cluster`, `stealth-vapor`)**: Replace stacked filler verbs (`harnesses`, `elevate`, `streamline`, `unlock potential`) with the exact mechanism stated in the notes.
4. **Keep PRs, CLI copy & postmortems factual (`unprompted-negation`, `rhetorical-self-qa`)**: Copy owners, flags, thresholds, and due dates verbatim; list missing ones as open questions. State the missing check or recovery step directly instead of writing `"This isn't just X — it's Y"` or `"Why does this matter?"`.
5. **Cut absolute claims & unanchored multipliers**: Delete unproven absolutes (`"always guaranteed"`, `"never fails"`) and bare multipliers (`"5x speed gain"`); cite a standard or baseline only when present in the source, and keep hedging words like `projected` intact.
6. Keep source labels such as `benchmarked` and `measured`. Remove invented attributions like `"Studies show"`. When `bold-lead-list-wall` flags `4+` items in the form `- **Label**: text`, keep labels that help readers find an item.
7. **Honest edits only**: Remove real filler while keeping every distinct point and mechanism intact; never compress multi-paragraph prose into a stub or add fake typos.

## Before and after

**Before** · `Certainly, here is your draft. It is worth noting that applications close at 6 PM on Friday. Existing permits remain valid until March 31. Contact: [Recipient Name].`

**After** · `Applications close at 6 PM on Friday. Existing permits remain valid until March 31.`

Ask the publisher separately who should be named as the contact. Fill the field only after confirming the name.

## Keep These Intact

- In contracts, policies, forms and procedures, preserve defined terms, `shall`/`must` clauses, deadlines, numbering and repeated field labels. Keep separate steps on separate lines.
- Standard `Keep a Changelog` headings (`Added`, `Changed`, `Fixed`), PR checklists, and domain terms (`leverage` in finance, `robust` in statistics).
- Quoted speech, code identifiers, URLs, bounds, relative dates (`yesterday`), and `from X to Y` direction.
