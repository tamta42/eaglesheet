# eaglesheet

**Fund two** is a five-minute decision game. You lead data for an invented hotel
group. Six AI projects want money. Ask staff up to six questions, fund two, then
see which tools people still use a year later.

The rule behind it: a tool lasts when someone owns the job and can fix a wrong
answer. The hotel and its figures are invented.

## Pages

- `/`: the game, one self-contained page in `src/home.html`
- `/tools`: the earlier data toolkit, eight browser tools for SQL, CSV, JSON and lists.
  Each keeps its address, such as `/scaffold` and `/lint`. Inputs never leave the page.

## Run

```sh
npm test
npx wrangler dev
```

## Release

Push to `main`. Cloudflare runs the tests, then puts it live. Undo with `git revert` and
push. Keep `"keep_names": false` in `wrangler.jsonc`: without it all eight tools break in
the browser while the tests still pass, so try one tool in a browser after any change.

The toolkit in `src/tools.js` was recovered from the deployed Worker. Its earlier
TypeScript source is on the branch `toolkit-2026-07`.
