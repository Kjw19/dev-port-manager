"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  RefreshCw,
  Wifi,
  Container,
  Activity,
  Search,
  Moon,
  Sun,
  Cpu,
  MemoryStick,
  ArrowUpDown,
  AlertTriangle,
} from "lucide-react";
import { PortTable } from "./port-table";
import { DockerTable } from "./docker-table";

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

interface DockerContainer {
  id: string;
  name: string;
  image: string;
  status: string;
  state: string;
  ports: string;
  created: string;
}

interface SystemStats {
  cpuUsage: number;
  totalMemoryGB: number;
  usedMemoryGB: number;
  memoryUsage: number;
  platform: string;
}

interface ScanResult {
  ports: PortInfo[];
  containers: DockerContainer[] | null;
  dockerAvailable: boolean;
  system: SystemStats;
  timestamp: number;
}

type SortKey = "port" | "cpu" | "memory" | "name";

export function Dashboard() {
  const [data, setData] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [darkMode, setDarkMode] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("port");

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/ports");
      const result = await res.json();
      setData(result);
    } catch (err) {
      console.error("Failed to fetch:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchData]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const handleKillProcess = async (pid: number) => {
    const res = await fetch("/api/ports/kill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pid }),
    });
    const result = await res.json();
    if (result.success) fetchData();
    return result;
  };

  const handleKillPort = async (port: number) => {
    const res = await fetch("/api/ports/kill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ port }),
    });
    const result = await res.json();
    if (result.success) fetchData();
    return result;
  };

  const handleDockerAction = async (
    containerId: string,
    action: "stop" | "start" | "restart" | "remove"
  ) => {
    const res = await fetch("/api/docker", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ containerId, action }),
    });
    const result = await res.json();
    if (result.success) fetchData();
    return result;
  };

  const handleRestartOnPort = async (pid: number, oldPort: number, newPort: number) => {
    const res = await fetch("/api/ports/restart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pid, oldPort, newPort }),
    });
    const result = await res.json();
    if (result.success) {
      setTimeout(fetchData, 1500); // 재시작 대기 후 갱신
    }
    return result;
  };

  // 포트 충돌 감지 (같은 포트에 여러 프로세스)
  const portConflicts = useMemo(() => {
    if (!data) return new Set<number>();
    const portCount = new Map<number, number>();
    for (const p of data.ports) {
      portCount.set(p.port, (portCount.get(p.port) ?? 0) + 1);
    }
    const conflicts = new Set<number>();
    for (const [port, count] of portCount) {
      if (count > 1) conflicts.add(port);
    }
    return conflicts;
  }, [data]);

  const filteredPorts = useMemo(() => {
    const filtered =
      data?.ports.filter(
        (p) =>
          p.command.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.port.toString().includes(searchQuery) ||
          p.user.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (p.projectName &&
            p.projectName.toLowerCase().includes(searchQuery.toLowerCase())) ||
          (p.cwd &&
            p.cwd.toLowerCase().includes(searchQuery.toLowerCase())) ||
          (p.containerName &&
            p.containerName.toLowerCase().includes(searchQuery.toLowerCase()))
      ) ?? [];

    // 정렬
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "cpu":
          return (b.cpu ?? 0) - (a.cpu ?? 0);
        case "memory":
          return (b.memoryMB ?? 0) - (a.memoryMB ?? 0);
        case "name":
          return a.command.localeCompare(b.command);
        case "port":
        default:
          return a.port - b.port;
      }
    });
  }, [data, searchQuery, sortKey]);

  const filteredContainers =
    data?.containers?.filter(
      (c) =>
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.image.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.id.includes(searchQuery) ||
        c.ports.includes(searchQuery)
    ) ?? [];

  const processPorts = filteredPorts.filter((p) => p.type === "process");
  const dockerPorts = filteredPorts.filter((p) => p.type === "docker");

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: "port", label: "포트순" },
    { key: "cpu", label: "CPU순" },
    { key: "memory", label: "메모리순" },
    { key: "name", label: "이름순" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border sticky top-0 bg-background/95 backdrop-blur z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Activity className="h-6 w-6 text-primary" />
              <h1 className="text-xl font-bold">Dev Port Manager</h1>
              {data && (
                <Badge variant="secondary" className="font-mono text-xs">
                  {data.ports.length} ports
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDarkMode(!darkMode)}
              >
                {darkMode ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </Button>
              <Button
                variant={autoRefresh ? "default" : "outline"}
                size="sm"
                onClick={() => setAutoRefresh(!autoRefresh)}
              >
                <RefreshCw
                  className={`h-4 w-4 mr-1 ${autoRefresh ? "animate-spin" : ""}`}
                  style={autoRefresh ? { animationDuration: "3s" } : undefined}
                />
                {autoRefresh ? "자동 갱신 ON" : "자동 갱신 OFF"}
              </Button>
              <Button variant="outline" size="sm" onClick={fetchData}>
                <RefreshCw className="h-4 w-4 mr-1" />
                새로고침
              </Button>
            </div>
          </div>

          <div className="mt-3 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="포트, 프로그램명, 프로젝트명으로 검색..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex items-center gap-1 border border-input rounded-lg px-1">
              <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground ml-1" />
              {sortOptions.map((opt) => (
                <Button
                  key={opt.key}
                  variant={sortKey === opt.key ? "secondary" : "ghost"}
                  size="sm"
                  className="h-8 text-xs px-2"
                  onClick={() => setSortKey(opt.key)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {/* 포트 충돌 경고 */}
        {portConflicts.size > 0 && (
          <div className="mb-4 px-4 py-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-yellow-600 shrink-0" />
            <span className="text-sm text-yellow-700 dark:text-yellow-500">
              포트 충돌 감지: {[...portConflicts].join(", ")} 포트에 여러 프로세스가 바인딩되어 있습니다.
            </span>
          </div>
        )}

        {/* 요약 카드 */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4 mb-6">
          <SummaryCard
            icon={<Wifi className="h-5 w-5" />}
            label="전체 포트"
            value={`${data?.ports.length ?? 0}`}
            color="text-blue-500"
          />
          <SummaryCard
            icon={<Activity className="h-5 w-5" />}
            label="프로세스"
            value={`${processPorts.length}`}
            color="text-green-500"
          />
          <SummaryCard
            icon={<Container className="h-5 w-5" />}
            label="컨테이너"
            value={`${data?.containers?.length ?? 0}`}
            subtitle={data?.dockerAvailable ? "Docker 연결됨" : "Docker 없음"}
            color="text-purple-500"
          />
          <SummaryCard
            icon={<Cpu className="h-5 w-5" />}
            label="시스템 CPU"
            value={`${data?.system?.cpuUsage ?? 0}%`}
            color={
              (data?.system?.cpuUsage ?? 0) > 80
                ? "text-red-500"
                : (data?.system?.cpuUsage ?? 0) > 50
                  ? "text-orange-500"
                  : "text-cyan-500"
            }
          />
          <SummaryCard
            icon={<MemoryStick className="h-5 w-5" />}
            label="시스템 메모리"
            value={`${data?.system?.usedMemoryGB ?? 0}/${data?.system?.totalMemoryGB ?? 0}GB`}
            subtitle={`${data?.system?.memoryUsage ?? 0}% 사용 중`}
            color={
              (data?.system?.memoryUsage ?? 0) > 90
                ? "text-red-500"
                : (data?.system?.memoryUsage ?? 0) > 70
                  ? "text-orange-500"
                  : "text-emerald-500"
            }
          />
          <SummaryCard
            icon={<AlertTriangle className="h-5 w-5" />}
            label="포트 충돌"
            value={`${portConflicts.size}`}
            color={portConflicts.size > 0 ? "text-yellow-500" : "text-gray-400"}
          />
        </div>

        {loading && !data ? (
          <div className="flex items-center justify-center py-20">
            <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
            <span className="ml-3 text-muted-foreground">포트 스캔 중...</span>
          </div>
        ) : (
          <Tabs defaultValue="all">
            <TabsList>
              <TabsTrigger value="all">
                전체 ({filteredPorts.length})
              </TabsTrigger>
              <TabsTrigger value="process">
                프로세스 ({processPorts.length})
              </TabsTrigger>
              {data?.dockerAvailable && (
                <>
                  <TabsTrigger value="docker-ports">
                    Docker 포트 ({dockerPorts.length})
                  </TabsTrigger>
                  <TabsTrigger value="containers">
                    컨테이너 ({filteredContainers.length})
                  </TabsTrigger>
                </>
              )}
            </TabsList>

            <TabsContent value="all" className="mt-4">
              <PortTable
                ports={filteredPorts}
                onKillProcess={handleKillProcess}
                onKillPort={handleKillPort}
                onRestartOnPort={handleRestartOnPort}
              />
            </TabsContent>

            <TabsContent value="process" className="mt-4">
              <PortTable
                ports={processPorts}
                onKillProcess={handleKillProcess}
                onKillPort={handleKillPort}
                onRestartOnPort={handleRestartOnPort}
              />
            </TabsContent>

            {data?.dockerAvailable && (
              <>
                <TabsContent value="docker-ports" className="mt-4">
                  <PortTable
                    ports={dockerPorts}
                    onKillProcess={handleKillProcess}
                    onKillPort={handleKillPort}
                    onRestartOnPort={handleRestartOnPort}
                  />
                </TabsContent>

                <TabsContent value="containers" className="mt-4">
                  <DockerTable
                    containers={filteredContainers}
                    onAction={handleDockerAction}
                  />
                </TabsContent>
              </>
            )}
          </Tabs>
        )}

        {data && (
          <p className="text-xs text-muted-foreground mt-4 text-right">
            마지막 업데이트:{" "}
            {new Date(data.timestamp).toLocaleTimeString("ko-KR")}
            {data.system && ` · ${data.system.platform}`}
          </p>
        )}
      </main>
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  subtitle,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  subtitle?: string;
  color: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className={color}>{icon}</span>
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
      <p className="text-2xl font-bold">{value}</p>
      {subtitle && (
        <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
      )}
    </div>
  );
}
