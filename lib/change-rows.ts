import type { GitEntry } from "./git-status";

export type ChangeRow = { kind: "file"; entry: GitEntry } | { kind: "folder"; path: string; count: number };

/** New files beyond this many in one folder are shown as the folder, so a batch of output can't bury real edits. */
const FOLDER_FROM = 4;

/** Edited files first, then new ones, with crowded folders of new files folded into one row each. */
export function changeRows(entries: readonly GitEntry[]): ChangeRow[] {
  const folderOf = (entry: GitEntry) => entry.path.slice(0, Math.max(0, entry.path.replace(/\/$/, "").lastIndexOf("/")));
  const isNew = (entry: GitEntry) => entry.index === "?";
  const counts = new Map<string, number>();
  for (const entry of entries) if (isNew(entry)) counts.set(folderOf(entry), (counts.get(folderOf(entry)) ?? 0) + 1);
  const rows: ChangeRow[] = entries.filter((entry) => !isNew(entry)).map((entry) => ({ kind: "file", entry }));
  const folded = new Set<string>();
  for (const entry of entries) {
    if (!isNew(entry)) continue;
    const folder = folderOf(entry);
    const count = counts.get(folder)!;
    if (folder === "" || count < FOLDER_FROM) rows.push({ kind: "file", entry });
    else if (!folded.has(folder)) {
      folded.add(folder);
      rows.push({ kind: "folder", path: folder, count });
    }
  }
  return rows;
}
