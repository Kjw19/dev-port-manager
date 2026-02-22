import { exec } from "child_process";
import { promisify } from "util";
import { readFile } from "fs/promises";
import { join, dirname, basename } from "path";
import os from "os";

const execAsync = promisify(exec);
const platform = os.platform(); // "darwin" | "win32" | "linux"

// 프로세스의 작업 디렉토리(cwd) 가져오기
async function getProcessCwdRaw(pid: number): Promise<string> {
  try {
    if (platform === "darwin") {
      // macOS: lsof 표준 출력에서 NAME 칼럼 추출
      const { stdout } = await execAsync(
        `lsof -a -p ${pid} -d cwd -F n 2>/dev/null`
      );
      for (const line of stdout.split("\n")) {
        if (line.startsWith("n") && line.length > 1) {
          return line.slice(1);
        }
      }
    } else if (platform === "linux") {
      const { stdout } = await execAsync(
        `readlink /proc/${pid}/cwd 2>/dev/null || true`
      );
      return stdout.trim();
    } else {
      const { stdout } = await execAsync(
        `wmic process where ProcessId=${pid} get ExecutablePath /format:csv 2>nul`
      );
      const lines = stdout.trim().split("\n").filter(Boolean);
      if (lines.length >= 2) {
        const parts = lines[1].split(",");
        return parts[parts.length - 1]?.trim() || "";
      }
    }
  } catch {}
  return "";
}

// PPID 가져오기
async function getParentPid(pid: number): Promise<number | null> {
  try {
    if (platform === "win32") {
      const { stdout } = await execAsync(
        `wmic process where ProcessId=${pid} get ParentProcessId /format:csv 2>nul`
      );
      const lines = stdout.trim().split("\n").filter(Boolean);
      if (lines.length >= 2) {
        const val = parseInt(lines[1].split(",").pop()?.trim() || "");
        return isNaN(val) ? null : val;
      }
    } else {
      const { stdout } = await execAsync(
        `ps -p ${pid} -o ppid= 2>/dev/null || true`
      );
      const val = parseInt(stdout.trim());
      return isNaN(val) ? null : val;
    }
  } catch {}
  return null;
}

// cwd가 "/"이면 부모 프로세스 체인을 따라가며 실제 프로젝트 경로 탐색
async function getProcessCwd(pid: number): Promise<string> {
  let currentPid: number | null = pid;
  const visited = new Set<number>();

  while (currentPid && !visited.has(currentPid) && visited.size < 5) {
    visited.add(currentPid);
    const cwd = await getProcessCwdRaw(currentPid);

    // 유효한 프로젝트 경로인지 확인 (/, /usr, /var 등은 제외)
    if (cwd && cwd !== "/" && !cwd.startsWith("/usr") && !cwd.startsWith("/var") && !cwd.startsWith("/tmp")) {
      return cwd;
    }

    currentPid = await getParentPid(currentPid);
  }

  // 부모까지 다 탐색해도 못 찾으면 원래 프로세스의 cwd 반환
  return await getProcessCwdRaw(pid);
}

// 프로세스의 풀 커맨드 가져오기
async function getProcessFullCommand(pid: number): Promise<string> {
  try {
    if (platform === "win32") {
      const { stdout } = await execAsync(
        `wmic process where ProcessId=${pid} get CommandLine /format:csv 2>nul`
      );
      const lines = stdout.trim().split("\n").filter(Boolean);
      if (lines.length >= 2) {
        const parts = lines[1].split(",");
        return parts.slice(1).join(",").trim();
      }
    } else {
      // -ww 옵션으로 전체 커맨드 표시
      const { stdout } = await execAsync(
        `ps -p ${pid} -o args= -ww 2>/dev/null || ps -p ${pid} -o command= 2>/dev/null || true`
      );
      return stdout.trim();
    }
  } catch {}
  return "";
}

