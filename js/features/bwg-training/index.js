import { addButtonHaptics, triggerHapticFeedback } from "../../core/haptics.js";
import {
    STORAGE_KEY,
    SPLIT_DEFINITIONS,
    buildRun,
    buildTrainingDay,
    formatMilliseconds,
    normalizeTrainingData,
    sortRunsForDay
} from "./logic.js";

const ACTIVE_VIEW_KEY = "mystash:active-view";

function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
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

/** Initializes Feature 04 and returns whether this view was active before reload. */
export function initBwgTraining() {
    const get = (id) => document.getElementById(id);
    const elements = {
        view: get("bwgTrainingView"),
        storageFeedback: get("bwgStorageFeedback"),
        newDayBtn: get("bwgNewDayBtn"),
        monthLabel: get("bwgMonthLabel"),
        prevMonthBtn: get("bwgPrevMonthBtn"),
        nextMonthBtn: get("bwgNextMonthBtn"),
        todayBtn: get("bwgTodayBtn"),
        calendarGrid: get("bwgCalendarGrid"),
        selectedDayTitle: get("bwgSelectedDayTitle"),
        selectedDayHint: get("bwgSelectedDayHint"),
        dayEmptyState: get("bwgDayEmptyState"),
        startDayBtn: get("bwgStartDayBtn"),
        dayDetails: get("bwgDayDetails"),
        dayMeta: get("bwgDayMeta"),
        editDayBtn: get("bwgEditDayBtn"),
        deleteDayBtn: get("bwgDeleteDayBtn"),
        addRunBtn: get("bwgAddRunBtn"),
        runListTitle: get("bwgRunListTitle"),
        runCount: get("bwgRunCount"),
        runList: get("bwgRunList"),
        dayFormWrap: get("bwgDayFormWrap"),
        dayForm: get("bwgDayForm"),
        dayFormTitle: get("bwgDayFormTitle"),
        dayDateInput: get("bwgDayDateInput"),
        dayFocusInput: get("bwgDayFocusInput"),
        dayLocationInput: get("bwgDayLocationInput"),
        dayNotesInput: get("bwgDayNotesInput"),
        dayCancelBtn: get("bwgDayCancelBtn"),
        dayFeedback: get("bwgDayFeedback"),
        runFormWrap: get("bwgRunFormWrap"),
        runForm: get("bwgRunForm"),
        runFormTitle: get("bwgRunFormTitle"),
        overallInput: get("bwgOverallInput"),
        penaltyInput: get("bwgPenaltyInput"),
        faultPointsInput: get("bwgFaultPointsInput"),
        runNotesInput: get("bwgRunNotesInput"),
        runCancelBtn: get("bwgRunCancelBtn"),
        runFeedback: get("bwgRunFeedback")
    };

    if (!elements.view || !elements.calendarGrid || !elements.runForm) {
        console.error("Bewerbsgruppen-Training: Die benötigten HTML-Elemente fehlen.");
        return false;
    }

    const state = {
        ...readStoredData(),
        selectedDate: localDateKey(),
        viewYear: new Date().getFullYear(),
        viewMonth: new Date().getMonth(),
        editingDayId: null,
        editingRunId: null
    };

    function persist() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                version: 1,
                days: state.days,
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

    function setFeedback(element, message, isError = false) {
        element.textContent = message;
        element.classList.toggle("bwg-feedback-error", isError);
    }

    function selectedDay() {
        return state.days.find((day) => day.date === state.selectedDate) || null;
    }

    function closeDayForm() {
        state.editingDayId = null;
        elements.dayForm.reset();
        elements.dayFormWrap.classList.add("hidden");
        setFeedback(elements.dayFeedback, "");
    }

    function closeRunForm() {
        state.editingRunId = null;
        elements.runForm.reset();
        elements.runFormWrap.dataset.open = "false";
        elements.runFormWrap.classList.add("hidden");
        setFeedback(elements.runFeedback, "");
    }

    function renderCalendar() {
        const monthStart = new Date(state.viewYear, state.viewMonth, 1, 12);
        const monthName = new Intl.DateTimeFormat("de-AT", { month: "long", year: "numeric" }).format(monthStart);
        elements.monthLabel.textContent = monthName.charAt(0).toLocaleUpperCase("de-AT") + monthName.slice(1);
        elements.calendarGrid.replaceChildren();

        const firstWeekday = (monthStart.getDay() + 6) % 7;
        const daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();
        const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
        const dayByDate = new Map(state.days.map((day) => [day.date, day]));
        const runCountByDay = new Map();
        state.runs.forEach((run) => {
            runCountByDay.set(run.trainingDayId, (runCountByDay.get(run.trainingDayId) || 0) + 1);
        });
        const today = localDateKey();

        for (let index = 0; index < cellCount; index += 1) {
            const date = new Date(state.viewYear, state.viewMonth, index - firstWeekday + 1, 12);
            const key = localDateKey(date);
            const day = dayByDate.get(key);
            const runCount = day ? (runCountByDay.get(day.id) || 0) : 0;
            const button = document.createElement("button");
            button.type = "button";
            button.className = "bwg-calendar-day";
            button.setAttribute("aria-label", `${formatDate(key, { day: "numeric", month: "long", year: "numeric" })}${day ? `, Trainingstag${runCount ? `, ${runCount} Läufe` : ", noch keine Läufe"}` : ""}`);
            button.setAttribute("aria-pressed", String(key === state.selectedDate));
            if (date.getMonth() !== state.viewMonth) button.classList.add("bwg-calendar-day-outside");
            if (key === today) button.classList.add("bwg-calendar-day-today");
            if (day) button.classList.add("bwg-calendar-day-training");
            if (key === state.selectedDate) button.classList.add("bwg-calendar-day-selected");

            const number = document.createElement("span");
            number.className = "bwg-calendar-day-number";
            number.textContent = String(date.getDate());
            button.appendChild(number);

            if (day) {
                const marker = document.createElement("span");
                marker.className = "bwg-calendar-day-marker";
                marker.textContent = runCount > 0 ? String(runCount) : "·";
                marker.setAttribute("aria-hidden", "true");
                button.appendChild(marker);
            }

            button.addEventListener("click", () => {
                state.selectedDate = key;
                state.viewYear = date.getFullYear();
                state.viewMonth = date.getMonth();
                closeDayForm();
                closeRunForm();
                render();
            });
            elements.calendarGrid.appendChild(button);
        }
    }

    function renderDayMeta(day) {
        elements.dayMeta.replaceChildren();
        const fields = [
            ["Fokus", day.focus],
            ["Ort", day.location],
            ["Notizen", day.notes]
        ].filter(([, value]) => value);

        if (fields.length === 0) {
            const empty = document.createElement("p");
            empty.className = "bwg-muted-text";
            empty.textContent = "Für diesen Trainingstag sind noch keine Zusatzinfos hinterlegt.";
            elements.dayMeta.appendChild(empty);
            return;
        }

        fields.forEach(([label, value]) => {
            const row = document.createElement("div");
            row.className = "bwg-day-meta-row";
            const key = document.createElement("span");
            key.className = "bwg-meta-label";
            key.textContent = label;
            const content = document.createElement("span");
            content.className = "bwg-meta-value";
            content.textContent = value;
            row.append(key, content);
            elements.dayMeta.appendChild(row);
        });
    }

    function renderRunList(day) {
        const runs = sortRunsForDay(state.runs, day.id);
        elements.runCount.textContent = String(runs.length);
        elements.runList.replaceChildren();

        if (runs.length === 0) {
            const empty = document.createElement("div");
            empty.className = "bwg-empty-runs";
            empty.textContent = "Noch keine Läufe gespeichert. Der erste Lauf kann direkt erfasst werden.";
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
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "bwg-small-action";
            editButton.textContent = "Bearbeiten";
            editButton.addEventListener("click", () => openRunForm(run));
            addButtonHaptics(editButton);
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "bwg-small-action bwg-delete-action";
            deleteButton.textContent = "Löschen";
            deleteButton.addEventListener("click", () => deleteRun(run.id));
            addButtonHaptics(deleteButton);
            actions.append(editButton, deleteButton);
            header.append(title, actions);

            const overall = document.createElement("div");
            overall.className = "bwg-run-overall";
            const overallLabel = document.createElement("span");
            overallLabel.textContent = "Gesamtzeit";
            const overallValue = document.createElement("strong");
            overallValue.textContent = formatMilliseconds(run.overallMilliseconds);
            overall.append(overallLabel, overallValue);

            const splitList = document.createElement("div");
            splitList.className = "bwg-run-splits";
            SPLIT_DEFINITIONS.forEach(({ id, label }) => {
                const value = run.splits[id];
                if (value === null || value === undefined) return;
                const split = document.createElement("div");
                split.className = "bwg-run-split";
                const splitLabel = document.createElement("span");
                splitLabel.textContent = label;
                const splitValue = document.createElement("strong");
                splitValue.textContent = formatMilliseconds(value);
                split.append(splitLabel, splitValue);
                splitList.appendChild(split);
            });

            const extra = document.createElement("div");
            extra.className = "bwg-run-extra";
            if (run.penaltyMilliseconds > 0) {
                const penalty = document.createElement("span");
                penalty.textContent = `Strafzeit: +${formatMilliseconds(run.penaltyMilliseconds)}`;
                extra.appendChild(penalty);
            }
            if (run.faultPoints > 0) {
                const faults = document.createElement("span");
                faults.textContent = `${run.faultPoints} Fehlerpunkte`;
                extra.appendChild(faults);
            }
            if (run.notes) {
                const notes = document.createElement("p");
                notes.textContent = run.notes;
                extra.appendChild(notes);
            }

            card.append(header, overall);
            if (splitList.childElementCount > 0) card.appendChild(splitList);
            if (extra.childElementCount > 0) card.appendChild(extra);
            elements.runList.appendChild(card);
        });
    }

    function renderSelectedDay() {
        const day = selectedDay();
        elements.selectedDayHint.textContent = formatDate(state.selectedDate);
        elements.selectedDayTitle.textContent = day?.focus || (day ? "Trainingstag" : "Kein Trainingstag geplant");
        elements.dayEmptyState.classList.toggle("hidden", Boolean(day));
        elements.dayDetails.classList.toggle("hidden", !day);
        elements.runFormWrap.classList.toggle("hidden", !day || elements.runFormWrap.dataset.open !== "true");

        if (!day) {
            elements.dayMeta.replaceChildren();
            elements.runList.replaceChildren();
            elements.runCount.textContent = "0";
            return;
        }

        renderDayMeta(day);
        renderRunList(day);
    }

    function render() {
        renderCalendar();
        renderSelectedDay();
    }

    function openDayForm(day = null) {
        closeRunForm();
        state.editingDayId = day?.id || null;
        elements.dayFormTitle.textContent = day ? "Trainingstag bearbeiten" : "Trainingstag anlegen";
        elements.dayDateInput.value = day?.date || state.selectedDate;
        elements.dayFocusInput.value = day?.focus || "";
        elements.dayLocationInput.value = day?.location || "";
        elements.dayNotesInput.value = day?.notes || "";
        setFeedback(elements.dayFeedback, "");
        elements.dayFormWrap.classList.remove("hidden");
        elements.dayFormWrap.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
        elements.dayDateInput.focus();
    }

    function openRunForm(run = null) {
        const day = selectedDay();
        if (!day) return;
        closeDayForm();
        state.editingRunId = run?.id || null;
        elements.runFormTitle.textContent = run ? "Lauf bearbeiten" : "Neuen Lauf erfassen";
        elements.overallInput.value = run ? (run.overallMilliseconds / 1000).toFixed(2).replace(".", ",") : "";
        SPLIT_DEFINITIONS.forEach(({ id }) => {
            const input = elements.runForm.querySelector(`[data-split-id="${id}"]`);
            input.value = run && run.splits[id] !== null ? (run.splits[id] / 1000).toFixed(2).replace(".", ",") : "";
        });
        elements.penaltyInput.value = run?.penaltyMilliseconds ? (run.penaltyMilliseconds / 1000).toFixed(2).replace(".", ",") : "";
        elements.faultPointsInput.value = run?.faultPoints ? String(run.faultPoints) : "";
        elements.runNotesInput.value = run?.notes || "";
        setFeedback(elements.runFeedback, "");
        elements.runFormWrap.dataset.open = "true";
        elements.runFormWrap.classList.remove("hidden");
        elements.runFormWrap.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
        elements.overallInput.focus();
    }

    function saveDay(event) {
        event.preventDefault();
        const draft = {
            id: state.editingDayId,
            date: elements.dayDateInput.value,
            focus: elements.dayFocusInput.value,
            location: elements.dayLocationInput.value,
            notes: elements.dayNotesInput.value
        };
        const duplicate = state.days.find((day) => day.date === draft.date && day.id !== state.editingDayId);
        if (duplicate) {
            setFeedback(elements.dayFeedback, "Für dieses Datum gibt es bereits einen Trainingstag. Öffne ihn direkt im Kalender.", true);
            return;
        }

        const existing = state.days.find((day) => day.id === state.editingDayId);
        let savedDay;
        try {
            savedDay = buildTrainingDay(draft, Date.now());
        } catch (error) {
            setFeedback(elements.dayFeedback, error.message, true);
            return;
        }
        if (existing) {
            savedDay.createdAt = existing.createdAt;
            savedDay.updatedAt = Date.now();
            savedDay.tagIds = existing.tagIds || [];
            state.days = state.days.map((day) => day.id === existing.id ? savedDay : day);
        } else {
            state.days.push(savedDay);
        }

        state.selectedDate = savedDay.date;
        const selected = dateFromKey(savedDay.date);
        state.viewYear = selected.getFullYear();
        state.viewMonth = selected.getMonth();
        closeDayForm();
        const stored = persist();
        render();
        setFeedback(elements.dayFeedback, stored ? "" : "Speichern im Browser-Speicher nicht möglich.", !stored);
        triggerHapticFeedback("move");
    }

    function saveRun(event) {
        event.preventDefault();
        const day = selectedDay();
        if (!day) return;
        const splitValues = Object.fromEntries(SPLIT_DEFINITIONS.map(({ id }) => [
            id,
            elements.runForm.querySelector(`[data-split-id="${id}"]`).value
        ]));
        const draft = {
            id: state.editingRunId,
            trainingDayId: day.id,
            overallTime: elements.overallInput.value,
            splitValues,
            penaltyTime: elements.penaltyInput.value,
            faultPoints: elements.faultPointsInput.value,
            notes: elements.runNotesInput.value
        };

        const existing = state.runs.find((run) => run.id === state.editingRunId);
        let savedRun;
        try {
            savedRun = buildRun(draft, Date.now());
            if (existing) {
                savedRun.createdAt = existing.createdAt;
                savedRun.updatedAt = Date.now();
                savedRun.tagIds = existing.tagIds || [];
            }
        } catch (error) {
            setFeedback(elements.runFeedback, error.message, true);
            return;
        }

        if (existing) {
            state.runs = state.runs.map((run) => run.id === existing.id ? savedRun : run);
        } else {
            state.runs.push(savedRun);
        }
        closeRunForm();
        const stored = persist();
        render();
        if (!stored) setFeedback(elements.runFeedback, "Speichern im Browser-Speicher nicht möglich.", true);
        triggerHapticFeedback("move");
    }

    function deleteDay() {
        const day = selectedDay();
        if (!day) return;
        const runCount = state.runs.filter((run) => run.trainingDayId === day.id).length;
        const message = runCount
            ? `Trainingstag und die ${runCount} gespeicherten Läufe wirklich löschen?`
            : "Trainingstag wirklich löschen?";
        if (typeof window.confirm === "function" && !window.confirm(message)) return;
        state.days = state.days.filter((item) => item.id !== day.id);
        state.runs = state.runs.filter((run) => run.trainingDayId !== day.id);
        closeDayForm();
        closeRunForm();
        persist();
        render();
    }

    function deleteRun(runId) {
        if (typeof window.confirm === "function" && !window.confirm("Diesen Lauf wirklich löschen?")) return;
        if (state.editingRunId === runId) closeRunForm();
        state.runs = state.runs.filter((run) => run.id !== runId);
        persist();
        render();
    }

    function focusNextTimeInput(current) {
        const fields = [elements.overallInput, ...SPLIT_DEFINITIONS.map(({ id }) => elements.runForm.querySelector(`[data-split-id="${id}"]`))];
        const index = fields.indexOf(current);
        if (index >= 0 && index < fields.length - 1) {
            fields[index + 1].focus();
        } else {
            elements.runForm.querySelector("button[type='submit']")?.focus();
        }
    }

    elements.newDayBtn.addEventListener("click", () => openDayForm());
    elements.startDayBtn.addEventListener("click", () => openDayForm());
    elements.editDayBtn.addEventListener("click", () => {
        const day = selectedDay();
        if (day) openDayForm(day);
    });
    elements.deleteDayBtn.addEventListener("click", deleteDay);
    elements.addRunBtn.addEventListener("click", () => openRunForm());
    elements.dayForm.addEventListener("submit", saveDay);
    elements.runForm.addEventListener("submit", saveRun);
    elements.dayCancelBtn.addEventListener("click", closeDayForm);
    elements.runCancelBtn.addEventListener("click", closeRunForm);
    elements.prevMonthBtn.addEventListener("click", () => {
        const date = new Date(state.viewYear, state.viewMonth - 1, 1, 12);
        state.viewYear = date.getFullYear();
        state.viewMonth = date.getMonth();
        renderCalendar();
    });
    elements.nextMonthBtn.addEventListener("click", () => {
        const date = new Date(state.viewYear, state.viewMonth + 1, 1, 12);
        state.viewYear = date.getFullYear();
        state.viewMonth = date.getMonth();
        renderCalendar();
    });
    elements.todayBtn.addEventListener("click", () => {
        const today = new Date();
        state.selectedDate = localDateKey(today);
        state.viewYear = today.getFullYear();
        state.viewMonth = today.getMonth();
        closeDayForm();
        closeRunForm();
        render();
    });

    elements.runForm.querySelectorAll("#bwgOverallInput, .bwg-split-fields .bwg-time-input").forEach((input) => {
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                event.preventDefault();
                focusNextTimeInput(input);
            }
        });
    });

    [elements.newDayBtn, elements.startDayBtn, elements.editDayBtn, elements.deleteDayBtn,
        elements.addRunBtn, elements.prevMonthBtn, elements.nextMonthBtn, elements.todayBtn,
        elements.dayCancelBtn, elements.runCancelBtn]
        .forEach(addButtonHaptics);
    elements.dayForm.querySelectorAll("button").forEach(addButtonHaptics);
    elements.runForm.querySelectorAll("button").forEach(addButtonHaptics);

    render();
    try {
        return window.localStorage.getItem(ACTIVE_VIEW_KEY) === "bwg-training";
    } catch {
        return false;
    }
}
