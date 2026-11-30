import { triggerHapticFeedback } from "../../core/haptics.js";
import { createLapRecord, formatStopwatchTime } from "./logic.js";

const ACTIVE_VIEW_KEY = "mystash:active-view";

/** Stopwatch using the monotonic performance clock to avoid interval drift. */
export function initStopwatch() {
    const view = document.getElementById("stopwatchView");
    const timeDisplay = document.getElementById("stopwatchTime");
    const statusDisplay = document.getElementById("stopwatchStatus");
    const lapCountDisplay = document.getElementById("stopwatchLapCount");
    const lapList = document.getElementById("stopwatchLaps");
    const startButton = document.getElementById("stopwatchStartBtn");
    const stopButton = document.getElementById("stopwatchStopBtn");
    const resetButton = document.getElementById("stopwatchResetBtn");

    if (!view || !timeDisplay || !statusDisplay || !lapCountDisplay || !lapList ||
        !startButton || !stopButton || !resetButton) {
        console.error("Stoppuhr konnte nicht initialisiert werden: Ein Element fehlt.");
        return false;
    }

    let mode = "idle"; // idle | running | stopped
    let elapsedBeforeStart = 0;
    let startedAt = 0;
    let animationFrameId = null;
    let laps = [];

    function elapsedAt(now = performance.now()) {
        return mode === "running"
            ? elapsedBeforeStart + Math.max(0, now - startedAt)
            : elapsedBeforeStart;
    }

    function renderClock(now = performance.now()) {
        const elapsed = elapsedAt(now);
        timeDisplay.textContent = formatStopwatchTime(elapsed);
        timeDisplay.setAttribute(
            "aria-label",
            `${Math.floor(elapsed / 1000)} Sekunden und ${Math.floor(elapsed) % 1000} Millisekunden`
        );
    }

    function renderLaps() {
        lapCountDisplay.textContent = String(laps.length);
        lapList.replaceChildren();

        if (laps.length === 0) {
            const empty = document.createElement("div");
            empty.className = "stopwatch-empty-laps";
            empty.textContent = "Noch keine Runden gestoppt";
            lapList.appendChild(empty);
            return;
        }

        [...laps].reverse().forEach((lap, index) => {
            const row = document.createElement("div");
            row.className = "stopwatch-lap-row";
            if (index === 0) row.classList.add("stopwatch-lap-latest");

            const number = document.createElement("span");
            number.className = "stopwatch-lap-number";
            number.textContent = `Runde ${String(lap.number).padStart(2, "0")}`;

            const total = document.createElement("span");
            total.className = "stopwatch-lap-total";
            total.textContent = formatStopwatchTime(lap.totalMilliseconds);

            const split = document.createElement("strong");
            split.className = "stopwatch-lap-split";
            split.textContent = `+${formatStopwatchTime(lap.splitMilliseconds)}`;

            row.append(number, total, split);
            lapList.appendChild(row);
        });
    }

    function renderControls() {
        startButton.textContent = mode === "running"
            ? "Runde"
            : mode === "stopped" ? "Weiter" : "Start";
        stopButton.disabled = mode !== "running";
        resetButton.disabled = mode === "idle" && laps.length === 0;

        if (mode === "running") {
            statusDisplay.textContent = "Stoppuhr läuft";
        } else if (mode === "stopped") {
            statusDisplay.textContent = "Gestoppt · Weiter zum Fortsetzen";
        } else {
            statusDisplay.textContent = "Bereit zum Start";
        }
    }

    function render() {
        renderClock();
        renderLaps();
        renderControls();
    }

    function animationTick() {
        if (mode !== "running") return;
        renderClock();
        animationFrameId = window.requestAnimationFrame(animationTick);
    }

    function start() {
        if (mode === "running") return;
        startedAt = performance.now();
        mode = "running";
        renderControls();
        triggerHapticFeedback("stopwatchStart");
        animationFrameId = window.requestAnimationFrame(animationTick);
    }

    function recordLap() {
        if (mode !== "running") return;
        const totalMilliseconds = elapsedAt();
        laps.push(createLapRecord(laps, totalMilliseconds));
        renderLaps();
        triggerHapticFeedback("stopwatchLap");
    }

    function stop() {
        if (mode !== "running") return;
        elapsedBeforeStart = elapsedAt();
        mode = "stopped";
        if (animationFrameId !== null) {
            window.cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
        render();
        triggerHapticFeedback("stopwatchStop");
    }

    function reset() {
        if (animationFrameId !== null) {
            window.cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }
        mode = "idle";
        elapsedBeforeStart = 0;
        startedAt = 0;
        laps = [];
        render();
        triggerHapticFeedback("tap");
    }

    function handleStartButton() {
        if (mode === "running") recordLap();
        else start();
    }

    function handleVolumeKey(event) {
        if (view.classList.contains("hidden") || event.repeat || event.altKey || event.ctrlKey || event.metaKey) {
            return;
        }

        const target = event.target;
        if (target && (
            target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
        )) {
            return;
        }

        const key = event.code || event.key;
        const isVolumeUp = key === "AudioVolumeUp" || key === "VolumeUp";
        const isVolumeDown = key === "AudioVolumeDown" || key === "VolumeDown";
        if (!isVolumeUp && !isVolumeDown) return;
        if (isVolumeDown && mode !== "running") return;

        // Only handle the event when the browser actually forwards the hardware key.
        event.preventDefault();
        if (isVolumeUp) handleStartButton();
        else stop();
    }

    startButton.addEventListener("click", handleStartButton);
    stopButton.addEventListener("click", stop);
    resetButton.addEventListener("click", reset);
    window.addEventListener("keydown", handleVolumeKey, true);

    document.addEventListener("visibilitychange", () => {
        if (mode === "running" && !document.hidden) renderClock();
    });

    render();

    // Do not restore an active stopwatch after a reload; its measured interval cannot be resumed safely.
    try {
        return window.localStorage.getItem(ACTIVE_VIEW_KEY) === "stopwatch";
    } catch {
        return false;
    }
}