// 디렉토리에서 프로젝트명 추출 (package.json, Cargo.toml, go.mod 등)
async function detectProjectName(dir: string): Promise<string> {
  if (!dir || dir === "/") return "";

  // package.json (Node.js)
  try {
    const pkg = JSON.parse(await readFile(join(dir, "package.json"), "utf-8"));
    if (pkg.name) return pkg.name;
  } catch {}

  // Cargo.toml (Rust)
  try {
    const cargo = await readFile(join(dir, "Cargo.toml"), "utf-8");
    const nameMatch = cargo.match(/^name\s*=\s*"(.+)"/m);
    if (nameMatch) return nameMatch[1];
  } catch {}

  // go.mod (Go)
  try {
    const gomod = await readFile(join(dir, "go.mod"), "utf-8");
    const modMatch = gomod.match(/^module\s+(.+)/m);
    if (modMatch) return modMatch[1].split("/").pop() || modMatch[1];
  } catch {}

  // pyproject.toml (Python)
  try {
    const pyproject = await readFile(join(dir, "pyproject.toml"), "utf-8");
    const nameMatch = pyproject.match(/^name\s*=\s*"(.+)"/m);
    if (nameMatch) return nameMatch[1];
  } catch {}

  // setup.py, manage.py 등이 있으면 폴더명 사용
  try {
    const { stdout } = await execAsync(
      platform === "win32"
        ? `dir /b "${dir}" 2>nul`
        : `ls "${dir}" 2>/dev/null`
    );
    const files = stdout.trim().split("\n");
    if (
      files.some((f) =>
        ["manage.py", "setup.py", "pom.xml", "build.gradle", "composer.json", "Gemfile"].includes(f.trim())
      )
    ) {
      return basename(dir);
    }
  } catch {}

  // 부모 디렉토리에서도 탐색 (src/ 같은 하위에서 실행 중일 수 있음)
  const parent = dirname(dir);
  if (parent !== dir && parent !== "/") {
    try {
      const pkg = JSON.parse(
        await readFile(join(parent, "package.json"), "utf-8")
      );
      if (pkg.name) return pkg.name;
    } catch {}
  }

  return basename(dir) || "";
}

// 프로세스 리소스 정보 가져오기 (CPU, 메모리, 상태, 실행시간)
async function getProcessStats(pid: number): Promise<{
  cpu: number;
  memory: number;
  memoryMB: number;
  status: string;
  uptime: string;
}> {
  try {
    if (platform === "win32") {
      const { stdout } = await execAsync(
        `wmic process where ProcessId=${pid} get WorkingSetSize /format:csv 2>nul`
      );
      const lines = stdout.trim().split("\n").filter(Boolean);
      let memMB = 0;
      if (lines.length >= 2) {
        memMB = parseInt(lines[1].split(",").pop()?.trim() || "0") / 1024 / 1024;
      }
      return { cpu: 0, memory: 0, memoryMB: Math.round(memMB * 10) / 10, status: "running", uptime: "" };
    }

    const { stdout } = await execAsync(
      `ps -p ${pid} -o pcpu=,pmem=,rss=,stat=,etime= 2>/dev/null || true`
    );
    const parts = stdout.trim().split(/\s+/);
    if (parts.length < 5) return { cpu: 0, memory: 0, memoryMB: 0, status: "unknown", uptime: "" };

    const cpu = parseFloat(parts[0]) || 0;
    const memory = parseFloat(parts[1]) || 0;
    const rssKB = parseInt(parts[2]) || 0;
    const stat = parts[3] || "";
    const etime = parts[4] || "";

    // 상태 코드 해석
    const statusMap: Record<string, string> = {
      R: "running",
      S: "sleeping",
      D: "disk-wait",
      T: "stopped",
      Z: "zombie",
      I: "idle",
      U: "uninterruptible",
    };
    const status = statusMap[stat.charAt(0)] || stat;

    return {
      cpu: Math.round(cpu * 10) / 10,
      memory: Math.round(memory * 10) / 10,
      memoryMB: Math.round((rssKB / 1024) * 10) / 10,
      status,
      uptime: etime,
    };
  } catch {
    return { cpu: 0, memory: 0, memoryMB: 0, status: "unknown", uptime: "" };
  }
}

// 포트 목록에 프로젝트 정보 + 리소스 정보 추가
async function enrichPortsWithProjectInfo(
  ports: PortInfo[]
): Promise<PortInfo[]> {
  const uniquePids = [...new Set(ports.map((p) => p.pid))];

  const infoMap = new Map<
    number,
    {
      fullCommand: string;
      cwd: string;
      projectName: string;
      cpu: number;
      memory: number;
      memoryMB: number;
      status: string;
      uptime: string;
    }
  >();

  await Promise.all(
    uniquePids.map(async (pid) => {
      const [fullCommand, cwd, stats] = await Promise.all([
        getProcessFullCommand(pid),
        getProcessCwd(pid),
        getProcessStats(pid),
      ]);
      const projectName = await detectProjectName(cwd);
      infoMap.set(pid, { fullCommand, cwd, projectName, ...stats });
    })
  );

  return ports.map((port) => {
    const info = infoMap.get(port.pid);
    if (info) {
      return {
        ...port,
        fullCommand: info.fullCommand,
        cwd: info.cwd,
        projectName: info.projectName,
        cpu: info.cpu,
        memory: info.memory,
        memoryMB: info.memoryMB,
        status: info.status,
        uptime: info.uptime,
      };
    }
    return port;
  });
}

