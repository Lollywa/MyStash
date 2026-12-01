/** Pure data and time helpers for Bewerbsgruppen Training. */

export const STORAGE_KEY = "mystash:bwg-training:v1";
export const SPLIT_DEFINITIONS = Object.freeze([
    { id: "coupling", label: "Kupplung" },
    { id: "distributor", label: "Verteiler" },
    { id: "water", label: "Wasser am Strahlrohr" },
    { id: "finish", label: "Ziel" }
]);

/** Parse seconds entered with either a decimal point or comma into whole milliseconds. */
export function parseSecondsToMilliseconds(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return null;
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(raw)) {
        throw new Error("Bitte eine Zeit in Sekunden eingeben, z. B. 42,8 oder 42.80.");
    }

    const seconds = Number(raw.replace(",", "."));
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600) {
        throw new Error("Die Zeit muss zwischen 0 und 3.600 Sekunden liegen.");
    }

    return Math.round(seconds * 1000);
}

/** Format stored milliseconds as German seconds with hundredth precision. */
export function formatMilliseconds(milliseconds) {
    if (!Number.isSafeInteger(milliseconds) || milliseconds < 0) return "—";
    return `${(milliseconds / 1000).toFixed(2).replace(".", ",")} s`;
}

export function isValidDateKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function createId(prefix = "item") {
    if (globalThis.crypto?.randomUUID) return `${prefix}-${globalThis.crypto.randomUUID()}`;
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeTrainingData(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const days = Array.isArray(source.days) ? source.days : [];
    const runs = Array.isArray(source.runs) ? source.runs : [];

    const normalizedDays = days
        .filter((day) => day && typeof day.id === "string" && isValidDateKey(day.date))
        .map((day) => ({
            id: day.id,
            date: day.date,
            focus: typeof day.focus === "string" ? day.focus : "",
            location: typeof day.location === "string" ? day.location : "",
            notes: typeof day.notes === "string" ? day.notes : "",
            tagIds: Array.isArray(day.tagIds) ? day.tagIds.filter((id) => typeof id === "string") : [],
            createdAt: Number.isFinite(day.createdAt) ? day.createdAt : Date.now(),
            updatedAt: Number.isFinite(day.updatedAt) ? day.updatedAt : Date.now()
        }));
    const dayIds = new Set(normalizedDays.map((day) => day.id));

    const normalizedRuns = runs
        .filter((run) => run && typeof run.id === "string" && dayIds.has(run.trainingDayId))
        .filter((run) => Number.isSafeInteger(run.overallMilliseconds) && run.overallMilliseconds >= 0)
        .map((run) => {
            const splits = {};
            for (const { id } of SPLIT_DEFINITIONS) {
                const value = run.splits?.[id];
                splits[id] = Number.isSafeInteger(value) && value >= 0 ? value : null;
            }
            return {
                id: run.id,
                trainingDayId: run.trainingDayId,
                overallMilliseconds: run.overallMilliseconds,
                splits,
                penaltyMilliseconds: Number.isSafeInteger(run.penaltyMilliseconds) && run.penaltyMilliseconds >= 0
                    ? run.penaltyMilliseconds : 0,
                faultPoints: Number.isSafeInteger(run.faultPoints) && run.faultPoints >= 0
                    ? run.faultPoints : 0,
                notes: typeof run.notes === "string" ? run.notes : "",
                tagIds: Array.isArray(run.tagIds) ? run.tagIds.filter((id) => typeof id === "string") : [],
                createdAt: Number.isFinite(run.createdAt) ? run.createdAt : Date.now(),
                updatedAt: Number.isFinite(run.updatedAt) ? run.updatedAt : Date.now()
            };
        });

    return { version: 1, days: normalizedDays, runs: normalizedRuns };
}

export function buildTrainingDay({ id, date, focus = "", location = "", notes = "" }, timestamp = Date.now()) {
    if (!isValidDateKey(date)) throw new Error("Bitte ein gültiges Datum auswählen.");
    return {
        id: id || createId("training-day"),
        date,
        focus: String(focus).trim(),
        location: String(location).trim(),
        notes: String(notes).trim(),
        tagIds: [],
        createdAt: timestamp,
        updatedAt: timestamp
    };
}

export function buildRun({
    id,
    trainingDayId,
    overallTime,
    splitValues = {},
    penaltyTime = "",
    faultPoints = "",
    notes = ""
}, timestamp = Date.now()) {
    const overallMilliseconds = parseSecondsToMilliseconds(overallTime);
    if (overallMilliseconds === null) throw new Error("Bitte die Gesamtzeit eintragen.");

    const splits = {};
    for (const { id: splitId, label } of SPLIT_DEFINITIONS) {
        const raw = splitValues[splitId];
        try {
            splits[splitId] = raw === undefined || String(raw).trim() === ""
                ? null
                : parseSecondsToMilliseconds(raw);
        } catch (error) {
            throw new Error(`${label}: ${error.message}`);
        }
    }

    const penaltyMilliseconds = penaltyTime === undefined || String(penaltyTime).trim() === ""
        ? 0
        : parseSecondsToMilliseconds(penaltyTime);
    if (penaltyMilliseconds === null) throw new Error("Die Strafzeit ist ungültig.");

    const rawFaultPoints = String(faultPoints ?? "").trim();
    const parsedFaultPoints = rawFaultPoints === "" ? 0 : Number(rawFaultPoints);
    if (!Number.isSafeInteger(parsedFaultPoints) || parsedFaultPoints < 0) {
        throw new Error("Fehlerpunkte müssen eine nicht-negative ganze Zahl sein.");
    }

    return {
        id: id || createId("run"),
        trainingDayId,
        overallMilliseconds,
        splits,
        penaltyMilliseconds,
        faultPoints: parsedFaultPoints,
        notes: String(notes).trim(),
        tagIds: [],
        createdAt: timestamp,
        updatedAt: timestamp
    };
}

export function sortRunsForDay(runs, trainingDayId) {
    return runs
        .filter((run) => run.trainingDayId === trainingDayId)
        .slice()
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}
