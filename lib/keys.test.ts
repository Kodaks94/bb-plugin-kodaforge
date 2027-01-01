import { expect, it } from "vitest";
import { localKeys } from "./keys.js";

it("shows shortcuts the way each keyboard has them", () => {
  const pc = (text: string) => localKeys(text, false);
  expect(pc("⌘⇧P")).toBe("Ctrl+Shift+P");
  expect(pc("⌘,")).toBe("Ctrl+,");
  expect(pc("⌘\\")).toBe("Ctrl+\\");
  expect(pc("⌘⌥B")).toBe("Ctrl+Alt+B");
  expect(pc("⌃⌘→")).toBe("Ctrl+Alt+→");
  expect(pc("Restart (⇧⌘F5)")).toBe("Restart (Ctrl+Shift+F5)");
  expect(pc("Message (⌘Enter to commit)")).toBe("Message (Ctrl+Enter to commit)");
  expect(pc("⌃` toggles the terminal; ⌃⇧` opens another.")).toBe("Ctrl+` toggles the terminal; Ctrl+Shift+` opens another.");
  expect(pc("Close Editor")).toBe("Close Editor");
  expect(localKeys("⌘⇧P", true)).toBe("⌘⇧P");
});
