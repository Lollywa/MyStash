import { initNavigation } from "./core/navigation.js";
import { initTicTacToe } from "./features/tic-tac-toe/index.js";
import { initSkyjo } from "./features/skyjo/index.js";
import { initStopwatch } from "./features/stopwatch/index.js";
import { initBwgTraining } from "./features/bwg-training/index.js";
import { loadTheme } from "./core/theme.js";

// Features sofort initialisieren, damit die App nicht auf das Theme warten muss.
initTicTacToe();
const restoreSkyjo = initSkyjo();
const restoreStopwatch = initStopwatch();
const restoreBwgTraining = initBwgTraining();
initNavigation(restoreSkyjo, restoreStopwatch, restoreBwgTraining);

// Farben aus theme.json laden. CSS-Fallbacks halten die App auch offline funktionsfähig.
loadTheme();

// Service Worker registrieren (Caching wird separat implementiert).
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((error) => {
            console.warn("Service Worker konnte nicht registriert werden:", error);
        });
    });
}
