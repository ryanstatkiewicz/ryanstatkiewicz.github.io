
// =====================================================
// CELL BEHAVIOR DASHBOARD
// =====================================================

const lines = [
    "MDA-MB-231",
    "U87",
    "HEK293T",
    "MCF10A"
];
const cellDescriptions = {
    "MDA-MB-231": "Breast Cancer Cells",
    "U87": "Brain Cancer Cells (Glioblastoma)",
    "HEK293T": "Transformed Human Kidney-Derived Cells",
    "MCF10A": "Non-Cancerous Breast Epithelial Cells"
};

function cellLabel(line) {
    return `${line} - ${cellDescriptions[line] || ""}`;
}
const colors = d3.scaleOrdinal()
    .domain(lines)
    .range([
        "#173F7A",
        "#A34A00",
        "#17652A",
        "#693678"
    ]);

const symbols = d3.scaleOrdinal()
    .domain(lines)
    .range([
        d3.symbolCircle,
        d3.symbolSquare,
        d3.symbolTriangle,
        d3.symbolDiamond
    ]);

const required = [
    "frame_t",
    "track_id",
    "IS_DIVISION",
    "position_x_t",
    "position_y_t"
];

const status = document.querySelector("#status");

let generation = 0;


// =====================================================
// DATA LOADING
// =====================================================

const num = v =>
    v == null ||
    String(v).trim() === "" ||
    !Number.isFinite(+v)
        ? null
        : +v;


function parse(text, line, name) {

    const rows = d3.csvParse(text);

    const missing = required.filter(
        c => !rows.columns.includes(c)
    );

    if (missing.length) {
        throw Error(
            `${name}: missing ${missing.join(", ")}`
        );
    }

    return {
        line,
        name,
        hasCell: rows.columns.includes("cell_id"),

        rows: rows.map(r => ({
            ...r,

            cell_line: line,

            field_id: `${line}/${name}`,

            frame_t: num(r.frame_t),

            track_id: num(r.track_id),

            position_x_t: num(r.position_x_t),

            position_y_t: num(r.position_y_t),

            IS_DIVISION:
                String(r.IS_DIVISION).toLowerCase() === "true"
        }))
    };
}


async function loadRemote() {

    const res = await fetch("data-files.json");

    if (!res.ok) {
        throw Error(
            "No data-files.json found. Select your GT folder or generate the manifest."
        );
    }

    const paths = await res.json();

    if (!Array.isArray(paths) || !paths.length) {
        throw Error(
            "The CSV manifest is empty. Select your GT folder or generate the manifest."
        );
    }

    return Promise.all(

        paths.map(async path => {

            const parts = path.split("/");

            const line = parts[1];

            if (
                parts[0] !== "GT" ||
                !lines.includes(line) ||
                parts.length !== 3
            ) {
                throw Error(`Invalid path: ${path}`);
            }

            const r = await fetch(
                parts.map(encodeURIComponent).join("/")
            );

            if (!r.ok) {
                throw Error(`Cannot load ${path}`);
            }

            return parse(
                await r.text(),
                line,
                parts[2]
            );
        })
    );
}


async function run(loader) {

    const id = ++generation;

    status.className = "";
    status.textContent = "Loading CSV files…";

    try {

        const fields = await loader();

        if (id !== generation) return;

        for (const line of lines) {

            if (!fields.some(f => f.line === line)) {
                throw Error(`No CSV files for ${line}`);
            }
        }

        render(fields);

        status.textContent = "Data loaded successfully.";

    } catch (e) {

        if (id !== generation) return;

        status.className = "error";
        status.textContent = e.message;
    }
}


// Local folder loading

document.querySelector("#folder")
    .addEventListener("change", e => {

        const files = [...e.target.files].filter(f =>
            /\.csv$/i.test(f.name) &&
            lines.includes(
                f.webkitRelativePath.split("/").at(-2)
            )
        );

        run(() => Promise.all(

            files.map(async f => parse(
                await f.text(),
                f.webkitRelativePath.split("/").at(-2),
                f.name
            ))
        ));
    });


// =====================================================
// CHART HELPERS
// =====================================================

