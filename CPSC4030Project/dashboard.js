
// =====================================================
// CELL BEHAVIOR DASHBOARD
// CPSC 4030 - USE CASE 1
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
    "HEK293T": "Transformed Kidney-Derived Cells",
    "MCF10A": "Non-Tumorigenic Breast Epithelial Cells"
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

const $ = selector => document.querySelector(selector);

const fmt = d3.format(",.0f");

const decimal = d3.format(",.2f");

let generation = 0;


// =====================================================
// DATA LOADING
// =====================================================

function num(value) {

    if (
        value == null ||
        String(value).trim() === "" ||
        !Number.isFinite(+value)
    ) {
        return null;
    }

    return +value;
}


function parse(text, line, name) {

    const rows = d3.csvParse(text);

    const missing = required.filter(
        column => !rows.columns.includes(column)
    );

    if (missing.length) {

        throw Error(
            `${name}: missing ${missing.join(", ")}`
        );

    }

    return {

        line,

        name,

        field_id: `${line}/${name}`,

        rows: rows.map(r => ({

            cell_line: line,

            field_id: `${line}/${name}`,

            frame_t: num(r.frame_t),

            track_id:
                String(r.track_id ?? "").trim() || null,

            cell_id:
                String(r.cell_id ?? "").trim() || null,

            position_x_t: num(r.position_x_t),

            position_y_t: num(r.position_y_t),

            IS_DIVISION: ["true", "1", "yes"].includes(
                String(r.IS_DIVISION).trim().toLowerCase()
            )

        }))

    };

}


async function loadRemote() {

    const response = await fetch("data-files.json");

    if (!response.ok) {

        throw Error(
            "Unable to load data-files.json."
        );

    }

    const paths = await response.json();

    if (!Array.isArray(paths) || !paths.length) {

        throw Error("The CSV manifest is empty.");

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

                throw Error(`Invalid data path: ${path}`);

            }

            const response = await fetch(

                parts.map(encodeURIComponent).join("/")

            );

            if (!response.ok) {

                throw Error(`Cannot load ${path}`);

            }

            return parse(

                await response.text(),

                line,

                parts[2]

            );

        })

    );

}


async function run(loader) {

    const id = ++generation;

    status.className = "";

    status.textContent = "Loading CSV files...";

    try {

        const fields = await loader();

        if (id !== generation) return;

        for (const line of lines) {

            if (!fields.some(f => f.line === line)) {

                throw Error(`No CSV files found for ${line}`);

            }

        }

        render(fields);

        status.textContent =
            `Successfully loaded ${fields.length} microscopy fields.`;

    } catch (error) {

        if (id !== generation) return;

        status.className = "error";

        status.textContent = error.message;

        console.error(error);

    }

}


$("#folder").addEventListener("change", event => {

    const files = [...event.target.files].filter(file =>

        /^GT_FLD_.*\.csv$/i.test(file.name) &&

        lines.includes(

            file.webkitRelativePath.split("/").at(-2)

        )

    );

    run(() => Promise.all(

        files.map(async file => parse(

            await file.text(),

            file.webkitRelativePath.split("/").at(-2),

            file.name

        ))

    ));

});


// =====================================================
// GENERAL HELPERS
// =====================================================

function trackKey(row) {

    return JSON.stringify([
        row.field_id,
        row.track_id
    ]);

}


function validPosition(row) {

    return row.position_x_t !== null &&
           row.position_y_t !== null;

}


function extent(rows, accessor) {

    let [min, max] = d3.extent(rows, accessor);

    if (min === undefined) {

        return [0, 1];

    }

    if (min === max) {

        return [min - 0.5, max + 0.5];

    }

    return [min, max];

}


function setText(selector, text) {

    $(selector).textContent = text;

}


function options(element, values) {

    element.replaceChildren(

        ...values.map(

            ([value, label]) => new Option(label, value)

        )

    );

}


