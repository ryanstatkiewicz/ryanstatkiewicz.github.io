
# AI Prompt History and Responses

**CPSC 4030 | Cell Behavior Dashboard | Milestone 5**  
**Undergraduate Group 3 | December 10, 2026**

## AI Tool and Model Disclosure

OpenAI's ChatGPT was used as a supplementary development tool throughout the design and implementation of the Cell Behavior Dashboard. Assistance included data organization, code generation, visualization implementation, interactive functionality, debugging, and interface refinement.

- **AI Tool:** OpenAI ChatGPT
- **Model:** GPT-6.2 for the current documentation session. Model versions used during earlier development sessions were not consistently recorded.
- **Implementation Technologies:** Python, JavaScript, D3.js v7, d3-hexbin, HTML, and CSS.

The following register documents 15 project-related prompts and summarizes the corresponding AI-generated outputs. Response summaries describe the technical recommendations and their application to the dashboard rather than reproducing complete source code or verbatim historical responses. Prompts marked with an asterisk should be identified as retrospective reconstructions if their original wording cannot be verified.

---

## Prompt History

### 1. Dataset Organization

**Prompt:**  
"the first 6 are MDA-MB-231 next 4 are U87, next 6 are HEK293T, and I have another group, MCF10A, to upload. the files are all in GT, and then each in a subfolder of their group, for example U87"

**AI Response (Summary):**  
Use `data-files.json` to load CSV files from `GT/<cell line>/<filename>`. Validate the expected columns and retain field identifiers so that tracks from different fields are not combined.

**Application:**  
The proposed data-loading structure was incorporated into `dashboard.js` to organize observations by cell line and microscopy field.

### 2. Frame-Zero Visual Encoding

**Prompt:**  
"make each cell position at frame 0 a different shape and also darker color"

**AI Response (Summary):**  
Encode frame-zero observations using dark, cell-line-specific symbols: circles for MDA-MB-231, squares for U87, triangles for HEK293T, and diamonds for MCF10A. These symbols identify categories rather than physical cell shapes.

**Application:**  
The proposed shape and color encodings were incorporated into the selected-field visualization. The colors were subsequently modified to reflect biological groupings.

### 3. Transition from Python to D3.js

**Prompt:**  
Transfer these python visualizations to do the same thing, but with javascript, using D3 and an index html.

**AI Response (Summary):**  
Implement the browser interface in `index.html` and the data processing and visualizations in `dashboard.js` using D3.js v7 and d3-hexbin. Load the existing CSV files through the manifest.

**Application:**  
AI-generated JavaScript and HTML provided an implementation framework for transitioning the Python prototypes into a browser-based dashboard suitable for GitHub Pages.

### 4. Prototype 2 Implementation

**Prompt:**  
update the dashboard and index html to give me these insights consistent with our prototype 2.

**AI Response (Summary):**  
Retain the five Prototype 2 views:

- Hexbin density maps.
- Normalized division rates with 95% bootstrap intervals.
- Cumulative track durations.
- Individual field rates with medians.
- Selected-field trajectories.

Link the views through cell-line and duration selections.

**Application:**  
The generated implementation was adapted to reflect the visualization alternatives selected during the project's design process. Earlier unsuccessful visualizations were replaced with the selected designs.

### 5. Track-Level Tooltips

**Prompt:**  
\*"add a hover tooltip on each cell track that shows the cell ID, cell line, and average speed"

**AI Response (Summary):**  
Attach hover handlers to trajectory segments to display cell ID, cell line, track ID, frame, and average linked-step speed. Calculate the mean Euclidean displacement per frame across valid consecutive-frame links within the lineage.

**Application:**  
The tooltip functionality was incorporated into the selected-field visualization. Average speed was expressed in coordinate units per frame rather than calibrated physical units because physical distance and time calibration were unavailable.

### 6. Interactive Track Isolation

**Prompt:**  
"make it so for selected field detail you only see the one track hovered over and it only does it by over a star. show all the lines. but when you click on a star make it be the only line you can see"

**AI Response (Summary):**  
Show all trajectories initially. Hovering displays information without changing visibility. Clicking a red division star isolates the associated lineage and hides unrelated trajectories and starting marks. Other stars remain faintly visible for switching selections.

**Application:**  
The initial hover-based interaction was revised to a click-based selection mechanism following additional user direction. This supports detailed lineage inspection while reducing visual clutter.

### 7. Track Selection Reset

**Prompt:**  
\*"add a button to reset the selection and bring back all the tracks after I click on a star"

**AI Response (Summary):**  
Add a Show All Tracks button that clears the selected track and restores trajectories and starting marks without clearing the other dashboard filters. Clicking empty space also restores the field.

**Application:**  
A dedicated reset control was incorporated into the selected-field visualization to allow users to return to the field overview without losing their broader dashboard selections.

### 8. Biological Color Grouping

**Prompt:**  
"make the cancer cells a similar color and the non cancer cells a similar color"

**AI Response (Summary):**  
Use dark red and burnt orange for the cancer models, and dark blue and teal for the other cell models. HEK293T is transformed, so the cool-colored group should not be labeled as normal healthy cells.

