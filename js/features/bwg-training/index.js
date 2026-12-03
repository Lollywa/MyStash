import { addButtonHaptics, triggerHapticFeedback } from "../../core/haptics.js";
import {
    createBwgCloudClient,
    isSupabaseConfigured,
    loadBwgCloudData,
    saveBwgCloudData,
    deleteBwgCloudRun,
    verifyBwgGroupCode
} from "../../core/bwg-cloud.js";
import {
    STORAGE_KEY,
    DEFAULT_TEAM_POSITIONS,
    buildRun,
    createId,
    formatInputMilliseconds,
    formatMilliseconds,
    isValidDateKey,
    normalizeTrainingData,
    parseSecondsToMilliseconds,
    rankTrainingRuns,
    getTrainingStatistics,
    getTheoreticalBestTime,
    sortRunsForDate
} from "./logic.js";
import { createTrainingDayPdf } from "./pdf-export.js";

const ACTIVE_VIEW_KEY = "mystash:active-view";

function localDateKey(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function dateFromKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day, 12);
}
function formatDate(key, options = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) {
    return new Intl.DateTimeFormat("de-AT", options).format(dateFromKey(key));
}
function readStoredData() {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return normalizeTrainingData(raw ? JSON.parse(raw) : null);
    } catch (error) {
        console.warn("Bewerbsgruppen-Training konnte nicht geladen werden:", error);
        return normalizeTrainingData(null);
    }
}
function setFeedback(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("bwg-feedback-error", isError);
}
function makeButton(label, className, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", action);
    addButtonHaptics(button);
    return button;
}

