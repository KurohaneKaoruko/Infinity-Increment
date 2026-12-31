// Assemble from installed, locked sources. No network is used during packaging.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

const read = file => readFileSync(file, "utf8").replace(/\r\n/g, "\n").trim();
const section = (title, body) => "=".repeat(72) + "\n" + title + "\n\n" + body + "\n\n";

export function compilerHost() {
  const info = execFileSync(process.env.RUSTC || "rustc", ["-vV"], { encoding: "utf8", windowsHide: true });
  const host = /^host: (.+)$/m.exec(info)?.[1]?.trim();
  if (!/^x86_64-pc-windows-(gnu|msvc)$/.test(host || "")) throw new Error("Unsupported Windows compiler host: " + host);
  return host;
}

export function windowsNotices(target, loaderPath) {
  const metadata = JSON.parse(execFileSync(process.env.CARGO || "cargo", [
    "metadata", "--manifest-path", "src-tauri/Cargo.toml", "--format-version", "1", "--locked", "--offline",
    "--filter-platform", target, "--features", "custom-protocol",
  ], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, windowsHide: true }));
  const supplements = JSON.parse(read("licenses/supplemental.json"));
  let text = "INFINITY // terminal — Third-party notices\n\n" +
    "This distribution includes the following third-party software and font.\n" +
    "The Rust inventory conservatively includes build tools and transitive packages\n" +
    "from the locked Windows dependency graph; some are not linked into the game.\n" +
    "License alternatives are retained as supplied by their authors.\n\n";

  for (const name of ["solid-js", "break_infinity.js", "pad-end", "seroval", "seroval-plugins"]) {
    const dir = join("node_modules", name);
    const pkg = JSON.parse(read(join(dir, "package.json")));
    text += section(name + " " + pkg.version, read(join(dir, "LICENSE")));
  }
  text += section("JuliaMono (unmodified font)", read("src/ui/fonts/LICENSE.txt"));

  const packages = metadata.packages.filter(p => p.source).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : a.version > b.version ? 1 : 0);
  for (const pkg of packages) {
    if (!pkg.source.startsWith("registry+") || !pkg.license) throw new Error("Review license source: " + pkg.id);
    const dir = dirname(pkg.manifest_path);
    const files = readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile() &&
      /^(licen[sc]e|notice|copying|copyright|unlicense)([._-]|$)/i.test(f.name)).map(f => f.name);
    if (pkg.license_file && !files.includes(pkg.license_file)) files.push(pkg.license_file);
    files.sort();
    let body = "Declared license: " + pkg.license + "\n" +
      "Source: https://crates.io/api/v1/crates/" + pkg.name + "/" + pkg.version + "/download\n";
    if (pkg.repository) body += "Repository: " + pkg.repository + "\n";
    if (pkg.license.includes("MPL-2.0")) body +=
      "The covered source is unmodified. Source Code Form is available from the\n" +
      "versioned source URL above under MPL 2.0; you may obtain and modify it.\n";
    if (!files.length) {
      const extra = supplements.find(s => s.id === pkg.name + "-" + pkg.version);
      if (!extra) throw new Error("Missing license text: " + pkg.name + " " + pkg.version);
      const content = read(join("licenses", extra.file));
      if (content.length < 100) throw new Error("Empty supplemental license: " + extra.id);
      body += "License text source: " + extra.source + "\n\n" + content;
    } else {
      body += "\n" + files.map(file => "--- " + file + " ---\n" + read(join(dir, file))).join("\n\n");
    }
    text += section(pkg.name + " " + pkg.version, body);
  }

  // Pin SDK notices to the wrapper version and verified loader shipped here.
  if (!packages.some(p => p.name === "webview2-com-sys" && p.version === "0.39.1")) {
    throw new Error("Review WebView2 SDK notices after updating webview2-com-sys.");
  }
  if (loaderPath && createHash("sha256").update(readFileSync(loaderPath)).digest("hex") !==
      "86545b66cdb0603bc26b626fb9ad610cb6e71f28d468f5ea66df23b03dda96d5") {
    throw new Error("WebView2 loader changed: verify SDK version and update its notices.");
  }
  text += section("Microsoft.Web.WebView2 SDK 1.0.3800.47", "Source: " +
    "https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47\n\n" +
    read("licenses/WebView2-1.0.3800.47-LICENSE.txt") + "\n\n" + read("licenses/WebView2-1.0.3800.47-NOTICE.txt"));
  return text;
}
