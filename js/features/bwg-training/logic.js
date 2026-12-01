/** Pure data and time helpers for Bewerbsgruppen Training. */
export const STORAGE_KEY = "mystash:bwg-training:v1";

export const DEFAULT_SPLIT_DEFINITIONS = Object.freeze([
    { id: "coupling", label: "Kupplung" },
    { id: "distributor", label: "Verteiler" },
    { id: "water", label: "Wasser am Strahlrohr" },
    { id: "finish", label: "Ziel" }
]);

export const DEFAULT_TAG_GROUPS = Object.freeze([
    { id: "suction", code: "03", title: "Verwendete Sauger", options: [] },
    { id: "rating", code: "04", title: "Wertung", options: [] },
    { id: "team", code: "05", title: "Mannschaft", options: [] }
]);

export function parseSecondsToMilliseconds(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return null;
    if (!/^\d+(?:[.,]\d{1,3})?$/.test(raw)) {
        throw new Error("Bitte Sekunden eingeben, z. B. 2,50 oder 42.8.");
    }
    const seconds = Number(raw.replace(",", "."));
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600) {
        throw new Error("Die Zeit muss zwischen 0 und 3.600 Sekunden liegen.");
    }
    return Math.round(seconds * 1000);
}

export function formatMilliseconds(milliseconds) {
    if (!Number.isSafeInteger(milliseconds) || milliseconds < 0) return "n.V.";
    return (milliseconds / 1000).toFixed(2).replace(".", ",") + " s";
}

export function formatInputMilliseconds(milliseconds) {
    if (!Number.isSafeInteger(milliseconds) || milliseconds < 0) return "";
    return (milliseconds / 1000).toFixed(2).replace(".", ",");
}

