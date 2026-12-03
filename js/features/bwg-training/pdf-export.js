import { formatMilliseconds, runHasErrors } from "./logic.js";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const LEFT = 38;
const RIGHT = PAGE_WIDTH - 38;
const CONTENT_WIDTH = RIGHT - LEFT;
const FOOTER_TOP = PAGE_HEIGHT - 32;

const COLORS = Object.freeze({
    ink: "#17212B",
    muted: "#687583",
    line: "#DCE3E9",
    soft: "#F4F7F9",
    softBlue: "#EAF4F7",
    cyan: "#0891B2",
    green: "#147D49",
    greenSoft: "#E7F5EC",
    red: "#B93838",
    redSoft: "#FCECEC"
});

const WIN_ANSI_SPECIAL = Object.freeze({
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
    0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
    0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
    0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
    0x017E: 0x9E, 0x0178: 0x9F
});

function toPdfHex(value) {
    let output = "";
    for (const character of String(value ?? "")) {
        const code = character.codePointAt(0);
        const byte = code <= 0x7F || (code >= 0xA0 && code <= 0xFF)
            ? code : (WIN_ANSI_SPECIAL[code] ?? 0x3F);
        output += byte.toString(16).padStart(2, "0");
    }
    return output.toUpperCase();
}

function rgb(hex) {
    const value = hex.replace("#", "");
    return [0, 2, 4].map((offset) => (parseInt(value.slice(offset, offset + 2), 16) / 255).toFixed(3));
}

function measureText(value, size) {
    return Array.from(String(value)).reduce((sum, character) => {
        if (" ilI.,:;'|!".includes(character)) return sum + size * 0.25;
        if ("MW@%&".includes(character)) return sum + size * 0.78;
        return sum + size * 0.51;
    }, 0);
}

function wrapText(value, maxWidth, fontSize) {
    const words = String(value ?? "").split(/\s+/).filter(Boolean);
    if (!words.length) return [""];
    const lines = [];
    let line = "";
    words.forEach((word) => {
        const candidate = line ? line + " " + word : word;
        if (line && measureText(candidate, fontSize) > maxWidth) {
            lines.push(line);
            line = word;
        } else {
            line = candidate;
        }
    });
    if (line) lines.push(line);
    return lines;
}

function safeTime(value) {
    return Number.isSafeInteger(value) && value >= 0 ? formatMilliseconds(value) : "—";
}

function safePercentage(value) {
    return Number.isFinite(value) ? value.toFixed(1).replace(".", ",") + " %" : "—";
}

function average(values) {
    const valid = values.filter((value) => Number.isSafeInteger(value) && value >= 0);
    return valid.length ? Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length) : null;
}

function getRunResult(run) {
    if (run?.dnf === true) return null;
    if (Number.isSafeInteger(run.resultMilliseconds) && run.resultMilliseconds >= 0) {
        return run.resultMilliseconds;
    }
    const penalty = Number.isSafeInteger(run.penaltyMilliseconds) && run.penaltyMilliseconds > 0
        ? run.penaltyMilliseconds : 0;
    return Number.isSafeInteger(run.overallMilliseconds) && run.overallMilliseconds >= 0
        ? run.overallMilliseconds + penalty : null;
}

function clockTime(timestamp) {
    if (!Number.isFinite(timestamp) || timestamp <= 0) return "";
    return new Intl.DateTimeFormat("de-AT", { hour: "2-digit", minute: "2-digit" }).format(new Date(timestamp));
}

function dateLabel(dateKey, includeWeekday = true) {
    const parts = dateKey.split("-").map(Number);
    return new Intl.DateTimeFormat("de-AT", includeWeekday
        ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
        : { day: "2-digit", month: "2-digit", year: "numeric" }
    ).format(new Date(parts[0], parts[1] - 1, parts[2], 12));
}

