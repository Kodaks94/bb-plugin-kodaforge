import { expect, it } from "vitest";
import { fromFileUri, relativeTo, toFileUri } from "./file-uri.js";

it("round-trips paths on macOS and Linux", () => {
  const root = "/home/me/my app";
  expect(toFileUri(root, "src/a#b.ts")).toBe("file:///home/me/my%20app/src/a%23b.ts");
  expect(fromFileUri(root, toFileUri(root, "src/a#b.ts"))).toBe("src/a#b.ts");
  expect(fromFileUri(root, "file:///home/me/other/x.ts")).toBeNull();
  expect(relativeTo(root, "/Home/me/my app/x")).toBeNull();
  // A backslash is an ordinary character in a file name there.
  expect(relativeTo("/w", "/w/a\\b")).toBe("a\\b");
});

it("round-trips Windows paths, whatever case and form the server answers in", () => {
  const root = "C:\\Users\\Me\\app";
  expect(toFileUri(root, "src/a.ts")).toBe("file:///C%3A/Users/Me/app/src/a.ts");
  expect(fromFileUri(root, toFileUri(root, "src/a.ts"))).toBe("src/a.ts");
  expect(fromFileUri(root, "file:///c:/users/me/app/src/A.ts")).toBe("src/A.ts");
  expect(relativeTo(root, "c:\\Users\\Me\\app\\src\\main.py")).toBe("src/main.py");
  expect(relativeTo(root, "C:\\Users\\Me\\app2\\x")).toBeNull();
});

it("handles a network share", () => {
  const root = "\\\\nas\\code\\app";
  expect(toFileUri(root, "a.ts")).toBe("file://nas/code/app/a.ts");
  expect(fromFileUri(root, "file://nas/code/app/a.ts")).toBe("a.ts");
});