export interface PortInfo {
  pid: number;
  command: string;
  user: string;
  port: number;
  protocol: string;
  type: "process" | "docker";
  address: string;
  fullCommand?: string;
  cwd?: string;
  projectName?: string;
  cpu?: number;
  memory?: number;
  memoryMB?: number;
  uptime?: string;
  status?: string;
  containerName?: string;
  containerId?: string;
  containerImage?: string;
}

export interface DockerContainer {
  id: string;
  name: string;
  image: string;
  status: string;
  state: string;
  ports: string;
  created: string;
}

// ── macOS / Linux: lsof 기반 ──
async function scanPortsUnix(): Promise<PortInfo[]> {
  const { stdout } = await execAsync(
    "lsof -i -P -n -sTCP:LISTEN 2>/dev/null || true"
  );
  const lines = stdout.trim().split("\n").slice(1);

  const ports: PortInfo[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 9) continue;

    const command = parts[0];
    const pid = parseInt(parts[1]);
    const user = parts[2];
    const name = parts[8];

    const portMatch = name.match(/:(\d+)$/);
    if (!portMatch) continue;

    const port = parseInt(portMatch[1]);
    const address = name.replace(`:${port}`, "") || "*";
    const key = `${pid}-${port}`;

    if (seen.has(key)) continue;
    seen.add(key);

    ports.push({
      pid,
      command,
      user,
      port,
      protocol: "TCP",
      type: "process",
      address,
    });
  }

  return ports;
}

// ── Windows: netstat + tasklist 기반 ──
async function scanPortsWindows(): Promise<PortInfo[]> {
  const { stdout } = await execAsync(
    'netstat -ano -p TCP | findstr "LISTENING"'
  );
  const lines = stdout.trim().split("\n");

  const ports: PortInfo[] = [];
  const seen = new Set<string>();
  const pidNames = new Map<number, string>();

  // tasklist로 PID → 프로세스명 매핑
  try {
    const { stdout: taskOut } = await execAsync(
      'tasklist /fo csv /nh'
    );
    for (const line of taskOut.trim().split("\n")) {
      const match = line.match(/"([^"]+)","(\d+)"/);
      if (match) {
        pidNames.set(parseInt(match[2]), match[1]);
      }
    }
  } catch {
    // tasklist 실패해도 계속 진행
  }

  for (const line of lines) {
    // TCP    0.0.0.0:3000    0.0.0.0:0    LISTENING    12345
    const parts = line.trim().split(/\s+/);
    if (parts.length < 5) continue;

    const localAddr = parts[1];
    const pid = parseInt(parts[4]);

    const portMatch = localAddr.match(/:(\d+)$/);
    if (!portMatch) continue;

    const port = parseInt(portMatch[1]);
    const address = localAddr.replace(`:${port}`, "") || "*";
    const key = `${pid}-${port}`;

    if (seen.has(key)) continue;
    seen.add(key);

    ports.push({
      pid,
      command: pidNames.get(pid) || `PID:${pid}`,
      user: os.userInfo().username,
      port,
      protocol: "TCP",
      type: "process",
      address,
    });
  }

  return ports;
}

export async function scanPorts(): Promise<PortInfo[]> {
  try {
    const ports =
      platform === "win32"
        ? await scanPortsWindows()
        : await scanPortsUnix();

    const sorted = ports.sort((a, b) => a.port - b.port);
    return enrichPortsWithProjectInfo(sorted);
  } catch {
    return [];
  }
}

