import { NextResponse } from "next/server";
import { scanPorts, scanDockerContainers, isDockerAvailable, getSystemStats } from "@/lib/scanner";

export const dynamic = "force-dynamic";

export async function GET() {
  const [ports, dockerAvailable, system] = await Promise.all([
    scanPorts(),
    isDockerAvailable(),
    getSystemStats(),
  ]);

  let containers = null;
  if (dockerAvailable) {
    containers = await scanDockerContainers();

    // Docker proxy 프로세스에 컨테이너 정보 매핑
    if (containers.length > 0) {
      for (const port of ports) {
        if (
          port.command === "com.docke" ||
          port.command === "docker-pr" ||
          port.command === "docker" ||
          port.command.includes("docker")
        ) {
          port.type = "docker";
          // 포트 번호로 매칭되는 컨테이너 찾기
          const matched = containers.find((c) =>
            c.ports.includes(`:${port.port}->`)
          );
          if (matched) {
            port.containerName = matched.name;
            port.containerId = matched.id;
            port.containerImage = matched.image;
          }
        }
      }
    }
  }

  return NextResponse.json({
    ports,
    containers,
    dockerAvailable,
    system,
    timestamp: Date.now(),
  });
}
