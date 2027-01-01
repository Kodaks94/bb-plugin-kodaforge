// Projects on BB's home screen: what state each one is in, and one click into KodaForge.
import { useEffect, useState } from "react";
import { experimental_useSidebarThreads, useBbNavigate, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract, WorkspaceOption } from "../server";
import { Icon } from "@/components/ui/icon";
import { useHues } from "./colors";
import { ago } from "./Overview";

interface Project {
  option: WorkspaceOption;
  root: string | null;
  missing: boolean;
  branch: string | null;
  changes: number | null;
  lastCommit: number | null;
}

const MAX_PROJECTS = 8;

export function HomeProjects({ panelPath }: { panelPath: string }) {
  const rpc = useRpc<typeof rpcContract>();
  const navigate = useBbNavigate();
  const hues = useHues();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const { threads } = experimental_useSidebarThreads();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { workspaces } = await rpc.call("workspaces", null);
      const options = workspaces.filter((w) => w.kind === "project" && w.sublabel !== "personal files").slice(0, MAX_PROJECTS);
      const blank = (option: WorkspaceOption): Project => ({ option, root: null, missing: false, branch: null, changes: null, lastCommit: null });
      if (!cancelled) setProjects((current) => current ?? options.map(blank));
      // Each project fills in as it answers; a slow or missing one never holds up the rest.
      for (const option of options) {
        const scope = option.ref;
        void Promise.all([
          rpc.call("resolve", { scope }).catch(() => null),
          rpc.call("gitStatus", { scope }).catch(() => null),
          rpc.call("scmLog", { scope }).catch(() => null),
        ]).then(([resolved, git, log]) => {
          if (cancelled) return;
          const next: Project = {
            option,
            root: resolved?.root ?? null,
            missing: git?.missing === true,
            branch: git?.branch ?? null,
            changes: git?.isRepo ? git.entries.length : null,
            lastCommit: log?.commits[0]?.at ?? null,
          };
          setProjects((current) => [...(current ?? [])].map((p) => (p.option.projectId === option.projectId ? next : p)));
        });
      }
    };
    load().catch(() => !cancelled && setProjects([]));
    return () => {
      cancelled = true;
    };
  }, [rpc]);

  if (projects === null || projects.length === 0) return null;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border text-[13px]" aria-label="Projects">
      {projects.map(({ option, root, missing, branch, changes, lastCommit }) => {
        const mine = threads.filter((t) => t.projectId === option.projectId && !t.isHidden);
        const unread = mine.filter((t) => t.isUnread).length;
        return (
          <li key={option.projectId}>
            <button
              type="button"
              title={root ?? option.label}
              className="flex w-full min-w-0 items-center gap-3 px-3 py-2 text-left hover:bg-muted/60"
              onClick={() => navigate.toPluginPanel(panelPath, { subPath: `${option.ref.kind}/${option.ref.id}` })}
            >
              <Icon name="Folder" className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{option.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{missing ? `Folder not found: ${root ?? ""}` : (root ?? " ")}</span>
              </span>
              <span className="flex shrink-0 items-center gap-4 text-xs tabular-nums text-muted-foreground">
                {missing ? <span style={{ color: hues.red }}>missing</span> : null}
                {unread > 0 ? <span style={{ color: hues.blue }}>{unread} unread</span> : mine.length > 0 ? <span>{mine.length} thread{mine.length === 1 ? "" : "s"}</span> : null}
                {changes !== null && changes > 0 ? <span style={{ color: hues.yellow }}>{changes} changed</span> : null}
                {branch !== null ? (
                  <span className="flex max-w-32 items-center gap-1">
                    <Icon name="GitBranch" className="size-3 shrink-0" />
                    <span className="truncate">{branch}</span>
                  </span>
                ) : null}
                <span className="w-8 text-right">{lastCommit === null ? "" : ago(lastCommit)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