/** Initializes Feature 04 and restores the last active view when appropriate. */
export function initBwgTraining() {
    const get = (id) => document.getElementById(id);
    const elements = {
        view: get("bwgTrainingView"),
        databasePanel: get("bwgDatabasePanel"),
        cloudSetupNotice: get("bwgCloudSetupNotice"),
        groupCodeForm: get("bwgGroupCodeForm"),
        groupCodeInput: get("bwgGroupCodeInput"),
        groupCodeSubmitBtn: get("bwgGroupCodeSubmitBtn"),
        cloudStatus: get("bwgCloudStatus"),
        cloudBadge: get("bwgCloudBadge"),
        storageFeedback: get("bwgStorageFeedback"),
        calendarPane: get("bwgCalendarPane"),
        calendarDisclosure: get("bwgCalendarDisclosure"),
        calendarCurrentDate: get("bwgCalendarCurrentDate"),
        wizardPane: get("bwgWizardPane"),
        settingsPane: get("bwgSettingsPane"),
        leaderboardPane: get("bwgLeaderboardPane"),
        statisticsPane: get("bwgStatisticsPane"),
        exportPane: get("bwgExportPane"),
        openExportBtn: get("bwgOpenExportBtn"),
        exportBackBtn: get("bwgExportBackBtn"),
        exportDateList: get("bwgExportDateList"),
        exportFileNameInput: get("bwgExportFileNameInput"),
        exportSelectedCount: get("bwgExportSelectedCount"),
        exportRunCount: get("bwgExportRunCount"),
        exportSelectAllBtn: get("bwgExportSelectAllBtn"),
        exportClearBtn: get("bwgExportClearBtn"),
        exportEmptyState: get("bwgExportEmptyState"),
        exportCreateBtn: get("bwgExportCreateBtn"),
        exportFeedback: get("bwgExportFeedback"),
        exportResult: get("bwgExportResult"),
        exportFileInfo: get("bwgExportFileInfo"),
        exportDownloadLink: get("bwgExportDownloadLink"),
        exportShareBtn: get("bwgExportShareBtn"),
        openSettingsBtn: get("bwgOpenSettingsBtn"),
        calendarHomeBtn: get("bwgCalendarHomeBtn"),
        openStatisticsBtn: get("bwgOpenStatisticsBtn"),
        statisticsBackBtn: get("bwgStatisticsBackBtn"),
        statisticsPeriod: get("bwgStatisticsPeriod"),
        statisticsErrorMode: get("bwgStatisticsErrorMode"),
        statisticsRatingTags: get("bwgStatisticsRatingTags"),
        statisticsSuctionTags: get("bwgStatisticsSuctionTags"),
        statisticsTeamTags: get("bwgStatisticsTeamTags"),
        statisticsCards: get("bwgStatisticsCards"),
        statisticsSplits: get("bwgStatisticsSplits"),
        statisticsTheoreticalBest: get("bwgStatisticsTheoreticalBest"),
        statisticsTrend: get("bwgStatisticsTrend"),
        statisticsFaults: get("bwgStatisticsFaults"),
        statisticsSuctionUsage: get("bwgStatisticsSuctionUsage"),
        statisticsRatings: get("bwgStatisticsRatings"),
        statisticsTeamUsage: get("bwgStatisticsTeamUsage"),
        resetStatisticsFiltersBtn: get("bwgResetStatisticsFiltersBtn"),
        openLeaderboardBtn: get("bwgOpenLeaderboardBtn"),
        leaderboardBackBtn: get("bwgLeaderboardBackBtn"),
        leaderboardPeriod: get("bwgLeaderboardPeriod"),
        leaderboardMetric: get("bwgLeaderboardMetric"),
        leaderboardLimit: get("bwgLeaderboardLimit"),
        leaderboardIncludeErrors: get("bwgLeaderboardIncludeErrors"),
        leaderboardRatingTags: get("bwgLeaderboardRatingTags"),
        leaderboardSuctionTags: get("bwgLeaderboardSuctionTags"),
        leaderboardTeamTags: get("bwgLeaderboardTeamTags"),
        leaderboardResultCount: get("bwgLeaderboardResultCount"),
        leaderboardResults: get("bwgLeaderboardResults"),
        resetLeaderboardFiltersBtn: get("bwgResetLeaderboardFiltersBtn"),
        monthLabel: get("bwgMonthLabel"),
        prevMonthBtn: get("bwgPrevMonthBtn"),
        nextMonthBtn: get("bwgNextMonthBtn"),
        todayBtn: get("bwgTodayBtn"),
        calendarGrid: get("bwgCalendarGrid"),
        selectedDayTitle: get("bwgSelectedDayTitle"),
        selectedDayHint: get("bwgSelectedDayHint"),
        addRunBtn: get("bwgAddRunBtn"),
        runCount: get("bwgRunCount"),
        runList: get("bwgRunList"),
        wizardCancelBtn: get("bwgWizardCancelBtn"),
        wizardDateLabel: get("bwgWizardDateLabel"),
        wizardEyebrow: get("bwgWizardEyebrow"),
        wizardHeading: get("bwgWizardHeading"),
        wizardProgress: get("bwgWizardProgress"),
        splitStepPane: get("bwgSplitStepPane"),
        summaryPane: get("bwgSummaryPane"),
        currentSplitName: get("bwgCurrentSplitName"),
        runningTimeInput: get("bwgRunningTimeInput"),
        intervalLabel: get("bwgIntervalLabel"),
        intervalValue: get("bwgIntervalValue"),
        splitFeedback: get("bwgSplitFeedback"),
        wizardPrevBtn: get("bwgWizardPrevBtn"),
        wizardSkipBtn: get("bwgWizardSkipBtn"),
        wizardNextBtn: get("bwgWizardNextBtn"),
        wizardSplitSummary: get("bwgWizardSplitSummary"),
        overallInput: get("bwgOverallInput"),
        faultCount: get("bwgFaultCount"),
        faultOptions: get("bwgFaultOptions"),
        penaltyTotal: get("bwgPenaltyTotal"),
        runNotesInput: get("bwgRunNotesInput"),
        runFeedback: get("bwgRunFeedback"),
        summaryBackBtn: get("bwgSummaryBackBtn"),
        saveRunBtn: get("bwgSaveRunBtn"),
        settingsCancelBtn: get("bwgSettingsCancelBtn"),
        settingsDiscardBtn: get("bwgSettingsDiscardBtn"),
        addSplitBtn: get("bwgAddSplitBtn"),
        splitSettingsRows: get("bwgSplitSettingsRows"),
        addFaultBtn: get("bwgAddFaultBtn"),
        faultSettingsRows: get("bwgFaultSettingsRows"),
        tagGroups: get("bwgTagGroups"),
        tagSettingsRows: {
            suction: get("bwgSuctionTagRows"),
            rating: get("bwgRatingTagRows")
        },
        teamTagSettingsRows: get("bwgTeamTagSettingsRows"),
        addTeamTagBtn: get("bwgAddTeamTagBtn"),
        teamPresetSettingsRows: get("bwgTeamPresetSettingsRows"),
        addTagOptionBtns: {
            suction: get("bwgAddSuctionTagBtn"),
            rating: get("bwgAddRatingTagBtn")
        },
        settingsFeedback: get("bwgSettingsFeedback"),
        saveSettingsBtn: get("bwgSaveSettingsBtn")
    };

    if (!elements.view || !elements.calendarGrid || !elements.runningTimeInput || !elements.leaderboardPane) {
        console.error("Bewerbsgruppen-Training: Die benötigten HTML-Elemente fehlen.");
        return false;
    }

    const restored = readStoredData();
    const state = {
        settings: restored.settings,
        runs: restored.runs,
        cloudClient: null,
        cloudUser: null,
        cloudWorkspaceId: null,
        cloudLoadingWorkspaceId: null,
        cloudLoadPromise: null,
        cloudReady: false,
        syncQueue: Promise.resolve(),
        selectedDate: localDateKey(),
        viewYear: new Date().getFullYear(),
        viewMonth: new Date().getMonth(),
        pane: "calendar",
        wizard: null,
        settingsDraft: null,
        leaderboardFilters: {
            period: "all",
            metric: "overall",
            limit: "10",
            ratingIds: [],
            suctionIds: [],
            teamTagKeys: [],
            includeErrors: false
        },
        statisticsFilters: {
            period: "all",
            errorMode: "all",
            ratingIds: [],
            suctionIds: [],
            teamTagKeys: []
        },
        exportSelectedDates: new Set(),
        exportSelectionTouched: false,
        exportArtifact: null
    };

    function setCloudStatus(message, isError = false) {
        if (elements.cloudStatus) setFeedback(elements.cloudStatus, message, isError);
        if (elements.cloudBadge) {
            elements.cloudBadge.dataset.state = isError ? "error" : state.cloudReady ? "online" : "offline";
            elements.cloudBadge.title = message;
        }
    }

    function persist() {
        if (!state.cloudReady || !state.cloudClient || !state.cloudWorkspaceId) {
            setCloudStatus("Kein aktiver Gruppen-Zugang. Bitte Gruppencode prüfen.", true);
            return Promise.resolve(false);
        }
        const snapshot = JSON.parse(JSON.stringify({
            settings: state.settings,
            runs: state.runs
        }));
        const client = state.cloudClient;
        const workspaceId = state.cloudWorkspaceId;
        setCloudStatus("Synchronisiere mit der Gruppe …");
        state.syncQueue = state.syncQueue.catch(() => {}).then(async () => {
            await saveBwgCloudData(client, workspaceId, snapshot);
            setCloudStatus("Alle Änderungen in der Cloud gespeichert.");
            return true;
        }).catch((error) => {
            console.error("Bewerbsgruppen-Training: Cloud-Speicherung fehlgeschlagen:", error);
            setCloudStatus("Cloud-Speicherung fehlgeschlagen. Bitte Verbindung prüfen und erneut versuchen. Nicht neu laden, bevor die Änderung gespeichert ist.", true);
            return false;
        });
        return state.syncQueue;
    }

    function mergeById(remoteItems, localItems) {
        const merged = new Map();
        (remoteItems || []).forEach((item) => merged.set(item.id, item));
        (localItems || []).forEach((item) => {
            const current = merged.get(item.id);
            if (!current || (Number(item.updatedAt) || 0) > (Number(current.updatedAt) || 0)) {
                merged.set(item.id, item);
            }
        });
        return Array.from(merged.values());
    }

    function mergeSettings(remoteSettings, localSettings) {
        const primary = remoteSettings || localSettings;
        const mergeOptions = (a, b) => mergeById(a || [], b || []);
        const mergedTagGroups = (primary.tagGroups || []).map((group) => {
            const localGroup = localSettings.tagGroups.find((item) => item.id === group.id);
            return { ...group, options: mergeOptions(group.options, localGroup?.options || []) };
        });
        const mergedById = mergeOptions(
            remoteSettings?.teamTags || primary.teamTags || [],
            localSettings.teamTags || []
        );
        const mergedTeamTags = [];
        const teamTagByLabel = new Map();
        const teamTagIdMap = new Map();
        mergedById.forEach((tag) => {
            const labelKey = String(tag.label || "").trim().toLocaleLowerCase("de-AT");
            if (!labelKey) return;
            const existing = teamTagByLabel.get(labelKey);
            if (existing) {
                teamTagIdMap.set(tag.id, existing.id);
                return;
            }
            const normalizedTag = { ...tag, label: String(tag.label).trim() };
            mergedTeamTags.push(normalizedTag);
            teamTagByLabel.set(labelKey, normalizedTag);
            teamTagIdMap.set(tag.id, tag.id);
        });
        const mergedTeamPositions = DEFAULT_TEAM_POSITIONS.map((position) => ({
            ...position,
            tagIds: mergedTeamTags.map((tag) => tag.id)
        }));

        const presetMap = new Map();
        (remoteSettings?.teamPresets || primary.teamPresets || []).forEach((preset) => {
            if (preset && typeof preset.ratingOptionId === "string") presetMap.set(preset.ratingOptionId, preset);
        });
        (localSettings.teamPresets || []).forEach((preset) => {
            if (!preset || typeof preset.ratingOptionId !== "string") return;
            const existing = presetMap.get(preset.ratingOptionId);
            const hasSelections = (item) => Object.values(item?.positionTagIds || {}).some(Boolean);
            if (!existing || (!hasSelections(existing) && hasSelections(preset))) {
                presetMap.set(preset.ratingOptionId, preset);
            }
        });
        const ratingOptions = mergedTagGroups.find((group) => group.id === "rating")?.options || [];
        const mergedTeamPresets = ratingOptions.map((rating) => {
            const source = presetMap.get(rating.id);
            const positionTagIds = {};
            mergedTeamPositions.forEach((position) => {
                const candidate = source?.positionTagIds?.[position.id];
                const canonicalId = candidate ? (teamTagIdMap.get(candidate) || candidate) : "";
                if (canonicalId && position.tagIds.includes(canonicalId)) {
                    positionTagIds[position.id] = canonicalId;
                }
            });
            return { ratingOptionId: rating.id, positionTagIds };
        });

        return {
            splitDefinitions: mergeOptions(primary.splitDefinitions, localSettings.splitDefinitions),
            faultDefinitions: mergeOptions(primary.faultDefinitions, localSettings.faultDefinitions),
            tagGroups: mergedTagGroups,
            teamTags: mergedTeamTags,
            teamPositions: mergedTeamPositions,
            teamPresets: mergedTeamPresets
        };
    }

    async function applyCloudSession(session) {
        if (!session) {
            state.cloudReady = false;
            state.cloudUser = null;
            state.cloudWorkspaceId = null;
            state.cloudLoadingWorkspaceId = null;
            state.cloudLoadPromise = null;
            elements.databasePanel.classList.remove("hidden");
            elements.cloudSetupNotice.classList.toggle("hidden", isSupabaseConfigured());
            elements.groupCodeForm.classList.toggle("hidden", !isSupabaseConfigured());
            if (elements.cloudBadge) elements.cloudBadge.dataset.state = "offline";
            setCloudStatus(isSupabaseConfigured()
                ? "Gruppensitzung wird vorbereitet. Danach kannst du den Gruppencode eingeben."
                : "Die Supabase-Verbindung ist noch nicht konfiguriert.", !isSupabaseConfigured());
            showPane("locked");
            return;
        }

        const workspaceId = session.user?.app_metadata?.bwg_workspace_id;
        if (typeof workspaceId !== "string" || !workspaceId) {
            state.cloudReady = false;
            state.cloudUser = session.user;
            state.cloudWorkspaceId = null;
            elements.databasePanel.classList.remove("hidden");
            elements.cloudSetupNotice.classList.add("hidden");
            elements.groupCodeForm.classList.remove("hidden");
            if (elements.cloudBadge) elements.cloudBadge.dataset.state = "offline";
            setCloudStatus("Bitte Gruppencode eingeben, um auf die gemeinsamen Trainingsdaten zuzugreifen.");
            showPane("locked");
            return;
        }

        if (state.cloudReady && state.cloudWorkspaceId === workspaceId) return;
        if (state.cloudLoadingWorkspaceId === workspaceId && state.cloudLoadPromise) {
            await state.cloudLoadPromise;
            return;
        }

        state.cloudReady = false;
        state.cloudLoadingWorkspaceId = workspaceId;
        setCloudStatus("Lade gemeinsame Trainingsdaten …");

        const loadPromise = (async () => {
            try {
                const remote = await loadBwgCloudData(state.cloudClient, workspaceId);
                const localRaw = window.localStorage.getItem(STORAGE_KEY);
                const local = readStoredData();
                const normalizedRemote = normalizeTrainingData({
                    version: 4,
                    settings: remote.settings || local.settings,
                    runs: remote.runs
                });

                state.settings = mergeSettings(normalizedRemote.settings, local.settings);
                state.runs = mergeById(normalizedRemote.runs, local.runs);
                state.cloudUser = session.user;
                state.cloudWorkspaceId = workspaceId;
                state.cloudReady = true;

                // Upload an old browser-only copy once, then remove it after the cloud save succeeds.
                if (localRaw || !remote.settings) {
                    const saved = await persist();
                    if (!saved) throw new Error("Die vorhandenen Daten konnten nicht vollständig in die Gruppe übertragen werden.");
                    if (localRaw) window.localStorage.removeItem(STORAGE_KEY);
                }

                elements.databasePanel.classList.add("hidden");
                elements.cloudSetupNotice.classList.add("hidden");
                elements.groupCodeForm.classList.add("hidden");
                if (elements.cloudBadge) elements.cloudBadge.dataset.state = "online";
                showPane("calendar");
                setCloudStatus(localRaw
                    ? "Vorhandene lokale Läufe wurden mit den Gruppen-Daten zusammengeführt."
                    : "Gruppen-Zugang aktiv. Die Trainingsdaten sind synchronisiert.");
            } catch (error) {
                console.error("Bewerbsgruppen-Training: Gruppendaten konnten nicht geladen werden:", error);
                state.cloudReady = false;
                state.cloudWorkspaceId = null;
                elements.databasePanel.classList.remove("hidden");
                elements.groupCodeForm.classList.remove("hidden");
                if (elements.cloudBadge) elements.cloudBadge.dataset.state = "error";
                setCloudStatus("Gruppen-Verbindung fehlgeschlagen: " + (error.message || "Unbekannter Fehler"), true);
                showPane("locked");
            } finally {
                if (state.cloudLoadingWorkspaceId === workspaceId) state.cloudLoadingWorkspaceId = null;
            }
        })();

        state.cloudLoadPromise = loadPromise;
        await loadPromise;
        if (state.cloudLoadPromise === loadPromise) state.cloudLoadPromise = null;
    }
    function showPane(pane) {
        if (!state.cloudReady && pane !== "locked") pane = "locked";
        state.pane = pane;
        elements.calendarPane.classList.toggle("hidden", pane !== "calendar");
        elements.wizardPane.classList.toggle("hidden", pane !== "wizard");
        elements.settingsPane.classList.toggle("hidden", pane !== "settings");
        elements.leaderboardPane.classList.toggle("hidden", pane !== "leaderboard");
        elements.statisticsPane.classList.toggle("hidden", pane !== "statistics");
        elements.exportPane.classList.toggle("hidden", pane !== "export");
        elements.calendarHomeBtn.disabled = !state.cloudReady;
        elements.openLeaderboardBtn.disabled = !state.cloudReady;
        elements.openStatisticsBtn.disabled = !state.cloudReady;
        elements.openExportBtn.disabled = !state.cloudReady;
        elements.openSettingsBtn.disabled = !state.cloudReady;
        [
            [elements.calendarHomeBtn, "calendar"],
            [elements.openLeaderboardBtn, "leaderboard"],
            [elements.openStatisticsBtn, "statistics"],
            [elements.openExportBtn, "export"],
            [elements.openSettingsBtn, "settings"]
        ].forEach(([button, target]) => {
            button.classList.toggle("is-active", pane === target);
            if (pane === target) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
        });
        if (pane === "locked") {
            elements.calendarPane.classList.add("hidden");
            elements.wizardPane.classList.add("hidden");
            elements.settingsPane.classList.add("hidden");
            elements.leaderboardPane.classList.add("hidden");
            elements.statisticsPane.classList.add("hidden");
            elements.exportPane.classList.add("hidden");
            return;
        }
        if (pane === "calendar") {
            elements.calendarDisclosure.open = false;
            renderCalendar();
            renderSelectedDay();
        } else if (pane === "leaderboard") {
            renderLeaderboard();
        } else if (pane === "statistics") {
            renderStatistics();
        } else if (pane === "export") {
            renderExportPane();
        }
    }


    function clearExportArtifact() {
        if (state.exportArtifact && state.exportArtifact.url) URL.revokeObjectURL(state.exportArtifact.url);
        state.exportArtifact = null;
        elements.exportResult.classList.add("hidden");
        elements.exportShareBtn.hidden = true;
        elements.exportDownloadLink.removeAttribute("href");
        elements.exportFileInfo.textContent = "";
    }

    function updateExportSelectionStatus() {
        const dates = Array.from(state.exportSelectedDates);
        const runCount = state.runs.filter((run) => state.exportSelectedDates.has(run.date)).length;
        elements.exportSelectedCount.textContent = String(dates.length);
        elements.exportRunCount.textContent = runCount
            ? runCount + (runCount === 1 ? " Lauf an " : " Läufe an ") + dates.length
                + (dates.length === 1 ? " Trainingstag" : " Trainingstagen")
            : "Keine Läufe ausgewählt";
        elements.exportCreateBtn.disabled = dates.length === 0 || runCount === 0;
    }

    function renderExportPane() {
        if (!elements.exportFileNameInput.value.trim()) {
            elements.exportFileNameInput.value = getDefaultExportFileName();
        }
        const counts = getRunDateCount();
        const availableDates = Array.from(counts.keys()).sort((a, b) => b.localeCompare(a));
        const availableSet = new Set(availableDates);
        state.exportSelectedDates = new Set(
            Array.from(state.exportSelectedDates).filter((date) => availableSet.has(date))
        );
        if (!state.exportSelectionTouched && !state.exportSelectedDates.size && availableDates.length) {
            state.exportSelectedDates.add(availableSet.has(state.selectedDate) ? state.selectedDate : availableDates[0]);
        }

        clearExportArtifact();
        elements.exportDateList.replaceChildren();
        elements.exportEmptyState.classList.toggle("hidden", availableDates.length > 0);
        elements.exportSelectAllBtn.disabled = !availableDates.length;
        elements.exportClearBtn.disabled = !state.exportSelectedDates.size && !availableDates.length;

        availableDates.forEach((date) => {
            const row = document.createElement("label");
            row.className = "bwg-export-date-option";
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = state.exportSelectedDates.has(date);
            checkbox.value = date;
            checkbox.addEventListener("change", () => {
                state.exportSelectionTouched = true;
                if (checkbox.checked) state.exportSelectedDates.add(date);
                else state.exportSelectedDates.delete(date);
                clearExportArtifact();
                updateExportSelectionStatus();
            });

            const copy = document.createElement("span");
            copy.className = "bwg-export-date-copy";
            const title = document.createElement("strong");
            title.textContent = formatDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
            const subtitle = document.createElement("small");
            const count = counts.get(date) || 0;
            subtitle.textContent = count + (count === 1 ? " Lauf gespeichert" : " Läufe gespeichert");
            copy.append(title, subtitle);

            const marker = document.createElement("span");
            marker.className = "bwg-export-date-check";
            marker.setAttribute("aria-hidden", "true");
            row.append(checkbox, copy, marker);
            elements.exportDateList.appendChild(row);
        });

        updateExportSelectionStatus();
        setFeedback(elements.exportFeedback, "");
    }

    function selectedExportDays() {
        return Array.from(state.exportSelectedDates)
            .sort((a, b) => a.localeCompare(b))
            .map((date) => ({ date, runs: sortRunsForDate(state.runs, date) }))
            .filter((day) => day.runs.length > 0);
    }

    function getDefaultExportFileName() {
        const [year, month, day] = localDateKey().split("-");
        return "Training_" + day + "_" + month + "_" + year.slice(-2);
    }

    function createExportFileName() {
        const enteredName = elements.exportFileNameInput.value.trim().replace(/\.pdf$/i, "");
        const safeBase = enteredName
            .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
            .replace(/\s+/g, "_")
            .replace(/_+/g, "_")
            .replace(/^[. ]+|[. ]+$/g, "")
            .slice(0, 100);
        return (safeBase || getDefaultExportFileName()) + ".pdf";
    }

    async function shareExportPdf() {
        const file = state.exportArtifact && state.exportArtifact.file;
        if (!file) return;
        if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
            setFeedback(elements.exportFeedback, "Das Teilen von PDF-Dateien wird von diesem Browser nicht unterstützt. Du kannst die Datei herunterladen.", true);
            return;
        }
        try {
            if (!navigator.canShare({ files: [file] })) {
                setFeedback(elements.exportFeedback, "Das Teilen von PDF-Dateien wird von diesem Browser nicht unterstützt. Du kannst die Datei herunterladen.", true);
                return;
            }
            await navigator.share({
                files: [file],
                title: "MyStash Trainingsbericht",
                text: "Trainingsübersicht aus MyStash"
            });
            setFeedback(elements.exportFeedback, "Der Trainingsbericht wurde zum Teilen übergeben.");
        } catch (error) {
            if (error && error.name === "AbortError") {
                setFeedback(elements.exportFeedback, "Teilen wurde abgebrochen.");
                return;
            }
            console.error("MyStash PDF konnte nicht geteilt werden:", error);
            setFeedback(elements.exportFeedback, "Die PDF konnte nicht geteilt werden. Bitte lade sie stattdessen herunter.", true);
        }
    }

    function generateExportPdf() {
        const days = selectedExportDays();
        if (!days.length) {
            setFeedback(elements.exportFeedback, "Bitte wähle mindestens einen Trainingstag mit gespeicherten Läufen aus.", true);
            return;
        }
        clearExportArtifact();
        elements.exportCreateBtn.disabled = true;
        setFeedback(elements.exportFeedback, "PDF wird erstellt …");
        try {
            const blob = createTrainingDayPdf(days);
            if (!(blob instanceof Blob) || blob.size < 100 || blob.type !== "application/pdf") {
                throw new Error("Die PDF-Datei konnte nicht korrekt erstellt werden.");
            }
            const fileName = createExportFileName();
            elements.exportFileNameInput.value = fileName.replace(/.pdf$/i, "");
            const file = typeof File === "function"
                ? new File([blob], fileName, { type: "application/pdf" }) : null;
            const url = URL.createObjectURL(blob);
            state.exportArtifact = { blob, file, url, fileName };
            elements.exportDownloadLink.href = url;
            elements.exportDownloadLink.download = fileName;
            elements.exportFileInfo.textContent = days.length + (days.length === 1 ? " Trainingstag" : " Trainingstage")
                + " · " + days.reduce((sum, day) => sum + day.runs.length, 0) + " Läufe · "
                + (blob.size / 1024).toFixed(0) + " KB";
            let canShare = false;
            try {
                canShare = Boolean(file && typeof navigator.share === "function"
                    && typeof navigator.canShare === "function"
                    && navigator.canShare({ files: [file] }));
            } catch {
                canShare = false;
            }
            elements.exportShareBtn.hidden = !canShare;
            elements.exportResult.classList.remove("hidden");
            setFeedback(elements.exportFeedback, "PDF erfolgreich erstellt. Du kannst sie jetzt herunterladen oder direkt teilen.");
        } catch (error) {
            console.error("MyStash Trainings-PDF konnte nicht erstellt werden:", error);
            setFeedback(elements.exportFeedback, error.message || "PDF konnte nicht erstellt werden.", true);
        } finally {
            updateExportSelectionStatus();
        }
    }

    function getRunDateCount() {
        const counts = new Map();
        state.runs.forEach((run) => counts.set(run.date, (counts.get(run.date) || 0) + 1));
        return counts;
    }

    function renderCalendar() {
        const monthStart = new Date(state.viewYear, state.viewMonth, 1, 12);
        const monthName = new Intl.DateTimeFormat("de-AT", { month: "long", year: "numeric" }).format(monthStart);
        elements.monthLabel.textContent = monthName.charAt(0).toLocaleUpperCase("de-AT") + monthName.slice(1);
        elements.calendarGrid.replaceChildren();

        const firstWeekday = (monthStart.getDay() + 6) % 7;
        const daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();
        const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
        const countByDate = getRunDateCount();
        const today = localDateKey();

        for (let index = 0; index < cellCount; index += 1) {
            const date = new Date(state.viewYear, state.viewMonth, index - firstWeekday + 1, 12);
            const key = localDateKey(date);
            const count = countByDate.get(key) || 0;
            const button = document.createElement("button");
            button.type = "button";
            button.className = "bwg-calendar-day";
            button.setAttribute("aria-label", `${formatDate(key, { day: "numeric", month: "long", year: "numeric" })}${count ? `, ${count} Läufe gespeichert` : ""}`);
            button.setAttribute("aria-pressed", String(key === state.selectedDate));
            if (date.getMonth() !== state.viewMonth) button.classList.add("bwg-calendar-day-outside");
            if (key === today) button.classList.add("bwg-calendar-day-today");
            if (count) button.classList.add("bwg-calendar-day-training");
            if (key === state.selectedDate) button.classList.add("bwg-calendar-day-selected");

            const number = document.createElement("span");
            number.className = "bwg-calendar-day-number";
            number.textContent = String(date.getDate());
            button.appendChild(number);
            if (count) {
                const marker = document.createElement("span");
                marker.className = "bwg-calendar-day-marker";
                marker.textContent = String(count);
                marker.setAttribute("aria-hidden", "true");
                button.appendChild(marker);
            }
            button.addEventListener("click", () => {
                state.selectedDate = key;
                state.viewYear = date.getFullYear();
                state.viewMonth = date.getMonth();
                elements.calendarDisclosure.open = false;
                renderCalendar();
                renderSelectedDay();
            });
            elements.calendarGrid.appendChild(button);
        }
    }

    function renderSelectedDay() {
        const chronologicalRuns = sortRunsForDate(state.runs, state.selectedDate);
        const runs = chronologicalRuns.slice().reverse();
        elements.calendarCurrentDate.textContent = formatDate(state.selectedDate, { day: "numeric", month: "short", year: "numeric" });
        elements.selectedDayTitle.textContent = formatDate(state.selectedDate, { weekday: "long", day: "numeric", month: "long" });
        elements.selectedDayHint.textContent = `${runs.length} ${runs.length === 1 ? "Lauf" : "Läufe"} gespeichert`;
        elements.runCount.textContent = String(runs.length);
        elements.runList.replaceChildren();
        elements.addRunBtn.textContent = "＋ Lauf hinzufügen";

        if (!runs.length) {
            const empty = document.createElement("div");
            empty.className = "bwg-empty-runs";
            empty.textContent = "Für diesen Tag sind noch keine Läufe erfasst.";
            elements.runList.appendChild(empty);
            return;
        }

        runs.forEach((run, index) => {
            const runNumber = chronologicalRuns.length - index;
            const card = document.createElement("details");
            card.className = "bwg-run-card bwg-run-disclosure";

            const summary = document.createElement("summary");
            summary.className = "bwg-run-card-summary";
            summary.setAttribute("aria-label", `Lauf ${runNumber} · ${run.dnf === true ? "DNF" : formatMilliseconds(run.overallMilliseconds)} · Details öffnen`);

            const title = document.createElement("strong");
            title.className = "bwg-run-summary-title";
            title.textContent = `Lauf ${runNumber}`;

            const time = document.createElement("strong");
            time.className = "bwg-run-summary-time" + (run.dnf === true ? " bwg-run-summary-dnf" : "");
            time.textContent = run.dnf === true ? "DNF" : formatMilliseconds(run.overallMilliseconds);

            const penalty = document.createElement("span");
            const penaltyMilliseconds = Number.isSafeInteger(run.penaltyMilliseconds) && run.penaltyMilliseconds > 0
                ? run.penaltyMilliseconds : 0;
            penalty.className = "bwg-run-summary-penalty"
                + (penaltyMilliseconds > 0 ? " bwg-run-summary-penalty-active" : "");
            penalty.textContent = `+${(penaltyMilliseconds / 1000).toFixed(2).replace(".", ",")} Sek.`;
            summary.append(title, time, penalty);

            const content = document.createElement("div");
            content.className = "bwg-run-card-content";

            const header = document.createElement("div");
            header.className = "bwg-run-card-header";
            const actions = document.createElement("div");
            actions.className = "bwg-run-card-actions";
            actions.append(
                makeButton("Bearbeiten", "bwg-small-action", () => openWizard(run)),
                makeButton("Löschen", "bwg-small-action bwg-delete-action", () => deleteRun(run.id))
            );
            header.appendChild(actions);

            const overall = document.createElement("div");
            overall.className = "bwg-run-overall";
            const times = document.createElement("div");
            const label = document.createElement("span");
            label.textContent = "Gesamtzeit";
            const value = document.createElement("strong");
            value.className = run.dnf === true ? "bwg-run-overall-dnf" : "";
            value.textContent = run.dnf === true ? "DNF" : formatMilliseconds(run.overallMilliseconds);
            times.append(label, document.createElement("br"), value);
            const result = document.createElement("div");
            result.className = "bwg-run-result";
            result.textContent = run.dnf === true
                ? "Lauf nicht beendet"
                : penaltyMilliseconds > 0
                    ? `Mit Strafe: ${formatMilliseconds(run.resultMilliseconds)}`
                    : "Keine Strafzeit";
            overall.append(times, result);

            const splitList = document.createElement("div");
            splitList.className = "bwg-run-splits";
            run.splits.forEach((split) => {
                const item = document.createElement("div");
                item.className = "bwg-run-split";
                const splitLabel = document.createElement("span");
                splitLabel.className = "bwg-run-split-label";
                splitLabel.textContent = split.label;
                const values = document.createElement("div");
                values.className = "bwg-run-split-values";
                const running = document.createElement("strong");
                running.textContent = split.runningMilliseconds === null ? "n.V." : formatMilliseconds(split.runningMilliseconds);
                const interval = document.createElement("small");
                const intervalOrigin = split.intervalFromLabel === "Start" ? "ab Start" : `ab ${split.intervalFromLabel}`;
                interval.textContent = split.intervalMilliseconds === null
                    ? "Zeit n.V."
                    : `${intervalOrigin}: ${formatMilliseconds(split.intervalMilliseconds)}`;
                values.append(running, interval);
                item.append(splitLabel, values);
                splitList.appendChild(item);
            });

            const extras = document.createElement("div");
            extras.className = "bwg-run-extras";
            run.faults.forEach((fault) => {
                const chip = document.createElement("span");
                chip.className = "bwg-run-extra-chip";
                chip.textContent = `${fault.label} +${formatMilliseconds(fault.penaltyMilliseconds)}`;
                extras.appendChild(chip);
            });
            run.tags.forEach((tag) => {
                const chip = document.createElement("span");
                chip.className = "bwg-run-tag-chip";
                chip.textContent = tag.positionLabel
                    ? tag.positionLabel + " · " + tag.label
                    : tag.groupLabel + ": " + tag.label;
                extras.appendChild(chip);
            });
            if (run.legacyPenaltyMilliseconds > 0) {
                const chip = document.createElement("span");
                chip.className = "bwg-run-extra-chip";
                chip.textContent = `Bisherige Strafzeit +${formatMilliseconds(run.legacyPenaltyMilliseconds)}`;
                extras.appendChild(chip);
            }
            if (run.faultPoints > 0) {
                const chip = document.createElement("span");
                chip.className = "bwg-run-extra-chip";
                chip.textContent = `${run.faultPoints} alte Fehlerpunkte`;
                extras.appendChild(chip);
            }
            content.append(header, overall, splitList);
            if (extras.childElementCount) content.appendChild(extras);
            if (run.notes) {
                const notes = document.createElement("p");
                notes.className = "bwg-run-notes";
                notes.textContent = run.notes;
                content.appendChild(notes);
            }
            card.append(summary, content);
            elements.runList.appendChild(card);
        });
    }

    function selectedPreviousTime(index) {
        for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
            const value = state.wizard.splitValues[state.wizard.definitions[cursor].id];
            if (Number.isSafeInteger(value)) return value;
        }
        return null;
    }

    function updateIntervalPreview() {
        const wizard = state.wizard;
        if (!wizard || wizard.stepIndex >= wizard.definitions.length) return;
        const raw = elements.runningTimeInput.value.trim();
        const previous = selectedPreviousTime(wizard.stepIndex);
        elements.intervalLabel.textContent = previous === null ? "Zeit seit Start" : "Seit letzter erfasster Zeit";
        if (!raw) {
            elements.intervalValue.textContent = "—";
            setFeedback(elements.splitFeedback, "");
            return;
        }
        try {
            const current = parseSecondsToMilliseconds(raw);
            if (current === null) {
                elements.intervalValue.textContent = "—";
                return;
            }
            if (current === 0) {
                elements.intervalValue.textContent = "Übersprungen";
                setFeedback(elements.splitFeedback, "");
                return;
            }
            if (previous !== null && current < previous) {
                elements.intervalValue.textContent = "—";
                setFeedback(elements.splitFeedback, "Die laufende Zeit darf nicht kleiner als die letzte Messung sein.", true);
                return;
            }
            elements.intervalValue.textContent = formatMilliseconds(current - (previous ?? 0));
            setFeedback(elements.splitFeedback, "");
        } catch (error) {
            elements.intervalValue.textContent = "—";
            setFeedback(elements.splitFeedback, error.message, true);
        }
    }

    function renderSplitStep() {
        const wizard = state.wizard;
        const definition = wizard.definitions[wizard.stepIndex];
        const isEditingSavedRun = Boolean(wizard.existingRun);
        elements.splitStepPane.classList.remove("hidden");
        elements.summaryPane.classList.add("hidden");
        elements.wizardEyebrow.textContent = isEditingSavedRun ? "LAUF BEARBEITEN" : "LAUF ERFASSEN";
        elements.wizardHeading.textContent = isEditingSavedRun ? "Zwischenzeit bearbeiten" : "Zwischenzeit " + (wizard.stepIndex + 1);
        elements.wizardProgress.textContent = (wizard.stepIndex + 1) + " / " + wizard.definitions.length;
        elements.currentSplitName.textContent = definition.label;
        elements.runningTimeInput.value = formatInputMilliseconds(wizard.splitValues[definition.id]);
        elements.runningTimeInput.placeholder = wizard.stepIndex === 0 ? "z. B. 2,50" : "laufende Zeit";
        elements.wizardPrevBtn.textContent = isEditingSavedRun
            ? "Zur Übersicht"
            : wizard.stepIndex === 0 ? "Zurück zum Tag" : "Zurück";
        elements.wizardSkipBtn.textContent = isEditingSavedRun ? "Als n.V. markieren" : "Überspringen";
        elements.wizardSkipBtn.disabled = false;
        elements.wizardNextBtn.textContent = isEditingSavedRun
            ? "Zeit speichern"
            : wizard.stepIndex === wizard.definitions.length - 1 ? "Auswertung" : "Weiter";
        updateIntervalPreview();
        window.requestAnimationFrame(() => elements.runningTimeInput.focus({ preventScroll: true }));
    }

    function intervalForDraft(index) {
        const definition = state.wizard.definitions[index];
        const value = state.wizard.splitValues[definition.id];
        if (!Number.isSafeInteger(value)) return null;
        const previous = selectedPreviousTime(index);
        return value - (previous ?? 0);
    }

    function renderWizardSummary() {
        const wizard = state.wizard;
        const isEditingSavedRun = Boolean(wizard.existingRun);
        const isDnf = wizard.dnf === true;
        elements.wizardEyebrow.textContent = isEditingSavedRun ? "LAUF BEARBEITEN" : "LAUF ABSCHLIESSEN";
        elements.wizardHeading.textContent = isDnf
            ? "Lauf abschließen · DNF"
            : isEditingSavedRun ? "Zeitübersicht" : "Lauf abschließen";
        elements.wizardProgress.textContent = isEditingSavedRun
            ? wizard.definitions.length + " Messpunkte"
            : wizard.definitions.length + " / " + wizard.definitions.length + " · Übersicht";
        elements.splitStepPane.classList.add("hidden");
        elements.summaryPane.classList.remove("hidden");
        elements.summaryBackBtn.hidden = isEditingSavedRun;
        elements.wizardSplitSummary.replaceChildren();

        wizard.definitions.forEach((definition, index) => {
            const row = document.createElement(isEditingSavedRun ? "button" : "div");
            if (isEditingSavedRun) row.type = "button";
            row.className = "bwg-summary-split" + (isEditingSavedRun ? " bwg-summary-split-action" : "");
            const name = document.createElement("span");
            name.textContent = definition.label;
            const running = document.createElement("strong");
            const value = wizard.splitValues[definition.id];
            running.textContent = Number.isSafeInteger(value) ? formatMilliseconds(value) : "n.V.";
            const interval = document.createElement("small");
            const intervalValue = intervalForDraft(index);
            let previousLabel = "Start";
            for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
                if (Number.isSafeInteger(wizard.splitValues[wizard.definitions[cursor].id])) {
                    previousLabel = wizard.definitions[cursor].label;
                    break;
                }
            }
            interval.textContent = intervalValue === null
                ? "Zeit n.V."
                : (previousLabel === "Start" ? "ab Start" : "ab " + previousLabel) + ": " + formatMilliseconds(intervalValue);
            row.append(name, running, interval);
            if (isEditingSavedRun) {
                row.setAttribute("aria-label", definition.label + " bearbeiten");
                row.addEventListener("click", () => {
                    wizard.stepIndex = index;
                    renderSplitStep();
                });
            }
            elements.wizardSplitSummary.appendChild(row);
        });

        elements.overallInput.disabled = isDnf;
        elements.overallInput.placeholder = isDnf ? "DNF – keine Endzeit" : "z. B. 42,80";
        if (isDnf) {
            wizard.overallTime = "";
            elements.overallInput.value = "";
        } else {
            elements.overallInput.value = wizard.overallTime || "";
            if (!wizard.overallTouched && !isEditingSavedRun) {
                const finalSplit = wizard.definitions[wizard.definitions.length - 1];
                const finalTime = finalSplit ? wizard.splitValues[finalSplit.id] : null;
                if (Number.isSafeInteger(finalTime)) {
                    wizard.overallTime = formatInputMilliseconds(finalTime);
                    elements.overallInput.value = wizard.overallTime;
                }
                wizard.overallTouched = true;
            }
        }
        renderFaultOptions();
        renderTagGroups();
        updatePenaltyTotal();
    }

    function activeTeamTags() {
        const tags = state.settings.teamTags.map((tag) => ({ ...tag }));
        (state.wizard?.existingRun?.tags || [])
            .filter((tag) => tag.groupId === "team")
            .forEach((oldTag) => {
                if (!tags.some((tag) => tag.id === oldTag.optionId)) {
                    tags.push({ id: oldTag.optionId, label: oldTag.label });
                }
            });
        return tags;
    }

    function activeTeamPositions() {
        const positions = state.settings.teamPositions.map((position) => ({
            ...position,
            tagIds: [...(position.tagIds || [])]
        }));
        (state.wizard?.existingRun?.tags || []).forEach((oldTag) => {
            if (oldTag.groupId !== "team" || !oldTag.positionId) return;
            let position = positions.find((item) => item.id === oldTag.positionId);
            if (!position) {
                position = {
                    id: oldTag.positionId,
                    label: oldTag.positionLabel || oldTag.positionId,
                    tagIds: []
                };
                positions.push(position);
            }
            if (!position.tagIds.includes(oldTag.optionId)) position.tagIds.push(oldTag.optionId);
        });
        return positions;
    }

    function getTeamPreset(ratingOptionId) {
        return state.settings.teamPresets?.find((preset) => preset.ratingOptionId === ratingOptionId) || null;
    }

    function applyTeamPreset(ratingOptionId, rerender = true) {
        const preset = getTeamPreset(ratingOptionId);
        if (!preset || !state.wizard) return false;
        activeTeamPositions().forEach((position) => {
            const tagId = preset.positionTagIds?.[position.id] || "";
            state.wizard.selectedTagIds["team:" + position.id] =
                tagId && position.tagIds.includes(tagId) ? [tagId] : [];
        });
        if (rerender) renderTagGroups();
        return true;
    }

    function getLastSavedRun(excludedRunId = null) {
        const previousRuns = state.runs
            .filter((run) => run.id !== excludedRunId)
            .slice()
            .sort((a, b) => a.date.localeCompare(b.date)
                || (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0)
                || a.id.localeCompare(b.id));
        return previousRuns[previousRuns.length - 1] || null;
    }

    function copyTeamTagsFromLastRun() {
        if (!state.wizard) return false;
        const previousRun = getLastSavedRun(state.wizard.id);
        if (!previousRun) return false;
        const previousTags = new Map((previousRun.tags || [])
            .filter((tag) => tag.groupId === "team" && tag.positionId)
            .map((tag) => [tag.positionId, tag.optionId]));
        activeTeamPositions().forEach((position) => {
            const tagId = previousTags.get(position.id) || "";
            state.wizard.selectedTagIds["team:" + position.id] =
                tagId && position.tagIds.includes(tagId) ? [tagId] : [];
        });
        renderTagGroups();
        return true;
    }

    function createMultiSelectDropdown({ options, selectedIds = [], onChange, placeholder = "Tags auswählen", emptyLabel = "Keine Tags verfügbar" }) {
        const details = document.createElement("details");
        details.className = "bwg-multiselect";
        const summary = document.createElement("summary");
        summary.className = "bwg-multiselect-trigger";
        const menu = document.createElement("div");
        menu.className = "bwg-multiselect-menu";

        const current = new Set(selectedIds);
        const updateSummary = () => {
            const selectedLabels = options.filter((option) => current.has(option.id)).map((option) => option.label);
            summary.textContent = !options.length
                ? emptyLabel
                : selectedLabels.length === 0
                    ? placeholder
                    : selectedLabels.length === 1
                        ? selectedLabels[0]
                        : selectedLabels.length + " Tags ausgewählt";
        };

        options.forEach((option) => {
            const label = document.createElement("label");
            label.className = "bwg-multiselect-option";
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = current.has(option.id);
            checkbox.addEventListener("change", () => {
                if (checkbox.checked) current.add(option.id);
                else current.delete(option.id);
                onChange(Array.from(current));
                updateSummary();
            });
            const text = document.createElement("span");
            text.textContent = option.label;
            label.append(checkbox, text);
            menu.appendChild(label);
        });

        if (!options.length) details.classList.add("bwg-multiselect-empty");
        details.append(summary, menu);
        updateSummary();
        return details;
    }

    function createSingleSelectDropdown({ options, selectedId = "", onChange, placeholder = "Ein Tag auswählen" }) {
        const select = document.createElement("select");
        select.className = "bwg-settings-input bwg-run-single-select";
        const empty = document.createElement("option");
        empty.value = "";
        empty.textContent = options.length ? placeholder : "Keine Tags zugewiesen";
        select.appendChild(empty);
        options.forEach((option) => {
            const item = document.createElement("option");
            item.value = option.id;
            item.textContent = option.label;
            select.appendChild(item);
        });
        select.value = options.some((option) => option.id === selectedId) ? selectedId : "";
        select.disabled = options.length === 0;
        select.addEventListener("change", () => onChange(select.value || null));
        return select;
    }

    function getLeaderboardTagOptions(groupId) {
        const configured = state.settings.tagGroups.find((group) => group.id === groupId)?.options || [];
        const byId = new Map(configured.map((option) => [option.id, { id: option.id, label: option.label }]));
        state.runs.forEach((run) => (run.tags || [])
            .filter((tag) => tag.groupId === groupId && tag.optionId)
            .forEach((tag) => {
                if (!byId.has(tag.optionId)) byId.set(tag.optionId, { id: tag.optionId, label: tag.label || tag.optionId });
            }));
        return Array.from(byId.values());
    }

    function getLeaderboardTeamTagOptions() {
        const byKey = new Map();
        state.runs.forEach((run) => (run.tags || [])
            .filter((tag) => tag.groupId === "team" && tag.positionId && tag.optionId)
            .forEach((tag) => {
                const key = tag.positionId + "::" + tag.optionId;
                if (!byKey.has(key)) {
                    byKey.set(key, {
                        id: key,
                        label: (tag.positionLabel || tag.positionId) + " · " + (tag.label || tag.optionId)
                    });
                }
            }));
        return Array.from(byKey.values()).sort((a, b) => a.label.localeCompare(b.label, "de-AT"));
    }

    function getLeaderboardMetricOptions() {
        const splitMap = new Map();
        state.settings.splitDefinitions.forEach((split) => splitMap.set(split.id, split.label));
        state.runs.forEach((run) => (run.splits || []).forEach((split) => {
            if (!splitMap.has(split.id)) splitMap.set(split.id, split.label || split.id);
        }));
        const options = [{ value: "overall", label: "Gesamtzeit inkl. Strafzeit" }];
        splitMap.forEach((label, id) => {
            options.push({ value: "split-running:" + id, label: label + " · Zeit ab Start" });
            options.push({ value: "split-interval:" + id, label: label + " · Abschnittszeit" });
        });
        return options;
    }

    function renderLeaderboardResults(metricOptions) {
        const filters = state.leaderboardFilters;
        const ranked = rankTrainingRuns(state.runs, filters, localDateKey());
        const limit = filters.limit === "all" ? ranked.length : Math.max(1, Number(filters.limit) || 10);
        const visible = ranked.slice(0, limit);
        elements.leaderboardResultCount.textContent = filters.limit === "all"
            ? ranked.length + " Läufe"
            : visible.length + " von " + ranked.length + " Läufen";
        elements.leaderboardResults.replaceChildren();

        if (!ranked.length) {
            const empty = document.createElement("div");
            empty.className = "bwg-empty-runs";
            empty.textContent = state.runs.length
                ? "Keine Läufe entsprechen den aktuellen Filtern. Passe Zeitraum, Zwischenzeit oder Tags an."
                : "Noch keine gespeicherten Läufe vorhanden.";
            elements.leaderboardResults.appendChild(empty);
            return;
        }

        const metricLabel = metricOptions.find((option) => option.value === filters.metric)?.label || "Zeit";
        visible.forEach((entry, index) => {
            const { run, metricMilliseconds } = entry;
            const card = document.createElement("article");
            card.className = "bwg-leaderboard-row";

            const rank = document.createElement("span");
            rank.className = "bwg-leaderboard-place";
            rank.textContent = String(index + 1);

            const details = document.createElement("div");
            details.className = "bwg-leaderboard-details";
            const heading = document.createElement("div");
            heading.className = "bwg-leaderboard-row-heading";
            const title = document.createElement("strong");
            title.textContent = "Lauf · " + formatDate(run.date, { day: "numeric", month: "short", year: "numeric" });
            const subtitle = document.createElement("span");
            subtitle.textContent = metricLabel;
            heading.append(title, subtitle);
            details.appendChild(heading);
            if (filters.metric !== "overall") {
                const totalTime = document.createElement("small");
                totalTime.className = "bwg-leaderboard-total";
                totalTime.textContent = "Gesamtzeit inkl. Strafzeit: " + formatMilliseconds(run.resultMilliseconds);
                details.appendChild(totalTime);
            }

            const chips = document.createElement("div");
            chips.className = "bwg-leaderboard-chips";
            (run.tags || []).forEach((tag) => {
                const chip = document.createElement("span");
                chip.className = "bwg-leaderboard-chip";
                chip.textContent = tag.positionLabel
                    ? tag.positionLabel + " · " + tag.label
                    : tag.label;
                chips.appendChild(chip);
            });
            (run.faults || []).forEach((fault) => {
                const chip = document.createElement("span");
                chip.className = "bwg-leaderboard-chip bwg-leaderboard-chip-error";
                chip.textContent = fault.label;
                chips.appendChild(chip);
            });
            if (run.legacyPenaltyMilliseconds > 0) {
                const chip = document.createElement("span");
                chip.className = "bwg-leaderboard-chip bwg-leaderboard-chip-error";
                chip.textContent = "Zusätzliche Strafzeit";
                chips.appendChild(chip);
            }
            if (chips.childElementCount) details.appendChild(chips);

            const time = document.createElement("strong");
            time.className = "bwg-leaderboard-time";
            time.textContent = formatMilliseconds(metricMilliseconds);
            card.append(rank, details, time);
            elements.leaderboardResults.appendChild(card);
        });
    }

    function renderLeaderboard() {
        const filters = state.leaderboardFilters;
        const metricOptions = getLeaderboardMetricOptions();
        if (!metricOptions.some((option) => option.value === filters.metric)) filters.metric = "overall";

        elements.leaderboardPeriod.value = filters.period;
        elements.leaderboardMetric.replaceChildren();
        metricOptions.forEach((option) => {
            const item = document.createElement("option");
            item.value = option.value;
            item.textContent = option.label;
            elements.leaderboardMetric.appendChild(item);
        });
        elements.leaderboardMetric.value = filters.metric;
        elements.leaderboardLimit.value = filters.limit;
        elements.leaderboardIncludeErrors.checked = filters.includeErrors;

        elements.leaderboardRatingTags.replaceChildren(createMultiSelectDropdown({
            options: getLeaderboardTagOptions("rating"),
            selectedIds: filters.ratingIds,
            placeholder: "Alle Wertungen",
            emptyLabel: "Keine Wertungen vorhanden",
            onChange: (selected) => {
                filters.ratingIds = selected;
                renderLeaderboardResults(metricOptions);
            }
        }));
        elements.leaderboardSuctionTags.replaceChildren(createMultiSelectDropdown({
            options: getLeaderboardTagOptions("suction"),
            selectedIds: filters.suctionIds,
            placeholder: "Alle Sauger",
            emptyLabel: "Keine Sauger vorhanden",
            onChange: (selected) => {
                filters.suctionIds = selected;
                renderLeaderboardResults(metricOptions);
            }
        }));
        elements.leaderboardTeamTags.replaceChildren(createMultiSelectDropdown({
            options: getLeaderboardTeamTagOptions(),
            selectedIds: filters.teamTagKeys,
            placeholder: "Alle Mannschafts-Tags",
            emptyLabel: "Noch keine Mannschafts-Tags in Läufen",
            onChange: (selected) => {
                filters.teamTagKeys = selected;
                renderLeaderboardResults(metricOptions);
            }
        }));
        renderLeaderboardResults(metricOptions);
    }


    function appendStatisticsCard(container, label, value, detail) {
        const card = document.createElement("article");
        card.className = "bwg-stat-card";
        const title = document.createElement("span");
        title.className = "bwg-stat-card-label";
        title.textContent = label;
        const metric = document.createElement("strong");
        metric.className = "bwg-stat-card-value";
        metric.textContent = value;
        const note = document.createElement("small");
        note.className = "bwg-stat-card-detail";
        note.textContent = detail;
        card.append(title, metric, note);
        container.appendChild(card);
    }

    function appendStatisticsList(container, items, emptyText, detailForItem) {
        container.replaceChildren();
        if (!items.length) {
            const empty = document.createElement("p");
            empty.className = "bwg-stat-empty";
            empty.textContent = emptyText;
            container.appendChild(empty);
            return;
        }
        items.forEach((item) => {
            const row = document.createElement("div");
            row.className = "bwg-stat-list-row";
            const label = document.createElement("strong");
            label.textContent = item.label;
            const detail = document.createElement("small");
            detail.textContent = detailForItem(item);
            row.append(label, detail);
            container.appendChild(row);
        });
    }

    function renderStatisticsResults() {
        const stats = getTrainingStatistics(state.runs, state.statisticsFilters, localDateKey());
        elements.statisticsCards.replaceChildren();
        appendStatisticsCard(elements.statisticsCards, "Läufe gesamt", String(stats.totalRuns), "Passend zu den aktuellen Filtern");
        appendStatisticsCard(elements.statisticsCards, "Ohne Fehler", String(stats.cleanRuns), "Fehlerfreie Läufe");
        appendStatisticsCard(elements.statisticsCards, "Mit Fehler", String(stats.errorRuns), "Mindestens ein Fehler / Strafpunkt");
        appendStatisticsCard(elements.statisticsCards, "DNF", String(stats.dnfRuns), "Läufe ohne erreichte Ziel-Zwischenzeit");
        appendStatisticsCard(elements.statisticsCards, "Fehlerfrei-Quote", stats.cleanPercentage.toFixed(1).replace(".", ",") + " %", "Anteil beendeter, fehlerfreier Läufe");
        appendStatisticsCard(elements.statisticsCards, "Ø Laufzeit", formatMilliseconds(stats.averageOverallMilliseconds), "DNF-Läufe ausgeschlossen");
        appendStatisticsCard(elements.statisticsCards, "Ø inkl. Strafe", formatMilliseconds(stats.averageResultMilliseconds), "Nur beendete Läufe");
        appendStatisticsCard(elements.statisticsCards, "Schnellster Lauf", formatMilliseconds(stats.fastestResultMilliseconds), "Inklusive Strafsekunden");

        elements.statisticsSplits.replaceChildren();
        if (!stats.splitStats.length) {
            const empty = document.createElement("p");
            empty.className = "bwg-stat-empty";
            empty.textContent = "Für diese Filter sind keine Zwischenzeiten vorhanden.";
            elements.statisticsSplits.appendChild(empty);
        } else {
            const wrapper = document.createElement("div");
            wrapper.className = "bwg-stat-split-table-wrap";
            const table = document.createElement("div");
            table.className = "bwg-stat-split-table";
            const header = document.createElement("div");
            header.className = "bwg-stat-split-row bwg-stat-split-header";
            ["Zwischenzeit", "Ø ab Start", "Best ab Start", "Ø Abschnitt", "Best Abschnitt", "Messungen"].forEach((value) => {
                const cell = document.createElement("span");
                cell.textContent = value;
                header.appendChild(cell);
            });
            table.appendChild(header);
            stats.splitStats.forEach((split) => {
                const row = document.createElement("div");
                row.className = "bwg-stat-split-row";
                [
                    split.label,
                    formatMilliseconds(split.averageRunningMilliseconds),
                    formatMilliseconds(split.bestRunningMilliseconds),
                    formatMilliseconds(split.averageIntervalMilliseconds),
                    formatMilliseconds(split.bestIntervalMilliseconds),
                    Math.max(split.runningCount, split.intervalCount) + " Läufe"
                ].forEach((value) => {
                    const cell = document.createElement("span");
                    cell.textContent = value;
                    row.appendChild(cell);
                });
                table.appendChild(row);
            });
            wrapper.appendChild(table);
            elements.statisticsSplits.appendChild(wrapper);
        }

        elements.statisticsTheoreticalBest.replaceChildren();
        const theoreticalBest = getTheoreticalBestTime(stats.splitStats, state.settings.splitDefinitions);
        const theoreticalSummary = document.createElement("div");
        theoreticalSummary.className = "bwg-theoretical-best-summary";

        const theoreticalSummaryCopy = document.createElement("div");
        theoreticalSummaryCopy.className = "bwg-theoretical-best-summary-copy";
        const theoreticalSummaryLabel = document.createElement("span");
        theoreticalSummaryLabel.className = "bwg-theoretical-best-summary-label";
        theoreticalSummaryLabel.textContent = "Theoretische Gesamtzeit";
        const theoreticalSummaryDetail = document.createElement("small");
        theoreticalSummaryDetail.className = "bwg-theoretical-best-summary-detail";
        theoreticalSummaryDetail.textContent = theoreticalBest.totalMilliseconds === null
            ? "Für jeden Abschnitt wird mindestens eine gemessene Zwischenzeit benötigt."
            : "Summe der jeweils besten Abschnittszeiten im gewählten Filter.";
        theoreticalSummaryCopy.append(theoreticalSummaryLabel, theoreticalSummaryDetail);

        const theoreticalSummaryValue = document.createElement("strong");
        theoreticalSummaryValue.className = "bwg-theoretical-best-summary-value";
        theoreticalSummaryValue.textContent = theoreticalBest.totalMilliseconds === null
            ? "n.V."
            : formatMilliseconds(theoreticalBest.totalMilliseconds);
        theoreticalSummary.append(theoreticalSummaryCopy, theoreticalSummaryValue);

        const theoreticalList = document.createElement("div");
        theoreticalList.className = "bwg-theoretical-best-list";
        theoreticalBest.splits.forEach((split) => {
            const row = document.createElement("div");
            row.className = "bwg-theoretical-best-row";
            const label = document.createElement("span");
            label.textContent = split.label;
            const value = document.createElement("strong");
            value.textContent = split.bestIntervalMilliseconds === null
                ? "n.V."
                : formatMilliseconds(split.bestIntervalMilliseconds);
            row.append(label, value);
            theoreticalList.appendChild(row);
        });
        elements.statisticsTheoreticalBest.append(theoreticalSummary, theoreticalList);

        elements.statisticsTrend.replaceChildren();
        const maxTrendCount = Math.max(1, ...stats.trend.map((item) => item.count));
        stats.trend.forEach((item) => {
            const row = document.createElement("div");
            row.className = "bwg-stat-trend-row";
            const heading = document.createElement("div");
            heading.className = "bwg-stat-trend-heading";
            const label = document.createElement("strong");
            label.textContent = item.label;
            const count = document.createElement("span");
            count.textContent = item.count + (item.count === 1 ? " Lauf" : " Läufe");
            heading.append(label, count);
            const track = document.createElement("div");
            track.className = "bwg-stat-trend-track";
            const bar = document.createElement("span");
            bar.style.width = (item.count / maxTrendCount * 100) + "%";
            track.appendChild(bar);
            const details = document.createElement("small");
            details.textContent = "Ø " + formatMilliseconds(item.averageOverallMilliseconds)
                + " · " + item.cleanPercentage.toFixed(1).replace(".", ",") + " % fehlerfrei";
            row.append(heading, track, details);
            elements.statisticsTrend.appendChild(row);
        });
        const trendNote = document.createElement("p");
        trendNote.className = "bwg-field-hint";
        trendNote.textContent = stats.trendScopeLabel;
        elements.statisticsTrend.appendChild(trendNote);

        appendStatisticsList(elements.statisticsFaults, stats.faultStats,
            "In den gefilterten Läufen wurden keine Fehler erfasst.",
            (item) => item.count + "× · " + formatMilliseconds(item.totalPenaltyMilliseconds) + " Strafzeit");
        appendStatisticsList(elements.statisticsSuctionUsage, stats.tagStats.suction,
            "Keine Sauger-Tags in den gefilterten Läufen.",
            (item) => item.count + "× · Ø " + formatMilliseconds(item.averageOverallMilliseconds));
        appendStatisticsList(elements.statisticsRatings, stats.tagStats.rating,
            "Keine Wertungs-Tags in den gefilterten Läufen.",
            (item) => item.count + "× · Ø " + formatMilliseconds(item.averageOverallMilliseconds));
        appendStatisticsList(elements.statisticsTeamUsage, stats.tagStats.team,
            "Keine Mannschafts-Tags in den gefilterten Läufen.",
            (item) => item.count + "× · Ø " + formatMilliseconds(item.averageOverallMilliseconds));
    }

    function renderStatistics() {
        const filters = state.statisticsFilters;
        elements.statisticsPeriod.value = filters.period;
        elements.statisticsErrorMode.value = filters.errorMode;
        elements.statisticsRatingTags.replaceChildren(createMultiSelectDropdown({
            options: getLeaderboardTagOptions("rating"),
            selectedIds: filters.ratingIds,
            placeholder: "Alle Wertungen",
            emptyLabel: "Keine Wertungen vorhanden",
            onChange: (selected) => { filters.ratingIds = selected; renderStatisticsResults(); }
        }));
        elements.statisticsSuctionTags.replaceChildren(createMultiSelectDropdown({
            options: getLeaderboardTagOptions("suction"),
            selectedIds: filters.suctionIds,
            placeholder: "Alle Sauger",
            emptyLabel: "Keine Sauger vorhanden",
            onChange: (selected) => { filters.suctionIds = selected; renderStatisticsResults(); }
        }));
        elements.statisticsTeamTags.replaceChildren(createMultiSelectDropdown({
            options: getLeaderboardTeamTagOptions(),
            selectedIds: filters.teamTagKeys,
            placeholder: "Alle Mannschafts-Tags",
            emptyLabel: "Noch keine Mannschafts-Tags in Läufen",
            onChange: (selected) => { filters.teamTagKeys = selected; renderStatisticsResults(); }
        }));
        renderStatisticsResults();
    }

    function renderTagGroups() {
        const wizard = state.wizard;
        elements.tagGroups.replaceChildren();
        state.settings.tagGroups.forEach((group) => {
            const section = document.createElement("section");
            section.className = "bwg-tag-group";
            const heading = document.createElement("h4");
            heading.textContent = group.title;
            section.appendChild(heading);
            const options = document.createElement("div");
            options.className = "bwg-tag-options";
            if (!group.options.length) {
                const empty = document.createElement("p");
                empty.className = "bwg-no-faults";
                empty.textContent = "Noch keine Auswahl angelegt. Ergänze Optionen in den Einstellungen.";
                options.appendChild(empty);
            } else {
                group.options.forEach((option) => {
                    const label = document.createElement("label");
                    label.className = "bwg-tag-option";
                    const checkbox = document.createElement("input");
                    checkbox.type = "checkbox";
                    checkbox.checked = (wizard.selectedTagIds[group.id] || []).includes(option.id);
                    checkbox.addEventListener("change", () => {
                        const selected = new Set(wizard.selectedTagIds[group.id] || []);
                        if (checkbox.checked) selected.add(option.id);
                        else selected.delete(option.id);
                        wizard.selectedTagIds[group.id] = Array.from(selected);
                        if (group.id === "rating") {
                            if (checkbox.checked && selected.size === 1) applyTeamPreset(option.id, false);
                            renderTagGroups();
                        }
                    });
                    const text = document.createElement("span");
                    text.textContent = option.label;
                    label.append(checkbox, text);
                    options.appendChild(label);
                });
            }
            section.append(heading, options);
            elements.tagGroups.appendChild(section);
        });

        const teamTags = activeTeamTags();
        const teamHeading = document.createElement("h4");
        teamHeading.className = "bwg-team-run-heading";
        teamHeading.textContent = "Mannschaftspositionen";
        elements.tagGroups.appendChild(teamHeading);

        const teamActions = document.createElement("div");
        teamActions.className = "bwg-team-run-actions";
        const selectedRatings = wizard.selectedTagIds.rating || [];
        if (selectedRatings.length === 1) {
            const preset = getTeamPreset(selectedRatings[0]);
            if (preset && Object.keys(preset.positionTagIds || {}).length) {
                teamActions.appendChild(makeButton(
                    "Wertungs-Preset anwenden",
                    "btn btn-secondary btn-compact",
                    () => applyTeamPreset(selectedRatings[0])
                ));
            }
        }
        const previousRunAvailable = state.runs.some((run) => run.id !== wizard.id);
        const copyLastRunButton = makeButton(
            "Von letztem Lauf übernehmen",
            "btn btn-secondary btn-compact",
            () => {
                if (!copyTeamTagsFromLastRun()) {
                    setFeedback(elements.runFeedback, "Es gibt noch keinen vorherigen Lauf zum Übernehmen.", true);
                } else {
                    setFeedback(elements.runFeedback, "Mannschafts-Tags vom letzten Lauf übernommen.");
                }
            }
        );
        copyLastRunButton.disabled = !previousRunAvailable;
        teamActions.appendChild(copyLastRunButton);
        elements.tagGroups.appendChild(teamActions);

        const teamHint = document.createElement("p");
        teamHint.className = "bwg-field-hint";
        teamHint.textContent = "Pro Position kann genau ein Tag ausgewählt werden. Eine passende Wertung kann die gespeicherte Vorlage automatisch übernehmen.";
        elements.tagGroups.appendChild(teamHint);
        activeTeamPositions().forEach((position) => {
            const section = document.createElement("section");
            section.className = "bwg-tag-group bwg-team-position";
            const heading = document.createElement("h4");
            heading.textContent = position.label;
            const assignedTags = teamTags.filter((tag) => position.tagIds.includes(tag.id));
            const selectionKey = "team:" + position.id;
            const dropdown = createSingleSelectDropdown({
                options: assignedTags,
                selectedId: (wizard.selectedTagIds[selectionKey] || [])[0] || "",
                placeholder: "Ein Tag auswählen",
                onChange: (selected) => { wizard.selectedTagIds[selectionKey] = selected ? [selected] : []; }
            });
            dropdown.setAttribute("aria-label", position.label + " · Mannschafts-Tag");
            section.append(heading, dropdown);
            elements.tagGroups.appendChild(section);
        });
    }

    function activeFaultDefinitions() {
        const definitions = [...state.settings.faultDefinitions];
        (state.wizard?.existingRun?.faults || []).forEach((oldFault) => {
            if (!definitions.some((fault) => fault.id === oldFault.id)) definitions.push(oldFault);
        });
        return definitions;
    }

    function renderFaultOptions() {
        const wizard = state.wizard;
        const definitions = activeFaultDefinitions();
        elements.faultOptions.replaceChildren();
        elements.faultCount.textContent = `${wizard.selectedFaultIds.size} ausgewählt`;
        if (!definitions.length) {
            const empty = document.createElement("p");
            empty.className = "bwg-no-faults";
            empty.textContent = "Noch keine Fehler angelegt. Du kannst diese in den Einstellungen definieren.";
            elements.faultOptions.appendChild(empty);
            return;
        }

        definitions.forEach((fault) => {
            const label = document.createElement("label");
            label.className = "bwg-fault-option";
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = wizard.selectedFaultIds.has(fault.id);
            checkbox.addEventListener("change", () => {
                if (checkbox.checked) wizard.selectedFaultIds.add(fault.id);
                else wizard.selectedFaultIds.delete(fault.id);
                elements.faultCount.textContent = `${wizard.selectedFaultIds.size} ausgewählt`;
                updatePenaltyTotal();
            });
            const copy = document.createElement("span");
            copy.textContent = fault.label;
            const penalty = document.createElement("strong");
            penalty.textContent = `+${formatMilliseconds(fault.penaltyMilliseconds)}`;
            copy.appendChild(penalty);
            label.append(checkbox, copy);
            elements.faultOptions.appendChild(label);
        });
    }

    function updatePenaltyTotal() {
        if (!state.wizard) return;
        const total = activeFaultDefinitions()
            .filter((fault) => state.wizard.selectedFaultIds.has(fault.id))
            .reduce((sum, fault) => sum + fault.penaltyMilliseconds, 0)
            + state.wizard.legacyPenaltyMilliseconds;
        elements.penaltyTotal.textContent = formatMilliseconds(total);
        elements.faultCount.textContent = `${state.wizard.selectedFaultIds.size} ausgewählt`;
    }

    function renderWizard() {
        if (!state.wizard) return;
        elements.wizardDateLabel.textContent = formatDate(state.wizard.date, { day: "numeric", month: "long", year: "numeric" });
        if (state.wizard.stepIndex >= state.wizard.definitions.length) renderWizardSummary();
        else renderSplitStep();
    }

    function openWizard(existingRun = null) {
        const definitions = existingRun?.splits?.length
            ? existingRun.splits.map((item) => ({ id: item.id, label: item.label }))
            : state.settings.splitDefinitions.map((item) => ({ ...item }));
        const splitValues = Object.fromEntries(definitions.map((definition) => {
            const oldSplit = existingRun?.splits.find((item) => item.id === definition.id);
            return [definition.id, oldSplit?.runningMilliseconds ?? null];
        }));
        const selectedTagIds = {};
        const legacyTeamTags = [];
        (existingRun?.tags || []).forEach((tag) => {
            if (tag.groupId === "team" && !tag.positionId) {
                legacyTeamTags.push(tag);
                return;
            }
            const selectionKey = tag.groupId === "team" ? "team:" + tag.positionId : tag.groupId;
            if (!selectedTagIds[selectionKey]) selectedTagIds[selectionKey] = [];
            if (tag.groupId !== "team" || !tag.positionId || selectedTagIds[selectionKey].length === 0) {
                selectedTagIds[selectionKey].push(tag.optionId);
            }
        });

        if (!existingRun) {
            const previousRun = getLastSavedRun();
            ["suction", "rating"].forEach((groupId) => {
                const availableIds = new Set(
                    state.settings.tagGroups.find((group) => group.id === groupId)?.options.map((option) => option.id) || []
                );
                const inheritedIds = (previousRun?.tags || [])
                    .filter((tag) => tag.groupId === groupId && availableIds.has(tag.optionId))
                    .map((tag) => tag.optionId);
                if (inheritedIds.length) selectedTagIds[groupId] = Array.from(new Set(inheritedIds));
            });
        }

        state.wizard = {
            id: existingRun?.id || null,
            existingRun,
            date: existingRun?.date || state.selectedDate,
            definitions,
            splitValues,
            stepIndex: existingRun ? definitions.length : 0,
            overallTime: existingRun && existingRun.dnf !== true ? formatInputMilliseconds(existingRun.overallMilliseconds) : "",
            overallTouched: Boolean(existingRun),
            dnf: existingRun?.dnf === true,
            selectedFaultIds: new Set(existingRun?.faults.map((fault) => fault.id) || []),
            selectedTagIds,
            legacyTeamTags,
            legacyPenaltyMilliseconds: existingRun?.legacyPenaltyMilliseconds || 0,
            faultPoints: existingRun?.faultPoints || 0,
            notes: existingRun?.notes || ""
        };
        if (!existingRun && (state.wizard.selectedTagIds.rating || []).length === 1) {
            applyTeamPreset(state.wizard.selectedTagIds.rating[0], false);
        }
        elements.runningTimeInput.value = "";
        elements.runNotesInput.value = state.wizard.notes;
        elements.overallInput.value = state.wizard.overallTime;
        setFeedback(elements.runFeedback, "");
        setFeedback(elements.splitFeedback, "");
        showPane("wizard");
        renderWizard();
    }

    function advanceWizard() {
        const wizard = state.wizard;
        const definition = wizard.definitions[wizard.stepIndex];
        try {
            const value = parseSecondsToMilliseconds(elements.runningTimeInput.value);
            if (value === null || value === 0) {
                skipSplit();
                return;
            }
            const previous = selectedPreviousTime(wizard.stepIndex);
            if (previous !== null && value < previous) {
                setFeedback(elements.splitFeedback, "Die laufende Zeit darf nicht kleiner als die letzte Messung sein.", true);
                return;
            }
            const wasDnf = wizard.dnf === true;
            wizard.splitValues[definition.id] = value;
            if (wizard.stepIndex === wizard.definitions.length - 1) {
                wizard.dnf = false;
                if (wasDnf) {
                    wizard.overallTime = formatInputMilliseconds(value);
                    wizard.overallTouched = true;
                    elements.overallInput.value = wizard.overallTime;
                }
            }
            setFeedback(elements.splitFeedback, "");
            wizard.stepIndex = wizard.existingRun ? wizard.definitions.length : wizard.stepIndex + 1;
            renderWizard();
        } catch (error) {
            setFeedback(elements.splitFeedback, error.message, true);
        }
    }

    function skipSplit() {
        const wizard = state.wizard;
        const isFinalSplit = wizard.stepIndex === wizard.definitions.length - 1;
        wizard.splitValues[wizard.definitions[wizard.stepIndex].id] = null;
        if (isFinalSplit) {
            wizard.dnf = true;
            wizard.overallTime = "";
            elements.overallInput.value = "";
        }
        triggerHapticFeedback("tap");
        wizard.stepIndex = wizard.existingRun ? wizard.definitions.length : wizard.stepIndex + 1;
        renderWizard();
    }

    function previousStep() {
        const wizard = state.wizard;
        if (wizard.existingRun) {
            wizard.stepIndex = wizard.definitions.length;
            renderWizard();
            return;
        }
        if (wizard.stepIndex === 0) {
            state.wizard = null;
            showPane("calendar");
            return;
        }
        wizard.stepIndex = Math.max(0, wizard.stepIndex - 1);
        renderWizard();
    }

    function backToLastSplit() {
        if (!state.wizard) return;
        state.wizard.stepIndex = state.wizard.definitions.length - 1;
        renderWizard();
    }

    async function saveRun() {
        const wizard = state.wizard;
        if (!wizard) return;
        try {
            const splitValues = { ...wizard.splitValues };
            const selectedFaultIds = [...wizard.selectedFaultIds];
            const faultDefinitions = activeFaultDefinitions();
            const newRun = buildRun({
                id: wizard.id,
                date: wizard.date,
                splitDefinitions: wizard.definitions,
                splitValues,
                overallTime: elements.overallInput.value,
                dnf: wizard.dnf,
                selectedFaultIds,
                faultDefinitions,
                tagGroups: state.settings.tagGroups,
                teamTags: activeTeamTags(),
                teamPositions: activeTeamPositions(),
                selectedTagIds: wizard.selectedTagIds,
                legacyTeamTags: wizard.legacyTeamTags,
                legacyPenaltyMilliseconds: wizard.legacyPenaltyMilliseconds,
                faultPoints: wizard.faultPoints,
                notes: elements.runNotesInput.value,
                createdAt: wizard.existingRun?.createdAt
            });
            const previousRuns = state.runs.slice();
            if (wizard.id) {
                const index = state.runs.findIndex((run) => run.id === wizard.id);
                if (index >= 0) state.runs[index] = newRun;
                else state.runs.push(newRun);
            } else {
                state.runs.push(newRun);
            }
            const saved = await persist();
            if (!saved) {
                state.runs = previousRuns;
                setFeedback(elements.runFeedback, "Der Lauf wurde noch nicht gespeichert. Bitte Cloud-Verbindung prüfen und erneut versuchen.", true);
                return;
            }
            state.selectedDate = wizard.date;
            state.viewYear = dateFromKey(wizard.date).getFullYear();
            state.viewMonth = dateFromKey(wizard.date).getMonth();
            state.wizard = null;
            showPane("calendar");
            triggerHapticFeedback("move");
        } catch (error) {
            setFeedback(elements.runFeedback, error.message, true);
        }
    }

    async function deleteRun(runId) {
        const run = state.runs.find((item) => item.id === runId);
        if (!run) return;
        if (typeof window.confirm === "function" && !window.confirm("Diesen Lauf wirklich löschen?")) return;
        try {
            await deleteBwgCloudRun(state.cloudClient, state.cloudWorkspaceId, runId);
        } catch (error) {
            setCloudStatus("Lauf konnte nicht aus der Cloud gelöscht werden: " + error.message, true);
            return;
        }
        state.runs = state.runs.filter((item) => item.id !== runId);
        renderCalendar();
        renderSelectedDay();
    }

    function createSettingsRowActions(index, length, onMove, onRemove) {
        const actions = document.createElement("div");
        actions.className = "bwg-settings-row-actions";
        const up = makeButton("↑", "bwg-settings-icon", () => onMove(index, -1));
        up.setAttribute("aria-label", "Nach oben");
        up.disabled = index === 0;
        const down = makeButton("↓", "bwg-settings-icon", () => onMove(index, 1));
        down.setAttribute("aria-label", "Nach unten");
        down.disabled = index === length - 1;
        const remove = makeButton("×", "bwg-settings-icon bwg-settings-remove", () => onRemove(index));
        remove.setAttribute("aria-label", "Entfernen");
        actions.append(up, down, remove);
        return actions;
    }

    function ensureDraftTeamPresets(draft) {
        const allTeamTagIds = draft.teamTags.map((tag) => tag.id);
        draft.teamPositions = draft.teamPositions.map((position) => ({
            ...position,
            tagIds: [...allTeamTagIds]
        }));
        const ratingOptions = draft.tagGroups.find((group) => group.id === "rating")?.options || [];
        const existing = new Map((draft.teamPresets || []).map((preset) => [preset.ratingOptionId, preset]));
        draft.teamPresets = ratingOptions.map((rating) => {
            const saved = existing.get(rating.id);
            const positionTagIds = {};
            draft.teamPositions.forEach((position) => {
                const tagId = saved?.positionTagIds?.[position.id];
                if (tagId && (position.tagIds || []).includes(tagId)) positionTagIds[position.id] = tagId;
            });
            return { ratingOptionId: rating.id, positionTagIds };
        });
    }

    function renderSettings() {
        const draft = state.settingsDraft;
        ensureDraftTeamPresets(draft);
        elements.splitSettingsRows.replaceChildren();
        draft.splitDefinitions.forEach((definition, index) => {
            const row = document.createElement("div");
            row.className = "bwg-settings-row";
            const input = document.createElement("input");
            input.className = "bwg-settings-input";
            input.type = "text";
            input.maxLength = 55;
            input.value = definition.label;
            input.placeholder = "Zwischenzeit " + (index + 1);
            input.setAttribute("aria-label", "Name der Zwischenzeit " + (index + 1));
            input.addEventListener("input", () => { definition.label = input.value; });
            const actions = createSettingsRowActions(index, draft.splitDefinitions.length,
                (position, offset) => {
                    const target = position + offset;
                    [draft.splitDefinitions[position], draft.splitDefinitions[target]] =
                        [draft.splitDefinitions[target], draft.splitDefinitions[position]];
                    renderSettings();
                },
                (position) => {
                    draft.splitDefinitions.splice(position, 1);
                    renderSettings();
                });
            row.append(input, actions);
            elements.splitSettingsRows.appendChild(row);
        });

        elements.faultSettingsRows.replaceChildren();
        draft.faultDefinitions.forEach((fault, index) => {
            const row = document.createElement("div");
            row.className = "bwg-settings-fault-row";
            const name = document.createElement("input");
            name.className = "bwg-settings-input";
            name.type = "text";
            name.maxLength = 55;
            name.value = fault.label;
            name.placeholder = "Fehlername";
            name.setAttribute("aria-label", "Fehler " + (index + 1));
            name.addEventListener("input", () => { fault.label = name.value; });

            const penaltyWrap = document.createElement("div");
            penaltyWrap.className = "bwg-settings-penalty";
            const penalty = document.createElement("input");
            penalty.className = "bwg-settings-input";
            penalty.type = "text";
            penalty.inputMode = "decimal";
            penalty.value = fault.penaltyMilliseconds ? formatInputMilliseconds(fault.penaltyMilliseconds) : "";
            penalty.placeholder = "Sekunden";
            penalty.setAttribute("aria-label", "Strafsekunden für " + (fault.label || ("Fehler " + (index + 1))));
            penalty.addEventListener("input", () => {
                try { fault.penaltyMilliseconds = parseSecondsToMilliseconds(penalty.value); }
                catch { fault.penaltyMilliseconds = null; }
            });
            penaltyWrap.appendChild(penalty);

            const remove = makeButton("×", "bwg-settings-icon bwg-settings-remove", () => {
                draft.faultDefinitions.splice(index, 1);
                renderSettings();
            });
            remove.setAttribute("aria-label", "Fehler entfernen");
            row.append(name, penaltyWrap, remove);
            elements.faultSettingsRows.appendChild(row);
        });

        draft.tagGroups.forEach((group) => {
            const container = elements.tagSettingsRows[group.id];
            if (!container) return;
            container.replaceChildren();
            group.options.forEach((option, index) => {
                const row = document.createElement("div");
                row.className = "bwg-settings-row";
                const input = document.createElement("input");
                input.className = "bwg-settings-input";
                input.type = "text";
                input.maxLength = 55;
                input.value = option.label;
                input.placeholder = "Auswahl " + (index + 1);
                input.setAttribute("aria-label", group.title + " · Option " + (index + 1));
                input.addEventListener("input", () => { option.label = input.value; });
                const actions = createSettingsRowActions(index, group.options.length,
                    (position, offset) => {
                        const target = position + offset;
                        [group.options[position], group.options[target]] =
                            [group.options[target], group.options[position]];
                        renderSettings();
                    },
                    (position) => {
                        group.options.splice(position, 1);
                        renderSettings();
                    });
                row.append(input, actions);
                container.appendChild(row);
            });
        });

        elements.teamTagSettingsRows.replaceChildren();
        draft.teamTags.forEach((tag, index) => {
            const row = document.createElement("div");
            row.className = "bwg-settings-row";
            const input = document.createElement("input");
            input.className = "bwg-settings-input";
            input.type = "text";
            input.maxLength = 55;
            input.value = tag.label;
            input.placeholder = "Mannschafts-Tag " + (index + 1);
            input.setAttribute("aria-label", "Mannschafts-Tag " + (index + 1));
            input.addEventListener("input", () => { tag.label = input.value; });
            const remove = makeButton("×", "bwg-settings-icon bwg-settings-remove", () => {
                draft.teamTags.splice(index, 1);
                renderSettings();
            });
            remove.setAttribute("aria-label", "Mannschafts-Tag entfernen");
            row.append(input, remove);
            elements.teamTagSettingsRows.appendChild(row);
        });

        elements.teamPresetSettingsRows.replaceChildren();
        const ratingOptions = draft.tagGroups.find((group) => group.id === "rating")?.options || [];
        if (!ratingOptions.length) {
            const empty = document.createElement("p");
            empty.className = "bwg-no-faults";
            empty.textContent = "Lege zuerst im Bereich Wertung mindestens eine Wertung an. Für jede Wertung kannst du anschließend eine eigene Mannschafts-Vorlage definieren.";
            elements.teamPresetSettingsRows.appendChild(empty);
        }
        draft.teamPresets.forEach((preset) => {
            const rating = ratingOptions.find((option) => option.id === preset.ratingOptionId);
            if (!rating) return;
            const section = document.createElement("section");
            section.className = "bwg-team-preset-card";
            const heading = document.createElement("h5");
            heading.textContent = "Wertung · " + rating.label;
            const grid = document.createElement("div");
            grid.className = "bwg-team-preset-grid";
            draft.teamPositions.forEach((position) => {
                const field = document.createElement("label");
                field.className = "bwg-team-preset-field";
                const label = document.createElement("span");
                label.textContent = position.label;
                const select = document.createElement("select");
                select.className = "bwg-settings-input";
                select.setAttribute("aria-label", rating.label + " · " + position.label);
                const noTag = document.createElement("option");
                noTag.value = "";
                noTag.textContent = "Kein Standard";
                select.appendChild(noTag);
                draft.teamTags.filter((tag) => (position.tagIds || []).includes(tag.id)).forEach((tag) => {
                    const option = document.createElement("option");
                    option.value = tag.id;
                    option.textContent = tag.label;
                    select.appendChild(option);
                });
                select.value = preset.positionTagIds[position.id] || "";
                select.addEventListener("change", () => {
                    if (select.value) preset.positionTagIds[position.id] = select.value;
                    else delete preset.positionTagIds[position.id];
                });
                field.append(label, select);
                grid.appendChild(field);
            });
            section.append(heading, grid);
            elements.teamPresetSettingsRows.appendChild(section);
        });
    }

    function openSettings() {
        if (!state.settingsDraft) {
            state.settingsDraft = {
                splitDefinitions: state.settings.splitDefinitions.map((item) => ({ ...item })),
                faultDefinitions: state.settings.faultDefinitions.map((item) => ({ ...item })),
                tagGroups: state.settings.tagGroups.map((group) => ({
                    ...group,
                    options: group.options.map((option) => ({ ...option }))
                })),
                teamTags: state.settings.teamTags.map((tag) => ({ ...tag })),
                teamPositions: state.settings.teamPositions.map((position) => ({
                    ...position,
                    tagIds: [...(position.tagIds || [])]
                })),
                teamPresets: (state.settings.teamPresets || []).map((preset) => ({
                    ratingOptionId: preset.ratingOptionId,
                    positionTagIds: { ...(preset.positionTagIds || {}) }
                }))
            };
            setFeedback(elements.settingsFeedback, "");
        }
        renderSettings();
        showPane("settings");
    }

    async function saveSettings() {
        const draft = state.settingsDraft;
        const splits = draft.splitDefinitions.map((item) => ({
            id: item.id || createId("split"),
            label: item.label.trim()
        }));
        if (!splits.length || splits.length > 20 || splits.some((item) => !item.label)) {
            setFeedback(elements.settingsFeedback, "Lege mindestens eine Zwischenzeit mit einem Namen an (maximal 20).", true);
            return;
        }
        const splitNames = splits.map((item) => item.label.toLocaleLowerCase("de-AT"));
        if (new Set(splitNames).size !== splitNames.length) {
            setFeedback(elements.settingsFeedback, "Jede Zwischenzeit benötigt einen eindeutigen Namen.", true);
            return;
        }

        const faults = [];
        for (const fault of draft.faultDefinitions) {
            const label = fault.label.trim();
            if (!label && !fault.penaltyMilliseconds) continue;
            if (!label || !Number.isSafeInteger(fault.penaltyMilliseconds) || fault.penaltyMilliseconds <= 0) {
                setFeedback(elements.settingsFeedback, "Jeder Fehler benötigt einen Namen und positive Strafsekunden.", true);
                return;
            }
            faults.push({
                id: fault.id || createId("fault"),
                label,
                penaltyMilliseconds: fault.penaltyMilliseconds
            });
        }
        if (faults.length > 50) {
            setFeedback(elements.settingsFeedback, "Es können maximal 50 Fehler angelegt werden.", true);
            return;
        }

        let tagGroups;
        try {
            tagGroups = draft.tagGroups.map((group) => {
                const options = group.options.map((option) => ({
                    id: option.id || createId("tag"),
                    label: option.label.trim()
                }));
                if (options.length > 50 || options.some((option) => !option.label)) {
                    throw new Error(group.title + ": Jede Option benötigt einen Namen (maximal 50).");
                }
                const names = options.map((option) => option.label.toLocaleLowerCase("de-AT"));
                if (new Set(names).size !== names.length) {
                    throw new Error(group.title + ": Jede Option benötigt einen eindeutigen Namen.");
                }
                return { id: group.id, code: group.code, title: group.title, options };
            });
        } catch (error) {
            setFeedback(elements.settingsFeedback, error.message, true);
            return;
        }
        if (tagGroups.length !== 2) {
            setFeedback(elements.settingsFeedback, "Die beiden Tag-Gruppen konnten nicht korrekt gespeichert werden.", true);
            return;
        }

        let teamTags;
        try {
            teamTags = draft.teamTags.map((tag) => ({
                id: tag.id || createId("team-tag"),
                label: tag.label.trim()
            }));
            if (teamTags.length > 50 || teamTags.some((tag) => !tag.label)) {
                throw new Error("Jeder Mannschafts-Tag benötigt einen Namen (maximal 50).");
            }
            const names = teamTags.map((tag) => tag.label.toLocaleLowerCase("de-AT"));
            if (new Set(names).size !== names.length) {
                throw new Error("Jeder globale Mannschafts-Tag muss einen eindeutigen Namen haben.");
            }
        } catch (error) {
            setFeedback(elements.settingsFeedback, error.message, true);
            return;
        }

        const allTeamTagIds = teamTags.map((tag) => tag.id);
        const teamPositions = draft.teamPositions.map((position) => ({
            id: position.id,
            label: position.label,
            tagIds: [...allTeamTagIds]
        }));
        if (teamPositions.length !== DEFAULT_TEAM_POSITIONS.length
            || teamPositions.some((position, index) => position.id !== DEFAULT_TEAM_POSITIONS[index].id)) {
            setFeedback(elements.settingsFeedback, "Die festen Mannschaftspositionen sind unvollständig.", true);
            return;
        }

        const ratingOptionIds = new Set(tagGroups.find((group) => group.id === "rating")?.options.map((option) => option.id) || []);
        const validPositionTagIds = new Map(teamPositions.map((position) => [position.id, new Set(position.tagIds)]));
        const teamPresets = draft.teamPresets
            .filter((preset) => ratingOptionIds.has(preset.ratingOptionId))
            .map((preset) => {
                const positionTagIds = {};
                teamPositions.forEach((position) => {
                    const tagId = preset.positionTagIds?.[position.id];
                    if (tagId && validPositionTagIds.get(position.id).has(tagId)) {
                        positionTagIds[position.id] = tagId;
                    }
                });
                return { ratingOptionId: preset.ratingOptionId, positionTagIds };
            });
        const previousSettings = state.settings;
        state.settings = { splitDefinitions: splits, faultDefinitions: faults, tagGroups, teamTags, teamPositions, teamPresets };
        const saved = await persist();
        if (!saved) {
            state.settings = previousSettings;
            setFeedback(elements.settingsFeedback, "Einstellungen wurden noch nicht gespeichert. Bitte Cloud-Verbindung prüfen und erneut versuchen.", true);
            return;
        }
        state.settingsDraft = null;
        showPane("calendar");
        triggerHapticFeedback("move");
    }

    elements.prevMonthBtn.addEventListener("click", () => {
        state.viewMonth -= 1;
        if (state.viewMonth < 0) { state.viewMonth = 11; state.viewYear -= 1; }
        renderCalendar();
    });
    elements.nextMonthBtn.addEventListener("click", () => {
        state.viewMonth += 1;
        if (state.viewMonth > 11) { state.viewMonth = 0; state.viewYear += 1; }
        renderCalendar();
    });
    elements.todayBtn.addEventListener("click", () => {
        const today = new Date();
        elements.calendarDisclosure.open = false;
        state.selectedDate = localDateKey(today);
        state.viewYear = today.getFullYear();
        state.viewMonth = today.getMonth();
        renderCalendar();
        renderSelectedDay();
    });
    elements.addRunBtn.addEventListener("click", () => openWizard());
    elements.openSettingsBtn.addEventListener("click", openSettings);
    elements.calendarHomeBtn.addEventListener("click", () => showPane("calendar"));
    elements.openLeaderboardBtn.addEventListener("click", () => showPane("leaderboard"));
    elements.openStatisticsBtn.addEventListener("click", () => showPane("statistics"));
    elements.openExportBtn.addEventListener("click", () => showPane("export"));
    elements.exportBackBtn.addEventListener("click", () => showPane("calendar"));
    elements.exportSelectAllBtn.addEventListener("click", () => {
        state.exportSelectionTouched = true;
        state.exportSelectedDates = new Set(getRunDateCount().keys());
        renderExportPane();
    });
    elements.exportClearBtn.addEventListener("click", () => {
        state.exportSelectionTouched = true;
        state.exportSelectedDates.clear();
        clearExportArtifact();
        renderExportPane();
    });
    elements.exportCreateBtn.addEventListener("click", generateExportPdf);
    elements.exportFileNameInput.addEventListener("input", () => {
        clearExportArtifact();
        setFeedback(elements.exportFeedback, "");
    });
    elements.exportShareBtn.addEventListener("click", shareExportPdf);
    elements.statisticsBackBtn.addEventListener("click", () => showPane("calendar"));
    elements.leaderboardBackBtn.addEventListener("click", () => showPane("calendar"));
    elements.statisticsPeriod.addEventListener("change", () => {
        state.statisticsFilters.period = elements.statisticsPeriod.value;
        renderStatisticsResults();
    });
    elements.statisticsErrorMode.addEventListener("change", () => {
        state.statisticsFilters.errorMode = elements.statisticsErrorMode.value;
        renderStatisticsResults();
    });
    elements.resetStatisticsFiltersBtn.addEventListener("click", () => {
        state.statisticsFilters = {
            period: "all",
            errorMode: "all",
            ratingIds: [],
            suctionIds: [],
            teamTagKeys: []
        };
        renderStatistics();
    });
    elements.leaderboardPeriod.addEventListener("change", () => {
        state.leaderboardFilters.period = elements.leaderboardPeriod.value;
        renderLeaderboardResults(getLeaderboardMetricOptions());
    });
    elements.leaderboardMetric.addEventListener("change", () => {
        state.leaderboardFilters.metric = elements.leaderboardMetric.value;
        renderLeaderboardResults(getLeaderboardMetricOptions());
    });
    elements.leaderboardLimit.addEventListener("change", () => {
        state.leaderboardFilters.limit = elements.leaderboardLimit.value;
        renderLeaderboardResults(getLeaderboardMetricOptions());
    });
    elements.leaderboardIncludeErrors.addEventListener("change", () => {
        state.leaderboardFilters.includeErrors = elements.leaderboardIncludeErrors.checked;
        renderLeaderboardResults(getLeaderboardMetricOptions());
    });
    elements.resetLeaderboardFiltersBtn.addEventListener("click", () => {
        state.leaderboardFilters = {
            period: "all",
            metric: "overall",
            limit: "10",
            ratingIds: [],
            suctionIds: [],
            teamTagKeys: [],
            includeErrors: false
        };
        renderLeaderboard();
    });
    elements.wizardCancelBtn.addEventListener("click", () => {
        state.wizard = null;
        showPane("calendar");
    });
    elements.wizardPrevBtn.addEventListener("click", previousStep);
    elements.wizardSkipBtn.addEventListener("click", skipSplit);
    elements.wizardNextBtn.addEventListener("click", advanceWizard);
    elements.runningTimeInput.addEventListener("input", updateIntervalPreview);
    elements.runningTimeInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") { event.preventDefault(); advanceWizard(); }
    });
    elements.summaryBackBtn.addEventListener("click", backToLastSplit);
    elements.overallInput.addEventListener("input", () => {
        if (state.wizard && state.wizard.dnf !== true) state.wizard.overallTime = elements.overallInput.value;
    });
    elements.saveRunBtn.addEventListener("click", saveRun);
    elements.settingsCancelBtn.addEventListener("click", () => { state.settingsDraft = null; showPane("calendar"); });
    elements.settingsDiscardBtn.addEventListener("click", () => { state.settingsDraft = null; showPane("calendar"); });
    elements.addSplitBtn.addEventListener("click", () => {
        if (state.settingsDraft.splitDefinitions.length >= 20) return;
        state.settingsDraft.splitDefinitions.push({ id: createId("split"), label: "" });
        renderSettings();
        elements.splitSettingsRows.lastElementChild?.querySelector("input")?.focus();
    });
    elements.addFaultBtn.addEventListener("click", () => {
        if (state.settingsDraft.faultDefinitions.length >= 50) return;
        state.settingsDraft.faultDefinitions.push({ id: createId("fault"), label: "", penaltyMilliseconds: null });
        renderSettings();
        elements.faultSettingsRows.lastElementChild?.querySelector("input")?.focus();
    });
    elements.addTeamTagBtn.addEventListener("click", () => {
        if (state.settingsDraft.teamTags.length >= 50) return;
        state.settingsDraft.teamTags.push({ id: createId("team-tag"), label: "" });
        renderSettings();
        elements.teamTagSettingsRows.lastElementChild?.querySelector("input")?.focus();
    });
    Object.entries(elements.addTagOptionBtns).forEach(([groupId, button]) => {
        button.addEventListener("click", () => {
            const group = state.settingsDraft.tagGroups.find((item) => item.id === groupId);
            if (!group || group.options.length >= 50) return;
            group.options.push({ id: createId("tag"), label: "" });
            renderSettings();
            elements.tagSettingsRows[groupId].lastElementChild?.querySelector("input")?.focus();
        });
    });
    elements.saveSettingsBtn.addEventListener("click", saveSettings);

    elements.groupCodeForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const code = elements.groupCodeInput.value.trim();
        if (!code) {
            setCloudStatus("Bitte den Gruppencode eingeben.", true);
            return;
        }
        elements.groupCodeSubmitBtn.disabled = true;
        setCloudStatus("Prüfe Gruppencode …");
        try {
            const session = await verifyBwgGroupCode(state.cloudClient, code);
            elements.groupCodeInput.value = "";
            await applyCloudSession(session);
            if (!state.cloudReady) {
                throw new Error("Die Gruppensitzung konnte nicht geladen werden. Bitte erneut versuchen.");
            }
        } catch (error) {
            console.warn("Gruppencode konnte nicht bestätigt werden:", error?.message || "unknown error");
            setCloudStatus(error?.message === "Edge Function returned a non-2xx status code"
                ? "Gruppencode nicht korrekt oder zu viele Versuche. Bitte Eingabe prüfen."
                : (error?.message || "Gruppencode konnte nicht geprüft werden."), true);
        } finally {
            elements.groupCodeSubmitBtn.disabled = false;
        }
    });

    // Start the database connection without blocking the other MyStash features.
    (async () => {
        if (!isSupabaseConfigured()) {
            elements.cloudSetupNotice.classList.remove("hidden");
            elements.groupCodeForm.classList.add("hidden");
            setCloudStatus("Supabase ist noch nicht eingerichtet. URL und Publishable Key in js/core/cloud-config.js eintragen.", true);
            showPane("locked");
            return;
        }
        elements.cloudSetupNotice.classList.add("hidden");
        elements.groupCodeForm.classList.add("hidden");
        try {
            state.cloudClient = await createBwgCloudClient();
            state.cloudClient.auth.onAuthStateChange((_event, session) => {
                window.setTimeout(() => { void applyCloudSession(session); }, 0);
            });
            const { data, error } = await state.cloudClient.auth.getSession();
            if (error) throw error;
            if (data.session) {
                await applyCloudSession(data.session);
            } else {
                setCloudStatus("Erstelle eine sichere Gerätesitzung …");
                const { data: anonymousData, error: anonymousError } = await state.cloudClient.auth.signInAnonymously();
                if (anonymousError) {
                    elements.databasePanel.classList.remove("hidden");
                    elements.groupCodeForm.classList.remove("hidden");
                    setCloudStatus("Anonyme Anmeldung ist in Supabase noch nicht aktiviert. Bitte unter Authentication → Sign In / Providers → Anonymous einschalten. Danach diese Seite neu laden.", true);
                    showPane("locked");
                    return;
                }
                await applyCloudSession(anonymousData.session);
            }
        } catch (error) {
            elements.groupCodeForm.classList.remove("hidden");
            setCloudStatus("Gruppen-Verbindung konnte nicht gestartet werden: " + error.message, true);
            showPane("locked");
        }
    })();

    [
        elements.openSettingsBtn, elements.calendarHomeBtn, elements.openLeaderboardBtn, elements.openStatisticsBtn,
        elements.statisticsBackBtn, elements.leaderboardBackBtn, elements.resetStatisticsFiltersBtn,
        elements.resetLeaderboardFiltersBtn, elements.prevMonthBtn, elements.nextMonthBtn, elements.todayBtn,
        elements.addRunBtn, elements.wizardCancelBtn, elements.wizardPrevBtn, elements.wizardSkipBtn,
        elements.wizardNextBtn, elements.summaryBackBtn, elements.saveRunBtn,
        elements.settingsCancelBtn, elements.settingsDiscardBtn, elements.addSplitBtn,
        elements.addFaultBtn, elements.saveSettingsBtn, elements.addTeamTagBtn,
        elements.groupCodeSubmitBtn,
        ...Object.values(elements.addTagOptionBtns)
    ].forEach(addButtonHaptics);

    // No training runs are written to local storage anymore; it is read once for cloud migration only.
    elements.openSettingsBtn.disabled = true;
    elements.calendarHomeBtn.disabled = true;
    showPane("locked");
    return readLastActiveView();
}

function localStorageNeedsMigration() {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return !raw || JSON.parse(raw)?.version !== 4;
    } catch {
        return true;
    }
}

function readLastActiveView() {
    try {
        return window.localStorage.getItem(ACTIVE_VIEW_KEY) === "bwg-training";
    } catch {
        return false;
    }
}