# Cell Behavior Dashboard (D3.js)

Keep your existing GT folder next to index.html. Copy these files to your GitHub repository root. No Python is needed.

For automatic loading on GitHub Pages, run `node make-manifest.js` once in the repository root (requires Node.js), then commit the generated data-files.json along with the other files. Alternatively, edit data-files.json manually to list every CSV path, for example `"GT/U87/example.csv"` (replace example.csv with actual names). The included manifest is empty because the original CSV files were not supplied.

For a quick local preview, open index.html and select the GT folder using the folder picker. D3 is loaded from a CDN, so an internet connection is needed. For automatic CSV fetching locally, serve the folder with a static HTTP server rather than opening the HTML via file://.

On GitHub, go to Settings > Pages, choose Deploy from a branch, select your branch and / (root), and save.

The dashboard recreates the four main plots and both failed prototypes, and offers a CSV summary download. Scatter marks use Canvas with D3 scales and symbols for performance. Other charts use SVG. The original CSVs are not included.