export function isValidDateKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function createId(prefix = "item") {
    if (globalThis.crypto?.randomUUID) return prefix + "-" + globalThis.crypto.randomUUID();
    return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

function normalizeSplitDefinitions(value) {
    if (!Array.isArray(value)) return DEFAULT_SPLIT_DEFINITIONS.map((item) => ({ ...item }));
    const result = value
        .filter((item) => item && typeof item.id === "string" && typeof item.label === "string" && item.label.trim())
        .slice(0, 20)
        .map((item) => ({ id: item.id, label: item.label.trim() }));
    return result.length ? result : DEFAULT_SPLIT_DEFINITIONS.map((item) => ({ ...item }));
}

function normalizeFaultDefinitions(value) {
    if (!Array.isArray(value)) return [];
    return value
        .filter((item) => item && typeof item.id === "string" && typeof item.label === "string"
            && item.label.trim() && Number.isSafeInteger(item.penaltyMilliseconds)
            && item.penaltyMilliseconds > 0)
        .slice(0, 50)
        .map((item) => ({
            id: item.id,
            label: item.label.trim(),
            penaltyMilliseconds: item.penaltyMilliseconds
        }));
}

function normalizeTagGroups(value) {
    const savedGroups = new Map(
        (Array.isArray(value) ? value : [])
            .filter((group) => group && typeof group.id === "string")
            .map((group) => [group.id, group])
    );
    return DEFAULT_TAG_GROUPS.map((defaultGroup) => {
        const saved = savedGroups.get(defaultGroup.id);
        const options = (Array.isArray(saved?.options) ? saved.options : [])
            .filter((option) => option && typeof option.id === "string"
                && typeof option.label === "string" && option.label.trim())
            .slice(0, 50)
            .map((option) => ({ id: option.id, label: option.label.trim() }));
        return { ...defaultGroup, options };
    });
}

function normalizeRunV2(run) {
    if (!run || typeof run.id !== "string" || !isValidDateKey(run.date)
        || !Number.isSafeInteger(run.overallMilliseconds) || run.overallMilliseconds < 0) return null;

    const splits = Array.isArray(run.splits)
        ? run.splits.filter((split) => split && typeof split.id === "string")
            .map((split) => ({
                id: split.id,
                label: typeof split.label === "string" ? split.label : split.id,
                runningMilliseconds: Number.isSafeInteger(split.runningMilliseconds) && split.runningMilliseconds >= 0
                    ? split.runningMilliseconds : null,
                intervalMilliseconds: Number.isSafeInteger(split.intervalMilliseconds) && split.intervalMilliseconds >= 0
                    ? split.intervalMilliseconds : null,
                intervalFromLabel: typeof split.intervalFromLabel === "string" ? split.intervalFromLabel : "Start"
            }))
        : [];
    const faults = Array.isArray(run.faults)
        ? run.faults.filter((fault) => fault && typeof fault.id === "string")
            .map((fault) => ({
                id: fault.id,
                label: typeof fault.label === "string" ? fault.label : "Fehler",
                penaltyMilliseconds: Number.isSafeInteger(fault.penaltyMilliseconds) && fault.penaltyMilliseconds > 0
                    ? fault.penaltyMilliseconds : 0
            }))
        : [];
    const tags = Array.isArray(run.tags)
        ? run.tags.filter((tag) => tag && typeof tag.groupId === "string" && typeof tag.optionId === "string")
            .map((tag) => ({
                groupId: tag.groupId,
                groupLabel: typeof tag.groupLabel === "string" ? tag.groupLabel : tag.groupId,
                optionId: tag.optionId,
                label: typeof tag.label === "string" ? tag.label : tag.optionId
            }))
        : [];
    const faultPenaltyMilliseconds = faults.reduce((sum, fault) => sum + fault.penaltyMilliseconds, 0);
    const legacyPenaltyMilliseconds = Number.isSafeInteger(run.legacyPenaltyMilliseconds)
        && run.legacyPenaltyMilliseconds > 0 ? run.legacyPenaltyMilliseconds : 0;
    const penaltyMilliseconds = faultPenaltyMilliseconds + legacyPenaltyMilliseconds;

    return {
        id: run.id,
        date: run.date,
        overallMilliseconds: run.overallMilliseconds,
        splits,
        faults,
        tags,
        faultPenaltyMilliseconds,
        legacyPenaltyMilliseconds,
        penaltyMilliseconds,
        resultMilliseconds: run.overallMilliseconds + penaltyMilliseconds,
        faultPoints: Number.isSafeInteger(run.faultPoints) && run.faultPoints >= 0 ? run.faultPoints : 0,
        notes: typeof run.notes === "string" ? run.notes : "",
        createdAt: Number.isFinite(run.createdAt) ? run.createdAt : Date.now(),
        updatedAt: Number.isFinite(run.updatedAt) ? run.updatedAt : Date.now()
    };
}

function migrateLegacyData(source, settings) {
    const dayDates = new Map(
        (Array.isArray(source.days) ? source.days : [])
            .filter((day) => day && typeof day.id === "string" && isValidDateKey(day.date))
            .map((day) => [day.id, day.date])
    );
    const runs = [];

    for (const oldRun of Array.isArray(source.runs) ? source.runs : []) {
        const date = oldRun && (oldRun.date || dayDates.get(oldRun.trainingDayId));
        if (!oldRun || typeof oldRun.id !== "string" || !isValidDateKey(date)
            || !Number.isSafeInteger(oldRun.overallMilliseconds) || oldRun.overallMilliseconds < 0) continue;

        let previousMeasured = null;
        let previousMeasuredLabel = "Start";
        const oldSplits = DEFAULT_SPLIT_DEFINITIONS.map((definition) => {
            const value = oldRun.splits?.[definition.id];
            const validValue = Number.isSafeInteger(value) && value >= 0 ? value : null;
            const intervalMilliseconds = validValue === null
                ? null
                : validValue - (previousMeasured ?? 0);
            const intervalFromLabel = previousMeasuredLabel;
            if (validValue !== null) {
                previousMeasured = validValue;
                previousMeasuredLabel = definition.label;
            }
            return {
                id: definition.id,
                label: definition.label,
                runningMilliseconds: validValue,
                intervalMilliseconds: intervalMilliseconds !== null && intervalMilliseconds >= 0
                    ? intervalMilliseconds : null,
                intervalFromLabel: validValue === null ? "Start" : intervalFromLabel
            };
        });

        const legacyPenaltyMilliseconds = Number.isSafeInteger(oldRun.penaltyMilliseconds)
            && oldRun.penaltyMilliseconds > 0 ? oldRun.penaltyMilliseconds : 0;
        const normalized = normalizeRunV2({
            id: oldRun.id,
            date,
            overallMilliseconds: oldRun.overallMilliseconds,
            splits: oldSplits,
            faults: [],
            tags: [],
            legacyPenaltyMilliseconds,
            faultPoints: oldRun.faultPoints,
            notes: oldRun.notes,
            createdAt: oldRun.createdAt,
            updatedAt: oldRun.updatedAt
        });
        if (normalized) runs.push(normalized);
    }

    return { version: 3, settings, runs };
}

export function normalizeTrainingData(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const settings = {
        splitDefinitions: normalizeSplitDefinitions(source.settings?.splitDefinitions),
        faultDefinitions: normalizeFaultDefinitions(source.settings?.faultDefinitions),
        tagGroups: normalizeTagGroups(source.settings?.tagGroups)
    };

    if (source.version !== 2 && source.version !== 3) return migrateLegacyData(source, settings);
    const runs = (Array.isArray(source.runs) ? source.runs : [])
        .map(normalizeRunV2)
        .filter(Boolean);
    return { version: 3, settings, runs };
}

export function buildRun({
    id,
    date,
    splitDefinitions,
    splitValues = {},
    overallTime,
    selectedFaultIds = [],
    faultDefinitions = [],
    tagGroups = DEFAULT_TAG_GROUPS,
    selectedTagIds = {},
    legacyPenaltyMilliseconds = 0,
    faultPoints = 0,
    notes = "",
    createdAt
}, timestamp = Date.now()) {
    if (!isValidDateKey(date)) throw new Error("Bitte ein gültiges Datum auswählen.");
    const overallMilliseconds = parseSecondsToMilliseconds(overallTime);
    if (overallMilliseconds === null) throw new Error("Bitte die Gesamtzeit eintragen.");

    let previousMeasured = null;
    let previousMeasuredLabel = "Start";
    const splits = splitDefinitions.map((definition) => {
        const rawValue = splitValues[definition.id];
        const runningMilliseconds = rawValue === null || rawValue === undefined || rawValue === ""
            ? null
            : Number.isSafeInteger(rawValue) ? rawValue : parseSecondsToMilliseconds(rawValue);

        if (runningMilliseconds !== null && (!Number.isSafeInteger(runningMilliseconds) || runningMilliseconds < 0)) {
            throw new Error(definition.label + ": Ungültige Zeit.");
        }
        if (runningMilliseconds !== null && previousMeasured !== null && runningMilliseconds < previousMeasured) {
            throw new Error(definition.label + ": Die laufende Zeit darf nicht kleiner als die vorherige Messung sein.");
        }
        const intervalMilliseconds = runningMilliseconds === null
            ? null
            : runningMilliseconds - (previousMeasured ?? 0);
        const intervalFromLabel = previousMeasuredLabel;
        if (runningMilliseconds !== null) {
            previousMeasured = runningMilliseconds;
            previousMeasuredLabel = definition.label;
        }

        return {
            id: definition.id,
            label: definition.label.trim(),
            runningMilliseconds,
            intervalMilliseconds,
            intervalFromLabel: runningMilliseconds === null ? "Start" : intervalFromLabel
        };
    });

    if (previousMeasured !== null && overallMilliseconds < previousMeasured) {
        throw new Error("Die Gesamtzeit darf nicht kleiner als die letzte Zwischenzeit sein.");
    }

    const selectedFaults = new Set(selectedFaultIds);
    const faults = faultDefinitions
        .filter((fault) => selectedFaults.has(fault.id))
        .map((fault) => ({
            id: fault.id,
            label: fault.label,
            penaltyMilliseconds: fault.penaltyMilliseconds
        }));
    const selectedTags = [];
    const selectedByGroup = selectedTagIds && typeof selectedTagIds === "object" ? selectedTagIds : {};
    tagGroups.forEach((group) => {
        const selectedOptions = new Set(Array.isArray(selectedByGroup[group.id]) ? selectedByGroup[group.id] : []);
        group.options
            .filter((option) => selectedOptions.has(option.id))
            .forEach((option) => selectedTags.push({
                groupId: group.id,
                groupLabel: group.title,
                optionId: option.id,
                label: option.label
            }));
    });

    const faultPenaltyMilliseconds = faults.reduce((sum, fault) => sum + fault.penaltyMilliseconds, 0);
    const safeLegacyPenalty = Number.isSafeInteger(legacyPenaltyMilliseconds) && legacyPenaltyMilliseconds > 0
        ? legacyPenaltyMilliseconds : 0;
    const safeFaultPoints = Number.isSafeInteger(Number(faultPoints)) && Number(faultPoints) >= 0
        ? Number(faultPoints) : 0;
    const penaltyMilliseconds = faultPenaltyMilliseconds + safeLegacyPenalty;

    return {
        id: id || createId("run"),
        date,
        overallMilliseconds,
        splits,
        faults,
        tags: selectedTags,
        faultPenaltyMilliseconds,
        legacyPenaltyMilliseconds: safeLegacyPenalty,
        penaltyMilliseconds,
        resultMilliseconds: overallMilliseconds + penaltyMilliseconds,
        faultPoints: safeFaultPoints,
        notes: String(notes).trim(),
        createdAt: Number.isFinite(createdAt) ? createdAt : timestamp,
        updatedAt: timestamp
    };
}

export function sortRunsForDate(runs, date) {
    return runs
        .filter((run) => run.date === date)
        .slice()
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}
