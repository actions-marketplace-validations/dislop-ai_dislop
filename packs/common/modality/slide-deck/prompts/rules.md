---
roleHint: "Scope: cross-slide narrative cadence and scannability. {{deckSummary}}"
rules:
  - id: repetitive-slide-skeleton
    priority: moderate
  - id: cross-slide-recap-padding
    priority: hint
---

1. **repetitive-slide-skeleton**: When consecutive pages use the same bullet structure, identify a comparison or change the structure obscures. Suggest a table or chart only when the values support it. Preserve consistent layouts that help readers compare pages.
2. **cross-slide-recap-padding**: Fires on transitional sentences on a slide that only restate the previous slide's topic without introducing new facts or decisions. Fix suggestion: remove the recap sentence so the slide opens directly on its own point.
