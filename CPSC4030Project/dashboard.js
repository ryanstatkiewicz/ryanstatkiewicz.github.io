
const lines = [
    "MDA-MB-231",
    "U87",
    "HEK293T",
    "MCF10A"
];

const descriptions = {
    "MDA-MB-231": "Breast cancer",
    "U87": "Brain cancer (glioblastoma)",
    "HEK293T": "Transformed kidney-derived cells",
    "MCF10A": "Non-tumorigenic breast cells"
};

const colors = d3.scaleOrdinal()
    .domain(lines)
    .range([
        "#991B1B", // MDA-MB-231 - Breast cancer
        "#C2410C", // U87 - Brain cancer
        "#1E40AF", // HEK293T - Transformed kidney-derived
        "#0F766E"  // MCF10A - Non-tumorigenic breast
    ]);

const dashes = d3.scaleOrdinal()
    .domain(lines)
    .range(["", "6 3", "2 3", "9 3 2 3"]);

const symbols = d3.scaleOrdinal()
    .domain(lines)
    .range([
        d3.symbolCircle,
        d3.symbolSquare,
        d3.symbolTriangle,
        d3.symbolDiamond
    ]);

const $ = selector => document.querySelector(selector);

const fmt = d3.format(",.0f");
const dec = d3.format(".2f");

let fields = [];
let observations = [];
let tracks = [];
let trackMap = new Map();

let selectedLines = new Set(lines);
let durationRange = null;
let selectedField = null;
let selectedTrack = null;

let xDomain = [0, 1];
let yDomain = [0, 1];

let maxDuration = 1;
let durationScaleType = "linear";
let loadGeneration = 0;

const rateCache = new Map();


// =====================================================
// DATA LOADING
// =====================================================

function number(value) {

    if (
        value == null ||
        String(value).trim() === "" ||
        !Number.isFinite(+value)
    ) return null;

    return +value;
}


function truth(value) {

    return ["true", "1", "yes"].includes(
        String(value).trim().toLowerCase()
    );
}


function key(row) {

    return JSON.stringify([
        row.field_id,
        row.track_id
    ]);
}


function parse(text, line, name) {

    const raw = d3.csvParse(text);

    const required = [
        "frame_t",
        "cell_id",
        "track_id",
        "IS_DIVISION",
        "position_x_t",
        "position_y_t",
        "position_x_t_plus_1",
        "position_y_t_plus_1",
        "frame_t_plus_1",
        "HAS_FUTURE"
    ];

    const missing = required.filter(
        column => !raw.columns.includes(column)
    );

    if (missing.length) {

        throw Error(
            `${name}: missing ${missing.join(", ")}`
        );
    }

    const field_id = `${line}/${name}`;

    return {

        line,
        name,
        field_id,

        rows: raw.map(r => ({

            cell_line: line,

            field_id,

            frame: number(r.frame_t),

            track_id:
                String(r.track_id ?? "").trim() || null,

            cell_id:
                String(r.cell_id ?? "").trim() || null,

            x: number(r.position_x_t),

            y: number(r.position_y_t),

            nextX: number(r.position_x_t_plus_1),

            nextY: number(r.position_y_t_plus_1),

            nextFrame: number(r.frame_t_plus_1),

            hasFuture: truth(r.HAS_FUTURE),

            division: truth(r.IS_DIVISION)

        }))
    };
}


