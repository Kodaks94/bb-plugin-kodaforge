// Shortcuts are written once, in Mac symbols, and shown the way the user's own
// keyboard has them: "⌘⇧P" on a Mac, "Ctrl+Shift+P" on Windows and Linux.
export const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);

/** Rewrite every shortcut inside a label; other text is left as it is. */
export function localKeys(text: string, mac = IS_MAC): string {
  if (mac) return text;
  return text.replace(/([⌘⇧⌥⌃]+)(Enter|F\d+|.)/gu, (_all, modifiers: string, key: string) => {
    const command = modifiers.includes("⌘");
    const control = modifiers.includes("⌃");
    const names: string[] = [];
    if (command || control) names.push("Ctrl");
    // ⌃⌘ has no twin off the Mac; the workbench answers to Ctrl+Alt there.
    if (modifiers.includes("⌥") || (command && control)) names.push("Alt");
    if (modifiers.includes("⇧")) names.push("Shift");
    return [...names, key].join("+");
  });
}
