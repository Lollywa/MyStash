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
export function initNavigation(restoreSkyjo = false) {
    const lobbyView = document.getElementById("lobbyView");
    const tttView = document.getElementById("tttView");
    const skyjoView = document.getElementById("skyjoView");
    const backBtn = document.getElementById("backBtn");
    const openTttBtn = document.getElementById("openTttBtn");
    const openSkyjoBtn = document.getElementById("openSkyjoBtn");

    function showLobby() {
        tttView.classList.add("hidden");
        skyjoView.classList.add("hidden");
        lobbyView.classList.remove("hidden");
        backBtn.classList.add("hidden");
        persistActiveView("lobby");
    }

    function showTicTacToe() {
        lobbyView.classList.add("hidden");
        skyjoView.classList.add("hidden");
        tttView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("ttt");
    }

    function showSkyjo() {
        lobbyView.classList.add("hidden");
        tttView.classList.add("hidden");
        skyjoView.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView("skyjo");
    }

    addButtonHaptics(openTttBtn);
    addButtonHaptics(openSkyjoBtn);
    addButtonHaptics(backBtn);

    openTttBtn.addEventListener("click", showTicTacToe);
    openSkyjoBtn.addEventListener("click", showSkyjo);
    backBtn.addEventListener("click", showLobby);

    if (restoreSkyjo) showSkyjo();
    else showLobby();
}