function getDaySplitStats(runs) {
    const splitMap = new Map();
    runs.filter((run) => run.dnf !== true)
        .forEach((run) => (Array.isArray(run.splits) ? run.splits : []).forEach((split) => {
        if (!split || typeof split.id !== "string") return;
        if (!splitMap.has(split.id)) {
            splitMap.set(split.id, { id: split.id, label: split.label || split.id, running: [], intervals: [] });
        }
        const item = splitMap.get(split.id);
        if (Number.isSafeInteger(split.runningMilliseconds) && split.runningMilliseconds >= 0) {
            item.running.push(split.runningMilliseconds);
        }
        if (Number.isSafeInteger(split.intervalMilliseconds) && split.intervalMilliseconds >= 0) {
            item.intervals.push(split.intervalMilliseconds);
        }
    }));
    return Array.from(splitMap.values()).map((item) => {
        const bestRunning = item.running.length ? Math.min(...item.running) : null;
        const worstRunning = item.running.length ? Math.max(...item.running) : null;
        const bestInterval = item.intervals.length ? Math.min(...item.intervals) : null;
        const worstInterval = item.intervals.length ? Math.max(...item.intervals) : null;
        return {
            id: item.id,
            label: item.label,
            averageRunningMilliseconds: average(item.running),
            averageIntervalMilliseconds: average(item.intervals),
            bestRunningMilliseconds: bestRunning,
            worstRunningMilliseconds: worstRunning,
            bestIntervalMilliseconds: bestInterval,
            worstIntervalMilliseconds: worstInterval,
            canCompareRunning: item.running.length > 1 && bestRunning !== worstRunning,
            canCompareInterval: item.intervals.length > 1 && bestInterval !== worstInterval
        };
    });
}

function calculateRunSummary(runs) {
    const timedRuns = runs.filter((run) => run.dnf !== true);
    const overall = timedRuns.map((run) => run.overallMilliseconds);
    const results = timedRuns.map(getRunResult);
    const faultyRunCount = timedRuns.filter(runHasErrors).length;
    const dnfRunCount = runs.filter((run) => run.dnf === true).length;
    const errorFreeRunPercentage = timedRuns.length
        ? Math.round((timedRuns.length - faultyRunCount) / timedRuns.length * 1000) / 10
        : null;
    return {
        runCount: runs.length,
        dnfRunCount,
        faultyRunCount,
        errorFreeRunPercentage,
        averageOverallMilliseconds: average(overall),
        averageResultMilliseconds: average(results)
    };
}

function getTagBreakdown(runs, groupId, title, untaggedLabel) {
    const grouped = new Map();

    runs.forEach((run) => {
        const tags = Array.isArray(run.tags) ? run.tags.filter((tag) =>
            tag && tag.groupId === groupId && (tag.optionId || tag.label)
        ) : [];
        const uniqueTags = new Map();
        tags.forEach((tag) => {
            const id = String(tag.optionId || tag.label);
            if (!uniqueTags.has(id)) {
                uniqueTags.set(id, {
                    id,
                    label: String(tag.label || tag.optionId || untaggedLabel)
                });
            }
        });

        const selectedTags = uniqueTags.size
            ? Array.from(uniqueTags.values())
            : [{ id: "__untagged__", label: untaggedLabel }];
        selectedTags.forEach((tag) => {
            if (!grouped.has(tag.id)) grouped.set(tag.id, { id: tag.id, label: tag.label, runs: [] });
            grouped.get(tag.id).runs.push(run);
        });
    });

    return {
        id: groupId,
        title,
        items: Array.from(grouped.values())
            .sort((a, b) => a.label.localeCompare(b.label, "de-AT"))
            .map((item) => ({
                id: item.id,
                label: item.label,
                ...calculateRunSummary(item.runs)
            }))
    };
}

/** Fasst Tageswerte und die Ergebnisse nach Wertung und verwendeten Saugern zusammen. */
export function calculateTrainingDaySummary(day) {
    const runs = Array.isArray(day?.runs) ? day.runs : [];
    return {
        ...calculateRunSummary(runs),
        tagGroups: [
            getTagBreakdown(runs, "rating", "Wertung", "Ohne Wertung"),
            getTagBreakdown(runs, "suction", "Verwendete Sauger", "Ohne Sauger")
        ],
        splitStats: getDaySplitStats(runs)
    };
}

