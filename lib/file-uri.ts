// file:// addresses for workspace files, as language servers and debuggers write
// them, on both kinds of machine ("/home/me/app" and "C:\\Users\\me\\app").
const slashes = (path: string) => path.replace(/\\/g, "/");
const isWindows = (root: string) => /^(?:[A-Za-z]:[\\/]|\\\\)/.test(root);
const baseOf = (root: string) => (isWindows(root) ? slashes(root) : root).replace(/\/+$/, "");

/** An absolute path as workspace-relative, or null when it is outside. Windows ignores case. */
export function relativeTo(root: string, absolute: string): string | null {
  const windows = isWindows(root);
  const base = `${baseOf(root)}/`;
  const path = windows ? slashes(absolute) : absolute;
  const inside = windows ? path.toLowerCase().startsWith(base.toLowerCase()) : path.startsWith(base);
  return inside ? path.slice(base.length) : null;
}

/** file:// URI for a workspace-relative path, and back. */
export function toFileUri(root: string, path: string): string {
  const absolute = `${baseOf(root)}/${path}`;
  const encoded = absolute.split("/").map(encodeURIComponent).join("/");
  if (absolute.startsWith("//")) return `file:${encoded}`; // a network share: file://server/share
  return `file://${absolute.startsWith("/") ? "" : "/"}${encoded}`;
}

export function fromFileUri(root: string, uri: string): string | null {
  if (!uri.startsWith("file://")) return null;
  const path = decodeURIComponent(uri.slice("file://".length));
  if (!isWindows(root)) return relativeTo(root, path);
  return relativeTo(root, /^\/[A-Za-z]:/.test(path) ? path.slice(1) : `//${path}`);
}
