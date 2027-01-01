import { createHash } from "node:crypto";
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { prefixPython, venvBin, venvPython, WINDOWS } from "./platform.js";
import { discoverPythonEnvs, type Deps } from "./python-envs.js";

let base: string;
let poetryHash: string;
let subHash: string;
const pyenvDir = () => path.join(base, "home", ".pyenv", ...(WINDOWS ? ["pyenv-win"] : []), "versions", "3.10.14");
/** Poetry hashes the real path, lower-cased on Windows. */
const poetryHashOf = async (dir: string) => {
  const real = await realpath(dir);
  return createHash("sha256").update(WINDOWS ? real.toLowerCase() : real).digest("base64url").slice(0, 8);
};
const fakePython = async (file: string, version: string) => {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `#!/bin/sh\necho ${version}\n`);
  await chmod(file, 0o755);
};

beforeAll(async () => {
  base = await mkdtemp(path.join(tmpdir(), "ide-py-"));
  const root = path.join(base, "My Shop");
  await fakePython(venvPython(path.join(root, ".venv")), "3.12.4");
  await writeFile(path.join(root, ".venv", "pyvenv.cfg"), "home = /usr/bin\nuv = 0.5.0\n");
  await fakePython(venvPython(path.join(root, "backend", "venv")), "3.11.9");
  await writeFile(path.join(root, "backend", "venv", "pyvenv.cfg"), "home = /usr/bin\n");
  await fakePython(venvPython(path.join(root, "node_modules", "x", "venv")), "3.0.0");
  await writeFile(path.join(root, "node_modules", "x", "venv", "pyvenv.cfg"), "");
  await fakePython(prefixPython(pyenvDir()), "3.10.14");
  // Named after the pyproject name, not the folder; matched by Poetry's hash of the real path.
  poetryHash = await poetryHashOf(root);
  await fakePython(venvPython(path.join(base, "home", ".cache", "pypoetry", "virtualenvs", `shop-api-${poetryHash}-py3.12`)), "3.12.1");
  await writeFile(path.join(root, "backend", "pyproject.toml"), "");
  subHash = await poetryHashOf(path.join(root, "backend"));
  await fakePython(venvPython(path.join(base, "home", ".cache", "pypoetry", "virtualenvs", `api-${subHash}-py3.11`)), "3.11.2");
  await fakePython(venvPython(path.join(base, "home", ".cache", "pypoetry", "virtualenvs", "my-shop-AbC12345-py3.12")), "3.12.1");
  await fakePython(prefixPython(path.join(base, "conda", "envs", "ml")), "3.9.18");
  await fakePython(path.join(base, "bin", "python3"), "3.13.0");
  await fakePython(path.join(base, "bin", "broken"), "not-a-version");
});
afterAll(() => rm(base, { recursive: true, force: true }));

it("finds workspace venvs first, then conda, pyenv, this project's poetry env, and PATH", async () => {
  const root = path.join(base, "My Shop");
  const deps: Deps = {
    home: path.join(base, "home"),
    find: async (name) => (name === "python3" ? path.join(base, "bin", "python3") : name === "conda" ? "/fake/conda" : null),
    exec: async (cmd, args) => {
      if (cmd === "/fake/conda") return { code: 0, stdout: JSON.stringify({ envs: [path.join(base, "conda", "envs", "ml")] }) };
      // The fakes are shell scripts, which Windows cannot run: read what they would print.
      if (WINDOWS) return { code: 0, stdout: /echo (.*)/.exec(await readFile(cmd, "utf8"))![1]! };
      const { run } = await import("./run.js");
      return run(cmd, args, { cwd: base });
    },
  };
  const envs = await discoverPythonEnvs(root, deps);
  expect(envs.map((e) => [e.kind, e.name, e.version, e.local])).toEqual([
    ["uv", ".venv", "3.12.4", true],
    ["venv", "backend/venv", "3.11.9", true],
    ["conda", "conda: ml", "3.9.18", false],
    ["pyenv", "pyenv: 3.10.14", "3.10.14", false],
    ["poetry", `poetry: shop-api-${poetryHash}-py3.12`, "3.12.1", false],
    ["poetry", `poetry: api-${subHash}-py3.11`, "3.11.2", false],
    ["system", `system: ${path.join(base, "bin", "python3")}`, "3.13.0", false],
  ]);
  if (WINDOWS) {
    const venv = path.join(root, ".venv");
    expect(envs[0]!.activate).toBe(`$env:VIRTUAL_ENV='${venv}'; $env:PATH='${venvBin(venv)};'+$env:PATH`);
    expect(envs.find((e) => e.kind === "conda")!.activate).toContain(path.join("ml", "Scripts"));
    return;
  }
  expect(envs[0]!.activate).toBe(`source '${path.join(root, ".venv", "bin", "activate")}'`);
  expect(envs.find((e) => e.kind === "conda")!.activate).toMatch(/^conda activate '/);
  expect(envs.find((e) => e.kind === "pyenv")!.activate).toBe(`export PATH='${path.join(base, "home", ".pyenv", "versions", "3.10.14", "bin")}':"$PATH"`);
});
