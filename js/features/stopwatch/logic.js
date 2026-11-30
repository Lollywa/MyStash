/** Pure helpers for displaying stopwatch times and calculating lap splits. */
export function formatStopwatchTime(milliseconds) {
    const safeMilliseconds = Number.isFinite(milliseconds) && milliseconds > 0
        ? Math.floor(milliseconds)
        : 0;
    const seconds = Math.floor(safeMilliseconds / 1000);
    const fraction = safeMilliseconds % 1000;

    return `${String(seconds).padStart(2, "0")}.${String(fraction).padStart(3, "0")}`;
}

/** Returns a lap record with its cumulative time and split from the prior lap. */
export function createLapRecord(laps, totalMilliseconds) {
    if (!Array.isArray(laps)) {
        throw new TypeError("Lap history must be an array.");
    }
    if (!Number.isFinite(totalMilliseconds) || totalMilliseconds < 0) {
        throw new RangeError("Lap time must be a non-negative finite number.");
    }

    // Store displayed millisecond precision rather than carrying sub-ms float noise.
    const wholeMilliseconds = Math.floor(totalMilliseconds);
    const previousTotal = laps.length > 0 ? laps[laps.length - 1].totalMilliseconds : 0;
    if (wholeMilliseconds < previousTotal) {
        throw new RangeError("Lap total cannot be earlier than the previous lap.");
    }

    return {
        number: laps.length + 1,
        totalMilliseconds: wholeMilliseconds,
        splitMilliseconds: wholeMilliseconds - previousTotal
    };
}