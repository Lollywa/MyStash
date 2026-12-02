import { applyThemeColor, resetThemeOverrides } from "./theme.js";

export const FEATURE_SETTINGS_STORAGE_KEY = "mystash:feature-visibility:v1";
const DEVELOPER_SESSION_KEY = "mystash:developer-session";
const PIN_HASH = "e9b369fa41acba6bea19704ab1e2495073dd422fda6e599da8a2e190d5ee4810";

const FEATURES = [
    { key: "ttt", title: "Feature 01 · Tic-Tac-Toe" },
    { key: "skyjo", title: "Feature 02 · Skyjo Punkte-Zähler" },
    { key: "stopwatch", title: "Feature 03 · Stoppuhr" },
    { key: "bwg-training", title: "Feature 04 · Bewerbsgruppen Training" }
];

const COLOR_FIELDS = [
    { group: "background", name: "primary", label: "Hintergrund · Hauptfläche" },
    { group: "background", name: "surface", label: "Hintergrund · Oberfläche" },
    { group: "background", name: "navigation", label: "Hintergrund · Navigation" },
    { group: "background", name: "elevated", label: "Hintergrund · Erhöht" },
    { group: "border", name: "subtle", label: "Rahmen · Dezent" },
    { group: "border", name: "focus", label: "Rahmen · Fokus" },
    { group: "accent", name: "primary", label: "Akzent · Primär" },
    { group: "accent", name: "pressed", label: "Akzent · Gedrückt" },
    { group: "accent", name: "onAccent", label: "Akzent · Text" },
    { group: "text", name: "primary", label: "Text · Primär" },
    { group: "text", name: "secondary", label: "Text · Sekundär" },
    { group: "text", name: "muted", label: "Text · Dezent" },
    { group: "status", name: "success", label: "Status · Erfolg" },
    { group: "status", name: "warning", label: "Status · Warnung" },
    { group: "status", name: "error", label: "Status · Fehler" }
];

export function getFeatureSettings() {
    let saved = {};
    try {
        saved = JSON.parse(window.localStorage.getItem(FEATURE_SETTINGS_STORAGE_KEY) || "{}") || {};
    } catch (error) {
        console.warn("Feature-Einstellungen konnten nicht gelesen werden:", error);
    }

    return Object.fromEntries(FEATURES.map(({ key }) => [
        key,
        typeof saved[key] === "boolean" ? saved[key] : true
    ]));
}

function hashPin(pin) {
    if (!window.crypto?.subtle) {
        return Promise.reject(new Error("Die sichere PIN-Prüfung benötigt eine HTTPS-Verbindung."));
    }

    const bytes = new TextEncoder().encode(`MyStash-Developer-${pin}-v1`);
    return window.crypto.subtle.digest("SHA-256", bytes).then((digest) =>
        Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
    );
}

function hashesMatch(first, second) {
    if (typeof first !== "string" || typeof second !== "string" || first.length !== second.length) return false;
    let difference = 0;
    for (let index = 0; index < first.length; index += 1) {
        difference |= first.charCodeAt(index) ^ second.charCodeAt(index);
    }
    return difference === 0;
}