function buildSplitComparison(runs) {
    const map = new Map();
    runs.filter((run) => run.dnf !== true)
        .forEach((run) => (Array.isArray(run.splits) ? run.splits : []).forEach((split) => {
        if (!split || typeof split.id !== "string") return;
        if (!map.has(split.id)) {
            map.set(split.id, {
                runningMin: null, runningMax: null,
                intervalMin: null, intervalMax: null
            });
        }
        const item = map.get(split.id);
        if (Number.isSafeInteger(split.runningMilliseconds) && split.runningMilliseconds >= 0) {
            item.runningMin = item.runningMin === null ? split.runningMilliseconds
                : Math.min(item.runningMin, split.runningMilliseconds);
            item.runningMax = item.runningMax === null ? split.runningMilliseconds
                : Math.max(item.runningMax, split.runningMilliseconds);
        }
        if (Number.isSafeInteger(split.intervalMilliseconds) && split.intervalMilliseconds >= 0) {
            item.intervalMin = item.intervalMin === null ? split.intervalMilliseconds
                : Math.min(item.intervalMin, split.intervalMilliseconds);
            item.intervalMax = item.intervalMax === null ? split.intervalMilliseconds
                : Math.max(item.intervalMax, split.intervalMilliseconds);
        }
    }));
    return map;
}

