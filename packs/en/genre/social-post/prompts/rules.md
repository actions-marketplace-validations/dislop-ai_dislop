---
roleHint: "Scope: English short-form social posts (X, LinkedIn, Threads). Protect genuine founder voice, dry humor, concrete benchmarks, and deliberate lowercase habits backed by the author's voice profile."
rules:
  - id: performative-casual-overcorrection
    priority: moderate
  - id: engagement-bait-hook
    priority: moderate
  - id: corporate-hype-wrapper
    priority: hint
---

1. **performative-casual-overcorrection**: Fires when a post forces artificial casualness (uniform all-lowercase sentences stacked with synthetic filler like 'weirdly excited', 'honestly so good', 'open standards ftw') that clashes with polished PR structure or contradicts the author's normal capitalization baseline. Do not flag genuine lowercase posts that keep plain, concrete phrasing. Fix suggestion: drop the forced slang padding and use the author's natural register.
2. **engagement-bait-hook**: Fires when a short post opens by teasing a routine update as a secret, contrarian hot take, or manifesto ('Nobody talks about...', 'Most people miss this...') instead of naming the concrete news or observation. Do not flag direct, concrete opening claims. Fix suggestion: lead with the concrete change, number, or observation.
3. **corporate-hype-wrapper**: Fires when a product update wraps concrete shipping facts in promotional fluff ('game-changing inflection point', 'redefining how teams work'). Do not flag concrete feature descriptions, links, or measured benchmarks. Fix suggestion: keep the shipped feature and numbers, and cut the promotional framing.
