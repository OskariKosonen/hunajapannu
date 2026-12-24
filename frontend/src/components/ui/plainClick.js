/** A plain left click, which the page answers itself. Anything else is the browser's. */
export const isPlainClick = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
