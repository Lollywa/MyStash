import { initNavigation } from "./core/navigation.js";
import { initTicTacToe } from "./features/tic-tac-toe/index.js";
import { initSkyjo } from "./features/skyjo/index.js";
import { initStopwatch } from "./features/stopwatch/index.js";
import { initBwgTraining } from "./features/bwg-training/index.js";
import { loadTheme } from "./core/theme.js";
import { initDeveloperTools } from "./core/developer-tools.js";

// Features initialisieren; die zuletzt geöffnete Feature-Ansicht wird nicht wiederhergestellt.
const themeReady = loadTheme();
initTicTacToe();
initSkyjo();
initStopwatch();
initBwgTraining();
initNavigation();
initDeveloperTools(themeReady);

// Service Worker registrieren (Caching wird separat implementiert).
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((error) => {
            console.warn("Service Worker konnte nicht registriert werden:", error);
        });
    });
}