export async function getProcessDetail(
  pid: number
): Promise<{ cmd: string; cpu: string; mem: string; startTime: string }> {
  try {
    if (platform === "win32") {
      const { stdout } = await execAsync(
        `wmic process where ProcessId=${pid} get CommandLine,WorkingSetSize /format:csv 2>nul || echo ""`
      );
      const lines = stdout.trim().split("\n").filter(Boolean);
      if (lines.length < 2)
        return { cmd: "", cpu: "0", mem: "0", startTime: "" };
      return { cmd: lines[1] || "", cpu: "0", mem: "0", startTime: "" };
    }

    const { stdout: cmdOut } = await execAsync(
      `ps -p ${pid} -o command= 2>/dev/null || true`
    );
    const { stdout: cpuOut } = await execAsync(
      `ps -p ${pid} -o pcpu= 2>/dev/null || true`
    );
    const { stdout: memOut } = await execAsync(
      `ps -p ${pid} -o pmem= 2>/dev/null || true`
    );
    const { stdout: startOut } = await execAsync(
      `ps -p ${pid} -o lstart= 2>/dev/null || true`
    );

    return {
      cmd: cmdOut.trim(),
      cpu: cpuOut.trim(),
      mem: memOut.trim(),
      startTime: startOut.trim(),
    };
  } catch {
    return { cmd: "", cpu: "0", mem: "0", startTime: "" };
  }
}

export async function scanDockerContainers(): Promise<DockerContainer[]> {
  try {
    // docker 명령어는 macOS/Windows/Linux 모두 동일
    const { stdout } = await execAsync(
      `docker ps -a --format '{"id":"{{.ID}}","name":"{{.Names}}","image":"{{.Image}}","status":"{{.Status}}","state":"{{.State}}","ports":"{{.Ports}}","created":"{{.CreatedAt}}"}' 2>/dev/null || echo ""`
    );

    if (!stdout.trim()) return [];

    return stdout
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}

// 시스템 전체 리소스 현황
export async function getSystemStats(): Promise<{
  cpuUsage: number;
  totalMemoryGB: number;
  usedMemoryGB: number;
  memoryUsage: number;
  platform: string;
}> {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  let cpuUsage = 0;
  try {
    if (platform === "darwin" || platform === "linux") {
      const { stdout } = await execAsync(
        `ps -A -o pcpu= 2>/dev/null | awk '{s+=$1} END {print s}'`
      );
      const cpuCount = os.cpus().length;
      cpuUsage = Math.round((parseFloat(stdout.trim()) / cpuCount) * 10) / 10;
    }
  } catch {}

  return {
    cpuUsage,
    totalMemoryGB: Math.round((totalMem / 1024 / 1024 / 1024) * 10) / 10,
    usedMemoryGB: Math.round((usedMem / 1024 / 1024 / 1024) * 10) / 10,
    memoryUsage: Math.round((usedMem / totalMem) * 1000) / 10,
    platform,
  };
}

export async function isDockerAvailable(): Promise<boolean> {
  try {
    const nullDev = platform === "win32" ? "2>nul" : "2>/dev/null";
    await execAsync(`docker info ${nullDev}`);
    return true;
  } catch {
    return false;
  }
}

export async function killProcess(
  pid: number
): Promise<{ success: boolean; message: string }> {
  try {
    if (platform === "win32") {
      await execAsync(`taskkill /PID ${pid} /F`);
    } else {
      try {
        await execAsync(`kill ${pid}`);
      } catch {
        await execAsync(`kill -9 ${pid}`);
      }
    }
    return { success: true, message: `프로세스 ${pid} 종료됨` };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { success: false, message: `프로세스 종료 실패: ${msg}` };
  }
}

export async function killPort(
  port: number
): Promise<{ success: boolean; message: string }> {
  try {
    if (platform === "win32") {
      const { stdout } = await execAsync(
        `netstat -ano | findstr ":${port}" | findstr "LISTENING"`
      );
      const pids = new Set<string>();
      for (const line of stdout.trim().split("\n")) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 5) pids.add(parts[4]);
      }
      for (const pid of pids) {
        await execAsync(`taskkill /PID ${pid} /F`);
      }
      return {
        success: true,
        message: `포트 ${port} 해제 (${pids.size}개 프로세스 종료)`,
      };
    }

    const { stdout } = await execAsync(`lsof -ti :${port}`);
    const pids = stdout.trim().split("\n").filter(Boolean);
    for (const pid of pids) {
      await execAsync(`kill ${pid}`);
    }
    return {
      success: true,
      message: `포트 ${port} 해제 (${pids.length}개 프로세스 종료)`,
    };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { success: false, message: `포트 해제 실패: ${msg}` };
  }
}

