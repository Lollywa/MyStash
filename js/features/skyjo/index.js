import { addButtonHaptics, triggerHapticFeedback } from "../../core/haptics.js";
import {
    calculateRoundScores,
    calculateStandings,
    calculateTotals,
    isValidRoundDraft,
    shouldEndGame
} from "./logic.js";

const STORAGE_KEY = "mystash:skyjo:v1";
const ACTIVE_VIEW_KEY = "mystash:active-view";
const MAX_PLAYERS = 8;
const MIN_PLAYERS = 2;

function createDefaultState() {
    return {
        version: 1,
        phase: "setup",
        players: [
            { id: "player-1", name: "Spieler 1" },
            { id: "player-2", name: "Spieler 2" }
        ],
        nextPlayerId: 3,
        rounds: [],
        draftScores: {},
        triggerId: "",
        finishReason: ""
    };
}

function isStoredStateValid(value) {
    if (!value || value.version !== 1) return false;
    if (!Array.isArray(value.players) || value.players.length < MIN_PLAYERS || value.players.length > MAX_PLAYERS) return false;
    if (!Array.isArray(value.rounds) || !["setup", "game", "finished"].includes(value.phase)) return false;
    if (!Number.isSafeInteger(value.nextPlayerId) || value.nextPlayerId < 1) return false;
    if (!value.draftScores || typeof value.draftScores !== "object" || Array.isArray(value.draftScores)) return false;
    if (typeof value.triggerId !== "string" || typeof value.finishReason !== "string") return false;

    const ids = value.players.map((player) => player?.id);
    if (ids.some((id) => typeof id !== "string" || !id) || new Set(ids).size !== ids.length) return false;
    if (value.players.some((player) => typeof player.name !== "string")) return false;
    if (Object.values(value.draftScores).some((score) => typeof score !== "string")) return false;
    if (value.triggerId && !ids.includes(value.triggerId)) return false;
    if (value.phase === "finished" && value.rounds.length === 0) return false;

    return value.rounds.every((round) => {
        if (!round || typeof round !== "object" || !Array.isArray(round.entries) || round.entries.length !== value.players.length) return false;
        if (!ids.includes(round.triggerId)) return false;

        const entryIds = round.entries.map((entry) => entry?.playerId);
        if (entryIds.some((id) => !ids.includes(id)) || new Set(entryIds).size !== ids.length) return false;

        return round.entries.every((entry) =>
            Number.isSafeInteger(entry.raw) && Number.isSafeInteger(entry.points) &&
            typeof entry.doubled === "boolean" &&
            (entry.doubled ? entry.raw > 0 && entry.points === entry.raw * 2 : entry.points === entry.raw)
        );
    });
}

function loadSavedState() {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return { state: createDefaultState(), restored: false };
        const parsed = JSON.parse(raw);
        if (!isStoredStateValid(parsed)) return { state: createDefaultState(), restored: false };
        return { state: parsed, restored: true };
    } catch (error) {
        console.warn("Skyjo-Spielstand konnte nicht geladen werden:", error);
        return { state: createDefaultState(), restored: false };
    }
}

