"use client";

import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import {
  X,
  Container,
  AlertTriangle,
  FolderOpen,
  ExternalLink,
  Cpu,
  MemoryStick,
  Clock,
  ArrowRightLeft,
  RotateCw,
} from "lucide-react";

interface PortInfo {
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

const KNOWN_PORTS: Record<number, string> = {
  80: "HTTP",
  443: "HTTPS",
  3000: "React / Next.js",
  3001: "React Dev",
  4200: "Angular",
  5000: "Flask / .NET",
  5173: "Vite",
  5432: "PostgreSQL",
  5500: "Live Server",
  6379: "Redis",
  8000: "Django / FastAPI",
  8080: "Spring / Tomcat",
  8443: "HTTPS Alt",
  8888: "Jupyter",
  9000: "PHP-FPM / SonarQube",
  9090: "Prometheus",
  27017: "MongoDB",
  3306: "MySQL",
  1433: "MSSQL",
};

// HTTP로 접근 가능한 포트인지 판별
const HTTP_PORTS = new Set([
  80, 443, 3000, 3001, 4200, 5000, 5173, 5500, 8000, 8080, 8443, 8888, 9000,
  9090,
]);

function isHttpPort(port: number, command: string): boolean {
  if (HTTP_PORTS.has(port)) return true;
  const httpCommands = ["node", "python", "ruby", "java", "php", "next", "vite"];
  return httpCommands.some((c) => command.toLowerCase().includes(c));
}

function getPortLabel(port: number): string | null {
  return KNOWN_PORTS[port] ?? null;
}

function formatUptime(etime: string): string {
  if (!etime) return "";
  // etime 형식: [[dd-]hh:]mm:ss
  const parts = etime.trim().split(/[-:]/);
  if (parts.length === 2) {
    return `${parseInt(parts[0])}분`;
  }
  if (parts.length === 3) {
    const h = parseInt(parts[0]);
    const m = parseInt(parts[1]);
    if (h > 0) return `${h}시간 ${m}분`;
    return `${m}분`;
  }
  if (parts.length === 4) {
    return `${parseInt(parts[0])}일 ${parseInt(parts[1])}시간`;
  }
  return etime;
}

function getStatusBadge(status?: string) {
  if (!status) return null;
  switch (status) {
    case "running":
      return (
        <span className="inline-block w-2 h-2 rounded-full bg-green-500" title="실행 중" />
      );
    case "sleeping":
    case "idle":
      return (
        <span className="inline-block w-2 h-2 rounded-full bg-blue-400" title="대기 중" />
      );
    case "stopped":
      return (
        <span className="inline-block w-2 h-2 rounded-full bg-yellow-500" title="중지됨" />
      );
    case "zombie":
      return (
        <span className="inline-block w-2 h-2 rounded-full bg-red-500" title="좀비" />
      );
    default:
      return (
        <span className="inline-block w-2 h-2 rounded-full bg-gray-400" title={status} />
      );
  }
}

function getCpuColor(cpu: number): string {
  if (cpu >= 50) return "text-red-500";
  if (cpu >= 20) return "text-orange-500";
  if (cpu >= 5) return "text-yellow-600";
  return "text-muted-foreground";
}

function getMemColor(memMB: number): string {
  if (memMB >= 500) return "text-red-500";
  if (memMB >= 200) return "text-orange-500";
  if (memMB >= 100) return "text-yellow-600";
  return "text-muted-foreground";
}

export function PortTable({
  ports,
  onKillProcess,
  onKillPort,
  onRestartOnPort,
}: {
  ports: PortInfo[];
  onKillProcess: (pid: number) => Promise<{ success: boolean; message: string }>;
  onKillPort: (port: number) => Promise<{ success: boolean; message: string }>;
  onRestartOnPort?: (pid: number, oldPort: number, newPort: number) => Promise<{ success: boolean; message: string }>;
}) {
  const [confirmDialog, setConfirmDialog] = useState<{
    type: "pid" | "port";
    value: number;
    label: string;
  } | null>(null);
  const [portChangeDialog, setPortChangeDialog] = useState<{
    pid: number;
    oldPort: number;
    command: string;
  } | null>(null);
  const [newPortInput, setNewPortInput] = useState("");
  const [portChangeLoading, setPortChangeLoading] = useState(false);
  const [restartDialog, setRestartDialog] = useState<{
    pid: number;
    port: number;
    command: string;
  } | null>(null);
  const [restartLoading, setRestartLoading] = useState(false);
  const [actionResult, setActionResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const handleKill = async () => {
    if (!confirmDialog) return;

    let result;
    if (confirmDialog.type === "pid") {
      result = await onKillProcess(confirmDialog.value);
    } else {
      result = await onKillPort(confirmDialog.value);
    }
    setActionResult(result);
    setConfirmDialog(null);

    setTimeout(() => setActionResult(null), 3000);
  };

  const handlePortChange = async () => {
    if (!portChangeDialog || !onRestartOnPort) return;
    const newPort = parseInt(newPortInput);
    if (isNaN(newPort) || newPort < 1 || newPort > 65535) {
      setActionResult({ success: false, message: "유효한 포트 번호를 입력하세요 (1~65535)" });
      setTimeout(() => setActionResult(null), 3000);
      return;
    }
    if (newPort === portChangeDialog.oldPort) {
      setActionResult({ success: false, message: "현재 포트와 같은 번호입니다" });
      setTimeout(() => setActionResult(null), 3000);
      return;
    }

    setPortChangeLoading(true);
    const result = await onRestartOnPort(portChangeDialog.pid, portChangeDialog.oldPort, newPort);
    setActionResult(result);
    setPortChangeDialog(null);
    setNewPortInput("");
    setPortChangeLoading(false);
    setTimeout(() => setActionResult(null), 3000);
  };

  const handleRestart = async () => {
    if (!restartDialog || !onRestartOnPort) return;
    setRestartLoading(true);
    const result = await onRestartOnPort(restartDialog.pid, restartDialog.port, restartDialog.port);
    setActionResult(result);
    setRestartDialog(null);
    setRestartLoading(false);
    setTimeout(() => setActionResult(null), 5000);
  };

  if (ports.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        열려있는 포트가 없습니다.
      </div>
    );
  }

  return (
    <TooltipProvider>
      {actionResult && (
        <div
          className={`mb-4 px-4 py-3 rounded-lg text-sm ${
            actionResult.success
              ? "bg-green-500/10 text-green-600 border border-green-500/20"
              : "bg-red-500/10 text-red-600 border border-red-500/20"
          }`}
        >
          {actionResult.message}
        </div>
      )}

      <div className="rounded-lg border border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[100px]">포트</TableHead>
              <TableHead>프로그램</TableHead>
              <TableHead className="hidden md:table-cell w-[90px]">CPU / 메모리</TableHead>
              <TableHead className="hidden lg:table-cell w-[80px]">실행시간</TableHead>
              <TableHead className="hidden md:table-cell">PID</TableHead>
              <TableHead>유형</TableHead>
              <TableHead className="text-right">액션</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ports.map((port) => {
              const portLabel = getPortLabel(port.port);
              return (
                <TableRow key={`${port.pid}-${port.port}`}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {getStatusBadge(port.status)}
                      <span className="font-mono font-bold text-primary">
                        {port.port}
                      </span>
                      {portLabel && (
                        <Tooltip>
                          <TooltipTrigger>
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 hidden sm:inline-flex"
                            >
                              {portLabel}
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>{portLabel}</TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {port.type === "docker" && (
                        <Container className="h-4 w-4 text-blue-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{port.command}</span>
                          {port.projectName && (
                            <Badge variant="outline" className="text-[10px] px-1.5 shrink-0">
                              {port.projectName}
                            </Badge>
                          )}
                        </div>
                        {port.cwd && port.cwd !== "/" && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <p className="text-xs text-muted-foreground truncate max-w-[300px] flex items-center gap-1 cursor-default">
                                <FolderOpen className="h-3 w-3 shrink-0" />
                                {port.cwd}
                              </p>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="max-w-md">
                              <p className="font-mono text-xs">{port.cwd}</p>
                              {port.fullCommand && (
                                <p className="font-mono text-xs mt-1 text-muted-foreground">
                                  $ {port.fullCommand}
                                </p>
                              )}
                            </TooltipContent>
                          </Tooltip>
                        )}
                        {(!port.cwd || port.cwd === "/") && port.fullCommand && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <p className="text-xs text-muted-foreground truncate max-w-[300px] cursor-default">
                                {port.fullCommand}
                              </p>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="max-w-md">
                              <p className="font-mono text-xs">$ {port.fullCommand}</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                        {port.containerName && (
                          <p className="text-xs text-muted-foreground">
                            {port.containerImage} ({port.containerName})
                          </p>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex flex-col gap-0.5 text-xs">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className={`flex items-center gap-1 ${getCpuColor(port.cpu ?? 0)}`}>
                            <Cpu className="h-3 w-3" />
                            {port.cpu?.toFixed(1) ?? "0"}%
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>CPU 사용률</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className={`flex items-center gap-1 ${getMemColor(port.memoryMB ?? 0)}`}>
                            <MemoryStick className="h-3 w-3" />
                            {(port.memoryMB ?? 0) >= 1024
                              ? `${((port.memoryMB ?? 0) / 1024).toFixed(1)}GB`
                              : `${port.memoryMB?.toFixed(0) ?? 0}MB`}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>메모리 사용량 ({port.memory?.toFixed(1)}%)</TooltipContent>
                      </Tooltip>
                    </div>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {port.uptime && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            {formatUptime(port.uptime)}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>실행 시간: {port.uptime}</TooltipContent>
                      </Tooltip>
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell font-mono text-sm text-muted-foreground">
                    {port.pid}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        port.type === "docker" ? "default" : "secondary"
                      }
                      className="text-xs"
                    >
                      {port.type === "docker" ? "Docker" : "프로세스"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {isHttpPort(port.port, port.command) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() =>
                                window.open(
                                  `http://localhost:${port.port}`,
                                  "_blank"
                                )
                              }
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>브라우저에서 열기</TooltipContent>
                        </Tooltip>
                      )}
                      {onRestartOnPort && port.type === "process" && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-500 hover:text-blue-600 hover:bg-blue-500/10"
                              onClick={() => {
                                setPortChangeDialog({
                                  pid: port.pid,
                                  oldPort: port.port,
                                  command: port.command,
                                });
                                setNewPortInput("");
                              }}
                            >
                              <ArrowRightLeft className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>포트 변경</TooltipContent>
                        </Tooltip>
                      )}
                      {onRestartOnPort && port.type === "process" && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-500/10"
                              onClick={() =>
                                setRestartDialog({
                                  pid: port.pid,
                                  port: port.port,
                                  command: port.command,
                                })
                              }
                            >
                              <RotateCw className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>재시작</TooltipContent>
                        </Tooltip>
                      )}
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() =>
                              setConfirmDialog({
                                type: "pid",
                                value: port.pid,
                                label: `${port.command} (PID: ${port.pid}, Port: ${port.port})`,
                              })
                            }
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>프로세스 종료</TooltipContent>
                      </Tooltip>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={!!confirmDialog}
        onOpenChange={() => setConfirmDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              프로세스 종료 확인
            </DialogTitle>
            <DialogDescription>
              다음 프로세스를 종료하시겠습니까?
              <br />
              <span className="font-mono font-medium text-foreground">
                {confirmDialog?.label}
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmDialog(null)}
            >
              취소
            </Button>
            <Button variant="destructive" onClick={handleKill}>
              종료
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!portChangeDialog}
        onOpenChange={() => setPortChangeDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowRightLeft className="h-5 w-5 text-blue-500" />
              포트 변경
            </DialogTitle>
            <DialogDescription>
              <span className="font-mono font-medium text-foreground">
                {portChangeDialog?.command}
              </span>
              의 포트를{" "}
              <span className="font-mono font-bold text-primary">
                {portChangeDialog?.oldPort}
              </span>
              에서 다른 포트로 변경합니다.
              <br />
              <span className="text-xs text-muted-foreground mt-1 block">
                프로세스를 종료 후 새 포트로 재시작합니다.
              </span>
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <label className="text-sm font-medium mb-2 block">새 포트 번호</label>
            <input
              type="number"
              min={1}
              max={65535}
              placeholder="예: 3001"
              value={newPortInput}
              onChange={(e) => setNewPortInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handlePortChange()}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-ring"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPortChangeDialog(null)}
            >
              취소
            </Button>
            <Button
              onClick={handlePortChange}
              disabled={portChangeLoading || !newPortInput}
            >
              {portChangeLoading ? "변경 중..." : "포트 변경"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!restartDialog}
        onOpenChange={() => setRestartDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCw className="h-5 w-5 text-green-600" />
              프로세스 재시작
            </DialogTitle>
            <DialogDescription>
              <span className="font-mono font-medium text-foreground">
                {restartDialog?.command}
              </span>
              을(를) 포트{" "}
              <span className="font-mono font-bold text-primary">
                {restartDialog?.port}
              </span>
              에서 재시작하시겠습니까?
              <br />
              <span className="text-xs text-muted-foreground mt-1 block">
                프로세스를 종료 후 같은 포트로 다시 시작합니다.
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRestartDialog(null)}
            >
              취소
            </Button>
            <Button
              onClick={handleRestart}
              disabled={restartLoading}
              className="bg-green-600 hover:bg-green-700"
            >
              {restartLoading ? "재시작 중..." : "재시작"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
