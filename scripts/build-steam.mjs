// Stage a Windows depot without Steam credentials, steam_appid.txt or an installer.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compilerHost, windowsNotices } from "./third-party-notices.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
if (process.platform !== "win32" || process.arch !== "x64") throw new Error("Run this target on Windows x64.");
const binary = "infinity.exe";
const loader = "WebView2Loader.dll";
const notices = "THIRD-PARTY-NOTICES.txt";
const dir = resolve("release/steam/windows");
const output = resolve(process.env.CARGO_TARGET_DIR || "src-tauri/target", "release");
const cargo = process.env.CARGO || "cargo";
const run = (exe, args) => execFileSync(exe, args, { stdio: "inherit", windowsHide: true });
const digest = file => createHash("sha256").update(readFileSync(file)).digest("hex");
const settings = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const manifest = resolve("release/steam/windows-manifest.json");

if (!process.argv.includes("--check")) {
  if (!process.argv.includes("--stage-only")) {
    run(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", "desktop"]);
    run(cargo, ["build", "--manifest-path", "src-tauri/Cargo.toml", "--locked", "--release", "--bin", "infinity",
      "--features", "custom-protocol", "--jobs", process.env.CARGO_BUILD_JOBS || "3"]);
  }
  const files = [binary];
  // MinGW loads this DLL dynamically. MSVC commonly links the loader statically.
  if (readFileSync(join(output, binary)).includes(loader)) files.push(loader);
  const target = compilerHost();
  const licenseText = windowsNotices(target, files.includes(loader) ? join(output, loader) : null);
  files.push(notices);
  mkdirSync(dir, { recursive: true });
  const unwanted = readdirSync(dir).filter(file => !files.includes(file));
  if (unwanted.length) throw new Error('Unrecognized files in depot: ' + unwanted.join(", "));
  for (const file of files) {
    if (file === notices) writeFileSync(join(dir, file), licenseText);
    else copyFileSync(join(output, file), join(dir, file));
  }
  writeFileSync(manifest, JSON.stringify({
    version: settings.version, entry: binary, target, webview: "WebView2",
    files: files.map(file => ({ name: file, bytes: statSync(join(dir, file)).size, sha256: digest(join(dir, file)) })),
  }, null, 2) + "\n");
}

const { files, entry, version } = JSON.parse(readFileSync(manifest, "utf8"));
const contents = readdirSync(dir);
if (version !== settings.version || entry !== binary || !contents.includes(binary) || contents.length !== files.length ||
    !contents.includes(notices) || contents.some(name => ![binary, loader, notices].includes(name) || !files.some(file => file.name === name &&
      file.sha256 === digest(join(dir, name)) && file.bytes === statSync(join(dir, name)).size && file.bytes > 0))) {
  throw new Error("The staged depot differs from its manifest.");
}
if (readFileSync(join(dir, binary)).includes(loader) && !existsSync(join(dir, loader))) throw new Error("Missing " + loader);
console.log("Verified Windows depot", dir, files.map(f => f.name));
