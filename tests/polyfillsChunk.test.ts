// @vitest-environment node
import { build, loadConfigFromFile, type Rolldown } from "vite";
import { expect, it } from "vitest";

// main.ts in short: the polyfills, then a package with a chunk of its own
const FILES: Record<string, string> = {
  "/main.ts": 'import "@/polyfills"; import "/node_modules/marked/index.js";',
  "/node_modules/marked/index.js": 'console.log("marked");',
};

// The chunks a file imports run before the code in the file itself, so a
// polyfill inside main.ts's own chunk comes too late for all of them.
it("loads the polyfills before every other chunk", async () => {
  const { config } = (await loadConfigFromFile({
    command: "build",
    mode: "production",
  }))!;
  const { output } = (await build({
    configFile: false,
    logLevel: "silent",
    resolve: config.resolve,
    plugins: [
      {
        name: "files",
        enforce: "pre",
        resolveId: (id) => (id in FILES ? id : undefined),
        load: (id) => FILES[id],
      },
    ],
    build: {
      write: false,
      rollupOptions: {
        input: "/main.ts",
        output: config.build?.rollupOptions?.output,
      },
    },
  })) as Rolldown.RolldownOutput;

  const main = output[0];
  expect(main.isEntry).toBe(true);
  expect(main.imports).toEqual([
    expect.stringContaining("polyfills"),
    expect.stringContaining("marked"),
  ]);
});