// 프로젝트 타입을 감지해서 적절한 재시작 커맨드를 생성
async function buildRestartCommand(
  fullCommand: string,
  cwd: string,
  oldPort: number,
  newPort: number
): Promise<string | null> {
  const cmd = fullCommand.toLowerCase();

  // ── JavaScript / TypeScript 프레임워크 ──

  // Next.js
  if (cmd.includes("next")) {
    try {
      const pkg = JSON.parse(await readFile(join(cwd, "package.json"), "utf-8"));
      if (pkg.scripts?.dev?.includes("next")) {
        return `PORT=${newPort} npm run dev`;
      }
    } catch {}
    return `npx next dev -p ${newPort}`;
  }

  // Nuxt.js
  if (cmd.includes("nuxt") || cmd.includes(".nuxt")) {
    return `PORT=${newPort} npx nuxi dev`;
  }

  // Vite (React, Vue, Svelte 등)
  if (cmd.includes("vite")) {
    try {
      const pkg = JSON.parse(await readFile(join(cwd, "package.json"), "utf-8"));
      if (pkg.scripts?.dev?.includes("vite")) {
        return `npm run dev -- --port ${newPort}`;
      }
    } catch {}
    return `npx vite --port ${newPort}`;
  }

  // Angular CLI
  if (cmd.includes("ng ") || cmd.includes("angular")) {
    return `npx ng serve --port ${newPort}`;
  }

  // Create React App (react-scripts)
  if (cmd.includes("react-scripts")) {
    return `PORT=${newPort} npx react-scripts start`;
  }

  // Remix
  if (cmd.includes("remix")) {
    return `PORT=${newPort} npx remix dev`;
  }

  // Gatsby
  if (cmd.includes("gatsby")) {
    return `npx gatsby develop -p ${newPort}`;
  }

  // NestJS
  if (cmd.includes("nest")) {
    return `PORT=${newPort} npx nest start --watch`;
  }

  // Express / 일반 Node.js 서버 (node server.js 등)
  if (cmd.includes("node ") && !cmd.includes("next") && !cmd.includes("vite")) {
    // node 뒤의 스크립트 파일 추출
    const scriptMatch = fullCommand.match(/node\s+(.+)/i);
    if (scriptMatch) {
      return `PORT=${newPort} node ${scriptMatch[1]}`;
    }
  }

  // ── Python 프레임워크 ──

  // Django
  if (cmd.includes("manage.py") && cmd.includes("runserver")) {
    return `python manage.py runserver 0.0.0.0:${newPort}`;
  }

  // Flask
  if (cmd.includes("flask")) {
    return `flask run --port ${newPort}`;
  }

  // FastAPI / Uvicorn
  if (cmd.includes("uvicorn")) {
    const appMatch = fullCommand.match(/uvicorn\s+(\S+)/i);
    return `uvicorn ${appMatch?.[1] || "main:app"} --host 0.0.0.0 --port ${newPort}`;
  }

  // Gunicorn
  if (cmd.includes("gunicorn")) {
    const appMatch = fullCommand.match(/gunicorn\s+.*?(\S+:\S+)/i);
    return `gunicorn ${appMatch?.[1] || "app:app"} -b 0.0.0.0:${newPort}`;
  }

  // Streamlit
  if (cmd.includes("streamlit")) {
    return `streamlit run app.py --server.port ${newPort}`;
  }

  // ── Java 프레임워크 ──

  // Spring Boot (Gradle)
  if (cmd.includes("gradle") || cmd.includes("gradlew")) {
    return `./gradlew bootRun --args='--server.port=${newPort}'`;
  }

  // Spring Boot (Maven)
  if (cmd.includes("mvn") || cmd.includes("maven")) {
    return `./mvnw spring-boot:run -Dspring-boot.run.arguments=--server.port=${newPort}`;
  }

  // Spring Boot JAR 실행
  if (cmd.includes("java") && cmd.includes(".jar")) {
    const jarMatch = fullCommand.match(/(\S+\.jar)/i);
    if (jarMatch) {
      return `java -jar ${jarMatch[1]} --server.port=${newPort}`;
    }
  }

  // ── Ruby 프레임워크 ──

  // Rails
  if (cmd.includes("rails") || cmd.includes("puma")) {
    return `rails server -p ${newPort}`;
  }

  // ── Go ──
  if (cmd.includes("go run")) {
    const fileMatch = fullCommand.match(/go\s+run\s+(.+)/i);
    return `PORT=${newPort} go run ${fileMatch?.[1] || "main.go"}`;
  }

  // ── Rust ──
  if (cmd.includes("cargo")) {
    return `PORT=${newPort} cargo run`;
  }

  // ── PHP ──
  if (cmd.includes("php")) {
    if (cmd.includes("artisan")) {
      // Laravel
      return `php artisan serve --port=${newPort}`;
    }
    return `php -S 0.0.0.0:${newPort}`;
  }

  // ── 빌드된 Node.js 프로젝트 (package.json 기반 폴백) ──
  try {
    const pkg = JSON.parse(await readFile(join(cwd, "package.json"), "utf-8"));
    if (pkg.scripts?.dev) {
      return `PORT=${newPort} npm run dev`;
    }
    if (pkg.scripts?.start) {
      return `PORT=${newPort} npm start`;
    }
  } catch {}

  // ── 최종 폴백: 커맨드에서 포트 번호 직접 교체 ──
  const replaced = replacePortInCommand(fullCommand, oldPort, newPort);
  if (replaced !== fullCommand) {
    return replaced;
  }

  return null;
}

