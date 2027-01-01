// What differs between Windows and the rest on the host: where virtual environments
// keep their programs, what executables are called, and how a process tree is ended.
import { spawn as spawnPlain, type ChildProcess } from "node:child_process";
import path from "node:path";

export const WINDOWS = process.platform === "win32";

/** The folder a virtual environment keeps its programs in. */
export const venvBin = (dir: string, windows = WINDOWS) => path.join(dir, windows ? "Scripts" : "bin");

export const venvPython = (dir: string, windows = WINDOWS) => path.join(venvBin(dir, windows), windows ? "python.exe" : "python");

/** Conda and pyenv-win keep python.exe at the top of the environment on Windows. */
export const prefixPython = (dir: string, windows = WINDOWS) => (windows ? path.join(dir, "python.exe") : path.join(dir, "bin", "python"));

/** File names a program can have on disk. Windows has no extensionless executables. */
export const executableNames = (name: string, windows = WINDOWS) => (windows ? [`${name}.exe`, `${name}.cmd`, `${name}.bat`] : [name]);

/** End a program and everything it started. Windows wrappers (.cmd) would otherwise leave the real one running. */
export function killTree(child: Pick<ChildProcess, "pid" | "kill">, signal?: NodeJS.Signals): void {
  if (WINDOWS && child.pid !== undefined) {
    const killer = spawnPlain("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    killer.on("error", () => child.kill(signal));
    return;
  }
  child.kill(signal);
}
