# dislop Plugin for Claude

**Cutting AI slop is real productivity.**

`dislop` is an editorial and artifact linter covering Markdown docs, HTML/CSS/JSX/SVG web interfaces, slide decks, and Word (`.docx`) or PowerPoint (`.pptx`) deliverables. It separates objective delivery **Defects** (stray chatbot wrappers, leaked citation tokens, unfilled placeholders, broken links, and raw Markdown leaked into Office XML) from non-blocking editorial **Suggestions**, backed by a deterministic Fact Gate that preserves numbers, units, URLs, code spans, and proper nouns.

## Included Components

- **Remote OAuth 2.1 MCP Server (`dislop`)**: Connects to `https://dislop.com/mcp/oauth` with Google, GitHub, or email code sign-in (`dislop_check`, `dislop_verify`, `dislop_rules`, `dislop_review`, `dislop_deslop`, `dislop_office`, `dislop_visual_review`, `dislop_voice_extract`, `dislop_voice_manage`, and `dislop_account`).
- **5 Focused Agent Skills**:
  - `dislop`: Router skill with bilingual scenario reference cards (`work-docs`, `essay`, `office`, `web-ui`).
  - `deslop-docs`: Audits Markdown docs, READMEs, RFCs, postmortems, and release notes.
  - `deslop-web-ui`: Audits HTML, CSS, JSX, TSX, and SVG interfaces for placeholder links, unexplained disabled controls, pill soup, and stock neon gradients.
  - `deslop-slides-docx`: Audits `.docx`, `.pptx`, `.pdf`, and visual deliverables for raw Markdown leaks, overflow, and placeholders.
  - `deslop-verify`: Verifies that revised drafts kept every number, unit, URL, code span, proper noun, and polarity intact.

## Documentation & Local CLI

For full documentation, privacy policy, and local CLI setup instructions, visit https://dislop.com and https://github.com/dislop-ai/dislop.

## License

Apache-2.0 (see [LICENSE](./LICENSE)).