async function loadRemote() {

    const response = await fetch("data-files.json");

    if (!response.ok) {

        throw Error("Unable to load data-files.json");
    }

    const paths = await response.json();

    if (!Array.isArray(paths) || !paths.length) {

        throw Error("The data manifest is empty.");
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

    const generation = ++loadGeneration;

    $("#status").textContent = "Loading data...";

    try {

        const loaded = await loader();

        if (generation !== loadGeneration) return;

        if (!loaded.length) {

            throw Error("No microscopy fields found.");
        }

        fields = loaded;

        initialize();

        $("#status").textContent =
            `Loaded ${fields.length} microscopy fields.`;

    } catch (error) {

        if (generation !== loadGeneration) return;

        $("#status").textContent = error.message;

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
// DURATION SCALE TOGGLE
// =====================================================

$("#duration-scale-toggle").addEventListener("click", function(){

  durationScaleType =
    durationScaleType === "linear"
    ? "log"
    : "linear";

    this.textContent =
      durationScaleType === "linear"
      ? "Switch to Logarithmic"
      : "Switch to Linear";

      update();
});

// =====================================================
// GENERAL HELPERS
// =====================================================

function setText(id, text) {

    $(id).textContent = text;
}


function validPosition(row) {

    return row.x !== null && row.y !== null;
}


function divisionRows(rows) {

    const seen = new Set();

    return rows.filter(row => {

        if (
            !row.division ||
            row.frame === null ||
            row.cell_id === null
        ) return false;

        const id = JSON.stringify([

            row.field_id,

            row.frame,

            row.cell_id

        ]);

        if (seen.has(id)) return false;

        seen.add(id);

        return true;
    });
}


function divisionRate(divisions, count) {

    return count ? divisions / count * 1000 : null;
}


function showTooltip(event, text) {

    const tip = $("#tooltip");

    tip.textContent = text;

    tip.hidden = false;

    tip.style.left = Math.max(

        0,

        Math.min(

            event.clientX + 12,

            innerWidth - tip.offsetWidth - 8

        )

    ) + "px";

    tip.style.top = Math.max(

        0,

        Math.min(

            event.clientY + 12,

            innerHeight - tip.offsetHeight - 8

        )

    ) + "px";
}


function hideTooltip() {

    $("#tooltip").hidden = true;
}


function durationMatch(row) {

    if (!durationRange) return true;

    const track = trackMap.get(key(row));

    return track &&

        track.duration >= durationRange[0] &&

        track.duration <= durationRange[1];
}


function chart(

    id,

    x,

    y,

    xLabel,

    yLabel,

    W = 620,

    H = 360,

    margin = {
        top: 20,
        right: 30,
        bottom: 55,
        left: 75
    }

) {

    const root = d3.select(id);

    root.selectAll("*").remove();

    const w = W - margin.left - margin.right;

    const h = H - margin.top - margin.bottom;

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

        .attr("x", w / 2)

        .attr("y", h + 43)

        .attr("text-anchor", "middle")

        .attr("font-size", 11)

        .text(xLabel);

    g.append("text")

        .attr("transform", "rotate(-90)")

        .attr("x", -h / 2)

        .attr("y", -margin.left + 14)

        .attr("text-anchor", "middle")

        .attr("font-size", 11)

        .text(yLabel);

    return {

        root, svg, g, w, h, margin

    };
}


// =====================================================
// INITIAL DATA PROCESSING
// =====================================================

function initialize() {

    observations = fields.flatMap(f => f.rows);

    tracks = [];

    rateCache.clear();

    for (const field of fields) {

        const grouped = d3.group(

            field.rows.filter(r =>

                r.track_id !== null &&

                r.frame !== null

            ),

            r => r.track_id

        );

        for (const [id, rows] of grouped) {

            const [first, last] = d3.extent(

                rows,

                r => r.frame

            );

            tracks.push({

                cell_line: field.line,

                field_id: field.field_id,

                track_id: id,

                first,

                last,

                duration: last - first + 1,

                divided: rows.some(r => r.division)

            });
        }
    }

    trackMap = new Map(

        tracks.map(t => [key(t), t])

    );

    maxDuration = d3.max(

        tracks,

        t => t.duration

    ) || 1;

    const valid = observations.filter(validPosition);

    const maxX = d3.max(valid, d => d.x) || 1;

    const maxY = d3.max(valid, d => d.y) || 1;

    xDomain = [

        Math.min(0, d3.min(valid, d => d.x) || 0),

        maxX

    ];

    yDomain = [

        Math.min(0, d3.min(valid, d => d.y) || 0),

        maxY

    ];

    selectedLines = new Set(

        fields.map(f => f.line)

    );

    durationRange = null;

    selectedTrack = null;

    selectedField = fields.find(

        f => f.line === "HEK293T" &&

             /GT_FLD_29\.csv$/i.test(f.name)

    )?.field_id || fields[0].field_id;

    drawSummary();

    update();
}


// =====================================================
// FIELD STATISTICS AND BOOTSTRAP INTERVALS
// =====================================================

function fieldStatistics() {

    return fields.map(field => {

        const rows = field.rows.filter(durationMatch);

        const divisions = divisionRows(rows).length;

        return {

            cell_line: field.line,

            field_id: field.field_id,

            name: field.name,

            observations: rows.length,

            divisions,

            rate: divisionRate(

                divisions,

                rows.length

            )
        };
    });
}


function bootstrap(stats, seed = 42) {

    if (stats.length < 2) return [null, null];

    const random = d3.randomLcg(seed);

    const values = [];

    for (let i = 0; i < 2000; i++) {

        let total = 0;

        let divisions = 0;

        for (let j = 0; j < stats.length; j++) {

            const field = stats[

                Math.floor(random() * stats.length)

            ];

            total += field.observations;

            divisions += field.divisions;
        }

        if (total) {

            values.push(

                divisionRate(divisions, total)

            );
        }
    }

    values.sort(d3.ascending);

    return [

        d3.quantileSorted(values, 0.025),

        d3.quantileSorted(values, 0.975)

    ];
}


function rateStatistics(stats) {

    const cacheKey = JSON.stringify(durationRange);

    if (rateCache.has(cacheKey)) {

        return rateCache.get(cacheKey);
    }

    const result = lines.map((line, i) => {

        const group = stats.filter(

            f => f.cell_line === line

        );

        const count = d3.sum(

            group,

            f => f.observations

        );

        const divisions = d3.sum(

            group,

            f => f.divisions

        );

        const [low, high] = bootstrap(

            group,

            42 + i

        );

        return {

            cell_line: line,

            observations: count,

            divisions,

            rate: divisionRate(divisions, count),

            low,

            high

        };
    });

    if (rateCache.size > 30) {

        rateCache.clear();
    }

    rateCache.set(cacheKey, result);

    return result;
}


// =====================================================
// DATASET SUMMARY
// =====================================================

function drawSummary() {

    const summary = lines.map(line => {

        const rows = observations.filter(

            r => r.cell_line === line

        );

        const divisions = divisionRows(rows).length;

        return {

            cell_line: line,

            fields: fields.filter(

                f => f.line === line

            ).length,

            observations: rows.length,

            tracks: tracks.filter(

                t => t.cell_line === line

            ).length,

            divisions,

            per_1000_cell_frames:

                divisionRate(divisions, rows.length)

        };
    });

    setText("#field-count", fmt(fields.length));

    setText("#observation-count", fmt(observations.length));

    setText("#track-count", fmt(tracks.length));

    setText(

        "#division-count",

        fmt(d3.sum(summary, d => d.divisions))

    );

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

        .data(d => keys.map(k => ({

            key: k,

            value: d[k]

        })))

        .join("td")

        .text(d =>

            d.value === null

                ? "N/A"

                : typeof d.value !== "number"

                    ? d.value

                    : d.key === "per_1000_cell_frames"

                        ? dec(d.value)

                        : fmt(d.value)

        );

    $("#download").onclick = () => {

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
}


// =====================================================
// VIEW 1: HEXBIN DENSITY SMALL MULTIPLES
// =====================================================

function drawDensity() {

    const root = d3.select("#density");

    root.selectAll("*").remove();

    const W = 290;

    const H = 250;

    const m = {
        top: 10,
        right: 12,
        bottom: 32,
        left: 38
    };

    const w = W - m.left - m.right;

    const h = H - m.top - m.bottom;

    const x = d3.scaleLinear()

        .domain(xDomain)

        .range([0, w]);

    const y = d3.scaleLinear()

        .domain(yDomain)

        .range([0, h]);

    const hexbin = d3.hexbin()

        .x(d => x(d.x))

        .y(d => y(d.y))

        .radius(w / (30 * Math.sqrt(3)))

        .extent([[0, 0], [w, h]]);

    const groups = lines

        .filter(line => selectedLines.has(line))

        .map(line => {

            const rows = observations.filter(r =>

                r.cell_line === line &&

                durationMatch(r) &&

                validPosition(r)

            );

            const bins = hexbin(rows);

            bins.forEach(bin => {

                bin.percent = bin.length / rows.length * 100;

            });

            return { line, rows, bins };
        });

    const percentages = groups

        .flatMap(group =>

            group.bins.map(bin => bin.percent)

        )

        .sort(d3.ascending);

    const limit = d3.quantileSorted(

        percentages,

        0.99

    ) || 1;

    const color = d3.scaleSequential(d3.interpolateBlues)

        .domain([0, limit])

        .clamp(true);

    groups.forEach((group, index) => {

        const panel = root.append("div")

            .attr("class", "density-card");

        panel.append("h3")

            .style("color", colors(group.line))

            .text(group.line);

        panel.append("p")

            .text(

                `${descriptions[group.line]} · ` +

                `${fmt(group.rows.length)} positions`

            );

        const svg = panel.append("svg")

            .attr("viewBox", `0 0 ${W} ${H}`);

        const g = svg.append("g")

            .attr(

                "transform",

                `translate(${m.left},${m.top})`

            );

        const clipId = `density-clip-${index}`;

        svg.append("defs")

            .append("clipPath")

            .attr("id", clipId)

            .append("rect")

            .attr("width", w)

            .attr("height", h);

        g.append("g")

            .attr("clip-path", `url(#${clipId})`)

            .selectAll("path")

            .data(group.bins)

            .join("path")

            .attr("d", hexbin.hexagon())

            .attr(

                "transform",

                d => `translate(${d.x},${d.y})`

            )

            .attr("fill", d => color(d.percent))

            .on("pointermove", (event, d) => {

                showTooltip(

                    event,

                    `${group.line}\n` +

                    `Observations: ${fmt(d.length)}\n` +

                    `Density: ${dec(d.percent)}%`

                );
            })

            .on("pointerleave", hideTooltip);

        g.append("g")

            .attr("transform", `translate(0,${h})`)

            .call(d3.axisBottom(x).ticks(4));

        g.append("g")

            .call(d3.axisLeft(y).ticks(4));

        g.append("text")

            .attr("x", w / 2)

            .attr("y", h + 28)

            .attr("text-anchor", "middle")

            .attr("font-size", 10)

            .text("X position");

        g.append("text")

            .attr("transform", "rotate(-90)")

            .attr("x", -h / 2)

            .attr("y", -30)

            .attr("text-anchor", "middle")

            .attr("font-size", 10)

            .text("Y position");
    });

    const legend = d3.select("#density-legend");

    legend.selectAll("*").remove();

    const svg = legend.append("svg")

        .attr("viewBox", "0 0 600 45")

        .style("max-width", "600px")

        .style("margin", "auto");

    svg.selectAll("rect")

        .data(d3.range(100))

        .join("rect")

        .attr("x", d => 100 + d * 4)

        .attr("y", 5)

        .attr("width", 4)

        .attr("height", 12)

        .attr("fill", d => color(d / 99 * limit));

    svg.append("text")

        .attr("x", 95)

        .attr("y", 15)

        .attr("text-anchor", "end")

        .attr("font-size", 10)

        .text("0%");

    svg.append("text")

        .attr("x", 505)

        .attr("y", 15)

        .attr("font-size", 10)

        .text(`${dec(limit)}%+`);

    svg.append("text")

        .attr("x", 300)

        .attr("y", 36)

        .attr("text-anchor", "middle")

        .attr("font-size", 11)

        .text("Percentage of cell-line positions per hexagon");

    const count = d3.sum(

        groups,

        g => g.rows.length

    );

    const baseline =

        !durationRange &&

        selectedLines.size === lines.length;

    setText(

        "#density-insight",

        baseline

            ? `${fmt(count)} positions. HEK293T shows two ` +

              `main concentrations, while MDA-MB-231 ` +

              `shows concentration near the image edges.`

            : `${fmt(count)} matching positions. ` +

              `Darker regions indicate higher spatial density.`

    );
}


// =====================================================
// VIEW 2: NORMALIZED DIVISION RATES
// =====================================================

function drawDivision(stats) {

    const rates = rateStatistics(stats);

    const maximum = d3.max(

        rates,

        d => Math.max(d.rate || 0, d.high || 0)

    ) || 1;

    const root = d3.select("#division");

    root.selectAll("*").remove();

    const W = 620;

    const H = 360;

    const m = {
        top: 20,
        right: 55,
        bottom: 55,
        left: 110
    };

    const w = W - m.left - m.right;

    const h = H - m.top - m.bottom;

    const x = d3.scaleLinear()

        .domain([0, maximum * 1.12])

        .nice()

        .range([0, w]);

    const y = d3.scaleBand()

        .domain(lines)

        .range([0, h])

        .padding(0.3);

    const svg = root.append("svg")

        .attr("viewBox", `0 0 ${W} ${H}`);

    const g = svg.append("g")

        .attr(

            "transform",

            `translate(${m.left},${m.top})`

        );

    g.append("g")

        .call(d3.axisLeft(y));

    g.append("g")

        .attr("transform", `translate(0,${h})`)

        .call(d3.axisBottom(x).ticks(6));

    g.append("text")

        .attr("x", w / 2)

        .attr("y", h + 42)

        .attr("text-anchor", "middle")

        .attr("font-size", 12)

        .text("Divisions per 1,000 cell-frames");


    function selectLine(event, line) {

        if (event.shiftKey) {

            if (selectedLines.has(line)) {

                selectedLines.delete(line);

            } else {

                selectedLines.add(line);
            }

            if (!selectedLines.size) {

                selectedLines = new Set(lines);
            }

        } else {

            selectedLines =

                selectedLines.size === 1 &&

                selectedLines.has(line)

                    ? new Set(lines)

                    : new Set([line]);
        }

        selectedTrack = null;

        update();
    }

    const available = rates.filter(

        d => d.rate !== null

    );

    g.selectAll("rect.rate")

        .data(available)

        .join("rect")

        .attr("class", "rate")

        .attr("x", 0)

        .attr("y", d => y(d.cell_line))

        .attr("width", d => x(d.rate))

        .attr("height", y.bandwidth())

        .attr("fill", d =>

            selectedLines.has(d.cell_line)

                ? colors(d.cell_line)

                : "#cbd5e1"

        )

        .style("cursor", "pointer")

        .on("click", (event, d) =>

            selectLine(event, d.cell_line)

        )

        .on("pointermove", (event, d) => {

            showTooltip(

                event,

                `${d.cell_line}\n` +

                `${descriptions[d.cell_line]}\n` +

                `Rate: ${dec(d.rate)}\n` +

                `Divisions: ${fmt(d.divisions)}\n` +

                `Cell-frames: ${fmt(d.observations)}\n` +

                `95% interval: ${

                    d.low == null

                        ? "Unavailable"

                        : `${dec(d.low)}–${dec(d.high)}`

                }`

            );
        })

        .on("pointerleave", hideTooltip);


    // Bootstrap intervals and numerical labels.

    available.forEach(d => {

        const middle =

            y(d.cell_line) + y.bandwidth() / 2;

        if (d.low != null && d.high != null) {

            g.append("line")

                .attr("x1", x(d.low))

                .attr("x2", x(d.high))

                .attr("y1", middle)

                .attr("y2", middle)

                .attr("stroke", "#172536")

                .style("pointer-events", "none");

            [d.low, d.high].forEach(value => {

                g.append("line")

                    .attr("x1", x(value))

                    .attr("x2", x(value))

                    .attr("y1", middle - 5)

                    .attr("y2", middle + 5)

                    .attr("stroke", "#172536")

                    .style("pointer-events", "none");
            });
        }

        g.append("text")

            .attr(

                "x",

                x(Math.max(d.rate, d.high || 0)) + 6

            )

            .attr("y", middle + 4)

            .attr("font-size", 11)

            .text(dec(d.rate));
    });


    // Make cell-line labels selectable.

    g.append("g")

        .selectAll("rect")

        .data(rates)

        .join("rect")

        .attr("x", -m.left)

        .attr("y", d => y(d.cell_line))

        .attr("width", m.left)

        .attr("height", y.bandwidth())

        .attr("fill", "transparent")

        .style("cursor", "pointer")

        .on("click", (event, d) =>

            selectLine(event, d.cell_line)

        );

    const active = available.filter(

        d => selectedLines.has(d.cell_line)

    );

    const highest = d3.greatest(

        active,

        d => d.rate

    );

    setText(

        "#division-insight",

        highest

            ? `${highest.cell_line}: ${dec(highest.rate)} ` +

              `divisions per 1,000 cell-frames` +

              `${active.length > 1 ? ", the highest selected rate." : "."}`

            : "No observations match the selected duration range."

    );
}


// =====================================================
// VIEW 3: CUMULATIVE TRACK DURATION
// =====================================================

function drawDuration() {

    const x = durationScaleType === "log"
    ? d3.scaleLog()
      .domain([1,maxDuration])
    : d3.scaleLinear()
      .domain([0, maxDuration]);


    const y = d3.scaleLinear()

        .domain([0, 100]);

    const c = chart(

        "#duration",

        x,

        y,

        "Track duration (frames)",

        "Cumulative percentage (%)"

    );

    const medians = [];

    c.g.append("line")

        .attr("x1", 0)

        .attr("x2", c.w)

        .attr("y1", y(50))

        .attr("y2", y(50))

        .attr("stroke", "#94a3b8")

        .attr("stroke-dasharray", "4 4");

    for (const line of lines) {

        if (!selectedLines.has(line)) continue;

        const values = tracks

            .filter(t => t.cell_line === line)

            .map(t => t.duration)

            .sort(d3.ascending);

        if (!values.length) continue;

        const grouped = d3.rollups(

            values,

            v => v.length,

            v => v

        ).sort((a, b) => a[0] - b[0]);

        let cumulative = 0;

        const points = [

            {
              duration: durationScaleType === "log" ? 1:0,
              percent: 0
            }

        ];

        for (const [duration, count] of grouped) {

            cumulative += count;

            points.push({

                duration,

                percent: cumulative / values.length * 100

            });
        }

        points.push({

            duration: maxDuration,

            percent: 100

        });

        c.g.append("path")

            .datum(points)

            .attr("d", d3.line()

                .curve(d3.curveStepAfter)

                .x(d => x(d.duration))

                .y(d => y(d.percent))

            )

            .attr("fill", "none")

            .attr("stroke", colors(line))

            .attr("stroke-width", 2)

            .attr("stroke-dasharray", dashes(line));

        const median = d3.median(values);

        medians.push({ line, median });

        c.g.append("line")

            .attr("x1", x(median))

            .attr("x2", x(median))

            .attr("y1", y(0))

            .attr("y2", y(50))

            .attr("stroke", colors(line))

            .attr("stroke-dasharray", "3 3")

            .attr("opacity", 0.6);

        c.g.append("path")

            .attr(

                "transform",

                `translate(${x(median)},${y(50)})`

            )

            .attr(

                "d",

                d3.symbol()

                    .type(symbols(line))

                    .size(45)()

            )

            .attr("fill", colors(line));
    }


    // Brush duration range to filter the other views.

    const brush = d3.brushX()

        .extent([[0, 0], [c.w, c.h]])

        .on("end", event => {

            if (!event.sourceEvent) return;

            if (event.selection) {

                const low = Math.max(

                    1,

                    Math.ceil(x.invert(event.selection[0]))

                );

                const high = Math.floor(

                    x.invert(event.selection[1])

                );

                durationRange = [low, high];

            } else {

                durationRange = null;
            }

            selectedTrack = null;

            update(false);
        });

    const brushGroup = c.g.append("g")

        .call(brush);

    if (durationRange) {

        brushGroup.call(

            brush.move,

            durationRange.map(x)

        );
    }

    const legend = c.root.append("div")

        .style("display", "flex")

        .style("flex-wrap", "wrap")

        .style("gap", "10px")

        .style("font-size", "12px");

    medians.forEach(d => {

        legend.append("span")

            .style("color", colors(d.line))

            .text(

                `${d.line}: median ${d.median} frames`

            );
    });

    updateDurationInsight(medians);
}


function updateDurationInsight(medians = null) {

    if (durationRange) {

        const matching = tracks.filter(t =>

            selectedLines.has(t.cell_line) &&

            durationMatch(t)

        ).length;

        const total = tracks.filter(t =>

            selectedLines.has(t.cell_line)

        ).length;

        setText(

            "#duration-insight",

            `${fmt(matching)} tracks selected ` +

            `(${total ? dec(matching / total * 100) : "0"}%). ` +

            `Range: ${durationRange[0]}–${durationRange[1]} frames.`

        );

        return;
    }

    if (!medians) {

        medians = lines

            .filter(line => selectedLines.has(line))

            .map(line => ({

                line,

                median: d3.median(

                    tracks.filter(t => t.cell_line === line),

                    t => t.duration

                )

            }))

            .filter(d => d.median !== undefined);
    }

    const longest = d3.greatest(

        medians,

        d => d.median

    );

    setText(

        "#duration-insight",

        longest

            ? `${longest.line} has a median track duration ` +

              `of ${longest.median} frames` +

              `${medians.length > 1 ? ", the longest selected median." : "."}`

            : "No tracks available."

    );
}


// =====================================================
// VIEW 4: INDIVIDUAL FIELD RATES
// =====================================================

function drawFields(stats) {

    const active = stats.filter(d =>

        selectedLines.has(d.cell_line) &&

        d.rate !== null

    );

    const x = d3.scaleBand()

        .domain(

            lines.filter(line => selectedLines.has(line))

        )

        .padding(0.4);

    const y = d3.scaleLinear()

        .domain([

            0,

            d3.max(active, d => d.rate) || 1

        ])

        .nice();

    const c = chart(

        "#fields",

        x,

        y,

        "Cell line",

        "Divisions per 1,000 cell-frames"

    );

    for (const line of lines) {

        const group = active.filter(

            d => d.cell_line === line

        );

        if (!group.length) continue;

        const median = d3.median(

            group,

            d => d.rate

        );

        const middle = x(line) + x.bandwidth() / 2;

        c.g.append("line")

            .attr("x1", middle - x.bandwidth() / 2)

            .attr("x2", middle + x.bandwidth() / 2)

            .attr("y1", y(median))

            .attr("y2", y(median))

            .attr("stroke", "#172536")

            .attr("stroke-width", 2);

        const jitter = d3.scalePoint()

            .domain(group.map(d => d.field_id))

            .range([

                -x.bandwidth() * 0.3,

                x.bandwidth() * 0.3

            ]);

        c.g.append("g")

            .selectAll("circle")

            .data(group)

            .join("circle")

            .attr(

                "cx",

                d => middle + jitter(d.field_id)

            )

            .attr("cy", d => y(d.rate))

            .attr(

                "r",

                d => d.field_id === selectedField ? 7 : 4.5

            )

            .attr("fill", colors(line))

            .attr("stroke", d =>

                d.field_id === selectedField

                    ? "#172536"

                    : "white"

            )

            .attr("stroke-width", d =>

                d.field_id === selectedField ? 2.5 : 1

            )

            .style("cursor", "pointer")

            .on("click", (event, d) => {

                selectedField = d.field_id;

                selectedTrack = null;

                updateFieldMenu();

                drawFields(stats);

                drawDetail();
            })

            .on("pointermove", (event, d) => {

                showTooltip(

                    event,

                    `${d.field_id}\n` +

                    `Rate: ${dec(d.rate)}\n` +

                    `Divisions: ${d.divisions}\n` +

                    `Observations: ${fmt(d.observations)}`

                );
            })

            .on("pointerleave", hideTooltip);
    }

    const ranges = d3.groups(

        active,

        d => d.cell_line

    ).filter(([, rows]) => rows.length > 1)

        .map(([line, rows]) => {

            const [low, high] = d3.extent(

                rows,

                d => d.rate

            );

            return {

                line,

                low,

                high,

                spread: high - low

            };
        });

    const widest = d3.greatest(

        ranges,

        d => d.spread

    );

    setText(

        "#fields-insight",

        widest

            ? `${widest.line} field rates range from ` +

              `${dec(widest.low)} to ${dec(widest.high)}. ` +

              `Click a dot to investigate an individual field.`

            : `${active.length} matching fields. ` +

              `Click a dot to inspect its cell paths.`

    );
}


// =====================================================
// VIEW 5: SINGLE-FIELD TRAJECTORIES
// UPDATED STAR CLICK INTERACTION
// =====================================================

function drawDetail() {

    hideTooltip();

    const field = fields.find(

        f => f.field_id === selectedField

    );

    if (!field) {

        d3.select("#detail").selectAll("*").remove();

        setText("#detail-title", "No field selected.");

        setText("#detail-insight", "");

        return;
    }

    const rows = field.rows.filter(durationMatch);

    const valid = rows.filter(validPosition);


    // Use the explicitly linked next-frame coordinates.
    // Do not connect unrelated daughter cells by track ID.

    const segments = valid.filter(r =>

        r.hasFuture &&

        r.nextX !== null &&

        r.nextY !== null &&

        r.frame !== null &&

        r.nextFrame !== null &&

        r.nextFrame === r.frame + 1

    );

    const divisions = divisionRows(valid);

    const x = d3.scaleLinear()

        .domain(xDomain);

    const y = d3.scaleLinear()

        .domain([...yDomain].reverse());

    const c = chart(

        "#detail",

        x,

        y,

        "X position",

        "Y position",

        620,

        440

    );

    setText(

        "#detail-title",

        `${field.field_id} · ${descriptions[field.line]}`

    );

    const maxFrame = d3.max(

        field.rows,

        r => r.frame

    ) || 1;

    const timeColor = d3.scaleSequential(

        d3.interpolateViridis

    ).domain([0, maxFrame]);

    const clipId = "detail-clip";

    c.svg.append("defs")

        .append("clipPath")

        .attr("id", clipId)

        .append("rect")

        .attr("width", c.w)

        .attr("height", c.h);

    const layer = c.g.append("g")

        .attr("clip-path", `url(#${clipId})`);


    // -------------------------------------------------
    // DRAW ALL TRAJECTORIES BY DEFAULT
    // -------------------------------------------------

    const paths = layer.selectAll("line")

        .data(segments)

        .join("line")

        .attr("x1", d => x(d.x))

        .attr("y1", d => y(d.y))

        .attr("x2", d => x(d.nextX))

        .attr("y2", d => y(d.nextY))

        .attr("stroke", d => timeColor(d.frame))

        .attr("stroke-width", 0.8)

        .attr("opacity", 0.55)

        .style("pointer-events", "none");


    // -------------------------------------------------
    // ISOLATE A SELECTED TRACK
    // -------------------------------------------------

    function highlight(trackID) {

        paths

            .attr("opacity", d =>

                trackID === null

                    ? 0.55

                    : d.track_id === trackID

                        ? 1

                        : 0

            )

            .attr("stroke-width", d =>

                trackID !== null &&

                d.track_id === trackID

                    ? 2

                    : 0.8

            );
    }


    // -------------------------------------------------
    // CLICK EMPTY SPACE TO RESTORE ALL TRACKS
    // -------------------------------------------------

    c.g.append("rect")

        .attr("width", c.w)

        .attr("height", c.h)

        .attr("fill", "transparent")

        .on("click", () => {

            selectedTrack = null;

            highlight(null);

            updateStars();

            updateDetailInsight();

            hideTooltip();
        });


    // -------------------------------------------------
    // DRAW DIVISION STARS
    // -------------------------------------------------

    const stars = c.g.append("g")

        .attr("clip-path", `url(#${clipId})`)

        .selectAll("path")

        .data(divisions)

        .join("path")

        .attr(

            "d",

            d3.symbol()

                .type(d3.symbolStar)

                .size(65)

        )

        .attr(

            "transform",

            d => `translate(${x(d.x)},${y(d.y)})`

        )

        .attr("fill", "#dc2626")

        .attr("stroke", "white")

        .attr("stroke-width", 1)

        .style("cursor", "pointer")


        // Hover only displays information.
        // Hovering does not change visible trajectories.

        .on("pointermove", (event, d) => {

            const track = trackMap.get(key(d));

            showTooltip(

                event,

                `Division Event\n` +

                `Track ID: ${d.track_id ?? "Unknown"}\n` +

                `Division frame: ${d.frame}\n` +

                `X: ${dec(d.x)}\n` +

                `Y: ${dec(d.y)}\n` +

                `First frame: ${track?.first ?? "N/A"}\n` +

                `Last frame: ${track?.last ?? "N/A"}\n` +

                `Duration: ${track?.duration ?? "N/A"} frames\n\n` +

                (

                    d.track_id === null

                        ? "No associated track ID"

                        : selectedTrack === d.track_id

                            ? "Click to restore all tracks"

                            : "Click to isolate this track"

                )

            );
        })

        .on("pointerleave", hideTooltip)


        // Clicking a star isolates its lineage track.

        .on("click", (event, d) => {

            event.stopPropagation();

            if (d.track_id === null) return;

            selectedTrack =

                selectedTrack === d.track_id

                    ? null

                    : d.track_id;

            highlight(selectedTrack);

            updateStars();

            updateDetailInsight();

            hideTooltip();
        });


    // -------------------------------------------------
    // EMPHASIZE THE SELECTED TRACK'S DIVISION STARS
    // -------------------------------------------------

    function updateStars() {

        stars

            .attr("opacity", d =>

                selectedTrack === null ||

                d.track_id === selectedTrack

                    ? 1

                    : 0.25

            )

            .attr("stroke", d =>

                selectedTrack !== null &&

                d.track_id === selectedTrack

                    ? "#172536"

                    : "white"

            )

            .attr("stroke-width", d =>

                selectedTrack !== null &&

                d.track_id === selectedTrack

                    ? 1.5

                    : 1

            )

            .attr("d", d =>

                d3.symbol()

                    .type(d3.symbolStar)

                    .size(

                        selectedTrack !== null &&

                        d.track_id === selectedTrack

                            ? 110

                            : 65

                    )()

            );
    }


    // -------------------------------------------------
    // UPDATE THE DETAIL VIEW CAPTION
    // -------------------------------------------------

    function updateDetailInsight() {

        if (!rows.length) {

            setText(

                "#detail-insight",

                "No observations match the selected duration range."

            );

            return;
        }

        if (selectedTrack !== null) {

            const track = trackMap.get(

                JSON.stringify([

                    field.field_id,

                    selectedTrack

                ])

            );

            const trackDivisions = divisions.filter(

                d => d.track_id === selectedTrack

            ).length;

            const trackSegments = segments.filter(

                d => d.track_id === selectedTrack

            ).length;

            setText(

                "#detail-insight",

                `Track ${selectedTrack} isolated · ` +

                `${track?.duration ?? "N/A"} frames · ` +

                `${trackDivisions} visible division events. ` +

                (

                    trackSegments === 0

                        ? "No valid movement segments are available. "

                        : ""

                ) +

                `Click the same track's star or empty space to restore all tracks.`

            );

        } else {

            const count = divisionRows(rows).length;

            const rate = divisionRate(

                count,

                rows.length

            );

            setText(

                "#detail-insight",

                `${fmt(rows.length)} observations · ` +

                `${count} divisions · ` +

                `${dec(rate)} divisions per 1,000 cell-frames. ` +

                `Click a red star to isolate its track.`

            );
        }
    }


    // Apply the current track selection.

    highlight(selectedTrack);

    updateStars();

    updateDetailInsight();


    // -------------------------------------------------
    // FRAME COLOR LEGEND
    // -------------------------------------------------

    const legend = c.root.append("svg")

        .attr("viewBox", "0 0 620 45");

    legend.selectAll("rect")

        .data(d3.range(100))

        .join("rect")

        .attr("x", d => 120 + d * 3.5)

        .attr("y", 5)

        .attr("width", 3.5)

        .attr("height", 12)

        .attr("fill", d =>

            timeColor(d / 99 * maxFrame)

        );

    legend.append("text")

        .attr("x", 110)

        .attr("y", 15)

        .attr("text-anchor", "end")

        .attr("font-size", 11)

        .text("0");

    legend.append("text")

        .attr("x", 480)

        .attr("y", 15)

        .attr("font-size", 11)

        .text(maxFrame);

    legend.append("text")

        .attr("x", 295)

        .attr("y", 35)

        .attr("text-anchor", "middle")

        .attr("font-size", 11)

        .text("Frame number");
}


// =====================================================
// COORDINATED INTERACTIONS
// =====================================================

function updateFieldMenu() {

    const available = fields.filter(

        f => selectedLines.has(f.line)

    );

    if (!available.some(

        f => f.field_id === selectedField

    )) {

        selectedField =

            available[0]?.field_id || null;

        selectedTrack = null;
    }

    const menu = $("#field-select");

    menu.replaceChildren(

        ...available.map(f =>

            new Option(f.field_id, f.field_id)

        )
    );

    if (selectedField) {

        menu.value = selectedField;
    }
}


function update(redrawDuration = true) {

    hideTooltip();

    updateFieldMenu();

    const stats = fieldStatistics();

    drawDensity();

    drawDivision(stats);

    if (redrawDuration) {

        drawDuration();

    } else {

        updateDurationInsight();
    }

    drawFields(stats);

    drawDetail();

    const lineText =

        selectedLines.size === lines.length

            ? "All cell lines"

            : [...selectedLines].join(", ");

    const durationText = durationRange

        ? `${durationRange[0]}–${durationRange[1]} frames`

        : "All durations";

    setText(

        "#selection",

        `${lineText} · ${durationText}`

    );
}


$("#field-select").onchange = event => {

    selectedField = event.target.value;

    selectedTrack = null;

    drawFields(fieldStatistics());

    drawDetail();
};


function reset() {

    if (!fields.length) return;

    selectedLines = new Set(

        fields.map(f => f.line)

    );

    durationRange = null;

    selectedTrack = null;

    selectedField = fields.find(

        f => f.line === "HEK293T" &&

             /GT_FLD_29\.csv$/i.test(f.name)

    )?.field_id || fields[0]?.field_id;

    update();
}


$("#reset").onclick = reset;


document.addEventListener("keydown", event => {

    if (

        event.key === "Escape" &&

        fields.length

    ) {

        reset();
    }
});


// =====================================================
// START DASHBOARD
// =====================================================

run(loadRemote);