function createPageWriter() {
    const pages = [];
    let commands = null;
    let y = 0;
    let currentDay = null;

    function command(value) {
        commands.push(value);
    }

    function text(x, baselineTop, value, options = {}) {
        const size = options.size ?? 8;
        const font = options.bold ? "F2" : "F1";
        const color = rgb(options.color || COLORS.ink).join(" ");
        command("BT /" + font + " " + size + " Tf " + color + " rg 1 0 0 1 "
            + x.toFixed(2) + " " + (PAGE_HEIGHT - baselineTop).toFixed(2)
            + " Tm <" + toPdfHex(value) + "> Tj ET");
    }

    function rect(x, top, width, height, fill, stroke = null, lineWidth = 0.6) {
        const fillColor = rgb(fill).join(" ");
        const bottom = PAGE_HEIGHT - top - height;
        const strokeCommand = stroke
            ? rgb(stroke).join(" ") + " RG " + lineWidth + " w " : "";
        command("q " + fillColor + " rg " + strokeCommand + x.toFixed(2) + " "
            + bottom.toFixed(2) + " " + width.toFixed(2) + " " + height.toFixed(2)
            + " re " + (stroke ? "B" : "f") + " Q");
    }

    function line(x1, top1, x2, top2, color = COLORS.line, width = 0.6) {
        command("q " + rgb(color).join(" ") + " RG " + width + " w "
            + x1.toFixed(2) + " " + (PAGE_HEIGHT - top1).toFixed(2) + " m "
            + x2.toFixed(2) + " " + (PAGE_HEIGHT - top2).toFixed(2) + " l S Q");
    }

    function pageHeader(continued = false) {
        text(LEFT, 25, "MYSTASH  /  BEWERBSGRUPPEN TRAINING", {
            size: 7.2, bold: true, color: COLORS.cyan
        });
        text(RIGHT - 100, 25, "TRAININGSREPORT", { size: 6.6, bold: true, color: COLORS.muted });
        line(LEFT, 35, RIGHT, 35);
        y = 52;
        if (currentDay && continued) drawDayHeading(true);
    }

    function newPage(continued = false) {
        commands = [];
        pages.push(commands);
        pageHeader(continued);
    }

    function ensureSpace(height) {
        if (y + height > FOOTER_TOP - 8) newPage(true);
    }

    function drawDayHeading(continued) {
        const countLabel = currentDay.runs.length + (currentDay.runs.length === 1 ? " Lauf" : " Läufe");
        text(LEFT, y + 27, dateLabel(currentDay.date), { size: 18, bold: true });
        text(RIGHT - measureText(countLabel, 8), y + 25, countLabel, {
            size: 8, bold: true, color: COLORS.cyan
        });
        if (continued) text(LEFT, y + 41, "FORTSETZUNG", { size: 6, bold: true, color: COLORS.muted });
        line(LEFT, y + 37, RIGHT, y + 37, COLORS.cyan, 1.5);
        y += continued ? 55 : 51;
    }

    function beginDay(day) {
        currentDay = day;
        newPage(false);
        drawDayHeading(false);
    }

    function sectionTitle(value) {
        ensureSpace(25);
        text(LEFT, y + 11, value.toUpperCase(), { size: 7.2, bold: true, color: COLORS.cyan });
        y += 20;
    }

    function paragraphFlow(value, x, width, options = {}) {
        const size = options.size ?? 7.5;
        const leading = options.leading ?? size * 1.35;
        const lines = wrapText(value, width, size);
        lines.forEach((entry) => {
            ensureSpace(leading + 2);
            text(x, y + size, entry, options);
            y += leading;
        });
        return lines.length * leading;
    }

    function drawRun(run, index, comparisons) {
        ensureSpace(58);
        rect(LEFT, y, CONTENT_WIDTH, 24, COLORS.softBlue, COLORS.line);
        text(LEFT + 11, y + 16, "LAUF " + String(index + 1).padStart(2, "0") + (run.dnf === true ? " · DNF" : ""), {
            size: 8.5, bold: true, color: run.dnf === true ? COLORS.red : COLORS.ink
        });
        const time = clockTime(run.createdAt);
        if (time) {
            const recorded = "Erfasst " + time;
            text(RIGHT - measureText(recorded, 7) - 11, y + 15, recorded, {
                size: 7, color: COLORS.muted
            });
        }
        y += 33;

        const penalty = Number.isSafeInteger(run.penaltyMilliseconds) && run.penaltyMilliseconds > 0
            ? run.penaltyMilliseconds
            : Number.isSafeInteger(run.legacyPenaltyMilliseconds) && run.legacyPenaltyMilliseconds > 0
                ? run.legacyPenaltyMilliseconds : 0;
        const result = getRunResult(run);
        text(LEFT + 7, y + 7, "GESAMTZEIT", { size: 6, bold: true, color: COLORS.muted });
        text(LEFT + 7, y + 22, run.dnf === true ? "DNF" : safeTime(run.overallMilliseconds), {
            size: 10, bold: true, color: run.dnf === true ? COLORS.red : COLORS.ink
        });
        text(LEFT + 183, y + 7, "STRAFZEIT", { size: 6, bold: true, color: COLORS.muted });
        text(LEFT + 183, y + 22, safeTime(penalty), { size: 8.5, color: COLORS.ink });
        text(LEFT + 350, y + 7, "ENDZEIT INKL. STRAFE", { size: 6, bold: true, color: COLORS.muted });
        text(LEFT + 350, y + 22, run.dnf === true ? "DNF" : safeTime(result), {
            size: 9, bold: true, color: run.dnf === true ? COLORS.red : COLORS.ink
        });
        y += 31;

        const splits = Array.isArray(run.splits) ? run.splits : [];
        if (splits.length) {
            ensureSpace(34);
            rect(LEFT, y, CONTENT_WIDTH, 17, COLORS.soft);
            text(LEFT + 8, y + 11.5, "ZWISCHENZEIT", {
                size: 6.3, bold: true, color: COLORS.muted
            });
            text(LEFT + 270, y + 11.5, "LAUFZEIT · EINGABE", {
                size: 6.3, bold: true, color: COLORS.muted
            });
            text(LEFT + 405, y + 11.5, "ABSCHNITT · BERECHNET", {
                size: 6.0, bold: true, color: COLORS.muted
            });
            y += 17;

            splits.forEach((split) => {
                ensureSpace(25);
                const compare = comparisons.get(split.id);
                const running = Number.isSafeInteger(split.runningMilliseconds) ? split.runningMilliseconds : null;
                const interval = Number.isSafeInteger(split.intervalMilliseconds) ? split.intervalMilliseconds : null;
                let runningColor = COLORS.ink;
                let runningFill = null;
                let intervalColor = COLORS.ink;
                let intervalFill = null;

                if (compare && running !== null && compare.runningMin !== compare.runningMax) {
                    if (running === compare.runningMin) {
                        runningColor = COLORS.green;
                        runningFill = COLORS.greenSoft;
                    } else if (running === compare.runningMax) {
                        runningColor = COLORS.red;
                        runningFill = COLORS.redSoft;
                    }
                }
                if (compare && interval !== null && compare.intervalMin !== compare.intervalMax) {
                    if (interval === compare.intervalMin) {
                        intervalColor = COLORS.green;
                        intervalFill = COLORS.greenSoft;
                    } else if (interval === compare.intervalMax) {
                        intervalColor = COLORS.red;
                        intervalFill = COLORS.redSoft;
                    }
                }
                if (runningFill) rect(LEFT + 265, y + 1, 124, 22, runningFill);
                if (intervalFill) rect(LEFT + 400, y + 1, 112, 22, intervalFill);
                text(LEFT + 8, y + 12, split.label || split.id, { size: 7.2 });
                text(LEFT + 270, y + 12, safeTime(running), {
                    size: 7.2, bold: true, color: runningColor
                });
                text(LEFT + 405, y + 11, safeTime(interval), {
                    size: 7.2, color: intervalColor
                });
                if (interval !== null) {
                    const origin = split.intervalFromLabel || "Start";
                    text(LEFT + 405, y + 20, "ab " + origin, {
                        size: 5.2, color: intervalColor
                    });
                }
                line(LEFT + 7, y + 23, RIGHT - 7, y + 23, COLORS.line, 0.35);
                y += 24;
            });
            y += 4;
        }

        const details = [];
        (Array.isArray(run.faults) ? run.faults : []).forEach((fault) => {
            details.push("Fehler: " + fault.label + " (+" + safeTime(fault.penaltyMilliseconds) + ")");
        });
        if (run.legacyPenaltyMilliseconds > 0) {
            details.push("Bisherige Strafzeit: +" + safeTime(run.legacyPenaltyMilliseconds));
        }
        if (run.faultPoints > 0) details.push("Alte Fehlerpunkte: " + run.faultPoints);
        (Array.isArray(run.tags) ? run.tags : []).forEach((tag) => {
            details.push(tag.positionLabel
                ? tag.positionLabel + ": " + tag.label
                : (tag.groupLabel || "Tag") + ": " + tag.label);
        });
        if (details.length) {
            ensureSpace(18);
            paragraphFlow(details.join("  ·  "), LEFT + 8, CONTENT_WIDTH - 16, {
                size: 6.8, leading: 9, color: COLORS.muted
            });
            y += 4;
        }
        if (run.notes) {
            ensureSpace(24);
            text(LEFT + 8, y + 8, "NOTIZ", { size: 6, bold: true, color: COLORS.muted });
            y += 12;
            paragraphFlow(run.notes, LEFT + 8, CONTENT_WIDTH - 16, {
                size: 7, leading: 9, color: COLORS.ink
            });
            y += 4;
        }
        line(LEFT, y, RIGHT, y, COLORS.line, 0.6);
        y += 13;
    }

    function drawTagBreakdown(group) {
        if (!group.items.length) return;
        // Überschrift, Tabellenkopf und mindestens eine Datenzeile zusammenhalten.
        ensureSpace(70);
        sectionTitle(group.title);
        rect(LEFT, y, CONTENT_WIDTH, 22, COLORS.soft);
        text(LEFT + 7, y + 14, "TAG", { size: 5.3, bold: true, color: COLORS.muted });
        text(LEFT + 188, y + 14, "LÄUFE", { size: 5.0, bold: true, color: COLORS.muted });
        text(LEFT + 235, y + 14, "FEHLER", { size: 5.0, bold: true, color: COLORS.muted });
        text(LEFT + 290, y + 14, "Ø GESAMT", { size: 5.0, bold: true, color: COLORS.muted });
        text(LEFT + 370, y + 14, "Ø ENDZEIT", { size: 5.0, bold: true, color: COLORS.muted });
        text(LEFT + 465, y + 14, "FEHLERFREI %", { size: 4.7, bold: true, color: COLORS.muted });
        y += 22;

        group.items.forEach((item) => {
            const labelLines = wrapText(item.label, 165, 6.1);
            const rowHeight = Math.max(19, labelLines.length * 8 + 5);
            ensureSpace(rowHeight);
            labelLines.forEach((label, index) => {
                text(LEFT + 7, y + 10 + index * 8, label, { size: 6.1 });
            });
            text(LEFT + 188, y + 12, String(item.runCount), { size: 5.8, bold: true });
            text(LEFT + 235, y + 12, String(item.faultyRunCount), {
                size: 5.8,
                bold: item.faultyRunCount > 0,
                color: item.faultyRunCount > 0 ? COLORS.red : COLORS.muted
            });
            text(LEFT + 290, y + 12, safeTime(item.averageOverallMilliseconds), { size: 5.7 });
            text(LEFT + 370, y + 12, safeTime(item.averageResultMilliseconds), { size: 5.7 });
            text(LEFT + 465, y + 12, safePercentage(item.errorFreeRunPercentage), { size: 5.7 });
            line(LEFT + 6, y + rowHeight - 1, RIGHT - 6, y + rowHeight - 1, COLORS.line, 0.35);
            y += rowHeight;
        });
        y += 7;
    }

    function drawSummary(day) {
        const stats = calculateTrainingDaySummary(day);
        ensureSpace(100);
        sectionTitle("Tageszusammenfassung");
        const metrics = [
            ["LÄUFE GESAMT", String(stats.runCount)],
            ["DNF-LÄUFE", String(stats.dnfRunCount)],
            ["FEHLERHAFTE LÄUFE", String(stats.faultyRunCount)],
            ["Ø GESAMTZEIT", safeTime(stats.averageOverallMilliseconds)],
            ["Ø ENDZEIT INKL. STRAFE", safeTime(stats.averageResultMilliseconds)],
            ["FEHLERFREIE LÄUFE", safePercentage(stats.errorFreeRunPercentage)]
        ];
        const gap = 6;
        const width = (CONTENT_WIDTH - gap * 5) / 6;
        metrics.forEach((metric, index) => {
            const x = LEFT + index * (width + gap);
            rect(x, y, width, 52, COLORS.soft, COLORS.line);
            const labelLines = wrapText(metric[0], width - 12, 4.7);
            labelLines.slice(0, 2).forEach((label, lineIndex) => {
                text(x + 6, y + 11 + lineIndex * 7, label, {
                    size: 4.7, bold: true, color: COLORS.muted
                });
            });
            text(x + 6, y + 42, metric[1], { size: 8.0, bold: true, color: COLORS.ink });
        });
        y += 63;

        stats.tagGroups.forEach(drawTagBreakdown);

        if (!stats.splitStats.length) {
            paragraphFlow("Für diesen Trainingstag sind keine Zwischenzeiten gespeichert.", LEFT + 2, CONTENT_WIDTH - 4, {
                size: 7.2, color: COLORS.muted
            });
            y += 8;
            return;
        }

        ensureSpace(28 + stats.splitStats.length * 17);
        text(LEFT, y + 8, "DURCHSCHNITTLICHE ZWISCHENZEITEN", {
            size: 7.1, bold: true, color: COLORS.cyan
        });
        y += 15;
        rect(LEFT, y, CONTENT_WIDTH, 25, COLORS.soft);
        text(LEFT + 7, y + 10, "MESSPUNKT", { size: 5.6, bold: true, color: COLORS.muted });
        text(LEFT + 165, y + 10, "Ø LAUFZEIT", { size: 5.6, bold: true, color: COLORS.muted });
        text(LEFT + 260, y + 10, "Ø ABSCHNITT", { size: 5.6, bold: true, color: COLORS.muted });
        text(LEFT + 340, y + 10, "BEST / LANGSAM", { size: 5.0, bold: true, color: COLORS.muted });
        text(LEFT + 340, y + 19, "LAUFZEIT", { size: 4.8, bold: true, color: COLORS.muted });
        text(LEFT + 450, y + 10, "BEST / LANGSAM", { size: 4.7, bold: true, color: COLORS.muted });
        text(LEFT + 450, y + 19, "ABSCHNITT", { size: 4.8, bold: true, color: COLORS.muted });
        y += 25;

        stats.splitStats.forEach((split) => {
            ensureSpace(17);
            text(LEFT + 7, y + 11, split.label, { size: 6.4 });
            text(LEFT + 165, y + 11, safeTime(split.averageRunningMilliseconds), {
                size: 6.3, bold: true
            });
            text(LEFT + 260, y + 11, safeTime(split.averageIntervalMilliseconds), { size: 6.3 });
            const runningPair = split.bestRunningMilliseconds === null
                ? "—"
                : safeTime(split.bestRunningMilliseconds) + " / " + safeTime(split.worstRunningMilliseconds);
            const intervalPair = split.bestIntervalMilliseconds === null
                ? "—"
                : safeTime(split.bestIntervalMilliseconds) + " / " + safeTime(split.worstIntervalMilliseconds);
            text(LEFT + 340, y + 11, runningPair, { size: 5.1, color: COLORS.muted });
            text(LEFT + 450, y + 11, intervalPair, { size: 5.1, color: COLORS.muted });
            line(LEFT + 6, y + 16, RIGHT - 6, y + 16, COLORS.line, 0.35);
            y += 17;
        });
        y += 5;
        text(LEFT + 2, y + 8, "Grün = schnellster Wert · Rot = langsamster Wert (je Messpunkt und Zeitart)", {
            size: 6.1, color: COLORS.muted
        });
        y += 15;
    }

    function finishPages() {
        const generatedAt = new Intl.DateTimeFormat("de-AT", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit"
        }).format(new Date());
        pages.forEach((page, index) => {
            page.push("q " + rgb(COLORS.line).join(" ") + " RG 0.5 w "
                + LEFT + " " + (PAGE_HEIGHT - FOOTER_TOP).toFixed(2) + " m "
                + RIGHT + " " + (PAGE_HEIGHT - FOOTER_TOP).toFixed(2) + " l S Q");
            const footerText = "MyStash · Erstellt am " + generatedAt;
            page.push("BT /F1 6 Tf " + rgb(COLORS.muted).join(" ") + " rg 1 0 0 1 "
                + LEFT + " 18 Tm <" + toPdfHex(footerText) + "> Tj ET");
            const pageLabel = "Seite " + (index + 1) + " / " + pages.length;
            page.push("BT /F1 6 Tf " + rgb(COLORS.muted).join(" ") + " rg 1 0 0 1 "
                + (RIGHT - measureText(pageLabel, 6)).toFixed(2) + " 18 Tm <"
                + toPdfHex(pageLabel) + "> Tj ET");
        });
    }

    function build(dayList) {
        dayList.forEach((day) => {
            if (!day?.date || !Array.isArray(day.runs) || !day.runs.length) return;
            const runs = [...day.runs].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
            const normalizedDay = { date: day.date, runs: runs };
            beginDay(normalizedDay);
            sectionTitle("Laufübersicht");
            const comparisons = buildSplitComparison(runs);
            runs.forEach((run, index) => drawRun(run, index, comparisons));
            drawSummary(normalizedDay);
        });

        if (!pages.length) throw new Error("Keine Trainingstage mit Läufen zum Exportieren ausgewählt.");
        finishPages();
        return pages;
    }

    return { build: build };
}

