---
content-type: reference-data
lang: en
updated: 2026-12-14
version: 1.4.0
---

# Ask an agent to clarify export times on a web page

[Review a rendered page](https://dislop.com/web/) at 390 and 1440 pixels. For a trusted local preview, run `npx --yes dislop@1.4.0 web http://localhost:3000/` in a project with Playwright and Chromium or Chrome.

> Keep the row count next to the 12-minute limit so readers know when it applies. If the agent can’t verify the support email address, have it ask for the address separately.

## 1. Check the original HTML

Save the example as `index.html` and open it in the [workbench](https://dislop.com/#workbench).

**Before**

```html
<p>It is worth noting that CSV exports can take up to 12 minutes for workspaces with more than 500,000 rows.</p><p>Support: [insert email].</p>
```

The workbench flags the empty support address as a defect. It also suggests dropping the opening phrase so readers get to the export time sooner.

## 2. Tell the agent what to keep

Give your agent access to `index.html` and ask it to run dislop. The agent edits a copy using the findings and applies suggestions that fit the page.

“Revise the CSV export instructions with dislop. Keep the row threshold and the maximum wait. Add the support address only if you can cite an approved source. Otherwise, ask for it separately in your reply. Save the edited HTML as `revised.html` and check it against the original.”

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
npx --yes dislop@1.4.0 check revised.html --no-llm
npx --yes dislop@1.4.0 verify index.html revised.html
```

In this example, `check` reports no defects and `verify` passes. Neither check confirms the support address.

## 4. Confirm the address before publishing

Suppose support provides two addresses, one for billing and one for failed exports. Identify which problem this page helps the reader solve. Ask the agent to use the address for that problem.

Compare the address on the page with the one supplied by support. Only then mark the open question as resolved.

## Frequently asked questions

### Can I publish the page if the check passes?

The address is still missing. A clean check means the placeholder is gone. If readers need a way to contact support, confirm the address, add it and preview the page again.

### Does the workbench send my HTML to the agent?

No. You decide where to paste the instructions. Only give the agent access to files you’re allowed to share.

## Further reading

- [Impeccable UI review tools](https://github.com/pbakaus/impeccable)
