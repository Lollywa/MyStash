const THEME_OVERRIDE_KEY = "mystash:theme-overrides:v1";

function readOverrides() {
    try {
        return JSON.parse(window.localStorage.getItem(THEME_OVERRIDE_KEY) || "{}") || {};
    } catch (error) {
        console.warn("Gespeicherte Theme-Anpassungen konnten nicht gelesen werden:", error);
        return {};
    }
}

function mergeTheme(base, overrides) {
    const merged = structuredClone(base);
    for (const [group, tokens] of Object.entries(overrides || {})) {
        if (!merged[group] || !tokens || typeof tokens !== "object") continue;
        for (const [token, value] of Object.entries(tokens)) {
            if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) && token in merged[group]) {
                merged[group][token] = value;
            }
        }
    }
    return merged;
}

function toRgba(hex, alpha) {
    const normalized = hex.slice(1);
    const red = parseInt(normalized.slice(0, 2), 16);
    const green = parseInt(normalized.slice(2, 4), 16);
    const blue = parseInt(normalized.slice(4, 6), 16);
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function applyTheme(theme) {
    const root = document.documentElement;
    const resolved = structuredClone(theme);

    resolved.accent.tint = toRgba(resolved.accent.primary, 0.15);
    resolved.status.successTint = toRgba(resolved.status.success, 0.15);
    resolved.status.warningTint = toRgba(resolved.status.warning, 0.15);
    resolved.status.errorTint = toRgba(resolved.status.error, 0.15);

    for (const [groupName, tokens] of Object.entries(resolved)) {
        if (!tokens || typeof tokens !== "object") continue;
        for (const [tokenName, value] of Object.entries(tokens)) {
            if (typeof value !== "string" || !value.trim()) continue;
            const cssToken = tokenName.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
            root.style.setProperty(`--color-${groupName}-${cssToken}`, value);
        }
    }

    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolved.background.primary);
    return resolved;
}

/** Lädt theme.json und überschreibt es mit browserlokalen Developer-Anpassungen. */
export async function loadTheme() {
    try {
        const response = await fetch(new URL("../../theme.json", import.meta.url), { cache: "no-cache" });
        if (!response.ok) throw new Error(`Theme konnte nicht geladen werden (HTTP ${response.status}).`);

        const data = await response.json();
        const baseTheme = data?.myStashTheme;
        if (!baseTheme || typeof baseTheme !== "object") {
            throw new Error("theme.json enthält kein gültiges myStashTheme-Objekt.");
        }

        return applyTheme(mergeTheme(baseTheme, readOverrides()));
    } catch (error) {
        console.warn("MyStash verwendet die CSS-Fallback-Farben:", error);
        return false;
    }
}

/** Wendet eine einzelne Farbe sofort an und speichert sie nur im aktuellen Browser. */
export function applyThemeColor(groupName, tokenName, value) {
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error("Ungültiger Farbwert.");
    const overrides = readOverrides();
    if (!overrides[groupName] || typeof overrides[groupName] !== "object") overrides[groupName] = {};
    overrides[groupName][tokenName] = value;
    window.localStorage.setItem(THEME_OVERRIDE_KEY, JSON.stringify(overrides));

    const cssToken = tokenName.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    document.documentElement.style.setProperty(`--color-${groupName}-${cssToken}`, value);

    if (groupName === "accent" && tokenName === "primary") {
        document.documentElement.style.setProperty("--color-accent-tint", toRgba(value, 0.15));
    }
    if (groupName === "status" && ["success", "warning", "error"].includes(tokenName)) {
        document.documentElement.style.setProperty(`--color-status-${tokenName}-tint`, toRgba(value, 0.15));
    }
    if (groupName === "background" && tokenName === "primary") {
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", value);
    }
}

/** Entfernt lokale Farbanpassungen und lädt wieder die unveränderten JSON-Standardwerte. */
export async function resetThemeOverrides() {
    window.localStorage.removeItem(THEME_OVERRIDE_KEY);
    return loadTheme();
}
