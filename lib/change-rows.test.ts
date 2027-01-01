import { expect, it } from "vitest";
import { changeRows } from "./change-rows.js";

const entry = (path: string, xy = "??") => ({ path, index: xy[0]!, worktree: xy[1]! });

it("puts edits first and folds crowded folders of new files", () => {
  const shots = Array.from({ length: 40 }, (_, i) => entry(`shots/a/${i}.jpg`));
  const rows = changeRows([...shots, entry("new.ts"), entry("src/one.ts"), entry("src/app.ts", " M")]);
  expect(rows.map((row) => (row.kind === "file" ? row.entry.path : `${row.path} (${row.count})`))).toEqual(["src/app.ts", "shots/a (40)", "new.ts", "src/one.ts"]);
});

it("never folds the workspace root or edited files", () => {
  const rows = changeRows([...Array.from({ length: 6 }, (_, i) => entry(`r${i}.ts`)), ...Array.from({ length: 6 }, (_, i) => entry(`src/${i}.ts`, "M "))]);
  expect(rows).toHaveLength(12);
  expect(rows.every((row) => row.kind === "file")).toBe(true);
});
