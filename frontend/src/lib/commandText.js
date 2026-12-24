/**
 * A command as it is shown: what was typed, less the serial numbers some
 * scanners put in their markers. They are different every time and say nothing,
 * and a run of them is what a reader's eye would stop at.
 */
const SERIAL = /\d+(?:_\d+){3,}/g;

export const commandText = (command) => String(command ?? "").replace(SERIAL, "…").trim();

/** How it starts, for two lines in a table: past the housekeeping many scripts open with. */
export const commandStart = (command) => commandText(command).replace(/^export PATH=[^;\n]*[;\n]\s*/, "… ");