function createPdfBlob(pages) {
    const objects = [];
    objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
    objects[5] = "<< /Title (MyStash Trainingsbericht) /Producer (MyStash PDF Export) >>";

    const pageRefs = [];
    let nextObject = 6;
    pages.forEach((commands) => {
        const pageObject = nextObject++;
        const contentObject = nextObject++;
        pageRefs.push(pageObject + " 0 R");
        const stream = commands.join("\n");
        objects[pageObject] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "
            + PAGE_WIDTH + " " + PAGE_HEIGHT + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "
            + contentObject + " 0 R >>";
        objects[contentObject] = "<< /Length " + stream.length + " >>\nstream\n"
            + stream + "\nendstream";
    });
    objects[2] = "<< /Type /Pages /Kids [" + pageRefs.join(" ") + "] /Count " + pageRefs.length + " >>";

    let pdf = "%PDF-1.4\n%MyStash\n";
    const offsets = [0];
    for (let index = 1; index < objects.length; index += 1) {
        offsets[index] = pdf.length;
        pdf += index + " 0 obj\n" + objects[index] + "\nendobj\n";
    }
    const xrefOffset = pdf.length;
    pdf += "xref\n0 " + objects.length + "\n0000000000 65535 f \n";
    for (let index = 1; index < objects.length; index += 1) {
        pdf += String(offsets[index]).padStart(10, "0") + " 00000 n \n";
    }
    pdf += "trailer\n<< /Size " + objects.length + " /Root 1 0 R /Info 5 0 R >>\n"
        + "startxref\n" + xrefOffset + "\n%%EOF";
    return new Blob([pdf], { type: "application/pdf" });
}

/** Erstellt einen A4-PDF-Bericht für einen oder mehrere ausgewählte Trainingstage. */
export function createTrainingDayPdf(days) {
    if (!Array.isArray(days) || !days.length) throw new Error("Bitte mindestens einen Trainingstag auswählen.");
    const writer = createPageWriter();
    const pages = writer.build(days);
    return createPdfBlob(pages);
}

export { toPdfHex, wrapText };
