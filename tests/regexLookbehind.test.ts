import { expect, it } from "vitest";

const SOURCES = import.meta.glob<string>("../src/**/*.{js,ts,vue}", {
  query: "?raw",
  import: "default",
  eager: true,
});

// Safari before 16.4 can't parse a lookbehind, so one in any file blanks the app.
it("uses no regex lookbehind", () => {
  const files = Object.keys(SOURCES);
  expect(files.length).toBeGreaterThan(0);
  expect(files.filter((file) => /\(\?<[=!]/.test(SOURCES[file]))).toEqual([]);
});
