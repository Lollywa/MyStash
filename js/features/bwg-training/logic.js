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
    { id: "rating", code: "04", title: "Wertung", options: [] }
]);

export const DEFAULT_TEAM_POSITIONS = Object.freeze([
    { id: "gkd", label: "GKD" },
    { id: "me", label: "ME" },
    { id: "ma", label: "MA" },
    { id: "01-atf", label: "ATF" },
    { id: "02-atm", label: "ATM" },
    { id: "03-wtf", label: "WTF" },
    { id: "04-wtm", label: "WTM" },
    { id: "05-stf", label: "STF" },
    { id: "06-stm", label: "STM" }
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

function normalizeTeamSettings(sharedTagsValue, positionsValue, legacyTeamOptions = [], savedRuns = []) {
    const hasSharedCatalog = Array.isArray(sharedTagsValue);
    const teamTags = [];
    const tagsByLabel = new Map();
    const usedIds = new Set();
    const idMap = new Map();

    function addTag(candidate) {
        if (!candidate || typeof candidate.label !== "string" || !candidate.label.trim()) return null;
        const label = candidate.label.trim();
        const labelKey = label.toLocaleLowerCase("de-AT");
        const existing = tagsByLabel.get(labelKey);
        if (existing) {
            if (typeof candidate.id === "string") idMap.set(candidate.id, existing.id);
            return existing.id;
        }

        let id = typeof candidate.id === "string" && candidate.id.trim() ? candidate.id.trim() : "";
        if (!id || usedIds.has(id)) {
            const base = "team-tag-" + labelKey.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
                .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "team-tag";
            id = base;
            let suffix = 2;
            while (usedIds.has(id)) id = base + "-" + suffix++;
        }
        const tag = { id, label };
        teamTags.push(tag);
        tagsByLabel.set(labelKey, tag);
        usedIds.add(id);
        if (typeof candidate.id === "string") idMap.set(candidate.id, id);
        return id;
    }

    (hasSharedCatalog ? sharedTagsValue : []).forEach(addTag);

    const legacyPositionOptions = (Array.isArray(positionsValue) ? positionsValue : [])
        .flatMap((position) => Array.isArray(position?.options) ? position.options : []);
    [...legacyPositionOptions, ...(Array.isArray(legacyTeamOptions) ? legacyTeamOptions : [])].forEach(addTag);

    // Keep legacy tags referenced by saved runs available for lossless editing.
    if (!hasSharedCatalog) {
        (Array.isArray(savedRuns) ? savedRuns : []).forEach((run) => {
            (Array.isArray(run?.tags) ? run.tags : [])
                .filter((tag) => tag && tag.groupId === "team" && tag.positionId)
                .forEach(addTag);
        });
    }

    const allTeamTagIds = teamTags.map((tag) => tag.id);
    const teamPositions = DEFAULT_TEAM_POSITIONS.map((defaultPosition) => ({
        ...defaultPosition,
        tagIds: [...allTeamTagIds]
    }));

    return { teamTags, teamPositions, idMap };
}

function normalizeTeamPresets(value, ratingOptions, teamTags, teamPositions) {
    const savedByRating = new Map(
        (Array.isArray(value) ? value : [])
            .filter((preset) => preset && typeof preset.ratingOptionId === "string")
            .map((preset) => [preset.ratingOptionId, preset])
    );
    const allowedTagIds = new Set(teamTags.map((tag) => tag.id));
    return ratingOptions.map((rating) => {
        const saved = savedByRating.get(rating.id);
        const positionTagIds = {};
        teamPositions.forEach((position) => {
            const tagId = saved?.positionTagIds?.[position.id];
            if (typeof tagId === "string"
                && allowedTagIds.has(tagId)
                && (position.tagIds || []).includes(tagId)) {
                positionTagIds[position.id] = tagId;
            }
        });
        return { ratingOptionId: rating.id, positionTagIds };
    });
}

function normalizeRun(run, teamTagIdMap = null) {
    const isDnf = run?.dnf === true;
    if (!run || typeof run.id !== "string" || !isValidDateKey(run.date)
        || (!isDnf && (!Number.isSafeInteger(run.overallMilliseconds) || run.overallMilliseconds < 0))) return null;

    const splits = Array.isArray(run.splits)
        ? run.splits.filter((split) => split && typeof split.id === "string")
            .map((split) => ({
                id: split.id,
                label: typeof split.label === "string" ? split.label : split.id,
                runningMilliseconds: Number.isSafeInteger(split.runningMilliseconds) && split.runningMilliseconds > 0
                    ? split.runningMilliseconds : null,
                intervalMilliseconds: Number.isSafeInteger(split.runningMilliseconds) && split.runningMilliseconds > 0
                    && Number.isSafeInteger(split.intervalMilliseconds) && split.intervalMilliseconds >= 0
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
                optionId: tag.groupId === "team" && teamTagIdMap?.has(tag.optionId)
                    ? teamTagIdMap.get(tag.optionId) : tag.optionId,
                label: typeof tag.label === "string" ? tag.label : tag.optionId,
                positionId: typeof tag.positionId === "string" ? tag.positionId : null,
                positionLabel: DEFAULT_TEAM_POSITIONS.find((position) => position.id === tag.positionId)?.label
                    || (typeof tag.positionLabel === "string" ? tag.positionLabel : null)
            }))
        : [];
    const faultPenaltyMilliseconds = faults.reduce((sum, fault) => sum + fault.penaltyMilliseconds, 0);
    const legacyPenaltyMilliseconds = Number.isSafeInteger(run.legacyPenaltyMilliseconds)
        && run.legacyPenaltyMilliseconds > 0 ? run.legacyPenaltyMilliseconds : 0;
    const penaltyMilliseconds = faultPenaltyMilliseconds + legacyPenaltyMilliseconds;

    return {
        id: run.id,
        date: run.date,
        overallMilliseconds: isDnf ? null : run.overallMilliseconds,
        dnf: isDnf,
        splits,
        faults,
        tags,
        faultPenaltyMilliseconds,
        legacyPenaltyMilliseconds,
        penaltyMilliseconds,
        resultMilliseconds: isDnf ? null : run.overallMilliseconds + penaltyMilliseconds,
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
            const intervalMilliseconds = validValue === null ? null : validValue - (previousMeasured ?? 0);
            const intervalFromLabel = previousMeasuredLabel;
            if (validValue !== null) {
                previousMeasured = validValue;
                previousMeasuredLabel = definition.label;
            }
            return {
                id: definition.id,
                label: definition.label,
                runningMilliseconds: validValue,
                intervalMilliseconds: intervalMilliseconds !== null && intervalMilliseconds >= 0 ? intervalMilliseconds : null,
                intervalFromLabel: validValue === null ? "Start" : intervalFromLabel
            };
        });

        const legacyPenaltyMilliseconds = Number.isSafeInteger(oldRun.penaltyMilliseconds)
            && oldRun.penaltyMilliseconds > 0 ? oldRun.penaltyMilliseconds : 0;
        const normalized = normalizeRun({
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

    return { version: 4, settings, runs };
}

export function normalizeTrainingData(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const savedTeamGroup = (Array.isArray(source.settings?.tagGroups) ? source.settings.tagGroups : [])
        .find((group) => group && group.id === "team");
    const teamSettings = normalizeTeamSettings(
        source.settings?.teamTags,
        source.settings?.teamPositions,
        savedTeamGroup?.options || [],
        source.runs || []
    );
    const tagGroups = normalizeTagGroups(source.settings?.tagGroups);
    const settings = {
        splitDefinitions: normalizeSplitDefinitions(source.settings?.splitDefinitions),
        faultDefinitions: normalizeFaultDefinitions(source.settings?.faultDefinitions),
        tagGroups,
        teamTags: teamSettings.teamTags,
        teamPositions: teamSettings.teamPositions,
        teamPresets: normalizeTeamPresets(
            source.settings?.teamPresets,
            tagGroups.find((group) => group.id === "rating")?.options || [],
            teamSettings.teamTags,
            teamSettings.teamPositions
        )
    };

    const version = Number(source.version || 0);
    if (![2, 3, 4].includes(version)) return migrateLegacyData(source, settings);
    const runs = (Array.isArray(source.runs) ? source.runs : [])
        .map((run) => normalizeRun(run, teamSettings.idMap))
        .filter(Boolean);
    return { version: 4, settings, runs };
}

export function buildRun({
    id,
    date,
    splitDefinitions,
    splitValues = {},
    overallTime,
    dnf = false,
    selectedFaultIds = [],
    faultDefinitions = [],
    tagGroups = DEFAULT_TAG_GROUPS,
    selectedTagIds = {},
    teamTags = [],
    teamPositions = DEFAULT_TEAM_POSITIONS,
    legacyTeamTags = [],
    legacyPenaltyMilliseconds = 0,
    faultPoints = 0,
    notes = "",
    createdAt
}, timestamp = Date.now()) {
    if (!isValidDateKey(date)) throw new Error("Bitte ein gültiges Datum auswählen.");
    const isDnf = dnf === true;
    const overallMilliseconds = isDnf ? null : parseSecondsToMilliseconds(overallTime);
    if (!isDnf && overallMilliseconds === null) throw new Error("Bitte die Gesamtzeit eintragen.");

    let previousMeasured = null;
    let previousMeasuredLabel = "Start";
    const splits = splitDefinitions.map((definition) => {
        const rawValue = splitValues[definition.id];
        const parsedRunningMilliseconds = rawValue === null || rawValue === undefined || rawValue === ""
            ? null
            : Number.isSafeInteger(rawValue) ? rawValue : parseSecondsToMilliseconds(rawValue);
        const runningMilliseconds = parsedRunningMilliseconds === 0 ? null : parsedRunningMilliseconds;

        if (runningMilliseconds !== null && (!Number.isSafeInteger(runningMilliseconds) || runningMilliseconds < 0)) {
            throw new Error(definition.label + ": Ungültige Zeit.");
        }
        if (runningMilliseconds !== null && previousMeasured !== null && runningMilliseconds < previousMeasured) {
            throw new Error(definition.label + ": Die laufende Zeit darf nicht kleiner als die vorherige Messung sein.");
        }
        const intervalMilliseconds = runningMilliseconds === null ? null : runningMilliseconds - (previousMeasured ?? 0);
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
    if (overallMilliseconds !== null && previousMeasured !== null && overallMilliseconds < previousMeasured) {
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
                label: option.label,
                positionId: null,
                positionLabel: null
            }));
    });

    teamPositions.forEach((position) => {
        const selectedIds = Array.from(new Set(Array.isArray(selectedByGroup["team:" + position.id])
            ? selectedByGroup["team:" + position.id] : []));
        if (selectedIds.length > 1) {
            throw new Error(position.label + ": Es darf pro Position nur ein Tag ausgewählt werden.");
        }
        const selectedId = selectedIds[0];
        if (!selectedId) return;
        const assignedTagIds = new Set(Array.isArray(position.tagIds) ? position.tagIds : []);
        const tag = teamTags.find((item) => item.id === selectedId && assignedTagIds.has(item.id));
        if (tag) selectedTags.push({
            groupId: "team",
            groupLabel: "Mannschaft",
            optionId: tag.id,
            label: tag.label,
            positionId: position.id,
            positionLabel: position.label
        });
    });

    const preservedLegacyTeamTags = (Array.isArray(legacyTeamTags) ? legacyTeamTags : [])
        .filter((tag) => tag && tag.groupId === "team" && !tag.positionId)
        .map((tag) => ({ ...tag, positionId: null, positionLabel: null }));
    preservedLegacyTeamTags.forEach((tag) => {
        if (!selectedTags.some((item) => item.groupId === "team" && item.optionId === tag.optionId)) selectedTags.push(tag);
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
        dnf: isDnf,
        splits,
        faults,
        tags: selectedTags,
        faultPenaltyMilliseconds,
        legacyPenaltyMilliseconds: safeLegacyPenalty,
        penaltyMilliseconds,
        resultMilliseconds: isDnf ? null : overallMilliseconds + penaltyMilliseconds,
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


/** Returns whether a run contains a recorded fault or legacy penalty. */
export function runHasErrors(run) {
    return Boolean(
        (Array.isArray(run?.faults) && run.faults.length)
        || (Number(run?.penaltyMilliseconds) > 0)
        || (Number(run?.legacyPenaltyMilliseconds) > 0)
        || (Number(run?.faultPoints) > 0)
    );
}

/** Gets a comparable time for the selected leaderboard metric. */
export function getLeaderboardMetric(run, metric = "overall") {
    if (!run || run.dnf === true) return null;
    if (metric === "overall") {
        const value = Number.isSafeInteger(run?.resultMilliseconds)
            ? run.resultMilliseconds
            : run?.overallMilliseconds;
        return Number.isSafeInteger(value) && value >= 0 ? value : null;
    }

    const separator = metric.indexOf(":");
    if (separator < 0) return null;
    const type = metric.slice(0, separator);
    const splitId = metric.slice(separator + 1);
    const split = (Array.isArray(run?.splits) ? run.splits : []).find((item) => item.id === splitId);
    if (!split) return null;

    const value = type === "split-running"
        ? split.runningMilliseconds
        : type === "split-interval"
            ? split.intervalMilliseconds
            : null;
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function dateKeyOffset(dateKey, offsetDays) {
    const [year, month, day] = dateKey.split("-").map(Number);
    const date = new Date(year, month - 1, day, 12);
    date.setDate(date.getDate() + offsetDays);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Filters and ranks runs for the leaderboard.
 * Selected tags within one category are combined with OR; different categories use AND.
 */
export function rankTrainingRuns(runs, filters = {}, today = new Date()) {
    const todayKey = typeof today === "string"
        ? today
        : `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const period = filters.period || "all";
    const startDate = period === "today"
        ? todayKey
        : period === "last7"
            ? dateKeyOffset(todayKey, -6)
            : period === "last30"
                ? dateKeyOffset(todayKey, -29)
                : null;
    const metric = filters.metric || "overall";
    const ratingIds = new Set(Array.isArray(filters.ratingIds) ? filters.ratingIds : []);
    const suctionIds = new Set(Array.isArray(filters.suctionIds) ? filters.suctionIds : []);
    const teamTagKeys = new Set(Array.isArray(filters.teamTagKeys) ? filters.teamTagKeys : []);

    return (Array.isArray(runs) ? runs : [])
        .filter((run) => {
            if (!run || run.dnf === true) return false;
            if (run.date > todayKey) return false;
            if (startDate && run.date < startDate) return false;
            if (filters.includeErrors !== true && runHasErrors(run)) return false;

            if (ratingIds.size && !(run.tags || []).some((tag) => tag.groupId === "rating" && ratingIds.has(tag.optionId))) {
                return false;
            }
            if (suctionIds.size && !(run.tags || []).some((tag) => tag.groupId === "suction" && suctionIds.has(tag.optionId))) {
                return false;
            }
            if (teamTagKeys.size && !(run.tags || []).some((tag) =>
                tag.groupId === "team" && tag.positionId
                && teamTagKeys.has(tag.positionId + "::" + tag.optionId))) {
                return false;
            }
            return true;
        })
        .map((run) => ({ run, metricMilliseconds: getLeaderboardMetric(run, metric) }))
        .filter((item) => Number.isSafeInteger(item.metricMilliseconds) && item.metricMilliseconds >= 0)
        .sort((a, b) => a.metricMilliseconds - b.metricMilliseconds
            || b.run.date.localeCompare(a.run.date)
            || (Number(b.run.createdAt) || 0) - (Number(a.run.createdAt) || 0)
            || a.run.id.localeCompare(b.run.id));
}

/**
 * Combines the best measured section times for the currently configured splits.
 * A complete theoretical time is returned only when every configured split has data.
 */
export function getTheoreticalBestTime(splitStats, splitDefinitions) {
    const bestById = new Map(
        (Array.isArray(splitStats) ? splitStats : [])
            .filter((item) => item && typeof item.id === "string")
            .map((item) => [item.id, item.bestIntervalMilliseconds])
    );
    const splits = (Array.isArray(splitDefinitions) ? splitDefinitions : [])
        .filter((definition) => definition && typeof definition.id === "string")
        .map((definition) => {
            const candidate = bestById.get(definition.id);
            return {
                id: definition.id,
                label: typeof definition.label === "string" && definition.label.trim()
                    ? definition.label.trim() : definition.id,
                bestIntervalMilliseconds: Number.isSafeInteger(candidate) && candidate >= 0
                    ? candidate : null
            };
        });
    const hasCompleteData = splits.length > 0
        && splits.every((split) => Number.isSafeInteger(split.bestIntervalMilliseconds));

    return {
        splits,
        totalMilliseconds: hasCompleteData
            ? splits.reduce((total, split) => total + split.bestIntervalMilliseconds, 0)
            : null
    };
}

/** Builds filtered training statistics without mutating saved runs. */
export function getTrainingStatistics(runs, filters = {}, today = new Date()) {
    const todayKey = typeof today === "string"
        ? today
        : `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const period = filters.period || "all";
    const startDate = period === "today" ? todayKey
        : period === "last7" ? dateKeyOffset(todayKey, -6)
            : period === "last30" ? dateKeyOffset(todayKey, -29) : null;
    const errorMode = ["clean", "errors"].includes(filters.errorMode) ? filters.errorMode : "all";
    const ratingIds = new Set(Array.isArray(filters.ratingIds) ? filters.ratingIds : []);
    const suctionIds = new Set(Array.isArray(filters.suctionIds) ? filters.suctionIds : []);
    const teamTagKeys = new Set(Array.isArray(filters.teamTagKeys) ? filters.teamTagKeys : []);
    const filteredRuns = (Array.isArray(runs) ? runs : []).filter((run) => {
        if (!run || typeof run.date !== "string" || run.date > todayKey || (startDate && run.date < startDate)) return false;
        const hasErrors = runHasErrors(run);
        if (errorMode === "clean" && (hasErrors || run.dnf === true)) return false;
        if (errorMode === "errors" && !hasErrors) return false;
        const tags = Array.isArray(run.tags) ? run.tags : [];
        if (ratingIds.size && !tags.some((tag) => tag.groupId === "rating" && ratingIds.has(tag.optionId))) return false;
        if (suctionIds.size && !tags.some((tag) => tag.groupId === "suction" && suctionIds.has(tag.optionId))) return false;
        if (teamTagKeys.size && !tags.some((tag) => tag.groupId === "team" && tag.positionId
            && teamTagKeys.has(tag.positionId + "::" + tag.optionId))) return false;
        return true;
    });

    const dnfRunCount = filteredRuns.filter((run) => run.dnf === true).length;
    const timedRuns = filteredRuns.filter((run) => run.dnf !== true);
    const resultTime = (run) => run?.dnf === true ? null
        : Number.isSafeInteger(run.resultMilliseconds) && run.resultMilliseconds >= 0
        ? run.resultMilliseconds
        : Number.isSafeInteger(run.overallMilliseconds) && run.overallMilliseconds >= 0
            ? run.overallMilliseconds + (Number.isSafeInteger(run.penaltyMilliseconds) && run.penaltyMilliseconds > 0 ? run.penaltyMilliseconds : 0)
            : null;
    const average = (sum, count) => count ? Math.round(sum / count) : null;
    let overallTotal = 0, overallCount = 0, resultTotal = 0, resultCount = 0;
    let cleanRuns = 0, errorRuns = 0;
    const splitMap = new Map(), faultMap = new Map();
    const tagMaps = { rating: new Map(), suction: new Map(), team: new Map() };

    filteredRuns.forEach((run) => {
        const overall = run.dnf !== true && Number.isSafeInteger(run.overallMilliseconds) && run.overallMilliseconds >= 0
            ? run.overallMilliseconds : null;
        const result = resultTime(run);
        if (overall !== null) { overallTotal += overall; overallCount += 1; }
        if (result !== null) { resultTotal += result; resultCount += 1; }
        if (run.dnf !== true) {
            if (runHasErrors(run)) errorRuns += 1; else cleanRuns += 1;
        }

        (run.dnf !== true && Array.isArray(run.splits) ? run.splits : []).forEach((split) => {
            if (!split || typeof split.id !== "string") return;
            if (!splitMap.has(split.id)) splitMap.set(split.id, {
                id: split.id, label: split.label || split.id,
                runningTotal: 0, runningCount: 0, runningBest: null,
                intervalTotal: 0, intervalCount: 0, intervalBest: null
            });
            const item = splitMap.get(split.id);
            if (Number.isSafeInteger(split.runningMilliseconds) && split.runningMilliseconds >= 0) {
                item.runningTotal += split.runningMilliseconds; item.runningCount += 1;
                item.runningBest = item.runningBest === null
                    ? split.runningMilliseconds : Math.min(item.runningBest, split.runningMilliseconds);
            }
            if (Number.isSafeInteger(split.intervalMilliseconds) && split.intervalMilliseconds >= 0) {
                item.intervalTotal += split.intervalMilliseconds; item.intervalCount += 1;
                item.intervalBest = item.intervalBest === null
                    ? split.intervalMilliseconds : Math.min(item.intervalBest, split.intervalMilliseconds);
            }
        });

        (Array.isArray(run.faults) ? run.faults : []).forEach((fault) => {
            if (!fault || typeof fault.id !== "string") return;
            if (!faultMap.has(fault.id)) faultMap.set(fault.id, {
                id: fault.id, label: fault.label || "Fehler", count: 0, penaltyTotal: 0
            });
            const item = faultMap.get(fault.id);
            item.count += 1;
            if (Number.isSafeInteger(fault.penaltyMilliseconds) && fault.penaltyMilliseconds > 0) item.penaltyTotal += fault.penaltyMilliseconds;
        });

        (Array.isArray(run.tags) ? run.tags : []).forEach((tag) => {
            if (!tag || typeof tag.optionId !== "string") return;
            const target = tag.groupId === "rating" ? tagMaps.rating
                : tag.groupId === "suction" ? tagMaps.suction
                    : tag.groupId === "team" ? tagMaps.team : null;
            if (!target) return;
            const key = tag.groupId === "team" && tag.positionId ? tag.positionId + "::" + tag.optionId : tag.optionId;
            if (!target.has(key)) target.set(key, {
                id: key,
                label: tag.positionLabel ? tag.positionLabel + " · " + tag.label : (tag.label || tag.optionId),
                count: 0, overallTotal: 0, timeCount: 0
            });
            const item = target.get(key);
            item.count += 1;
            if (overall !== null) { item.overallTotal += overall; item.timeCount += 1; }
        });
    });

    const splitStats = Array.from(splitMap.values()).map((item) => ({
        id: item.id, label: item.label,
        runningCount: item.runningCount,
        averageRunningMilliseconds: average(item.runningTotal, item.runningCount),
        intervalCount: item.intervalCount,
        averageIntervalMilliseconds: average(item.intervalTotal, item.intervalCount),
        bestRunningMilliseconds: item.runningBest,
        bestIntervalMilliseconds: item.intervalBest
    }));
    const faultStats = Array.from(faultMap.values()).map((item) => ({
        id: item.id, label: item.label, count: item.count, totalPenaltyMilliseconds: item.penaltyTotal
    })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "de-AT"));
    const tagStats = {};
    Object.entries(tagMaps).forEach(([group, map]) => {
        tagStats[group] = Array.from(map.values()).map((item) => ({
            id: item.id, label: item.label, count: item.count,
            averageOverallMilliseconds: average(item.overallTotal, item.timeCount)
        })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "de-AT"));
    });

    const ranked = timedRuns.map((run) => ({ run, time: resultTime(run) }))
        .filter((entry) => entry.time !== null)
        .sort((a, b) => a.time - b.time || a.run.date.localeCompare(b.run.date));
    let buckets = [];
    if (period === "today") buckets = [{ start: todayKey, end: todayKey, label: "Heute" }];
    else if (period === "last7") {
        buckets = Array.from({ length: 7 }, (_, index) => {
            const key = dateKeyOffset(startDate, index);
            const [year, month, day] = key.split("-").map(Number);
            return { start: key, end: key, label: new Intl.DateTimeFormat("de-AT", { weekday: "short", day: "2-digit" }).format(new Date(year, month - 1, day, 12)) };
        });
    } else if (period === "last30") {
        buckets = Array.from({ length: 5 }, (_, index) => {
            const start = dateKeyOffset(startDate, index * 7);
            const end = index === 4 ? todayKey : dateKeyOffset(start, 6);
            const fmt = (key) => {
                const [year, month, day] = key.split("-").map(Number);
                return new Intl.DateTimeFormat("de-AT", { day: "2-digit", month: "2-digit" }).format(new Date(year, month - 1, day, 12));
            };
            return { start, end, label: fmt(start) + "–" + fmt(end) };
        });
    } else {
        const [year, month] = todayKey.split("-").map(Number);
        for (let offset = -5; offset <= 0; offset += 1) {
            const first = new Date(year, month - 1 + offset, 1, 12);
            const next = new Date(year, month + offset, 1, 12);
            const last = new Date(next.getFullYear(), next.getMonth(), 0, 12);
            const key = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
            buckets.push({ start: key(first), end: key(last) > todayKey ? todayKey : key(last),
                label: new Intl.DateTimeFormat("de-AT", { month: "short", year: "2-digit" }).format(first) });
        }
    }
    const trend = buckets.map((bucket) => {
        const items = filteredRuns.filter((run) => run.date >= bucket.start && run.date <= bucket.end);
        const timedItems = items.filter((run) => run.dnf !== true);
        const clean = timedItems.filter((run) => !runHasErrors(run)).length;
        const times = timedItems.map((run) => run.overallMilliseconds).filter((value) => Number.isSafeInteger(value) && value >= 0);
        return {
            label: bucket.label, count: items.length,
            cleanPercentage: timedItems.length ? Math.round(clean / timedItems.length * 1000) / 10 : 0,
            averageOverallMilliseconds: average(times.reduce((sum, value) => sum + value, 0), times.length)
        };
    });

    return {
        runs: filteredRuns, totalRuns: filteredRuns.length, dnfRuns: dnfRunCount,
        completedRuns: timedRuns.length, cleanRuns, errorRuns,
        cleanPercentage: timedRuns.length ? Math.round(cleanRuns / timedRuns.length * 1000) / 10 : 0,
        averageOverallMilliseconds: average(overallTotal, overallCount),
        averageResultMilliseconds: average(resultTotal, resultCount),
        fastestRun: ranked[0]?.run || null, fastestResultMilliseconds: ranked[0]?.time ?? null,
        slowestRun: ranked[ranked.length - 1]?.run || null, slowestResultMilliseconds: ranked[ranked.length - 1]?.time ?? null,
        splitStats, faultStats, tagStats, trend,
        trendScopeLabel: period === "all"
            ? "Alle Kennzahlen oben umfassen den gesamten Zeitraum. Die Monatsübersicht zeigt die letzten sechs Monate."
            : "Aktivität innerhalb des ausgewählten Zeitraums."
    };
}

