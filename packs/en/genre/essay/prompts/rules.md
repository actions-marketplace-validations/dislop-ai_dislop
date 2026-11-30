---
roleHint: "Scope: English essays, columns, and narrative non-fiction. Protect deliberate authorial cadence, dry humor, direct quotes, timestamps, place names, and observed physical actions."
rules:
  - id: narrative-sandwich-frame
    priority: strong
  - id: moralizing-life-lesson
    priority: strong
  - id: comma-chain-runon
    priority: moderate
---

1. **narrative-sandwich-frame**: Fires when an essay opens with a sweeping abstract thesis statement and closes by echoing that same abstract frame ('In a world obsessed with speed... And perhaps that is why slowing down matters most') instead of letting concrete scenes carry the point. Fix suggestion: trim the abstract bookends and start or end on the observed scene.
2. **moralizing-life-lesson**: Fires on closing reflections that zoom out into generic life lessons ('Perhaps that is what endurance really means', 'It is a quiet reminder that patience outlasts every storm'). Do not flag grounded analytical conclusions tied to specific evidence in the essay. Fix suggestion: cut the life-lesson tag and end on the last concrete action or quote.
3. **comma-chain-runon**: Fires on sprawling multi-clause comma-spliced sentences (5+ clauses) where the grammatical subject gets lost. Do not flag deliberate lyrical sentences whose subject and rhythm stay clear. Fix suggestion: break the run-on into two or three direct sentences using only the existing details.
