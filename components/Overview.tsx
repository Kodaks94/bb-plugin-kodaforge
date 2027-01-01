// The project overview: what an empty editor shows. The state of the working tree,
// the agents on this project, its latest commits and scripts, each one click away.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  experimental_ThreadStatusGlyph as ThreadStatusGlyph,
  experimental_useSidebarThreads,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import type { ResolvedScope, rpcContract, Scope } from "../server";
import { diffKey, type DiffSide } from "@/lib/diff-key";
import { changeRows } from "@/lib/change-rows";
import { decorationOf, type Decoration, type GitStatus } from "@/lib/git-status";
import { localKeys } from "@/lib/keys";
import type { Task } from "@/lib/tasks";
import { Icon } from "@/components/ui/icon";
import { useHues } from "./colors";
import { FileIcon } from "./FileIcon";
import { useTasks } from "./TasksView";

const SHOWN = 6;
const REFRESH_MS = 30_000;
const SHORTCUTS: [string, string][] = [
  ["Open", "⌘P"],
  ["Commands", "⌘⇧P"],
  ["Find in files", "⌘⇧F"],
  ["Terminal", "⌃`"],
  ["Chat", "⌘⌥B"],
];
const LETTER: Record<Decoration, string> = { modified: "M", added: "A", deleted: "D", untracked: "U", conflict: "!", renamed: "R" };

type Commit = { hash: string; subject: string; author: string; at: number };

