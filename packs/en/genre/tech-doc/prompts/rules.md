---
roleHint: "Scope: English technical documentation, RFCs, PR descriptions, release notes, and postmortems. Preserve code identifiers, flags, legal shall/must clauses, Keep a Changelog headings, and domain terms."
rules:
  - id: shallow-root-cause
    priority: strong
  - id: vague-action-item
    priority: strong
  - id: pr-diff-parrot
    priority: moderate
  - id: unanchored-superlative
    priority: moderate
---

1. **shallow-root-cause**: Fires in incident or bug write-ups when a root-cause sentence merely restates the symptom ('the service timed out due to latency issues' or 'human error caused the outage') without naming the failing mechanism, config, or missing guardrail. Fix suggestion: ask the author to name the specific failing component, trigger condition, and missing check.
2. **vague-action-item**: Fires on follow-up or remediation items ('improve monitoring', 'enhance test coverage', 'strengthen communication') that lack a concrete change, owner, or verification criterion. Do not flag action items that specify a file, metric, alert threshold, or ticket. Fix suggestion: ask the author to name the exact check, owner, or milestone.
3. **pr-diff-parrot**: Fires in PR or release summaries that narrate trivial file edits mechanically ('Updated foo.ts to improve maintainability and readability') without explaining the behavioral change, constraint, or user impact. Fix suggestion: summarize the concrete behavior change or bug fixed.
4. **unanchored-superlative**: Fires on promotional superlatives ('best-in-class', 'blazing-fast', 'seamless enterprise-grade reliability') in technical specifications without supporting numbers or architecture details. Fix suggestion: replace the superlative with the measured bound or design property.
