---
slug: "fix-ai-slop-web-ui"
lang: "en"
title: "Ask an agent to clarify export times on a web page"
navTitle: "Fix AI Slop in Web UI"
description: "Show an agent how to keep the 12-minute limit for CSV exports from workspaces with more than 500,000 rows. Check the support address before publishing."
summary: "Keep the row count next to the 12-minute limit so readers know when it applies. If the agent can’t verify the support email address, have it ask for the address separately."
category: "UI & Visual Craft"
published: "2026-11-23"
updated: "2026-12-12"
readingMinutes: 2
keywords: ["web copy", "agent instructions", "HTML review", "CSV export time"]
relatedRules: ["unfilled-placeholder", "en-throat-clearing-opener"]
relatedGuides: ["what-is-ai-slop", "deslop-pptx-docx", "agent-cli-mcp-tutorial"]
sources: ["pbakaus-impeccable"]
faqs:
  - q: "Can I publish the page if the check passes?"
    a: "The address is still missing. A clean check means the placeholder is gone. If readers need a way to contact support, confirm the address, add it and preview the page again."
  - q: "Does the workbench send my HTML to the agent?"
    a: "No. You decide where to paste the instructions. Only give the agent access to files you’re allowed to share."
---

## 1. Check the original HTML

Save the example as `index.html` and open it in the [workbench](https://dislop.com/#workbench).

**Before**

```html
<p>It is worth noting that CSV exports can take up to 12 minutes for workspaces with more than 500,000 rows.</p><p>Support: [insert email].</p>
```

The workbench flags the empty support address as a defect. It also suggests dropping the opening phrase so readers get to the export time sooner.

## 2. Tell the agent what to keep

Click “Copy instructions for your agent”. This copies the file name, issue locations and editing notes. The clipboard won’t include the HTML. Paste the notes into a chat with an agent that can read `index.html` and add this request.

“Start with CSV exports. Keep the row threshold and the maximum wait. Add the support address only if you can cite an approved source. Otherwise, ask for it separately in your reply. Save the edited HTML as `revised.html`.”

**After**

```html
<p>CSV exports can take up to 12 minutes for workspaces with more than 500,000 rows.</p>
```

**Question for the editor**

Which support address should appear on this page, and where can I verify it?

## 3. Read the page on a phone

Preview `revised.html` at phone width. Check that the whole sentence fits. The estimate applies only to workspaces with more than 500,000 rows. Exactly 500,000 falls outside that range. “Up to” means an export can finish sooner.

Recheck the file in the workbench or run the CLI locally. The first `npx` call may download dislop.

```bash
npx --yes dislop@1.3.8 check revised.html --no-llm
npx --yes dislop@1.3.8 verify index.html revised.html
```

In this example, `check` reports no defects and `verify` passes. Neither check confirms the support address.

## Appendix · Troubleshoot a report link

If “Open report” [takes you to the top of the page](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a), look for `href="#"`. Run `npx --yes dislop@1.3.8 check index.html --no-llm` in the page folder. `placeholder-dead-link` flags the placeholder. If `./report.html` triggers `broken-local-link`, check the path and the file.

Press `Tab` to focus the link and `Enter` to open the report. In the [video example](https://dislop.com/assets/demos/ui-slop-en-v3.mp4), the report shows 18 ms. If a [button](https://www.w3.org/WAI/ARIA/apg/patterns/button/) reveals results on the page, try `Enter` and `Space`.
