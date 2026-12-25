#!/usr/bin/env node
/** Compile the editor's Rust code to WebAssembly for the web app, into web-public/engine.wasm. */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, statSync } from "node:fs";

const target = "wasm32-wasip1";
const build = spawnSync("cargo", ["build", "--release", "--locked", "--manifest-path", "src-web/Cargo.toml",
  "--target", target], { stdio: "inherit" });
if (build.status !== 0) {
  console.error(`Could not build the web engine. If the target is missing, run: rustup target add ${target}`);
  process.exit(build.status ?? 1);
}
mkdirSync("web-public", { recursive: true });
copyFileSync(`src-web/target/${target}/release/essentials_studio_web.wasm`, "web-public/engine.wasm");
console.log(`web-public/engine.wasm: ${(statSync("web-public/engine.wasm").size / 1e6).toFixed(1)} MB`);
