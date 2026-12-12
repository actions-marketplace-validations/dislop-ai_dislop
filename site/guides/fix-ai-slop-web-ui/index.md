---
content-type: reference-data
lang: en
updated: 2026-12-12
version: 1.3.8
---

# Fix a broken report link in AI-generated HTML

> If “Open report” takes you back to the top of the page, check where the link points. Link to the actual report or remove the link until the report is ready.

A page says a query took 18 ms. The reader clicks “Open report” to check the number and stays on the same page.

## 1. Reproduce the broken link

Save this line as `index.html` in an empty folder. Open it in a browser and click the link.

```html
<a href="#">Open report</a>
```

The [`#` in this link](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/a) points to the top of this page. Run this command in the same folder. The first run may download dislop.

```bash
npx --yes dislop@1.3.8 check index.html --no-llm
```

Look for `placeholder-dead-link` on line 1. The command exits with code `1`.

## 2. Point to the report file

Replace the line in `index.html` and run the same command again.

```html
<a href="./report.html">Open report</a>
```

Now you get `broken-local-link` and exit code `1`. The file is still missing. Save this sample as `report.html` beside `index.html`.

```html
<h1>Query benchmark</h1><p>18 ms</p>
```

Run the check again. This example now exits with code `0`. Reload `index.html`, press `Tab` to focus the link and press `Enter`. Check that the report opens and shows 18 ms.

[![The query took 18 ms. The corrected link opens the benchmark report.](https://dislop.com/assets/demos/ui-slop-en-v3-poster.png)](https://dislop.com/assets/demos/ui-slop-en-v3.mp4)

## 3. Test what readers can do

To reveal results on the same page, use a [button](https://www.w3.org/WAI/ARIA/apg/patterns/button/). In our test, a “Show results” button passed the static check both with and without a click handler. Focus the button, press `Enter` or `Space` and check that the result appears.

Open the page on a phone. Check that the number and its unit stay together. If extra padding pushes “ms” onto a line of its own, try removing one wrapper and check again.

## Frequently asked questions

### Can the browser workbench tell if the report file exists?

The browser workbench catches the # placeholder in this example. If you open only index.html in the workbench, it cannot see whether report.html exists beside it. Run the CLI in that folder to check the file path.

### Do I need to remove gradients and rounded corners?

Keep them if the result is easy to read. If part of the number disappears against a gradient, try a solid background behind the number and check again.

## Further reading

- [Impeccable UI review tools](https://github.com/pbakaus/impeccable)
