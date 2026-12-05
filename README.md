# info

A simple page with information about me.

To run it locally:

```bash
python -m http.server 8080
```

The `<link>` and `<script>` tags carry `?v=N`. Bump it whenever you touch CSS
or JS or the browser will keep serving the old version. The same number lives
in `ASSET_VERSION`, at the top of `script.js`.

The activity graph and the GitHub numbers (stars, downloads) are refreshed
every day by `.github/workflows/activity.yml`, which runs
`tools/gen_snake.mjs` and `tools/gen_stats.mjs` and commits the result.
Pull before pushing. To refresh them by hand:

```bash
cd tools && npm ci && node gen_snake.mjs && node gen_stats.mjs
```
