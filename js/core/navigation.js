import { addButtonHaptics } from "./haptics.js";
import { FEATURE_SETTINGS_STORAGE_KEY, getFeatureSettings } from "./developer-tools.js";

const FEATURE_NAV = [
    { key: "ttt", buttonId: "openTttBtn", viewId: "tttView" },
    { key: "skyjo", buttonId: "openSkyjoBtn", viewId: "skyjoView" },
    { key: "stopwatch", buttonId: "openStopwatchBtn", viewId: "stopwatchView" }
];

const EXTERNAL_FEATURES = [
    { key: "fwsplit", buttonId: "openFwSplitBtn" }
];

function persistActiveView(view) {
    try {
        window.localStorage.setItem("mystash:active-view", view);
    } catch (error) {
        console.warn("Ansicht konnte nicht gespeichert werden:", error);
    }
}

/** Initialisiert die Navigation. MyStash startet absichtlich immer in der Feature-Übersicht. */
export function initNavigation() {
    const lobbyView = document.getElementById("lobbyView");
    const backBtn = document.getElementById("backBtn");
    const featureCount = document.getElementById("featureCount");
    const emptyState = document.getElementById("featureEmptyState");

    FEATURE_NAV.forEach((feature) => {
        feature.button = document.getElementById(feature.buttonId);
        feature.view = document.getElementById(feature.viewId);
    });

    function hideAllFeatureViews() {
        FEATURE_NAV.forEach(({ view }) => view?.classList.add("hidden"));
    }

    function showLobby() {
        hideAllFeatureViews();
        lobbyView.classList.remove("hidden");
        backBtn.classList.add("hidden");
        persistActiveView("lobby");
    }

    function showFeature(featureKey) {
        const feature = FEATURE_NAV.find((entry) => entry.key === featureKey);
        if (!feature || !getFeatureSettings()[featureKey]) {
            showLobby();
            return;
        }
        lobbyView.classList.add("hidden");
        hideAllFeatureViews();
        feature.view.classList.remove("hidden");
        backBtn.classList.remove("hidden");
        persistActiveView(featureKey);
    }

    function refreshFeatureVisibility() {
        const settings = getFeatureSettings();
        const availableCount = [...FEATURE_NAV, ...EXTERNAL_FEATURES].filter(({ key }) => settings[key]).length;

        FEATURE_NAV.forEach(({ key, button }) => {
            if (button) button.classList.toggle("hidden", !settings[key]);
        });
        EXTERNAL_FEATURES.forEach(({ key, buttonId }) => {
            const button = document.getElementById(buttonId);
            if (button) button.classList.toggle("hidden", !settings[key]);
        });
        if (featureCount) {
            featureCount.innerHTML = `<span class="count-dot"></span> ${availableCount} verfügbar`;
        }
        emptyState?.classList.toggle("hidden", availableCount > 0);

        const activeFeature = FEATURE_NAV.find(({ view }) => view && !view.classList.contains("hidden"));
        if (activeFeature && !settings[activeFeature.key]) showLobby();
    }

    FEATURE_NAV.forEach(({ key, button }) => {
        addButtonHaptics(button);
        button?.addEventListener("click", () => showFeature(key));
    });
    EXTERNAL_FEATURES.forEach(({ buttonId }) => addButtonHaptics(document.getElementById(buttonId)));
    addButtonHaptics(backBtn);
    backBtn.addEventListener("click", showLobby);

    document.addEventListener("mystash:feature-visibility-change", refreshFeatureVisibility);
    window.addEventListener("storage", (event) => {
        if (event.key === FEATURE_SETTINGS_STORAGE_KEY) refreshFeatureVisibility();
    });

    refreshFeatureVisibility();
    showLobby();
}
