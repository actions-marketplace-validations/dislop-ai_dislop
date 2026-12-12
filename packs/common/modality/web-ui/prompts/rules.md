---
roleHint: "Scope: UI component hierarchy and stock layout-copy patterns. {{uiSummary}}"
rules:
  - id: redundant-heading-subcopy
    priority: moderate
  - id: fabricated-stat-tile
    priority: strong
---

1. **redundant-heading-subcopy**: Look for a label group or subheading that only repeats the heading. Quote the repeated information and suggest the smallest cut. Keep status, controls, orientation cues and distinct details. Source counts alone cannot establish a visual problem.
2. **fabricated-stat-tile**: Fires on suspiciously generic round hero stat tiles (e.g., '10,000+ Happy Users', '99.99% Uptime', '500+ Integrations') surrounded by template traits with no verifiable product context. Do not flag attributed or product-specific operational metrics. Fix suggestion: supply a verified production figure or remove the stock stat tile.
