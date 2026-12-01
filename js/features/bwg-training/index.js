import { addButtonHaptics, triggerHapticFeedback } from "../../core/haptics.js";
import {
    STORAGE_KEY,
    buildRun,
    createId,
    formatInputMilliseconds,
    formatMilliseconds,
    isValidDateKey,
    normalizeTrainingData,
    parseSecondsToMilliseconds,
    sortRunsForDate
} from "./logic.js";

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
        storageFeedback: get("bwgStorageFeedback"),
        calendarPane: get("bwgCalendarPane"),
        wizardPane: get("bwgWizardPane"),
        settingsPane: get("bwgSettingsPane"),
        openSettingsBtn: get("bwgOpenSettingsBtn"),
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
            rating: get("bwgRatingTagRows"),
            team: get("bwgTeamTagRows")
        },
        addTagOptionBtns: {
            suction: get("bwgAddSuctionTagBtn"),
            rating: get("bwgAddRatingTagBtn"),
            team: get("bwgAddTeamTagBtn")
        },
        settingsFeedback: get("bwgSettingsFeedback"),
        saveSettingsBtn: get("bwgSaveSettingsBtn")
    };

    if (!elements.view || !elements.calendarGrid || !elements.runningTimeInput) {
        console.error("Bewerbsgruppen-Training: Die benötigten HTML-Elemente fehlen.");
        return false;
    }

    const restored = readStoredData();
    const state = {
        settings: restored.settings,
        runs: restored.runs,
        selectedDate: localDateKey(),
        viewYear: new Date().getFullYear(),
        viewMonth: new Date().getMonth(),
        pane: "calendar",
        wizard: null,
        settingsDraft: null
    };

    function persist() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                version: 3,
                settings: state.settings,
                runs: state.runs
            }));
            if (elements.storageFeedback) setFeedback(elements.storageFeedback, "");
            return true;
        } catch (error) {
            console.error("Bewerbsgruppen-Training konnte nicht gespeichert werden:", error);
            if (elements.storageFeedback) setFeedback(elements.storageFeedback, "Speichern im Browser-Speicher nicht möglich.", true);
            return false;
        }
    }

    function showPane(pane) {
        state.pane = pane;
        elements.calendarPane.classList.toggle("hidden", pane !== "calendar");
        elements.wizardPane.classList.toggle("hidden", pane !== "wizard");
        elements.settingsPane.classList.toggle("hidden", pane !== "settings");
        if (pane === "calendar") {
            renderCalendar();
            renderSelectedDay();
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
                renderCalendar();
                renderSelectedDay();
            });
            elements.calendarGrid.appendChild(button);
        }
    }

    function renderSelectedDay() {
        const runs = sortRunsForDate(state.runs, state.selectedDate);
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
            const card = document.createElement("article");
            card.className = "bwg-run-card";

            const header = document.createElement("div");
            header.className = "bwg-run-card-header";
            const title = document.createElement("h4");
            title.textContent = `Lauf ${index + 1}`;
            const actions = document.createElement("div");
            actions.className = "bwg-run-card-actions";
            actions.append(
                makeButton("Bearbeiten", "bwg-small-action", () => openWizard(run)),
                makeButton("Löschen", "bwg-small-action bwg-delete-action", () => deleteRun(run.id))
            );
            header.append(title, actions);

            const overall = document.createElement("div");
            overall.className = "bwg-run-overall";
            const times = document.createElement("div");
            const label = document.createElement("span");
            label.textContent = "Gesamtzeit";
            const value = document.createElement("strong");
            value.textContent = formatMilliseconds(run.overallMilliseconds);
            times.append(label, document.createElement("br"), value);
            const result = document.createElement("div");
            result.className = "bwg-run-result";
            result.textContent = run.penaltyMilliseconds > 0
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
                chip.textContent = tag.groupLabel + ": " + tag.label;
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
            card.append(header, overall, splitList);
            if (extras.childElementCount) card.appendChild(extras);
            if (run.notes) {
                const notes = document.createElement("p");
                notes.className = "bwg-run-notes";
                notes.textContent = run.notes;
                card.appendChild(notes);
            }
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
        elements.wizardEyebrow.textContent = isEditingSavedRun ? "LAUF BEARBEITEN" : "LAUF ABSCHLIESSEN";
        elements.wizardHeading.textContent = isEditingSavedRun ? "Zeitübersicht" : "Lauf abschließen";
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

        if (!wizard.overallTouched && !isEditingSavedRun) {
            const finalSplit = wizard.definitions[wizard.definitions.length - 1];
            const finalTime = finalSplit ? wizard.splitValues[finalSplit.id] : null;
            if (Number.isSafeInteger(finalTime)) {
                elements.overallInput.value = formatInputMilliseconds(finalTime);
            }
            wizard.overallTouched = true;
        }
        renderFaultOptions();
        renderTagGroups();
        updatePenaltyTotal();
    }

    function activeTagGroups() {
        const groups = state.settings.tagGroups.map((group) => ({
            ...group,
            options: group.options.map((option) => ({ ...option }))
        }));
        (state.wizard?.existingRun?.tags || []).forEach((oldTag) => {
            let group = groups.find((item) => item.id === oldTag.groupId);
            if (!group) {
                group = {
                    id: oldTag.groupId,
                    code: "",
                    title: oldTag.groupLabel || oldTag.groupId,
                    options: []
                };
                groups.push(group);
            }
            if (!group.options.some((option) => option.id === oldTag.optionId)) {
                group.options.push({ id: oldTag.optionId, label: oldTag.label });
            }
        });
        return groups;
    }

    function renderTagGroups() {
        const wizard = state.wizard;
        elements.tagGroups.replaceChildren();
        activeTagGroups().forEach((group) => {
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
        (existingRun?.tags || []).forEach((tag) => {
            if (!selectedTagIds[tag.groupId]) selectedTagIds[tag.groupId] = [];
            selectedTagIds[tag.groupId].push(tag.optionId);
        });
        state.wizard = {
            id: existingRun?.id || null,
            existingRun,
            date: existingRun?.date || state.selectedDate,
            definitions,
            splitValues,
            stepIndex: existingRun ? definitions.length : 0,
            overallTime: existingRun ? formatInputMilliseconds(existingRun.overallMilliseconds) : "",
            overallTouched: Boolean(existingRun),
            selectedFaultIds: new Set(existingRun?.faults.map((fault) => fault.id) || []),
            selectedTagIds,
            legacyPenaltyMilliseconds: existingRun?.legacyPenaltyMilliseconds || 0,
            faultPoints: existingRun?.faultPoints || 0,
            notes: existingRun?.notes || ""
        };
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
            if (value === null) {
                setFeedback(elements.splitFeedback, "Bitte eine Zeit eingeben oder den Messpunkt überspringen.", true);
                return;
            }
            const previous = selectedPreviousTime(wizard.stepIndex);
            if (previous !== null && value < previous) {
                setFeedback(elements.splitFeedback, "Die laufende Zeit darf nicht kleiner als die letzte Messung sein.", true);
                return;
            }
            wizard.splitValues[definition.id] = value;
            setFeedback(elements.splitFeedback, "");
            wizard.stepIndex = wizard.existingRun ? wizard.definitions.length : wizard.stepIndex + 1;
            renderWizard();
        } catch (error) {
            setFeedback(elements.splitFeedback, error.message, true);
        }
    }

    function skipSplit() {
        const wizard = state.wizard;
        wizard.splitValues[wizard.definitions[wizard.stepIndex].id] = null;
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

    function saveRun() {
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
                selectedFaultIds,
                faultDefinitions,
                tagGroups: activeTagGroups(),
                selectedTagIds: wizard.selectedTagIds,
                legacyPenaltyMilliseconds: wizard.legacyPenaltyMilliseconds,
                faultPoints: wizard.faultPoints,
                notes: elements.runNotesInput.value,
                createdAt: wizard.existingRun?.createdAt
            });
            if (wizard.id) {
                const index = state.runs.findIndex((run) => run.id === wizard.id);
                if (index >= 0) state.runs[index] = newRun;
                else state.runs.push(newRun);
            } else {
                state.runs.push(newRun);
            }
            persist();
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

    function deleteRun(runId) {
        const run = state.runs.find((item) => item.id === runId);
        if (!run) return;
        if (typeof window.confirm === "function" && !window.confirm("Diesen Lauf wirklich löschen?")) return;
        state.runs = state.runs.filter((item) => item.id !== runId);
        persist();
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

    function renderSettings() {
        const draft = state.settingsDraft;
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
    }

    function openSettings() {
        state.settingsDraft = {
            splitDefinitions: state.settings.splitDefinitions.map((item) => ({ ...item })),
            faultDefinitions: state.settings.faultDefinitions.map((item) => ({ ...item })),
            tagGroups: state.settings.tagGroups.map((group) => ({
                ...group,
                options: group.options.map((option) => ({ ...option }))
            }))
        };
        setFeedback(elements.settingsFeedback, "");
        renderSettings();
        showPane("settings");
    }

    function saveSettings() {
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
        if (tagGroups.length !== 3) {
            setFeedback(elements.settingsFeedback, "Die drei Tag-Gruppen konnten nicht korrekt gespeichert werden.", true);
            return;
        }

        state.settings = { splitDefinitions: splits, faultDefinitions: faults, tagGroups };
        persist();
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
        state.selectedDate = localDateKey(today);
        state.viewYear = today.getFullYear();
        state.viewMonth = today.getMonth();
        renderCalendar();
        renderSelectedDay();
    });
    elements.addRunBtn.addEventListener("click", () => openWizard());
    elements.openSettingsBtn.addEventListener("click", openSettings);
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
    elements.overallInput.addEventListener("input", () => { if (state.wizard) state.wizard.overallTime = elements.overallInput.value; });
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

    [
        elements.openSettingsBtn, elements.prevMonthBtn, elements.nextMonthBtn, elements.todayBtn,
        elements.addRunBtn, elements.wizardCancelBtn, elements.wizardPrevBtn, elements.wizardSkipBtn,
        elements.wizardNextBtn, elements.summaryBackBtn, elements.saveRunBtn,
        elements.settingsCancelBtn, elements.settingsDiscardBtn, elements.addSplitBtn,
        elements.addFaultBtn, elements.saveSettingsBtn,
        ...Object.values(elements.addTagOptionBtns)
    ].forEach(addButtonHaptics);

    // Migrate old day-based data on the next save, preserving all saved runs.
    if (localStorageNeedsMigration()) persist();
    showPane("calendar");
    return readLastActiveView();
}

function localStorageNeedsMigration() {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        return !raw || JSON.parse(raw)?.version !== 3;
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