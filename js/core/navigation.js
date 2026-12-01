import { addButtonHaptics } from "./haptics.js";

const ACTIVE_VIEW_KEY = "mystash:active-view";

function persistActiveView(view) {
    try {
        window.localStorage.setItem(ACTIVE_VIEW_KEY, view);
    } catch (error) {
        console.warn("Ansicht konnte nicht gespeichert werden:", error);
    }
}

/** Initialisiert die Navigation zwischen Feature-Übersicht und den Features. */
export function initNavigation(restoreSkyjo = false, restoreStopwatch = false, restoreBwgTraining = false) {
    const lobbyView = document.getElementById("lobbyView");
    const tttView = document.getElementById("tttView");
    const skyjoView = document.getElementById("skyjoView");
    const stopwatchView = document.getElementById("stopwatchView");
    const bwgTrainingView = document.getElementById("bwgTrainingView");
    const backBtn = document.getElementById("backBtn");
    const openTttBtn = document.getElementById("openTttBtn");
    const openSkyjoBtn = document.getElementById("openSkyjoBtn");
    const openStopwatchBtn = document.getElementById("openStopwatchBtn");
    const openBwgTrainingBtn = document.getElementById("openBwgTrainingBtn");

    function hideAllFeatureViews() {
        tttView.classList.add("hidden");
        skyjoView.classList.add("hidden");
        stopwatchView.classList.add("hidden");
        bwgTrainingView.classList.add("hidden");
    }

    function showLobby() {
        hideAllFeatureViews();
        lobbyView.classList.remove("hidden");
        backBtn.classList.add("hidden");
        persistActiveView("lobby");
    }

    function showTicTacToe() {
        lobbyView.classList.add("hidden");
        hideAllFeatureViews();
        tttView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("ttt");
    }

    function showSkyjo() {
        lobbyView.classList.add("hidden");
        hideAllFeatureViews();
        skyjoView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("skyjo");
    }

    function showStopwatch() {
        lobbyView.classList.add("hidden");
        hideAllFeatureViews();
        stopwatchView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("stopwatch");
    }

    function showBwgTraining() {
        lobbyView.classList.add("hidden");
        hideAllFeatureViews();
        bwgTrainingView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("bwg-training");
    }

    [openTttBtn, openSkyjoBtn, openStopwatchBtn, openBwgTrainingBtn, backBtn].forEach(addButtonHaptics);
    openTttBtn.addEventListener("click", showTicTacToe);
    openSkyjoBtn.addEventListener("click", showSkyjo);
    openStopwatchBtn.addEventListener("click", showStopwatch);
    openBwgTrainingBtn.addEventListener("click", showBwgTraining);
    backBtn.addEventListener("click", showLobby);

    if (restoreStopwatch) showStopwatch();
    else if (restoreSkyjo) showSkyjo();
    else if (restoreBwgTraining) showBwgTraining();
    else showLobby();
}