/** Initialisiert Setup, Rundenverwaltung, Undo, Rangliste und lokale Speicherung. */
export function initSkyjo() {
    const loaded = loadSavedState();
    let state = loaded.state;

    const elements = {
        setupPanel: document.getElementById("skyjoSetupPanel"),
        playerList: document.getElementById("skyjoPlayerList"),
        addPlayerBtn: document.getElementById("addSkyjoPlayerBtn"),
        startBtn: document.getElementById("startSkyjoBtn"),
        setupHint: document.getElementById("skyjoSetupHint"),
        gamePanel: document.getElementById("skyjoGamePanel"),
        roundEntryPanel: document.getElementById("skyjoRoundEntryPanel"),
        totals: document.getElementById("skyjoTotals"),
        roundTitle: document.getElementById("skyjoRoundTitle"),
        roundInputs: document.getElementById("skyjoRoundInputs"),
        recordBtn: document.getElementById("recordSkyjoRoundBtn"),
        endBtn: document.getElementById("endSkyjoGameBtn"),
        undoBtn: document.getElementById("undoSkyjoRoundBtn"),
        newGameBtn: document.getElementById("newSkyjoGameBtn"),
        historyHead: document.getElementById("skyjoHistoryHead"),
        historyBody: document.getElementById("skyjoHistoryBody"),
        resultPanel: document.getElementById("skyjoResultPanel"),
        resultEyebrow: document.getElementById("skyjoResultEyebrow"),
        winnerTitle: document.getElementById("skyjoWinnerTitle"),
        winnerNames: document.getElementById("skyjoWinnerNames"),
        rankingList: document.getElementById("skyjoRankingList"),
        resultUndoBtn: document.getElementById("undoSkyjoRoundResultBtn"),
        resultNewGameBtn: document.getElementById("newSkyjoGameResultBtn")
    };

    const requiredElements = Object.entries(elements).filter(([, element]) => !element);
    if (requiredElements.length) {
        console.error("Skyjo konnte nicht initialisiert werden. Fehlende Elemente:", requiredElements.map(([name]) => name));
        return false;
    }

    function saveState() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (error) {
            console.warn("Skyjo-Spielstand konnte nicht gespeichert werden:", error);
        }
    }

    function totals() {
        return calculateTotals(state.players, state.rounds);
    }

    function updateSetupControls() {
        const namesValid = state.players.every((player) => player.name.trim().length > 0);
        elements.startBtn.disabled = state.players.length < MIN_PLAYERS || !namesValid;
        elements.addPlayerBtn.disabled = state.players.length >= MAX_PLAYERS;
        elements.setupHint.textContent = !namesValid
            ? "Bitte gib jedem Spieler einen Namen."
            : `${state.players.length} von ${MAX_PLAYERS} Spielern hinzugefügt.`;
    }

    function renderSetup() {
        elements.playerList.replaceChildren();

        state.players.forEach((player, index) => {
            const row = document.createElement("div");
            row.className = "skyjo-player-setup-row";

            const number = document.createElement("span");
            number.className = "skyjo-player-number";
            number.textContent = String(index + 1).padStart(2, "0");

            const input = document.createElement("input");
            input.className = "skyjo-player-name-input";
            input.type = "text";
            input.maxLength = 24;
            input.autocomplete = "off";
            input.placeholder = `Name Spieler ${index + 1}`;
            input.setAttribute("aria-label", `Name Spieler ${index + 1}`);
            input.value = player.name;
            input.addEventListener("input", () => {
                player.name = input.value;
                saveState();
                updateSetupControls();
            });

            const removeButton = document.createElement("button");
            removeButton.className = "icon-button skyjo-remove-player";
            removeButton.type = "button";
            removeButton.textContent = "×";
            removeButton.setAttribute("aria-label", `${player.name || `Spieler ${index + 1}`} entfernen`);
            removeButton.disabled = state.players.length <= MIN_PLAYERS;
            removeButton.addEventListener("click", () => {
                if (state.players.length <= MIN_PLAYERS) return;
                state.players = state.players.filter((item) => item.id !== player.id);
                delete state.draftScores[player.id];
                renderSetup();
                saveState();
            });
            addButtonHaptics(removeButton);

            row.append(number, input, removeButton);
            elements.playerList.appendChild(row);
        });

        updateSetupControls();
    }

    function renderTotals() {
        const currentTotals = totals();
        elements.totals.replaceChildren();

        state.players.forEach((player) => {
            const card = document.createElement("div");
            card.className = "skyjo-total-card";
            if (currentTotals[player.id] >= 100) card.classList.add("skyjo-total-limit");

            const name = document.createElement("span");
            name.className = "skyjo-total-name";
            name.textContent = player.name;

            const points = document.createElement("strong");
            points.className = "skyjo-total-points";
            points.textContent = String(currentTotals[player.id]);

            const caption = document.createElement("span");
            caption.className = "skyjo-total-caption";
            caption.textContent = "GESAMTPUNKTE";

            card.append(name, points, caption);
            elements.totals.appendChild(card);
        });
    }

    function updateRoundControls() {
        const valid = state.phase === "game" && isValidRoundDraft(state.players, state.draftScores, state.triggerId);
        elements.recordBtn.disabled = !valid;
        elements.endBtn.classList.toggle("hidden", state.rounds.length === 0 || state.phase !== "game");
        elements.undoBtn.disabled = state.rounds.length === 0;
        elements.undoBtn.classList.toggle("hidden", state.phase === "finished");
        elements.newGameBtn.classList.toggle("hidden", state.phase === "finished");
    }

    function renderRoundInputs() {
        elements.roundInputs.replaceChildren();
        elements.roundTitle.textContent = `Runde ${state.rounds.length + 1}`;

        state.players.forEach((player) => {
            const row = document.createElement("div");
            row.className = "skyjo-round-player-row";

            const playerInfo = document.createElement("div");
            playerInfo.className = "skyjo-round-player-info";

            const name = document.createElement("label");
            name.className = "skyjo-round-player-name";
            name.htmlFor = `skyjo-score-${player.id}`;
            name.textContent = player.name;

            const triggerLabel = document.createElement("label");
            triggerLabel.className = "skyjo-trigger-label";

            const trigger = document.createElement("input");
            trigger.type = "radio";
            trigger.name = "skyjo-trigger";
            trigger.value = player.id;
            trigger.checked = state.triggerId === player.id;
            trigger.setAttribute("aria-label", `${player.name} als Auslöser markieren`);
            trigger.addEventListener("change", () => {
                state.triggerId = trigger.value;
                saveState();
                updateRoundControls();
            });

            const triggerText = document.createElement("span");
            triggerText.textContent = "Auslöser";
            triggerLabel.append(trigger, triggerText);

            playerInfo.append(name, triggerLabel);

            const score = document.createElement("input");
            score.className = "skyjo-score-input";
            score.id = `skyjo-score-${player.id}`;
            score.type = "number";
            score.step = "1";
            score.inputMode = "decimal";
            score.placeholder = "0";
            score.value = state.draftScores[player.id] ?? "";
            score.setAttribute("aria-label", `Punkte für ${player.name}`);
            score.addEventListener("input", () => {
                state.draftScores[player.id] = score.value;
                saveState();
                updateRoundControls();
            });

            row.append(playerInfo, score);
            elements.roundInputs.appendChild(row);
        });

        updateRoundControls();
    }


    function renderHistory() {
        elements.historyHead.replaceChildren();
        elements.historyBody.replaceChildren();

        const headerRow = document.createElement("tr");
        const roundHeading = document.createElement("th");
        roundHeading.scope = "col";
        roundHeading.textContent = "RUNDE";
        headerRow.appendChild(roundHeading);

        state.players.forEach((player) => {
            const heading = document.createElement("th");
            heading.scope = "col";
            heading.textContent = player.name;
            headerRow.appendChild(heading);
        });
        elements.historyHead.appendChild(headerRow);

        state.rounds.forEach((round, index) => {
            const row = document.createElement("tr");
            const roundNumber = document.createElement("th");
            roundNumber.scope = "row";
            roundNumber.textContent = String(index + 1);
            row.appendChild(roundNumber);

            state.players.forEach((player) => {
                const entry = round.entries.find((item) => item.playerId === player.id);
                const cell = document.createElement("td");
                if (!entry) {
                    cell.textContent = "–";
                } else {
                    const value = document.createElement("strong");
                    value.className = "skyjo-history-value";
                    value.textContent = String(entry.points);
                    cell.appendChild(value);

                    if (entry.doubled) {
                        const detail = document.createElement("span");
                        detail.className = "skyjo-doubled-detail";
                        detail.textContent = `(${entry.raw}×2)`;
                        cell.appendChild(detail);
                        cell.classList.add("skyjo-doubled-cell");
                    }

                    if (round.triggerId === player.id) {
                        const marker = document.createElement("span");
                        marker.className = "skyjo-trigger-marker";
                        marker.textContent = "A";
                        marker.title = "Auslöser dieser Runde";
                        cell.appendChild(marker);
                    }
                }
                row.appendChild(cell);
            });
            elements.historyBody.appendChild(row);
        });

        if (state.rounds.length === 0) {
            const emptyRow = document.createElement("tr");
            const emptyCell = document.createElement("td");
            emptyCell.colSpan = state.players.length + 1;
            emptyCell.className = "skyjo-empty-history";
            emptyCell.textContent = "Noch keine Runde eingetragen.";
            emptyRow.appendChild(emptyCell);
            elements.historyBody.appendChild(emptyRow);
        }
    }

    function renderRankings() {
        const standings = calculateStandings(state.players, state.rounds);
        const winners = standings.filter((player) => player.points === standings[0].points);
        elements.resultEyebrow.textContent = state.finishReason === "automatic"
            ? "DIE 100-PUNKTE-GRENZE IST ERREICHT"
            : "DAS SPIEL WURDE BEENDET";
        elements.winnerTitle.textContent = winners.length === 1 ? "Gewonnen!" : "Gemeinsamer Sieg!";
        elements.winnerNames.replaceChildren();
        winners.forEach((winner) => {
            const name = document.createElement("span");
            name.className = "skyjo-winner-chip";
            name.textContent = winner.name;
            elements.winnerNames.appendChild(name);
        });

        elements.rankingList.replaceChildren();
        standings.forEach((player) => {
            const item = document.createElement("li");
            item.className = "skyjo-ranking-row";
            if (player.rank === 1) item.classList.add("skyjo-ranking-winner");

            const place = document.createElement("span");
            place.className = "skyjo-ranking-place";
            place.textContent = `${player.rank}.`;

            const name = document.createElement("span");
            name.className = "skyjo-ranking-name";
            name.textContent = player.name;

            const points = document.createElement("strong");
            points.className = "skyjo-ranking-points";
            points.textContent = `${player.points} Punkte`;

            item.append(place, name, points);
            elements.rankingList.appendChild(item);
        });
    }

    function render() {
        elements.setupPanel.classList.toggle("hidden", state.phase !== "setup");
        elements.gamePanel.classList.toggle("hidden", state.phase === "setup");
        elements.roundEntryPanel.classList.toggle("hidden", state.phase !== "game");
        elements.resultPanel.classList.toggle("hidden", state.phase !== "finished");

        if (state.phase === "setup") {
            renderSetup();
        } else {
            renderTotals();
            renderHistory();
            if (state.phase === "game") {
                renderRoundInputs();
            } else {
                updateRoundControls();
                renderRankings();
                elements.resultUndoBtn.disabled = state.rounds.length === 0;
            }
        }
    }

    function startGame() {
        const names = state.players.map((player) => player.name.trim());
        if (names.some((name) => !name)) {
            updateSetupControls();
            return;
        }

        state.players.forEach((player, index) => {
            player.name = names[index];
        });
        state.phase = "game";
        state.rounds = [];
        state.draftScores = {};
        state.triggerId = "";
        state.finishReason = "";
        state.players.forEach((player) => { state.draftScores[player.id] = ""; });
        saveState();
        render();
        triggerHapticFeedback("tap");
    }

    function recordRound() {
        if (state.phase !== "game" || !isValidRoundDraft(state.players, state.draftScores, state.triggerId)) return;

        let entries;
        try {
            entries = calculateRoundScores(state.players, state.draftScores, state.triggerId);
        } catch (error) {
            elements.setupHint.textContent = error.message;
            console.error("Skyjo-Runde konnte nicht eingetragen werden:", error);
            return;
        }

        state.rounds.push({
            number: state.rounds.length + 1,
            triggerId: state.triggerId,
            entries
        });
        state.draftScores = Object.fromEntries(state.players.map((player) => [player.id, ""]));
        state.triggerId = "";

        if (shouldEndGame(calculateStandings(state.players, state.rounds))) {
            state.phase = "finished";
            state.finishReason = "automatic";
        }

        saveState();
        render();
        triggerHapticFeedback("move");
    }

    function finishGame() {
        if (state.phase !== "game" || state.rounds.length === 0) return;
        state.phase = "finished";
        state.finishReason = "manual";
        saveState();
        render();
    }

    function undoLastRound() {
        if (state.rounds.length === 0) return;
        state.rounds.pop();
        state.phase = "game";
        state.finishReason = "";
        state.draftScores = Object.fromEntries(state.players.map((player) => [player.id, ""]));
        state.triggerId = "";
        saveState();
        render();
    }

    function newGame() {
        const hasResults = state.rounds.length > 0;
        if (hasResults && typeof window.confirm === "function" && !window.confirm("Möchtest du wirklich ein neues Spiel starten? Der aktuelle Spielstand wird gelöscht.")) {
            return;
        }
        state = createDefaultState();
        saveState();
        render();
    }

    elements.addPlayerBtn.addEventListener("click", () => {
        if (state.players.length >= MAX_PLAYERS) return;
        const newPlayerNumber = state.nextPlayerId;
        const id = `player-${state.nextPlayerId++}`;
        state.players.push({ id, name: `Spieler ${newPlayerNumber}` });
        state.draftScores[id] = "";
        saveState();
        renderSetup();
        const inputs = elements.playerList.querySelectorAll("input");
        inputs[inputs.length - 1]?.focus();
    });

    elements.startBtn.addEventListener("click", startGame);
    elements.recordBtn.addEventListener("click", recordRound);
    elements.endBtn.addEventListener("click", finishGame);
    elements.undoBtn.addEventListener("click", undoLastRound);
    elements.resultUndoBtn.addEventListener("click", undoLastRound);
    elements.newGameBtn.addEventListener("click", newGame);
    elements.resultNewGameBtn.addEventListener("click", newGame);

    [elements.addPlayerBtn, elements.startBtn, elements.recordBtn, elements.endBtn,
        elements.undoBtn, elements.resultUndoBtn, elements.newGameBtn, elements.resultNewGameBtn]
        .forEach(addButtonHaptics);

    // Save an initial valid state so even setup edits can be resumed after a reload.
    saveState();
    render();

    try {
        return loaded.restored && window.localStorage.getItem(ACTIVE_VIEW_KEY) === "skyjo";
    } catch {
        return false;
    }
}