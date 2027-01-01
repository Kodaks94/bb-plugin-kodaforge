import { expect, it } from "vitest";
import { addRecent, parseRecent, RECENT_LIMIT } from "./recent-files.js";

it("keeps the newest files first, once each, up to the limit", () => {
  expect(addRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
  const many = Array.from({ length: 20 }, (_, i) => String(i)).reduce<string[]>(addRecent, []);
  expect(many).toHaveLength(RECENT_LIMIT);
  expect(many[0]).toBe("19");
});

it("survives a damaged stored list", () => {
  expect(parseRecent("{bad")).toEqual([]);
  expect(parseRecent('{"a":1}')).toEqual([]);
  expect(parseRecent('["a",1,null]')).toEqual(["a"]);
});