function chart(id, x, y, xLabel, yLabel) {

    const W = 640;
    const H = 390;

    const m = {
        top: 20,
        right: 22,
        bottom: 65,
        left: 72
    };

    const w = W - m.left - m.right;
    const h = H - m.top - m.bottom;

    const root = d3.select(id);

    root.selectAll("*").remove();

    const svg = root.append("svg")
        .attr("viewBox", `0 0 ${W} ${H}`)
        .attr("role", "img")
        .attr("aria-label", `${yLabel} by ${xLabel}`);

    const g = svg.append("g")
        .attr(
            "transform",
            `translate(${m.left},${m.top})`
        );

    x.range([0, w]);
    y.range([h, 0]);

    g.append("g")
        .attr("transform", `translate(0,${h})`)
        .call(d3.axisBottom(x).ticks(6));

    g.append("g")
        .call(d3.axisLeft(y).ticks(6));

    g.append("text")
        .attr("class", "axis-label")
        .attr("x", w / 2)
        .attr("y", h + 52)
        .attr("text-anchor", "middle")
        .text(xLabel);

    g.append("text")
        .attr("class", "axis-label")
        .attr("transform", "rotate(-90)")
        .attr("x", -h / 2)
        .attr("y", -54)
        .attr("text-anchor", "middle")
        .text(yLabel);

    return {
        root, svg, g, w, h, m, W, H
    };
}


function extent(rows, fn) {

    let [a, b] = d3.extent(rows, fn);

    if (a === undefined) {
        return [0, 1];
    }

    if (a === b) {
        return [a - 0.5, b + 0.5];
    }

    return [a, b];
}


function legend(root, counts, markers = false) {

    const l = root.append("div")
        .attr("class", "legend");

    for (const line of lines) {

        const s = l.append("span");

        s.append("svg")
            .attr("viewBox", "0 0 16 16")
            .append("path")
            .attr("transform", "translate(8,8)")
            .attr(
                "d",
                d3.symbol()
                    .type(
                        markers
                            ? symbols(line)
                            : d3.symbolSquare
                    )
                    .size(65)()
            )
            .attr("fill", colors(line));

        s.append("span")
                    .text(
            `${cellLabel(line)} (n=${(counts.get(line) || 0).toLocaleString()})`
                    );
    }
}


// =====================================================
// SCATTER PLOT AND HOVER TOOLTIPS
// =====================================================

function scatter(
    id,
    rows,
    failed = false,
    reference = rows
) {

    const x = d3.scaleLinear()
        .domain(extent(reference, d => d.position_x_t))
        .nice();

    const y = d3.scaleLinear()
        .domain(
            extent(reference, d => d.position_y_t)
                .reverse()
        )
        .nice();

    const c = chart(
        id,
        x,
        y,
        "X position",
        "Y position"
    );

    const canvas = c.root.insert("canvas", "svg")
        .attr("width", c.W)
        .attr("height", c.H)
        .style("position", "absolute")
        .style("inset", "0")
        .style("pointer-events", "none");

    c.root.style("position", "relative");

    const ctx = canvas.node().getContext("2d");

    ctx.translate(c.m.left, c.m.top);

    ctx.beginPath();
    ctx.rect(0, 0, c.w, c.h);
    ctx.clip();

    ctx.globalAlpha = failed ? 0.15 : 0.85;

    for (const line of lines) {

        ctx.fillStyle = colors(line);

        const symbol = d3.symbol()
            .type(
                failed
                    ? d3.symbolCircle
                    : symbols(line)
            )
            .size(failed ? 4 : 20)
            .context(ctx);

        for (const r of rows) {

            if (r.cell_line !== line) continue;

            ctx.save();

            ctx.translate(
                x(r.position_x_t),
                y(r.position_y_t)
            );

            ctx.beginPath();

            symbol();

            ctx.fill();

            ctx.restore();
        }
    }

    legend(
        c.root,
        d3.rollup(
            rows,
            v => v.length,
            d => d.cell_line
        ),
        !failed
    );

    // Tooltips only for the main scatter plot

    if (!failed) {

        const tree = d3.quadtree()
            .x(d => x(d.position_x_t))
            .y(d => y(d.position_y_t))
            .addAll(rows);

        const tip = document.querySelector("#tooltip");

        c.svg.on("pointermove", event => {

            const [px, py] = d3.pointer(
                event,
                c.g.node()
            );

            const r = tree.find(px, py, 9);

            if (
                !r ||
                px < 0 ||
                py < 0 ||
                px > c.w ||
                py > c.h
            ) {
                tip.hidden = true;
                return;
            }

           tip.textContent =
                `${r.cell_line}\n` +
                `${cellDescriptions[r.cell_line]}\n` +
                `Field: ${r.field_id.split("/").at(-1)}\n` +
                `Track: ${r.track_id}\n` +
                `Frame: ${r.frame_t}\n` +
                `X: ${r.position_x_t.toFixed(2)}\n` +
                `Y: ${r.position_y_t.toFixed(2)}\n` +
                `Division: ${r.IS_DIVISION}`;

            tip.hidden = false;

            tip.style.left = Math.min(
                event.clientX + 12,
                innerWidth - tip.offsetWidth - 8
            ) + "px";

            tip.style.top = Math.min(
                event.clientY + 12,
                innerHeight - tip.offsetHeight - 8
            ) + "px";

        }).on("pointerleave", () => {

            tip.hidden = true;
        });
    }
}


