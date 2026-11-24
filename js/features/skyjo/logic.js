/** Pure Skyjo scoring helpers. Kept separate so the rules can be tested without a DOM. */

export const SKYJO_END_SCORE = 100;

/**
 * Validates a complete round draft and applies Skyjo's caller doubling rule.
 * draftScores maps player IDs to strings from the number inputs.
 */
export function calculateRoundScores(players, draftScores, triggerId) {
    if (!Array.isArray(players) || players.length < 2 || players.length > 8) {
        throw new Error("Ein Skyjo-Spiel benötigt 2 bis 8 Spieler.");
    }

    if (!players.some((player) => player.id === triggerId)) {
        throw new Error("Bitte genau einen Auslöser auswählen.");
    }

    const entries = players.map((player) => {
        const rawValue = draftScores?.[player.id];
        if (rawValue === undefined || String(rawValue).trim() === "") {
            throw new Error(`Bitte Punkte für ${player.name} eintragen.`);
        }

        const points = Number(rawValue);
        if (!Number.isFinite(points) || !Number.isSafeInteger(points)) {
            throw new Error(`Die Punkte für ${player.name} müssen eine ganze Zahl sein.`);
        }

        return { playerId: player.id, raw: points, points, doubled: false };
    });

    const triggerEntry = entries.find((entry) => entry.playerId === triggerId);
    const otherEntries = entries.filter((entry) => entry.playerId !== triggerId);
    const isSoleLowest = otherEntries.every((entry) => triggerEntry.raw < entry.raw);

    if (!isSoleLowest && triggerEntry.raw > 0) {
        triggerEntry.points = triggerEntry.raw * 2;
        triggerEntry.doubled = true;
    }

    return entries;
}

/** Returns the cumulative points per player from all stored rounds. */
export function calculateTotals(players, rounds) {
    const totals = Object.fromEntries(players.map((player) => [player.id, 0]));

    for (const round of rounds) {
        for (const entry of round.entries) {
            if (Object.prototype.hasOwnProperty.call(totals, entry.playerId)) {
                totals[entry.playerId] += entry.points;
            }
        }
    }

    return totals;
}

/** Builds a stable ascending ranking; tied players share the same place. */
export function calculateStandings(players, rounds) {
    const totals = calculateTotals(players, rounds);
    const sorted = players
        .map((player, originalIndex) => ({
            ...player,
            points: totals[player.id],
            originalIndex
        }))
        .sort((a, b) => a.points - b.points || a.originalIndex - b.originalIndex);

    let previousPoints = null;
    let previousRank = 0;

    return sorted.map((player, index) => {
        const rank = index > 0 && player.points === previousPoints ? previousRank : index + 1;
        previousPoints = player.points;
        previousRank = rank;
        return { ...player, rank };
    });
}

export function shouldEndGame(standings) {
    return standings.some((player) => player.points >= SKYJO_END_SCORE);
}

export function isValidRoundDraft(players, draftScores, triggerId) {
    if (!players.some((player) => player.id === triggerId)) return false;

    return players.every((player) => {
        const value = draftScores?.[player.id];
        if (value === undefined || String(value).trim() === "") return false;
        const number = Number(value);
        return Number.isFinite(number) && Number.isSafeInteger(number);
    });
}