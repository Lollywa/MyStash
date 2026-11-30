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
export function initNavigation(restoreSkyjo = false, restoreStopwatch = false) {
    const lobbyView = document.getElementById("lobbyView");
    const tttView = document.getElementById("tttView");
    const skyjoView = document.getElementById("skyjoView");
    const stopwatchView = document.getElementById("stopwatchView");
    const backBtn = document.getElementById("backBtn");
    const openTttBtn = document.getElementById("openTttBtn");
    const openSkyjoBtn = document.getElementById("openSkyjoBtn");
    const openStopwatchBtn = document.getElementById("openStopwatchBtn");

    function showLobby() {
        tttView.classList.add("hidden");
        skyjoView.classList.add("hidden");
        stopwatchView.classList.add("hidden");
        lobbyView.classList.remove("hidden");
        backBtn.classList.add("hidden");
        persistActiveView("lobby");
    }

    function showTicTacToe() {
        lobbyView.classList.add("hidden");
        skyjoView.classList.add("hidden");
        stopwatchView.classList.add("hidden");
        tttView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("ttt");
    }

    function showSkyjo() {
        lobbyView.classList.add("hidden");
        tttView.classList.add("hidden");
        stopwatchView.classList.add("hidden");
        skyjoView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("skyjo");
    }

    function showStopwatch() {
        lobbyView.classList.add("hidden");
        tttView.classList.add("hidden");
        skyjoView.classList.add("hidden");
        stopwatchView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("stopwatch");
    }

    addButtonHaptics(openTttBtn);
    addButtonHaptics(openSkyjoBtn);
    addButtonHaptics(openStopwatchBtn);
    addButtonHaptics(backBtn);

    openTttBtn.addEventListener("click", showTicTacToe);
    openSkyjoBtn.addEventListener("click", showSkyjo);
    openStopwatchBtn.addEventListener("click", showStopwatch);
    backBtn.addEventListener("click", showLobby);

    if (restoreStopwatch) showStopwatch();
    else if (restoreSkyjo) showSkyjo();
    else showLobby();
}