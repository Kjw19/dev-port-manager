# Dev Port Manager

개발 중인 모든 포트를 한눈에 확인하고, 프로세스 종료/재시작/포트 변경까지 가능한 웹 대시보드입니다.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?logo=tailwindcss)
![License](https://img.shields.io/badge/License-MIT-green)

## Preview

```
┌─────────────────────────────────────────────────────────────┐
│  Dev Port Manager                          자동 갱신 ON     │
├─────────────────────────────────────────────────────────────┤
│  전체 포트: 72  │  프로세스: 70  │  CPU: 7.3%  │  메모리: 34/36GB  │
├──────┬──────────────┬───────────┬──────┬──────┬────────────┤
│ 포트 │   프로그램    │ CPU/메모리 │ 시간 │ 유형  │   액션     │
├──────┼──────────────┼───────────┼──────┼──────┼────────────┤
│ 3000 │ node (next)  │ 2.1% 800M │ 30분 │ 프로세스│ 🔗 ↔ ↻ ✕ │
│ 3100 │ node (vite)  │ 0.5% 200M │ 10분 │ 프로세스│ 🔗 ↔ ↻ ✕ │
│ 5432 │ postgres     │ 0.1%  50M │  2일 │ Docker │ 🔗    ✕   │
│ 8080 │ java (spring)│ 5.0% 1.2G │  1일 │ 프로세스│ 🔗 ↔ ↻ ✕ │
└──────┴──────────────┴───────────┴──────┴──────┴────────────┘
```

## Features

### Port Monitoring
- **실시간 포트 스캔** - 열려있는 모든 TCP 포트를 3초 간격으로 자동 갱신
- **프로세스 상세 정보** - 프로그램명, PID, 사용자, 프로토콜, 바인딩 주소
- **프로젝트 자동 감지** - `package.json`, `Cargo.toml`, `go.mod`, `pyproject.toml` 등에서 프로젝트명 추출
- **리소스 모니터링** - 프로세스별 CPU 사용률, 메모리 사용량(MB/GB), 실행 시간
- **시스템 리소스** - 시스템 전체 CPU, 메모리 현황 표시
- **포트 충돌 감지** - 같은 포트에 여러 프로세스가 바인딩된 경우 경고

### Process Control
- **프로세스 종료** - PID 기반 프로세스 종료 (확인 다이얼로그)
- **프로세스 재시작** - 같은 포트로 종료 후 재시작
- **포트 변경** - 다른 포트로 변경하여 재시작
- **브라우저 열기** - HTTP 포트 자동 감지 후 localhost로 바로 열기

### Docker Integration
- **Docker 컨테이너 목록** - 실행/중지된 전체 컨테이너 표시
- **컨테이너 관리** - Start / Stop / Restart / Remove
- **포트 매핑** - Docker 프록시 프로세스와 컨테이너 자동 매칭

### UI/UX
- **다크모드** 지원
- **검색** - 포트 번호, 프로그램명, 프로젝트명으로 필터링
- **정렬** - 포트순 / CPU순 / 메모리순 / 이름순
- **반응형** - 모바일/태블릿/데스크톱 대응
- **Known Ports** 라벨 - 3000(React/Next.js), 5432(PostgreSQL) 등 자동 표시

## Supported Frameworks

포트 변경/재시작 시 프레임워크를 자동 감지하여 올바른 커맨드로 실행합니다.

| Category | Frameworks |
|----------|-----------|
| **JavaScript/TypeScript** | Next.js, Nuxt.js, Vite, Angular, CRA, Remix, Gatsby, NestJS, Express |
| **Python** | Django, Flask, FastAPI/Uvicorn, Gunicorn, Streamlit |
| **Java** | Spring Boot (Gradle/Maven), JAR |
| **Ruby** | Rails, Puma |
| **Go** | `go run` |
| **Rust** | `cargo run` |
| **PHP** | Laravel (Artisan), PHP Built-in Server |

## Supported Platforms

| Platform | Port Scan | Process Info | Docker |
|----------|-----------|-------------|--------|
| **macOS** | `lsof` | `ps`, `lsof -d cwd` | `docker` CLI |
| **Linux** | `lsof` | `ps`, `/proc/pid/cwd` | `docker` CLI |
| **Windows** | `netstat` + `tasklist` | `wmic` | `docker` CLI |

## Quick Start

### Method 1: npx (Recommended)

설치 없이 한 줄로 바로 실행:

```bash
npx dev-port-manager
```

포트 지정:

```bash
npx dev-port-manager --port 8080
```

### Method 2: Global Install

자주 사용한다면 글로벌 설치:

```bash
npm install -g dev-port-manager

# 이후 어디서든 실행
dpm
# 또는
dev-port-manager --port 3000
```

### Method 3: Git Clone

직접 소스를 수정하고 싶다면:

```bash
git clone https://github.com/Kjw19/dev-port-manager.git
cd dev-port-manager
npm install
npm run dev
```

### Prerequisites

- **Node.js** 18+
- **Docker** (optional - Docker 기능 사용 시)

## Project Structure

```
dev-port-manager/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── ports/
│   │   │   │   ├── route.ts          # GET /api/ports - 포트 스캔
│   │   │   │   ├── kill/route.ts     # POST /api/ports/kill - 프로세스 종료
│   │   │   │   └── restart/route.ts  # POST /api/ports/restart - 포트 변경/재시작
│   │   │   └── docker/route.ts       # POST /api/docker - Docker 컨테이너 관리
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── dashboard.tsx             # 메인 대시보드 (요약 카드, 탭, 검색/정렬)
│   │   ├── port-table.tsx            # 포트 테이블 (상세 정보, 액션 버튼)
│   │   ├── docker-table.tsx          # Docker 컨테이너 테이블
│   │   └── ui/                       # shadcn/ui 컴포넌트
│   └── lib/
│       ├── scanner.ts                # 핵심 스캐너 (포트, Docker, 시스템, 프로세스 관리)
│       └── utils.ts
├── package.json
├── tsconfig.json
└── next.config.ts
```

## API Endpoints

### `GET /api/ports`

전체 포트 스캔 결과를 반환합니다.

```json
{
  "ports": [
    {
      "pid": 12345,
      "command": "node",
      "user": "kimjaewoo",
      "port": 3000,
      "protocol": "TCP",
      "type": "process",
      "address": "*",
      "fullCommand": "/usr/local/bin/node .next/server/server.js",
      "cwd": "/Users/kimjaewoo/project",
      "projectName": "my-app",
      "cpu": 2.1,
      "memory": 1.5,
      "memoryMB": 800,
      "uptime": "30:00",
      "status": "sleeping"
    }
  ],
  "containers": [...],
  "dockerAvailable": true,
  "system": {
    "cpuUsage": 7.3,
    "totalMemoryGB": 36,
    "usedMemoryGB": 34.3,
    "memoryUsage": 95.4,
    "platform": "darwin"
  },
  "timestamp": 1708629600000
}
```

### `POST /api/ports/kill`

프로세스를 종료합니다.

```json
// PID로 종료
{ "pid": 12345 }

// 포트의 모든 프로세스 종료
{ "port": 3000 }
```

### `POST /api/ports/restart`

프로세스를 종료하고 새 포트로 재시작합니다.

```json
{
  "pid": 12345,
  "oldPort": 3000,
  "newPort": 3001
}
```

### `POST /api/docker`

Docker 컨테이너를 제어합니다.

```json
{
  "containerId": "abc123",
  "action": "stop"  // "stop" | "start" | "restart" | "remove"
}
```

## Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router)
- **Language**: [TypeScript 5](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/)
- **UI Components**: [shadcn/ui](https://ui.shadcn.com/)
- **Icons**: [Lucide React](https://lucide.dev/)

## License

MIT
