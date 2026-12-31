import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
import { viteSingleFile } from "vite-plugin-singlefile";

// Vitest loads this same config, and solid-refresh (the HMR wrapper) cannot
// resolve its virtual module under the test runner — so hot reload is turned
// off there. Dev and build are unaffected.
const isTest = !!process.env.VITEST;

// Distribute the license texts even in the one-file browser and Toy builds.
function notices() {
  const files = ["solid-js", "break_infinity.js", "pad-end", "seroval", "seroval-plugins"]
    .map(name => [name, "node_modules/" + name + "/LICENSE"]);
  files.push(["JuliaMono", "src/ui/fonts/LICENSE.txt"]);
  return files.map(([name, path]) => name + "\n" + readFileSync(path!, "utf8").trim()).join("\n\n");
}

export default defineConfig(({ mode }) => {
  const packaged = mode === "toy" || mode === "desktop";
  return {
    base: "./",
    define: { "import.meta.env.THIRD_PARTY_NOTICES": JSON.stringify(notices()) },
    publicDir: packaged ? false : "public",
    server: { watch: { ignored: ["**/src-tauri/**", "**/release/**", "**/output/**"] } },
    plugins: [
      solid({ hot: !isTest }),
      packaged && {
        name: "standalone-entry",
        transformIndexHtml: {
          order: "pre",
          handler: html => html.replace(/<link rel="manifest"[^>]*>/, ""),
        },
      },
      viteSingleFile(),
    ],
    build: {
      target: mode === "toy" ? "es2020" : "es2022",
      outDir: packaged ? "release/" + mode : "dist",
      modulePreload: false,
    },
  };
});
