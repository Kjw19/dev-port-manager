#!/usr/bin/env node

import { execSync, spawn } from "child_process";
import { existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, "..");

const args = process.argv.slice(2);
const portArg = args.find((a) => a.startsWith("--port=") || a.startsWith("-p="));
const portFlag = args.indexOf("--port") !== -1 ? args[args.indexOf("--port") + 1] : null;
const port = portArg?.split("=")[1] || portFlag || process.env.PORT || "3000";

console.log(`
  ╔══════════════════════════════════════╗
  ║       Dev Port Manager v0.1.0       ║
  ╠══════════════════════════════════════╣
  ║  Starting on http://localhost:${port.toString().padEnd(5)} ║
  ╚══════════════════════════════════════╝
`);

// standalone 빌드가 있으면 그걸 사용, 없으면 next start
const standaloneServer = join(projectRoot, ".next", "standalone", "server.js");
const hasStandalone = existsSync(standaloneServer);

if (hasStandalone) {
  // standalone 모드 실행
  const child = spawn("node", [standaloneServer], {
    cwd: projectRoot,
    env: { ...process.env, PORT: port, HOSTNAME: "0.0.0.0" },
    stdio: "inherit",
  });
  child.on("exit", (code) => process.exit(code ?? 0));
} else {
  // .next 빌드가 없으면 자동 빌드
  const nextBuild = join(projectRoot, ".next");
  if (!existsSync(nextBuild)) {
    console.log("  Building... (first run only)\n");
    execSync("npm run build", { cwd: projectRoot, stdio: "inherit" });
  }

  const child = spawn("npx", ["next", "start", "-p", port], {
    cwd: projectRoot,
    env: { ...process.env, PORT: port },
    stdio: "inherit",
    shell: true,
  });
  child.on("exit", (code) => process.exit(code ?? 0));
}

// Graceful shutdown
process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));