function isHexColor(value) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function initDeveloperTools(themePromise = Promise.resolve(false)) {
    const dialog = document.getElementById("developerDialog");
    const openButton = document.getElementById("developerOpenBtn");
    const closeButton = document.getElementById("developerCloseBtn");
    const loginPane = document.getElementById("developerLoginPane");
    const loginForm = document.getElementById("developerLoginForm");
    const pinInput = document.getElementById("developerPinInput");
    const loginFeedback = document.getElementById("developerLoginFeedback");
    const panel = document.getElementById("developerPanel");
    const featureControls = document.getElementById("developerFeatureControls");
    const themeControls = document.getElementById("developerThemeControls");
    const panelFeedback = document.getElementById("developerPanelFeedback");
    const resetThemeButton = document.getElementById("developerResetThemeBtn");
    const logoutButton = document.getElementById("developerLogoutBtn");

    if (!dialog || !openButton || !loginForm || !panel || !featureControls || !themeControls) return;

    let activeTheme = false;

    function setFeedback(element, message, isError = false) {
        if (!element) return;
        element.textContent = message;
        element.classList.toggle("is-error", isError);
    }

    function renderFeatureControls() {
        const settings = getFeatureSettings();
        featureControls.replaceChildren();

        FEATURES.forEach(({ key, title }) => {
            const label = document.createElement("label");
            label.className = "developer-feature-row";

            const copy = document.createElement("span");
            copy.className = "developer-feature-copy";
            copy.textContent = title;

            const toggle = document.createElement("input");
            toggle.className = "developer-toggle-input";
            toggle.type = "checkbox";
            toggle.checked = settings[key];
            toggle.setAttribute("aria-label", `${title} aktivieren`);
            toggle.addEventListener("change", () => {
                const nextSettings = getFeatureSettings();
                nextSettings[key] = toggle.checked;
                try {
                    window.localStorage.setItem(FEATURE_SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
                    document.dispatchEvent(new CustomEvent("mystash:feature-visibility-change"));
                    setFeedback(panelFeedback, `${title} wurde ${toggle.checked ? "aktiviert" : "deaktiviert"}.`);
                } catch (error) {
                    toggle.checked = !toggle.checked;
                    setFeedback(panelFeedback, "Die Einstellung konnte nicht gespeichert werden.", true);
                }
            });

            const switchVisual = document.createElement("span");
            switchVisual.className = "developer-toggle-track";
            switchVisual.setAttribute("aria-hidden", "true");
            label.append(copy, toggle, switchVisual);
            featureControls.append(label);
        });
    }

    function renderThemeControls(theme = activeTheme) {
        themeControls.replaceChildren();
        const groups = new Map();

        COLOR_FIELDS.forEach((field) => {
            const groupLabel = field.group.charAt(0).toUpperCase() + field.group.slice(1);
            if (!groups.has(field.group)) {
                const group = document.createElement("fieldset");
                group.className = "developer-color-group";
                const legend = document.createElement("legend");
                legend.textContent = groupLabel;
                group.append(legend);
                groups.set(field.group, group);
                themeControls.append(group);
            }

            const value = theme?.[field.group]?.[field.name];
            const row = document.createElement("label");
            row.className = "developer-color-row";

            const copy = document.createElement("span");
            copy.textContent = field.label;

            const input = document.createElement("input");
            input.type = "color";
            input.value = isHexColor(value) ? value : "#06b6d4";
            input.setAttribute("aria-label", field.label);
            input.addEventListener("input", () => {
                try {
                    applyThemeColor(field.group, field.name, input.value);
                    if (activeTheme && activeTheme[field.group]) activeTheme[field.group][field.name] = input.value;
                    setFeedback(panelFeedback, "Theme-Farbe live angewendet und lokal gespeichert.");
                } catch (error) {
                    setFeedback(panelFeedback, "Die Farbe konnte nicht gespeichert werden.", true);
                }
            });

            row.append(copy, input);
            groups.get(field.group).append(row);
        });
    }

    async function showDeveloperPanel() {
        loginPane.classList.add("hidden");
        panel.classList.remove("hidden");
        setFeedback(panelFeedback, "Änderungen gelten nur in diesem Browser.");
        renderFeatureControls();
        try {
            activeTheme = await themePromise;
            renderThemeControls(activeTheme || false);
        } catch (error) {
            activeTheme = false;
            renderThemeControls(false);
            setFeedback(panelFeedback, "Das Standard-Theme konnte nicht geladen werden.", true);
        }
    }

    function showLogin() {
        panel.classList.add("hidden");
        loginPane.classList.remove("hidden");
        pinInput.value = "";
        setFeedback(loginFeedback, "");
    }

    openButton.addEventListener("click", () => {
        if (window.sessionStorage.getItem(DEVELOPER_SESSION_KEY) === "1") {
            showDeveloperPanel();
        } else {
            showLogin();
        }
        if (!dialog.open) dialog.showModal();
    });

    closeButton?.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const pin = pinInput.value.trim();
        if (!/^\d{4}$/.test(pin)) {
            setFeedback(loginFeedback, "Bitte gib einen vierstelligen PIN ein.", true);
            return;
        }

        const submitButton = loginForm.querySelector("button[type='submit']");
        if (submitButton) submitButton.disabled = true;
        setFeedback(loginFeedback, "PIN wird geprüft …");

        try {
            const digest = await hashPin(pin);
            if (!hashesMatch(digest, PIN_HASH)) {
                setFeedback(loginFeedback, "Der PIN ist nicht korrekt.", true);
                pinInput.value = "";
                pinInput.focus();
                return;
            }

            window.sessionStorage.setItem(DEVELOPER_SESSION_KEY, "1");
            await showDeveloperPanel();
        } catch (error) {
            setFeedback(loginFeedback, error.message || "Die PIN-Prüfung ist fehlgeschlagen.", true);
        } finally {
            if (submitButton) submitButton.disabled = false;
        }
    });

    resetThemeButton?.addEventListener("click", async () => {
        try {
            activeTheme = await resetThemeOverrides();
            renderThemeControls(activeTheme);
            setFeedback(panelFeedback, "Das Standard-Theme wurde wiederhergestellt.");
        } catch (error) {
            setFeedback(panelFeedback, "Das Standard-Theme konnte nicht wiederhergestellt werden.", true);
        }
    });

    logoutButton?.addEventListener("click", () => {
        window.sessionStorage.removeItem(DEVELOPER_SESSION_KEY);
        showLogin();
        setFeedback(loginFeedback, "Du bist abgemeldet.");
    });
}