function chart(id, x, y, xLabel, yLabel) {

    const W = 640;

    const H = 390;

    const margin = {
        top: 25,
        right: 25,
        bottom: 65,
        left: 78
    };

    const w = W - margin.left - margin.right;

    const h = H - margin.top - margin.bottom;

    const root = d3.select(id);

    root.selectAll("*").remove();

    const svg = root.append("svg")

        .attr("viewBox", `0 0 ${W} ${H}`)

        .attr("role", "img")

        .attr("aria-label", `${yLabel} by ${xLabel}`);

    const g = svg.append("g")

        .attr(
            "transform",
            `translate(${margin.left},${margin.top})`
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

        .attr("y", h + 50)

        .attr("text-anchor", "middle")

        .text(xLabel);

    g.append("text")

        .attr("class", "axis-label")

        .attr("transform", "rotate(-90)")

        .attr("x", -h / 2)

        .attr("y", -58)

        .attr("text-anchor", "middle")

        .text(yLabel);

    return {
        root, svg, g, w, h, margin, W, H
    };

}


function legend(root, counts, markers = false) {

    const container = root.append("div")

        .attr("class", "legend");

    for (const line of lines) {

        const item = container.append("span");

        item.append("svg")

            .attr("viewBox", "0 0 16 16")

            .append("path")

            .attr("transform", "translate(8,8)")

            .attr("d", d3.symbol()

                .type(
                    markers
                        ? symbols(line)
                        : d3.symbolSquare
                )

                .size(65)()

            )

            .attr("fill", colors(line));

        item.append("span")

            .text(

                `${cellLabel(line)} ` +

                `(n=${fmt(counts.get(line) || 0)})`

            );

    }

}


function showTooltip(event, text) {

    const tooltip = $("#tooltip");

    tooltip.textContent = text;

    tooltip.hidden = false;

    tooltip.style.left = Math.max(

        0,

        Math.min(

            event.clientX + 12,

            innerWidth - tooltip.offsetWidth - 8

        )

    ) + "px";

    tooltip.style.top = Math.max(

        0,

        Math.min(

            event.clientY + 12,

            innerHeight - tooltip.offsetHeight - 8

        )

    ) + "px";

}


function hideTooltip() {

    $("#tooltip").hidden = true;

}


// =====================================================
// CELL POSITION SCATTER PLOT
// =====================================================

function scatter(id, rows, reference = rows) {

    const x = d3.scaleLinear()

        .domain(extent(reference, d => d.position_x_t))

        .nice();

    const y = d3.scaleLinear()

        .domain(

            extent(reference, d => d.position_y_t).reverse()

        )

        .nice();

    const c = chart(

        id,

        x,

        y,

        "X position",

        "Y position"

    );

    c.root.style("position", "relative");

    const canvas = c.root.insert("canvas", "svg")

        .attr("width", c.W * 2)

        .attr("height", c.H * 2)

        .style("position", "absolute")

        .style("top", "0")

        .style("left", "0")

        .style("pointer-events", "none");

    const ctx = canvas.node().getContext("2d");

    ctx.scale(2, 2);

    ctx.translate(c.margin.left, c.margin.top);

    ctx.beginPath();

    ctx.rect(0, 0, c.w, c.h);

    ctx.clip();

    ctx.globalAlpha = 0.88;

    for (const line of lines) {

        ctx.fillStyle = colors(line);

        const symbol = d3.symbol()

            .type(symbols(line))

            .size(24)

            .context(ctx);

        for (const row of rows) {

            if (row.cell_line !== line) continue;

            ctx.save();

            ctx.translate(

                x(row.position_x_t),

                y(row.position_y_t)

            );

            ctx.beginPath();

            symbol();

            ctx.fill();

            ctx.restore();

        }

    }

    legend(

        c.root,

        d3.rollup(rows, v => v.length, d => d.cell_line),

        true

    );

    if (!rows.length) {

        c.g.append("text")

            .attr("x", c.w / 2)

            .attr("y", c.h / 2)

            .attr("text-anchor", "middle")

            .text("No observations match this selection.");

    }

    const tree = d3.quadtree()

        .x(d => x(d.position_x_t))

        .y(d => y(d.position_y_t))

        .addAll(rows);

    c.svg.on("pointermove", event => {

        const [px, py] = d3.pointer(

            event,

            c.g.node()

        );

        const row = tree.find(px, py, 9);

        if (

            !row ||

            px < 0 ||

            py < 0 ||

            px > c.w ||

            py > c.h

        ) {

            hideTooltip();

            return;

        }

        showTooltip(

            event,

            `${cellLabel(row.cell_line)}\n` +

            `Field: ${row.field_id.split("/").at(-1)}\n` +

            `Track ID: ${row.track_id ?? "Unknown"}\n` +

            `Frame: ${row.frame_t}\n` +

            `X position: ${decimal(row.position_x_t)}\n` +

            `Y position: ${decimal(row.position_y_t)}\n` +

            `Division: ${row.IS_DIVISION ? "Yes" : "No"}`

        );

    });

    c.svg.on("pointerleave", hideTooltip);

}


// =====================================================
// PROCESS AND AGGREGATE DATA
// =====================================================

function render(fields) {

    const data = fields.flatMap(f => f.rows);

    const tracks = [];

    const events = [];

    const movements = [];

    const valid = data.filter(validPosition);

    for (const field of fields) {

        const grouped = d3.group(

            field.rows.filter(row =>

                row.track_id !== null &&

                row.frame_t !== null

            ),

            row => row.track_id

        );

        for (const [id, rows] of grouped) {

            const [first, last] = d3.extent(

                rows,

                row => row.frame_t

            );

            tracks.push({

                cell_line: field.line,

                field_id: field.field_id,

                track_id: id,

                first_frame: first,

                last_frame: last,

                duration_frames: last - first + 1,

                observed_frames:

                    new Set(rows.map(r => r.frame_t)).size

            });


            // Calculate movement between consecutive frames.
            // Duplicate observations within a track/frame
            // are represented by their mean coordinates.

            const frameGroups = d3.group(

                rows.filter(validPosition),

                row => row.frame_t

            );

            const ordered = Array.from(

                frameGroups,

                ([frame, observations]) => ({

                    frame_t: frame,

                    position_x_t: d3.mean(
                        observations,
                        d => d.position_x_t
                    ),

                    position_y_t: d3.mean(
                        observations,
                        d => d.position_y_t
                    )

                })

            ).sort((a, b) => a.frame_t - b.frame_t);

            for (let i = 1; i < ordered.length; i++) {

                const previous = ordered[i - 1];

                const current = ordered[i];

                if (

                    current.frame_t - previous.frame_t !== 1

                ) continue;

                const dx =

                    current.position_x_t -

                    previous.position_x_t;

                const dy =

                    current.position_y_t -

                    previous.position_y_t;

                movements.push({

                    cell_line: field.line,

                    field_id: field.field_id,

                    track_id: id,

                    frame_t: current.frame_t,

                    displacement: Math.hypot(dx, dy)

                });

            }

        }


        // Deduplicate annotated division events within fields.

        const seen = new Set();

        for (const row of field.rows) {

            if (!row.IS_DIVISION) continue;

            if (row.frame_t === null) continue;

            const identity = row.cell_id ?? row.track_id;

            if (identity === null) continue;

            const key = JSON.stringify([

                row.frame_t,

                identity

            ]);

            seen.add(key);

        }

        events.push({

            cell_line: field.line,

            field_id: field.field_id,

            events: seen.size

        });

    }


    // =================================================
    // SUMMARY TABLE
    // =================================================

    const summary = lines.map(line => {

        const fieldCount = fields.filter(

            field => field.line === line

        ).length;

        const trackCount = tracks.filter(

            track => track.cell_line === line

        ).length;

        const divisionCount = d3.sum(

            events.filter(event => event.cell_line === line),

            event => event.events

        );

        return {

            cell_line: line,

            cell_type: cellDescriptions[line],

            fields: fieldCount,

            observations: data.filter(

                row => row.cell_line === line

            ).length,

            tracks: trackCount,

            division_events: divisionCount,

            divisions_per_field:

                fieldCount

                    ? divisionCount / fieldCount

                    : null,

            divisions_per_100_tracks:

                trackCount

                    ? divisionCount / trackCount * 100

                    : null

        };

    });

    setText("#field-count", fmt(fields.length));

    setText("#observation-count", fmt(data.length));

    setText("#track-count", fmt(tracks.length));

    setText("#division-count", fmt(

        d3.sum(events, d => d.events)

    ));

    const table = d3.select("#summary");

    table.selectAll("*").remove();

    const keys = Object.keys(summary[0]);

    table.append("thead")

        .append("tr")

        .selectAll("th")

        .data(keys)

        .join("th")

        .text(key => key.replaceAll("_", " "));

    table.append("tbody")

        .selectAll("tr")

        .data(summary)

        .join("tr")

        .selectAll("td")

        .data(row => keys.map(key => ({

            key,

            value: row[key]

        })))

        .join("td")

        .text(d => {

            if (d.value === null) return "N/A";

            if (typeof d.value !== "number") {

                return d.value;

            }

            return d.key.startsWith("divisions_per")

                ? decimal(d.value)

                : fmt(d.value);

        });

    const mostDivisions = d3.greatest(

        summary,

        d => d.division_events

    );

    const mostPerField = d3.greatest(

        summary,

        d => d.divisions_per_field

    );

    setText(

        "#dataset-insight",

        `The dataset contains ${fmt(data.length)} observations ` +

        `across ${fmt(fields.length)} microscopy fields and ` +

        `${fmt(tracks.length)} tracks. ` +

        `${mostDivisions.cell_line} has a highest total ` +

        `observed division count of ${fmt(mostDivisions.division_events)}. ` +

        `${mostPerField.cell_line} has a highest average ` +

        `division count per field of ` +

        `${decimal(mostPerField.divisions_per_field)}. ` +

        `These measurements describe different aspects ` +

        `of the dataset and should not be interpreted as ` +

        `direct biological growth rates.`

    );


    // Download summary CSV.

    $("#download").disabled = false;

    $("#download").onclick = () => {

        const url = URL.createObjectURL(

            new Blob(

                [d3.csvFormat(summary)],

                { type: "text/csv" }

            )

        );

        const link = document.createElement("a");

        link.href = url;

        link.download = "dataset_summary.csv";

        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);

    };


    // =================================================
    // INTERACTIVE FILTERS
    // =================================================

    const lineEl = $("#line-filter");

    const fieldEl = $("#field-filter");

    const frameEl = $("#frame-filter");

    const modeEl = $("#division-mode");

    const trackMap = new Map(

        tracks.map(track => [trackKey(track), track])

    );

    const byFrame = d3.group(

        valid.filter(row => row.frame_t !== null),

        row => row.frame_t

    );

    let duration = null;

    options(lineEl, [

        ["all", "All cell lines"],

        ...lines.map(line => [line, cellLabel(line)])

    ]);

    modeEl.value = "total";


    function matches(row) {

        return (

            lineEl.value === "all" ||

            row.cell_line === lineEl.value

        ) && (

            fieldEl.value === "all" ||

            row.field_id === fieldEl.value

        );

    }


    function durationMatch(row) {

        if (!duration) return true;

        const track = trackMap.get(trackKey(row));

        return track &&

            track.duration_frames >= duration[0] &&

            track.duration_frames < duration[1];

    }


    function fieldsMenu() {

        options(fieldEl, [

            ["all", "All fields"],

            ...fields.filter(field =>

                lineEl.value === "all" ||

                field.line === lineEl.value

            ).map(field => [

                field.field_id,

                `${field.line} / ${field.name}`

            ])

        ]);

    }


    function updateFrameRange(reset = false) {

        const selectedFields = fields.filter(field =>

            matches({

                cell_line: field.line,

                field_id: field.field_id

            })

        );

        let minimum = Infinity;

        let maximum = -Infinity;

        for (const field of selectedFields) {

            for (const row of field.rows) {

                if (row.frame_t === null) continue;

                minimum = Math.min(minimum, row.frame_t);

                maximum = Math.max(maximum, row.frame_t);

            }

        }

        if (!Number.isFinite(minimum)) minimum = 0;

        if (!Number.isFinite(maximum)) maximum = 0;

        const previous = +frameEl.value;

        frameEl.min = minimum;

        frameEl.max = maximum;

        frameEl.value = reset

            ? minimum

            : Math.max(

                minimum,

                Math.min(maximum, previous)

            );

    }

    fieldsMenu();

    updateFrameRange(true);


    // =================================================
    // SCATTER PLOT INSIGHTS
    // =================================================

    function positions() {

        hideTooltip();

        const frame = +frameEl.value;

        setText("#frame-value", frame);

        setText(

            "#scatter-title",

            `Cell Positions at Frame ${frame}`

        );

        const selected = (byFrame.get(frame) || []).filter(

            row => matches(row) && durationMatch(row)

        );

        scatter(

            "#scatter",

            selected,

            valid

        );

        if (!selected.length) {

            setText(

                "#scatter-insight",

                "No valid cell positions match the selected " +

                "frame and filters. Try another frame or reset."

            );

            return;

        }

        const counts = d3.rollups(

            selected,

            rows => rows.length,

            row => row.cell_line

        ).sort((a, b) => b[1] - a[1]);

        const largest = counts[0];

        const divisionFlags = selected.filter(

            row => row.IS_DIVISION

        ).length;

        const fieldCount = new Set(

            selected.map(row => row.field_id)

        ).size;

        setText(

            "#scatter-insight",

            `Frame ${frame} contains ${fmt(selected.length)} ` +

            `visible cell observations from ${fieldCount} ` +

            `microscopy field(s). ` +

            `${largest[0]} (${cellDescriptions[largest[0]]}) ` +

            `has ${fmt(largest[1])} visible observations. ` +

            `${fmt(divisionFlags)} displayed observations ` +

            `are marked as division-related. ` +

            `These counts describe the selected frame, ` +

            `not biological population growth.`

        );

    }


    // =================================================
    // DRAW LINKED CHARTS
    // =================================================

    function drawCharts() {

        const selectedTracks = tracks.filter(matches);

        const selectedEvents = events.filter(matches);

        const activeLines = lineEl.value === "all"

            ? lines

            : [lineEl.value];

        const filteredSummary = activeLines.map(line => {

            const lineEvents = selectedEvents.filter(

                event => event.cell_line === line

            );

            const lineTracks = selectedTracks.filter(

                track => track.cell_line === line

            );

            const total = d3.sum(

                lineEvents,

                event => event.events

            );

            return {

                cell_line: line,

                total,

                fields: lineEvents.length,

                tracks: lineTracks.length,

                perField: lineEvents.length

                    ? total / lineEvents.length

                    : null,

                perTrack: lineTracks.length

                    ? total / lineTracks.length * 100

                    : null

            };

        }).filter(row => row.fields > 0);

        drawDivisions(filteredSummary);

        drawHistogram(selectedTracks);

        drawBoxPlot(selectedEvents);

        drawMovement();

    }


    // =================================================
    // DIVISION BAR CHART
    // =================================================

    function drawDivisions(rows) {

        const mode = modeEl.value;

        const metric = {

            total: "total",

            field: "perField",

            track: "perTrack"

        }[mode];

        const label = {

            total: "Division events",

            field: "Divisions per field",

            track: "Divisions per 100 tracks"

        }[mode];

        const x = d3.scaleBand()

            .domain(rows.map(d => d.cell_line))

            .padding(0.28);

        const y = d3.scaleLinear()

            .domain([

                0,

                d3.max(rows, d => d[metric]) || 1

            ])

            .nice();

        const c = chart(

            "#bars",

            x,

            y,

            "Cell line",

            label

        );

        const available = rows.filter(

            row => row[metric] !== null

        );

        c.g.selectAll("rect")

            .data(available)

            .join("rect")

            .attr("x", d => x(d.cell_line))

            .attr("y", d => y(d[metric]))

            .attr("width", x.bandwidth())

            .attr("height", d => c.h - y(d[metric]))

            .attr("fill", d => colors(d.cell_line))

            .attr("tabindex", 0)

            .style("cursor", "pointer")

            .on("click keydown", (event, d) => {

                if (

                    event.type === "keydown" &&

                    !["Enter", " "].includes(event.key)

                ) return;

                event.preventDefault();

                lineEl.value =

                    lineEl.value === d.cell_line

                        ? "all"

                        : d.cell_line;

                fieldsMenu();

                duration = null;

                updateFrameRange();

                update();

            })

            .append("title")

            .text(d =>

                `${cellLabel(d.cell_line)}\n` +

                `Total divisions: ${fmt(d.total)}\n` +

                `Fields: ${d.fields}\n` +

                `Tracks: ${fmt(d.tracks)}\n` +

                `${label}: ${decimal(d[metric])}`

            );

        c.g.selectAll(".count")

            .data(available)

            .join("text")

            .attr(

                "x",

                d => x(d.cell_line) + x.bandwidth() / 2

            )

            .attr("y", d => y(d[metric]) - 7)

            .attr("text-anchor", "middle")

            .attr("font-size", 12)

            .text(d =>

                mode === "total"

                    ? fmt(d[metric])

                    : decimal(d[metric])

            );

        const highest = d3.greatest(

            available,

            d => d[metric]

        );

        if (!highest) {

            setText(

                "#division-insight",

                "No division measurements are available."

            );

            return;

        }

        const total = d3.sum(rows, d => d.total);

        setText(

            "#division-insight",

            `The selected fields contain ${fmt(total)} ` +

            `observed division events. ` +

            `${highest.cell_line} ` +

            `(${cellDescriptions[highest.cell_line]}) ` +

            `${available.length > 1 ? "has a highest" : "has a"} ` +

            `${label.toLowerCase()} value of ` +

            `${mode === "total" ? fmt(highest[metric]) : decimal(highest[metric])}. ` +

            `The selected measurement describes the observed ` +

            `dataset rather than an intrinsic biological division rate.`

        );

    }


    // =================================================
    // TRACK DURATION HISTOGRAM
    // =================================================

    function drawHistogram(selectedTracks) {

        const maximum = d3.max(

            tracks,

            d => d.duration_frames

        ) || 1;

        const binWidth = Math.max(

            1,

            Math.ceil(maximum / 35)

        );

        const upper = 1 + Math.ceil(

            maximum / binWidth

        ) * binWidth;

        const domain = [1, upper];

        const thresholds = d3.range(

            1 + binWidth,

            upper,

            binWidth

        );

        const bin = d3.bin()

            .domain(domain)

            .thresholds(thresholds);

        const distributions = lines.map(line => ({

            line,

            bins: bin(

                selectedTracks

                    .filter(t => t.cell_line === line)

                    .map(t => t.duration_frames)

            )

        }));

        const x = d3.scaleLinear()

            .domain(domain);

        const y = d3.scaleLinear()

            .domain([

                0,

                d3.max(

                    distributions,

                    group => d3.max(group.bins, b => b.length)

                ) || 1

            ])

            .nice();

        const c = chart(

            "#hist",

            x,

            y,

            "Track duration (frames)",

            "Number of tracks"

        );

        for (const group of distributions) {

            const points = [

                [domain[0], 0],

                ...group.bins.flatMap(b => [

                    [b.x0, b.length],

                    [b.x1, b.length]

                ]),

                [domain[1], 0]

            ];

            c.g.append("path")

                .attr("d",

                    d3.line()

                        .x(d => x(d[0]))

                        .y(d => y(d[1]))(points)

                )

                .attr("fill", "none")

                .attr("stroke", colors(group.line))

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


        // Clickable duration ranges.

        distributions[0].bins.forEach((b, i) => {

            c.g.append("rect")

                .attr("x", x(b.x0))

                .attr("y", 0)

                .attr("width",

                    Math.max(1, x(b.x1) - x(b.x0))

                )

                .attr("height", c.h)

                .attr("fill",

                    duration && duration[0] === b.x0

                        ? "#173F7A"

                        : "transparent"

                )

                .attr("fill-opacity", 0.15)

                .attr("tabindex", 0)

                .style("cursor", "pointer")

                .on("click keydown", event => {

                    if (

                        event.type === "keydown" &&

                        !["Enter", " "].includes(event.key)

                    ) return;

                    event.preventDefault();

                    duration =

                        duration && duration[0] === b.x0

                            ? null

                            : [b.x0, b.x1];

                    update();

                })

                .append("title")

                .text(

                    `${b.x0}-${b.x1 - 1} frames\n` +

                    distributions.map(group =>

                        `${group.line}: ` +

                        `${group.bins[i].length} tracks`

                    ).join("\n")

                );

        });

        if (!selectedTracks.length) {

            setText(

                "#duration-insight",

                "No tracks match the selected fields."

            );

            return;

        }

        const median = d3.median(

            selectedTracks,

            d => d.duration_frames

        );

        const longest = d3.max(

            selectedTracks,

            d => d.duration_frames

        );

        const filteredCount = selectedTracks.filter(

            durationMatch

        ).length;

        setText(

            "#duration-insight",

            `The selected fields contain ${fmt(selectedTracks.length)} ` +

            `tracks with a median duration of ${decimal(median)} ` +

            `frames. The longest track spans ${fmt(longest)} frames. ` +

            (duration

                ? `${fmt(filteredCount)} tracks match the selected ` +

                  `duration range. The scatter plot shows matching ` +

                  `observations at the current frame, and the ` +

                  `movement chart summarizes matching tracks.`

                : "Select a duration range to investigate the " +

                  "spatial positions and movement of cells " +

                  "with similar track lengths."

            )

        );

    }


    // =================================================
    // DIVISION BOX PLOT
    // =================================================

    function drawBoxPlot(selectedEvents) {

        const active = lines.filter(line =>

            selectedEvents.some(d => d.cell_line === line)

        );

        const x = d3.scaleBand()

            .domain(active)

            .padding(0.45);

        const y = d3.scaleLinear()

            .domain([

                0,

                d3.max(selectedEvents, d => d.events) || 1

            ])

            .nice();

        const c = chart(

            "#box",

            x,

            y,

            "Cell line",

            "Division events per field"

        );

        const statistics = [];

        for (const line of active) {

            const fieldValues = selectedEvents.filter(

                d => d.cell_line === line

            );

            const values = fieldValues

                .map(d => d.events)

                .sort(d3.ascending);

            if (!values.length) continue;

            const q1 = d3.quantileSorted(values, 0.25);

            const median = d3.quantileSorted(values, 0.5);

            const q3 = d3.quantileSorted(values, 0.75);

            const iqr = q3 - q1;

            const low = values.find(

                v => v >= q1 - 1.5 * iqr

            );

            const high = values.slice().reverse().find(

                v => v <= q3 + 1.5 * iqr

            );

            statistics.push({

                line,

                median,

                iqr,

                fields: values.length

            });

            const left = x(line);

            const width = x.bandwidth();

            const middle = left + width / 2;

            const segment = (x1, x2, y1, y2) =>

                c.g.append("line")

                    .attr("x1", x1)

                    .attr("x2", x2)

                    .attr("y1", y(y1))

                    .attr("y2", y(y2))

                    .attr("stroke", "#263442")

                    .attr("stroke-width", 1.5);


            // Whiskers.

            segment(middle, middle, low, high);

            segment(

                middle - width / 4,

                middle + width / 4,

                low,

                low

            );

            segment(

                middle - width / 4,

                middle + width / 4,

                high,

                high

            );


            // Interquartile range.

            c.g.append("rect")

                .attr("x", left)

                .attr("width", width)

                .attr("y", y(q3))

                .attr("height", Math.max(1, y(q1) - y(q3)))

                .attr("fill", colors(line))

                .attr("fill-opacity", 0.5)

                .attr("stroke", "#263442")

                .append("title")

                .text(

                    `${cellLabel(line)}\n` +

                    `Fields: ${values.length}\n` +

                    `Q1: ${decimal(q1)}\n` +

                    `Median: ${decimal(median)}\n` +

                    `Q3: ${decimal(q3)}\n` +

                    `IQR: ${decimal(iqr)}`

                );

            segment(left, left + width, median, median);


            // Individual microscopy field observations.

            fieldValues.forEach((field, i) => {

                const offset =

                    ((i % 5) - 2) * Math.min(6, width / 8);

                const outlier =

                    field.events < low ||

                    field.events > high;

                c.g.append("circle")

                    .attr("cx", middle + offset)

                    .attr("cy", y(field.events))

                    .attr("r", 4)

                    .attr("fill", outlier ? "white" : colors(line))

                    .attr("stroke", "#263442")

                    .append("title")

                    .text(

                        `${cellLabel(line)}\n` +

                        `${field.field_id}\n` +

                        `Division events: ${field.events}`

                    );

            });

        }

        const comparable = statistics.filter(

            d => d.fields > 1

        );

        const widest = d3.greatest(

            comparable,

            d => d.iqr

        );

        if (!widest) {

            setText(

                "#box-insight",

                "The current selection contains too few fields " +

                "within each cell line to meaningfully compare " +

                "field-to-field variability."

            );

            return;

        }

        setText(

            "#box-insight",

            `${widest.line} has ` +

            `${comparable.length > 1 ? "a largest" : "an"} ` +

            `observed interquartile range of ${decimal(widest.iqr)} ` +

            `division events across its selected fields. ` +

            `Its median is ${decimal(widest.median)} divisions ` +

            `per field. Differences in field counts and initial ` +

            `cell populations should be considered.`

        );

    }


    // =================================================
    // CELL MOVEMENT CHART
    // =================================================

    function drawMovement() {

        const selectedMovements = movements.filter(

            row => matches(row) && durationMatch(row)

        );

        // Calculate median movement for each track.
        // Compare track medians so longer tracks do not
        // automatically receive more weight.

        const grouped = d3.group(

            selectedMovements,

            row => row.cell_line,

            row => trackKey(row)

        );

        const movementSummary = lines.flatMap(line => {

            const trackGroups = grouped.get(line);

            if (!trackGroups) return [];

            const medians = Array.from(

                trackGroups.values(),

                rows => d3.median(

                    rows,

                    row => row.displacement

                )

            );

            return [{

                cell_line: line,

                median: d3.median(medians),

                tracks: medians.length,

                steps: d3.sum(

                    trackGroups.values(),

                    rows => rows.length

                )

            }];

        });

        const x = d3.scaleBand()

            .domain(movementSummary.map(d => d.cell_line))

            .padding(0.28);

        const y = d3.scaleLinear()

            .domain([

                0,

                d3.max(movementSummary, d => d.median) || 1

            ])

            .nice();

        const c = chart(

            "#movement",

            x,

            y,

            "Cell line",

            "Median displacement (coordinate units)"

        );

        c.g.selectAll("rect")

            .data(movementSummary)

            .join("rect")

            .attr("x", d => x(d.cell_line))

            .attr("y", d => y(d.median))

            .attr("width", x.bandwidth())

            .attr("height", d => c.h - y(d.median))

            .attr("fill", d => colors(d.cell_line))

            .append("title")

            .text(d =>

                `${cellLabel(d.cell_line)}\n` +

                `Median displacement: ${decimal(d.median)}\n` +

                `Tracks: ${fmt(d.tracks)}\n` +

                `Consecutive-frame steps: ${fmt(d.steps)}`

            );

        c.g.selectAll(".movement-label")

            .data(movementSummary)

            .join("text")

            .attr(

                "x",

                d => x(d.cell_line) + x.bandwidth() / 2

            )

            .attr("y", d => y(d.median) - 7)

            .attr("text-anchor", "middle")

            .attr("font-size", 12)

            .text(d => decimal(d.median));

        const highest = d3.greatest(

            movementSummary,

            d => d.median

        );

        if (!highest) {

            setText(

                "#movement-insight",

                "No consecutive-frame movement measurements " +

                "are available for the current selection."

            );

            return;

        }

        setText(

            "#movement-insight",

            `${highest.cell_line} ` +

            `(${cellDescriptions[highest.cell_line]}) ` +

            `${movementSummary.length > 1 ? "has a largest" : "has a"} ` +

            `median track-level displacement of ` +

            `${decimal(highest.median)} coordinate units ` +

            `between consecutive frames, based on ` +

            `${fmt(highest.tracks)} tracks. ` +

            `This measures observed positional change, ` +

            `not physical movement speed or invasiveness.`

        );

    }


    // =================================================
    // FILTER EVENT HANDLERS
    // =================================================

    function update() {

        hideTooltip();

        positions();

        drawCharts();

        setText(

            "#selection",

            duration

                ? `Duration filter: ${duration[0]}-` +

                  `${duration[1] - 1} frames`

                : "All track durations"

        );

    }

    lineEl.onchange = () => {

        fieldsMenu();

        duration = null;

        updateFrameRange();

        update();

    };

    fieldEl.onchange = () => {

        duration = null;

        updateFrameRange();

        update();

    };

    frameEl.oninput = positions;

    modeEl.onchange = () => {

        hideTooltip();

        drawDivisionsForCurrentSelection();

    };


    function drawDivisionsForCurrentSelection() {

        const selectedTracks = tracks.filter(matches);

        const selectedEvents = events.filter(matches);

        const activeLines = lineEl.value === "all"

            ? lines

            : [lineEl.value];

        const rows = activeLines.map(line => {

            const lineEvents = selectedEvents.filter(

                d => d.cell_line === line

            );

            const lineTracks = selectedTracks.filter(

                d => d.cell_line === line

            );

            const total = d3.sum(

                lineEvents,

                d => d.events

            );

            return {

                cell_line: line,

                total,

                fields: lineEvents.length,

                tracks: lineTracks.length,

                perField: lineEvents.length

                    ? total / lineEvents.length

                    : null,

                perTrack: lineTracks.length

                    ? total / lineTracks.length * 100

                    : null

            };

        }).filter(d => d.fields > 0);

        drawDivisions(rows);

    }


    $("#reset").onclick = () => {

        lineEl.value = "all";

        fieldsMenu();

        duration = null;

        modeEl.value = "total";

        updateFrameRange(true);

        update();

    };

    $("#filters").hidden = false;

    update();

}


// =====================================================
// START DASHBOARD
// =====================================================

run(loadRemote);