// 프로세스를 종료 후 새 포트로 재시작
export async function restartOnPort(
  pid: number,
  oldPort: number,
  newPort: number
): Promise<{ success: boolean; message: string }> {
  try {
    // 1. 기존 프로세스 정보 수집
    const [fullCommand, cwd] = await Promise.all([
      getProcessFullCommand(pid),
      getProcessCwd(pid),
    ]);

    if (!fullCommand) {
      return { success: false, message: "프로세스 커맨드를 가져올 수 없습니다." };
    }

    const workDir = cwd && cwd !== "/" ? cwd : undefined;
    if (!workDir) {
      return { success: false, message: "프로세스의 작업 디렉토리를 찾을 수 없습니다." };
    }

    // 2. 프로젝트 타입에 맞는 재시작 커맨드 생성
    const restartCmd = await buildRestartCommand(fullCommand, workDir, oldPort, newPort);
    if (!restartCmd) {
      return {
        success: false,
        message: "이 프로세스의 포트 변경 방법을 자동으로 판별할 수 없습니다. 수동으로 재시작해주세요.",
      };
    }

    // 3. 기존 프로세스 종료
    const killResult = await killProcess(pid);
    if (!killResult.success) {
      return { success: false, message: `프로세스 종료 실패: ${killResult.message}` };
    }

    // 프로세스 종료 대기
    await new Promise((r) => setTimeout(r, 1000));

    // 4. 새 포트로 프로세스 재시작 (백그라운드)
    const spawnCmd = platform === "win32"
      ? `start /B cmd /c "${restartCmd}"`
      : `nohup bash -c '${restartCmd.replace(/'/g, "'\\''")}' > /dev/null 2>&1 &`;

    await execAsync(spawnCmd, { cwd: workDir });

    return {
      success: true,
      message: `포트 ${oldPort} → ${newPort}으로 변경하여 재시작했습니다. (${restartCmd})`,
    };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { success: false, message: `포트 변경 실패: ${msg}` };
  }
}

// 커맨드 문자열에서 포트 번호를 교체 (일반 커맨드용 폴백)
function replacePortInCommand(cmd: string, oldPort: number, newPort: number): string {
  const old = String(oldPort);
  const rep = String(newPort);

  // --port 3000, --port=3000, -p 3000, -p=3000
  let result = cmd.replace(
    new RegExp(`(--port[=\\s]+)${old}\\b`),
    `$1${rep}`
  );
  result = result.replace(
    new RegExp(`(-p[=\\s]+)${old}\\b`),
    `$1${rep}`
  );

  // PORT=3000 (env var)
  result = result.replace(
    new RegExp(`(PORT=)${old}\\b`),
    `$1${rep}`
  );

  // 0.0.0.0:3000 or localhost:3000 or 127.0.0.1:3000
  result = result.replace(
    new RegExp(`((?:0\\.0\\.0\\.0|localhost|127\\.0\\.0\\.1):)${old}\\b`),
    `$1${rep}`
  );

  return result;
}

export async function dockerAction(
  containerId: string,
  action: "stop" | "start" | "restart" | "remove"
): Promise<{ success: boolean; message: string }> {
  try {
    await execAsync(`docker ${action} ${containerId}`);
    const actionKr =
      action === "stop"
        ? "중지"
        : action === "start"
          ? "시작"
          : action === "restart"
            ? "재시작"
            : "삭제";
    return { success: true, message: `컨테이너 ${actionKr}됨` };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { success: false, message: `작업 실패: ${msg}` };
  }
}