// =====================================================
// PROCESS DATA
// =====================================================

function render(fields) {

    const data = fields.flatMap(f => f.rows);

    const tracks = [];
    const events = [];

    for (const f of fields) {

        const groupedTracks = d3.group(

            f.rows.filter(r =>
                r.frame_t !== null &&
                r.track_id !== null
            ),

            r => r.track_id
        );

        for (const [id, rows] of groupedTracks) {

            const [first, last] = d3.extent(
                rows,
                r => r.frame_t
            );

            tracks.push({

                cell_line: f.line,

                field_id: `${f.line}/${f.name}`,

                track_id: id,

                first_frame: first,

                last_frame: last,

                observed_frames:
                    new Set(
                        rows.map(r => r.frame_t)
                    ).size,

                duration_frames: last - first + 1
            });
        }

        // Count unique division events

        const seen = new Set();

        let count = 0;

        for (const r of f.rows) {

            if (!r.IS_DIVISION) continue;

            const key = JSON.stringify([

                r.frame_t,

                f.hasCell &&
                r.cell_id != null &&
                r.cell_id !== ""
                    ? r.cell_id
                    : r.track_id
            ]);

            if (!seen.has(key)) {

                seen.add(key);
                count++;
            }
        }

        if (f.rows.length) {

            events.push({

                cell_line: f.line,

                field_id: `${f.line}/${f.name}`,

                events: count
            });
        }
    }


    // =================================================
    // DATASET SUMMARY TABLE
    // =================================================

   const summary = lines.map(line => ({

    cell_line: line,

    cell_type: cellDescriptions[line],

        fields: fields.filter(
            f => f.line === line
        ).length,

        observations: data.filter(
            r => r.cell_line === line
        ).length,

        tracks: tracks.filter(
            r => r.cell_line === line
        ).length,

        division_events: d3.sum(

            events.filter(
                r => r.cell_line === line
            ),

            r => r.events
        )
    }));

    document.querySelector("#field-count")
        .textContent = fields.length;

    const table = d3.select("#summary");

    table.selectAll("*").remove();

    const keys = Object.keys(summary[0]);

    table.append("thead")
        .append("tr")
        .selectAll("th")
        .data(keys)
        .join("th")
        .text(d => d.replaceAll("_", " "));

    table.append("tbody")
        .selectAll("tr")
        .data(summary)
        .join("tr")
        .selectAll("td")
        .data(d => keys.map(k => d[k]))
        .join("td")
        .text(d =>
            typeof d === "number"
                ? d.toLocaleString()
                : d
        );


    // Download summary CSV

    const btn = document.querySelector("#download");

    btn.disabled = false;

    btn.onclick = () => {

        const url = URL.createObjectURL(

            new Blob(
                [d3.csvFormat(summary)],
                { type: "text/csv" }
            )
        );

        const a = document.createElement("a");

        a.href = url;
        a.download = "dataset_summary.csv";
        a.click();

        setTimeout(
            () => URL.revokeObjectURL(url),
            1000
        );
    };


    // =================================================
    // INTERACTIVE FILTERS
    // =================================================

    const valid = data.filter(r =>
        r.position_x_t !== null &&
        r.position_y_t !== null
    );

    const lineEl =
        document.querySelector("#line-filter");

    const fieldEl =
        document.querySelector("#field-filter");

    const frameEl =
        document.querySelector("#frame-filter");

    const frames = d3.extent(

        data.filter(r => r.frame_t !== null),

        r => r.frame_t
    );

    frameEl.min = frames[0] ?? 0;
    frameEl.max = frames[1] ?? 0;
    frameEl.value = frames[0] ?? 0;

    let duration = null;

    const key = r => JSON.stringify([
        r.field_id,
        r.track_id
    ]);

    const trackMap = new Map(
        tracks.map(t => [key(t), t])
    );

    const matches = r =>

        (
            lineEl.value === "all" ||
            r.cell_line === lineEl.value
        ) &&

        (
            fieldEl.value === "all" ||
            r.field_id === fieldEl.value
        );


    const durationMatch = r =>

        !duration ||

        (
            trackMap.has(key(r)) &&

            trackMap.get(key(r)).duration_frames
                >= duration[0] &&

            trackMap.get(key(r)).duration_frames
                < duration[1]
        );


    function options(el, values) {

        el.replaceChildren(

            ...values.map(
                ([v, l]) => new Option(l, v)
            )
        );
    }


            options(lineEl, [
            ["all", "All cell lines"],
            ...lines.map(l => [l, cellLabel(l)])
        ]);


    function fieldsMenu() {

        options(fieldEl, [

            ["all", "All fields"],

            ...fields.filter(f =>

                lineEl.value === "all" ||
                f.line === lineEl.value

            ).map(f => [

                `${f.line}/${f.name}`,

                `${f.line} / ${f.name}`
            ])
        ]);
    }

    fieldsMenu();


    // Group positions by frame for faster filtering

    const byFrame = d3.group(
        valid,
        r => r.frame_t
    );


    function positions() {

        const frame = +frameEl.value;

        document.querySelector("#tooltip")
            .hidden = true;

        document.querySelector("#frame-value")
            .textContent = frame;

        document.querySelector("#scatter-title")
            .textContent =
                `Cell Positions at Frame ${frame}`;

        const selectedRows =

            (byFrame.get(frame) || []).filter(r =>

                matches(r) &&
                durationMatch(r)
            );

        scatter(
            "#scatter",
            selectedRows,
            false,
            valid
        );
    }


    function update() {

        document.querySelector("#tooltip")
            .hidden = true;

        positions();

        document.querySelector("#selection")
            .textContent = duration

                ? `Duration filter: ${
                    Math.ceil(duration[0])
                }–${
                    Math.ceil(duration[1]) - 1
                } frames (click bin again to clear)`

                : "All track durations";

        drawCharts();
    }


    // Cell-line dropdown

    lineEl.onchange = () => {

        fieldsMenu();

        duration = null;

        update();
    };


    // Field dropdown

    fieldEl.onchange = () => {

        duration = null;

        update();
    };


    // Frame slider

    frameEl.oninput = positions;


    // Reset button

    document.querySelector("#reset")
        .onclick = () => {

            lineEl.value = "all";

            fieldsMenu();

            frameEl.value = frames[0] ?? 0;

            duration = null;

            update();
        };


    document.querySelector("#filters")
        .hidden = false;


    // Failed scatter plot remains unfiltered

    scatter("#failed-scatter", valid, true);


    // =================================================
    // LINKED DASHBOARD CHARTS
    // =================================================

    function drawCharts() {

        const selectedTracks =
            tracks.filter(matches);

        const selectedEvents =
            events.filter(matches);

        const filteredSummary = summary.map(d => ({

            ...d,

            division_events: d3.sum(

                selectedEvents.filter(e =>
                    e.cell_line === d.cell_line
                ),

                e => e.events
            )
        }));


        // =============================================
        // CELL DIVISION BAR CHART
        // =============================================

        let x = d3.scaleBand()
            .domain(lines)
            .padding(0.28);

        let y = d3.scaleLinear()
            .domain([
                0,
                d3.max(
                    filteredSummary,
                    d => d.division_events
                ) || 1
            ])
            .nice();

        let c = chart(
            "#bars",
            x,
            y,
            "Cell line",
            "Division events"
        );

        c.g.selectAll("rect")
            .data(filteredSummary)
            .join("rect")

            .attr("x", d => x(d.cell_line))

            .attr("y", d => y(d.division_events))

            .attr("width", x.bandwidth())

            .attr(
                "height",
                d => c.h - y(d.division_events)
            )

            .attr("fill", d => colors(d.cell_line))

            .style("cursor", "pointer")

            .attr("tabindex", 0)

            .on("click keydown", (event, d) => {

                if (
                    event.type === "keydown" &&
                    !["Enter", " "].includes(event.key)
                ) {
                    return;
                }

                event.preventDefault();

                lineEl.value =

                    lineEl.value === d.cell_line

                        ? "all"

                        : d.cell_line;

                lineEl.onchange();
            })

            .append("title")
            .text(d =>
                `${cellLabel(d.cell_line)}\nDivision Events: ${d.division_events}`
            );

        // Division count labels

        c.g.selectAll(".count")
            .data(filteredSummary)
            .join("text")

            .attr(
                "x",
                d => x(d.cell_line) + x.bandwidth() / 2
            )

            .attr(
                "y",
                d => y(d.division_events) - 5
            )

            .attr("text-anchor", "middle")

            .attr("font-size", 12)

            .text(d => d.division_events);


        // =============================================
        // TRACK DURATION HISTOGRAM
        // =============================================

        const domain = extent(
            tracks,
            d => d.duration_frames
        );

        const step =
            (domain[1] - domain[0]) / 35;

        const bins = lines.map(line => ({

            line,

            bins: d3.bin()

                .domain(domain)

                .thresholds(

                    d3.range(1, 35).map(
                        i => domain[0] + i * step
                    )
                )(

                    selectedTracks

                        .filter(
                            t => t.cell_line === line
                        )

                        .map(
                            t => t.duration_frames
                        )
                )
        }));

        x = d3.scaleLinear()
            .domain(domain);

        y = d3.scaleLinear()
            .domain([

                0,

                d3.max(
                    bins,
                    b => d3.max(
                        b.bins,
                        d => d.length
                    )
                ) || 1
            ])
            .nice();

        c = chart(
            "#hist",
            x,
            y,
            "Duration (frames)",
            "Number of tracks"
        );


        // Histogram outlines for each cell line

        for (const b of bins) {

            const pts = [

                [domain[0], 0],

                ...b.bins.flatMap(d => [

                    [d.x0, d.length],

                    [d.x1, d.length]
                ]),

                [domain[1], 0]
            ];

            c.g.append("path")

                .attr(
                    "d",

                    d3.line()
                        .x(d => x(d[0]))
                        .y(d => y(d[1]))(pts)
                )

                .attr("fill", "none")

                .attr("stroke", colors(b.line))

                .attr("stroke-width", 2);
        }

        legend(

            c.root,

            d3.rollup(
                selectedTracks,
                v => v.length,
                d => d.cell_line
            )
        );


        // Clickable histogram duration ranges

        const hist = c;

        for (
            const [i, b] of bins[0].bins.entries()
        ) {

            const end =

                i === bins[0].bins.length - 1

                    ? b.x1 + 1

                    : b.x1;

            hist.g.append("rect")

                .attr("x", x(b.x0))

                .attr(
                    "width",
                    Math.max(
                        1,
                        x(b.x1) - x(b.x0)
                    )
                )

                .attr("height", hist.h)

                .attr(

                    "fill",

                    duration &&
                    duration[0] === b.x0

                        ? "#173F7A"

                        : "transparent"
                )

                .attr("fill-opacity", 0.15)

                .style("cursor", "pointer")

                .on("click", () => {

                    duration =

                        duration &&
                        duration[0] === b.x0

                            ? null

                            : [b.x0, end];

                    update();
                })

                .append("title")

                .text(

                    bins.map(g =>

                        `${g.line}: ${
                            g.bins[i].length
                        } tracks`

                    ).join("\n")
                );
        }


        // =============================================
        // DIVISION EVENTS BOX PLOT
        // =============================================

        x = d3.scaleBand()
            .domain(lines)
            .padding(0.45);

        y = d3.scaleLinear()
            .domain([

                0,

                d3.max(
                    selectedEvents,
                    d => d.events
                ) || 1
            ])
            .nice();

        c = chart(
            "#box",
            x,
            y,
            "Cell line",
            "Division events per field"
        );

        for (const line of lines) {

            const a = selectedEvents

                .filter(d => d.cell_line === line)

                .map(d => d.events)

                .sort(d3.ascending);

            if (!a.length) continue;

            const q1 =
                d3.quantileSorted(a, 0.25);

            const med =
                d3.quantileSorted(a, 0.5);

            const q3 =
                d3.quantileSorted(a, 0.75);

            const iqr = q3 - q1;

            const lo = a.find(
                v => v >= q1 - 1.5 * iqr
            );

            const hi = a.findLast(
                v => v <= q3 + 1.5 * iqr
            );

            const left = x(line);

            const bw = x.bandwidth();

            const mid = left + bw / 2;


            // Helper for whiskers and median line

            const seg = (x1, x2, y1, y2) =>

                c.g.append("line")

                    .attr("x1", x1)

                    .attr("x2", x2)

                    .attr("y1", y(y1))

                    .attr("y2", y(y2))

                    .attr("stroke", "#263442");


            // Whiskers

            seg(mid, mid, lo, hi);

            seg(
                mid - bw / 4,
                mid + bw / 4,
                lo,
                lo
            );

            seg(
                mid - bw / 4,
                mid + bw / 4,
                hi,
                hi
            );


            // Interquartile box

            c.g.append("rect")

                .attr("x", left)

                .attr("width", bw)

                .attr("y", y(q3))

                .attr(
                    "height",
                    Math.max(1, y(q1) - y(q3))
                )

                .attr("fill", colors(line))

                .attr("fill-opacity", 0.6)

                .attr("stroke", "#263442")

                .append("title")

                .text(
                    `Q1: ${q1}; Median: ${med}; Q3: ${q3}`
                );


            // Median

            seg(left, left + bw, med, med);


            // Outliers

            for (
                const v of a.filter(
                    v => v < lo || v > hi
                )
            ) {

                c.g.append("circle")

                    .attr("cx", mid)

                    .attr("cy", y(v))

                    .attr("r", 3)

                    .attr("fill", "none")

                    .attr("stroke", "#263442");
            }
        }
    }


    // Initial dashboard render

    update();


    // =================================================
    // FAILED PROTOTYPE: INDIVIDUAL TRACK DURATIONS
    // =================================================

    const top = tracks

        .slice()

        .sort(
            (a, b) =>
                b.duration_frames - a.duration_frames
        )

        .slice(0, 200);

    let x = d3.scaleLinear()
        .domain([0, top.length || 1]);

    let y = d3.scaleLinear()
        .domain([

            0,

            d3.max(
                top,
                d => d.duration_frames
            ) || 1
        ])
        .nice();

    let c = chart(

        "#failed-tracks",

        x,

        y,

        "Individual tracks (too many labels)",

        "Duration (frames)"
    );

    c.g.selectAll("rect")

        .data(top)

        .join("rect")

        .attr("x", (d, i) => x(i))

        .attr("width", c.w / (top.length || 1))

        .attr("y", d => y(d.duration_frames))

        .attr(
            "height",
            d => c.h - y(d.duration_frames)
        )

        .attr("fill", "#377eb8");
}


// =====================================================
// START DASHBOARD
// =====================================================

run(loadRemote);