**Application:**  
The original categorical color palette was modified to communicate broader biological relationships through color similarity while preserving individual cell-line identities.

### 9. Visualization Legend

**Prompt:**  
\*"make a legend that explains the colors for cancer vs non cancer cells and the shapes for the frame 0 positions"

**AI Response (Summary):**  
Add a legend identifying the four cell lines, their warm or cool hues, and their frame-zero symbols. Explain that red stars represent division events and retain a separate sequential scale for trajectory time.

**Application:**  
The legend was incorporated into the HTML interface to clarify categorical and temporal visual encodings and improve consistency across the dashboard.

### 10. Cell-Line Filtering

**Prompt:**  
\*"add a dropdown filter so I can switch between the cell lines or view all of them at once"

**AI Response (Summary):**  
Add a cell-line dropdown with an All Cell Lines option and individual categories. Synchronize it with division-bar selections and update the available field options and coordinated views.

**Application:**  
The dropdown was integrated into the dashboard's existing selection state, providing an additional method of filtering the visualizations.

### 11. Chart Titles and Measurement Units

**Prompt:**  
\*"label the axes with units and add a title to each chart"

**AI Response (Summary):**  
Provide descriptive titles for the five views. Label spatial axes in coordinate units, duration in frames, cumulative frequency in percent, and division rates per 1,000 cell-frames. Avoid unsupported physical units.

**Application:**  
Chart titles and axis labels were standardized to improve interpretability and accurately communicate the measurements represented by each visualization.

### 12. Compact Dashboard Layout

**Prompt:**  
"keep everything but make it small enough that it all fits on one screen"

**AI Response (Summary):**  
Use four density panels across the top and four remaining views in a compact row below. Reduce spacing and use viewport-relative chart heights. Exact single-screen fit depends on the display.

**Application:**  
The original dashboard layout was modified using CSS grids, reduced panel spacing, and smaller chart dimensions. The five primary visualizations and their interactive functionality were retained.

### 13. Tooltip Debugging

**Prompt:**  
\*"fix the bug where the tooltip stays on screen after I move the mouse away"

**AI Response (Summary):**  
Hide tooltips on pointer exit, window blur, resize, scroll, visibility changes, and filter updates. Disable pointer interaction on hidden trajectory segments so invisible marks cannot trigger tooltips.

**Application:**  
Additional event handlers were incorporated into `dashboard.js` to address persistent tooltips and prevent hidden marks from interfering with user interactions.

### 14. Logarithmic Duration Scale and Interface Simplification

**Prompt:**  
"remove the summary statistics at the top, make the graph 3 based on logarithm"

**AI Response (Summary):**  
Remove the top summary statistics and use a base-10 logarithmic horizontal scale for Graph 3, starting at one frame. Keep cumulative percentages linear and provide a linear/logarithmic toggle. Convert brush positions back to durations using the active scale.

**Application:**  
The summary statistics were removed to reduce interface clutter. The cumulative duration visualization was modified to emphasize shorter track durations while preserving the original data values. A scale toggle was retained to support comparisons between linear and logarithmic representations.

### 15. Responsive Dashboard Design

**Prompt:**  
\*"make the charts resize with the window so the layout doesn't break"

**AI Response (Summary):**  
Use responsive CSS grids, viewport-relative heights, and SVG viewBox scaling. At narrower widths, switch to two or one column to preserve readability rather than forcing all views into one screen.

**Application:**  
Responsive layout rules were incorporated into `index.html` to accommodate different browser dimensions and maintain chart accessibility across screen sizes.

---

## Application and Modification of AI-Generated Outputs

AI-generated outputs were used primarily to support the technical implementation and iterative refinement of the dashboard. Generated HTML, CSS, and JavaScript were incorporated into the project files, with subsequent revisions directed by the project's visualization objectives and selected Prototype 2 designs.

The development process involved multiple iterations rather than the acceptance of a single AI-generated solution. Modifications included:

- Replacing unsuccessful visualization approaches.
- Normalizing division measurements.
- Introducing coordinated filtering.
- Revising trajectory selection behavior.
- Refining categorical color encodings.
- Implementing logarithmic duration scaling.
- Improving tooltip functionality.
- Simplifying the dashboard layout.
- Introducing responsive chart sizing.

The original ground truth microscopy datasets served as the source of the visualized measurements. AI assistance supported the processing, aggregation, and presentation of these data rather than generating synthetic biological observations.

## Verification and Academic Responsibility

AI-generated recommendations and code are not treated as independently validated scientific findings. The project group remains responsible for reviewing the implementation, verifying calculations and interactive behavior, and ensuring that the final visualizations accurately represent the underlying datasets.

In particular, the following limitations were considered:

- Division rates describe observed events per 1,000 cell-frames rather than intrinsic biological growth rates.
- Track durations do not necessarily represent individual cell lifespans.
- Movement measurements are reported in dataset coordinate units per frame rather than calibrated physical units.
- Spatial density maps aggregate observations from independent microscopy fields.
- Bootstrap intervals are estimates based on the available microscopy fields.

This disclosure documents the role of AI assistance in the development process and distinguishes generated technical recommendations from the project's underlying data, design decisions, and scientific interpretation.