export function ago(at: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

export function Overview({
  scope,
  workspace,
  changeTick,
  errors,
  warnings,
  recent,
  onOpenFile,
  onOpenDiff,
  onShow,
  onOpenThread,
  onNewChat,
  onRun,
}: {
  scope: Scope;
  workspace: ResolvedScope;
  changeTick: number;
  errors: number;
  warnings: number;
  recent: string[];
  onOpenFile(path: string): void;
  onOpenDiff(key: string): void;
  onShow(view: "scm" | "problems" | "threads" | "tasks" | "files"): void;
  onOpenThread(id: string): void;
  onNewChat(): void;
  onRun(task: Task): void;
}) {
  const rpc = useRpc<typeof rpcContract>();
  const hues = useHues();
  const [git, setGit] = useState<(GitStatus & { isRepo: boolean; missing?: boolean }) | null>(null);
  const [commits, setCommits] = useState<Commit[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { tasks } = useTasks(scope, changeTick);
  const { threads, status: threadStatus } = experimental_useSidebarThreads();

  const load = useCallback(() => {
    rpc.call("gitStatus", { scope }).then(
      (next) => {
        setGit(next);
        setProblem(next.missing ? "its folder was moved or deleted. Point the project at the new folder in BB's project settings." : null);
      },
      (error: Error) => setProblem(error.message),
    );
    rpc.call("scmLog", { scope }).then(({ commits: next }) => setCommits(next), () => setCommits([]));
  }, [rpc, scope]);
  useEffect(() => {
    const first = setTimeout(load, changeTick === 0 ? 0 : 600);
    // Commits and branch switches happen inside .git, which the file watcher skips.
    const timer = setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load, changeTick]);

  const agents = useMemo(() => threads.filter((t) => t.projectId === workspace.projectId && !t.isHidden), [threads, workspace.projectId]);
  const unread = agents.filter((t) => t.isUnread).length;
  const entries = git?.entries ?? [];
  const rows = useMemo(() => changeRows(entries), [git]);
  const staged = entries.filter((e) => e.index !== " " && e.index !== "?").length;
  const tint: Record<Decoration, string> = { modified: hues.yellow, added: hues.green, deleted: hues.red, untracked: hues.green, conflict: hues.red, renamed: hues.blue };
  const openChange = (entry: GitStatus["entries"][number]) => {
    if (decorationOf(entry) === "untracked") return onOpenFile(entry.path);
    const side: DiffSide = entry.worktree === " " ? "staged" : "working";
    onOpenDiff(diffKey(entry.path, side));
  };
  const sync = git?.upstream ? [git.ahead ? `${git.ahead} to push` : "", git.behind ? `${git.behind} to pull` : ""].filter(Boolean).join(", ") || "up to date" : git?.isRepo ? "not published" : "no repository";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-6 py-8 text-[13px]">
      <header className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold tracking-tight">{workspace.label}</h1>
          <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground" title={workspace.root}>{workspace.root}</p>
        </div>
        <div className="flex gap-2">
          <Action icon="FileText" label="Open file" onClick={() => onShow("files")} />
          <Action icon="MessageSquarePlus" label="New chat" primary onClick={onNewChat} />
        </div>
      </header>

      {problem !== null ? (
        <p role="alert" className="rounded-md border border-border px-3 py-2 text-xs" style={{ color: hues.red }}>
          This workspace could not be read: {problem}
        </p>
      ) : null}

      <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-border sm:grid-cols-4">
        <Stat label="Changes" value={git === null ? "–" : String(entries.length)} detail={git === null ? "" : staged > 0 ? `${staged} staged` : entries.length === 0 ? "clean" : "none staged"} color={entries.length > 0 ? hues.yellow : undefined} onClick={() => onShow("scm")} />
        <Stat label="Branch" value={git?.branch ?? "–"} detail={git === null ? "" : sync} onClick={() => onShow("scm")} />
        <Stat label="Problems" value={String(errors + warnings)} detail="in open files" color={errors > 0 ? hues.red : warnings > 0 ? hues.yellow : undefined} onClick={() => onShow("problems")} />
        <Stat label="Threads" value={threadStatus === "loading" ? "–" : String(agents.length)} detail={unread > 0 ? `${unread} unread` : "all read"} color={unread > 0 ? hues.blue : undefined} onClick={() => onShow("threads")} />
      </div>

      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        <Section title="Uncommitted changes" more={rows.length - SHOWN} onMore={() => onShow("scm")} empty={git === null ? "Loading…" : git.isRepo ? "Working tree is clean." : "Not a git repository."}>
          {rows.slice(0, SHOWN).map((row) => {
            if (row.kind === "folder") {
              return (
                <Row key={row.path} onClick={() => onShow("scm")} title={`${row.count} new files in ${row.path}`}>
                  <Icon name="Folder" className="size-4 shrink-0 text-muted-foreground" />
                  <PathLabel path={row.path} />
                  <span className="shrink-0 text-xs tabular-nums" style={{ color: hues.green }}>{row.count} new</span>
                </Row>
              );
            }
            const { entry } = row;
            const kind = decorationOf(entry);
            return (
              <Row key={entry.path} onClick={() => openChange(entry)} title={entry.path}>
                <FileIcon path={entry.path} className="size-4 shrink-0" />
                <PathLabel path={entry.path} />
                <span className="w-3 shrink-0 text-center font-mono text-xs" title={kind} style={{ color: tint[kind] }}>{LETTER[kind]}</span>
              </Row>
            );
          })}
        </Section>

        <Section title="Threads" more={agents.length - SHOWN} onMore={() => onShow("threads")} empty={threadStatus === "loading" ? "Loading…" : "No threads in this project yet."}>
          {agents.slice(0, SHOWN).map((thread) => (
            <Row key={thread.id} onClick={() => onOpenThread(thread.id)} title={thread.displayTitle}>
              <span className="flex size-4 shrink-0 items-center justify-center"><ThreadStatusGlyph indicator={thread.indicator} /></span>
              <span dir="auto" className={`min-w-0 flex-1 truncate ${thread.isUnread ? "font-semibold" : ""}`}>{thread.displayTitle}</span>
            </Row>
          ))}
        </Section>

        <Section title="Recent commits" empty={commits === null ? "Loading…" : "No commits yet."}>
          {(commits ?? []).map((commit) => (
            <div key={commit.hash} className="flex h-7 items-center gap-2 px-2" title={`${commit.subject}\n${commit.author}, ${new Date(commit.at).toLocaleString()}`}>
              <code className="shrink-0 font-mono text-xs text-muted-foreground">{commit.hash}</code>
              <span className="min-w-0 flex-1 truncate">{commit.subject}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{ago(commit.at)}</span>
            </div>
          ))}
        </Section>

        {recent.length > 0 ? (
          <Section title="Recent files" empty="">
            {recent.slice(0, SHOWN).map((path) => (
              <Row key={path} onClick={() => onOpenFile(path)} title={path}>
                <FileIcon path={path} className="size-4 shrink-0" />
                <PathLabel path={path} />
              </Row>
            ))}
          </Section>
        ) : null}

        <Section title="Scripts" more={(tasks?.length ?? 0) - SHOWN} onMore={() => onShow("tasks")} empty={tasks === null ? "Loading…" : "No Makefile or package.json scripts."}>
          {(tasks ?? []).slice(0, SHOWN).map((task) => (
            <Row key={`${task.file}:${task.name}`} onClick={() => onRun(task)} title={`Run ${task.name}: ${task.detail}`}>
              <span className="flex shrink-0" style={{ color: hues.green }}><Icon name="Play" className="size-3.5" /></span>
              <span className="shrink-0 font-mono text-xs">{task.name}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{task.detail}</span>
            </Row>
          ))}
        </Section>
      </div>

      <footer className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
        {SHORTCUTS.map(([label, keys]) => (
          <span key={label} className="flex items-center gap-1.5">
            {label}
            <kbd className="rounded border border-border bg-muted/50 px-1.5 py-px font-sans text-[11px]">{localKeys(keys)}</kbd>
          </span>
        ))}
      </footer>
    </div>
  );
}

function Action({ icon, label, primary = false, onClick }: { icon: string; label: string; primary?: boolean; onClick(): void }) {
  return (
    <button
      type="button"
      className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium ${primary ? "bg-foreground text-background hover:opacity-90" : "border border-border hover:bg-muted"}`}
      onClick={onClick}
    >
      <Icon name={icon} className="size-3.5" />
      {label}
    </button>
  );
}

function Stat({ label, value, detail, color, onClick }: { label: string; value: string; detail: string; color?: string; onClick(): void }) {
  return (
    <button type="button" className="min-w-0 border-border px-4 py-3 text-left hover:bg-muted/50 [&:not(:first-child)]:border-l" onClick={onClick}>
      <span className="block text-xs text-muted-foreground">{label}</span>
      <span className="mt-1 block truncate text-lg font-semibold leading-6 tabular-nums" style={{ color }} title={value}>{value}</span>
      <span className="block truncate text-xs text-muted-foreground">{detail}&nbsp;</span>
    </button>
  );
}

function Section({ title, more = 0, onMore, empty, children }: { title: string; more?: number; onMore?(): void; empty: string; children: ReactNode[] }) {
  return (
    <section className="min-w-0">
      <h2 className="flex h-7 items-center px-2 text-xs font-medium text-muted-foreground">
        <span className="flex-1">{title}</span>
        {more > 0 ? <button type="button" className="rounded px-1 hover:text-foreground" onClick={onMore}>{more} more</button> : null}
      </h2>
      {children.length > 0 ? children : <p className="px-2 py-1 text-xs text-muted-foreground">{empty}</p>}
    </section>
  );
}

function Row({ title, onClick, children }: { title: string; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" title={title} className="flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left hover:bg-muted" onClick={onClick}>
      {children}
    </button>
  );
}

/** The file's name first, then its folder, so names line up and stay readable when cut off. */
function PathLabel({ path }: { path: string }) {
  const clean = path.replace(/\/$/, "");
  const slash = clean.lastIndexOf("/");
  return (
    <span className="flex min-w-0 flex-1 items-baseline gap-2">
      <span className="shrink-0 truncate">{clean.slice(slash + 1)}</span>
      <span className="min-w-0 truncate text-xs text-muted-foreground">{slash < 0 ? "" : clean.slice(0, slash)}</span>
    </span>
  );
}
