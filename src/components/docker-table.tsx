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
  Square,
  Play,
  RotateCw,
  Trash2,
  AlertTriangle,
} from "lucide-react";

interface DockerContainer {
  id: string;
  name: string;
  image: string;
  status: string;
  state: string;
  ports: string;
  created: string;
}

function getStateBadge(state: string) {
  switch (state) {
    case "running":
      return (
        <Badge className="bg-green-500/10 text-green-600 border-green-500/20">
          실행 중
        </Badge>
      );
    case "exited":
      return (
        <Badge className="bg-gray-500/10 text-gray-500 border-gray-500/20">
          종료됨
        </Badge>
      );
    case "paused":
      return (
        <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20">
          일시정지
        </Badge>
      );
    case "restarting":
      return (
        <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20">
          재시작 중
        </Badge>
      );
    default:
      return <Badge variant="outline">{state}</Badge>;
  }
}

function formatPorts(ports: string): string[] {
  if (!ports) return [];
  return ports.split(", ").filter(Boolean);
}

export function DockerTable({
  containers,
  onAction,
}: {
  containers: DockerContainer[];
  onAction: (
    containerId: string,
    action: "stop" | "start" | "restart" | "remove"
  ) => Promise<{ success: boolean; message: string }>;
}) {
  const [confirmDialog, setConfirmDialog] = useState<{
    containerId: string;
    containerName: string;
    action: "stop" | "start" | "restart" | "remove";
  } | null>(null);
  const [actionResult, setActionResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  const handleAction = async () => {
    if (!confirmDialog) return;
    const result = await onAction(
      confirmDialog.containerId,
      confirmDialog.action
    );
    setActionResult(result);
    setConfirmDialog(null);
    setTimeout(() => setActionResult(null), 3000);
  };

  const actionLabel = {
    stop: "중지",
    start: "시작",
    restart: "재시작",
    remove: "삭제",
  };

  if (containers.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        Docker 컨테이너가 없습니다.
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
              <TableHead>이름</TableHead>
              <TableHead>이미지</TableHead>
              <TableHead>상태</TableHead>
              <TableHead className="hidden md:table-cell">포트</TableHead>
              <TableHead className="hidden lg:table-cell">ID</TableHead>
              <TableHead className="text-right">액션</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {containers.map((container) => {
              const ports = formatPorts(container.ports);
              const isRunning = container.state === "running";

              return (
                <TableRow key={container.id}>
                  <TableCell className="font-medium">
                    {container.name}
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-sm text-muted-foreground">
                      {container.image}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      {getStateBadge(container.state)}
                      <span className="text-xs text-muted-foreground">
                        {container.status}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {ports.length > 0
                        ? ports.map((p, i) => (
                            <Badge
                              key={i}
                              variant="outline"
                              className="font-mono text-[10px]"
                            >
                              {p}
                            </Badge>
                          ))
                        : "-"}
                    </div>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="font-mono text-sm text-muted-foreground">
                      {container.id}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {isRunning ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() =>
                                setConfirmDialog({
                                  containerId: container.id,
                                  containerName: container.name,
                                  action: "stop",
                                })
                              }
                            >
                              <Square className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>중지</TooltipContent>
                        </Tooltip>
                      ) : (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-green-600"
                              onClick={() =>
                                setConfirmDialog({
                                  containerId: container.id,
                                  containerName: container.name,
                                  action: "start",
                                })
                              }
                            >
                              <Play className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>시작</TooltipContent>
                        </Tooltip>
                      )}

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() =>
                              setConfirmDialog({
                                containerId: container.id,
                                containerName: container.name,
                                action: "restart",
                              })
                            }
                          >
                            <RotateCw className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>재시작</TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() =>
                              setConfirmDialog({
                                containerId: container.id,
                                containerName: container.name,
                                action: "remove",
                              })
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>삭제</TooltipContent>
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
              {confirmDialog && actionLabel[confirmDialog.action]} 확인
            </DialogTitle>
            <DialogDescription>
              컨테이너{" "}
              <span className="font-mono font-medium text-foreground">
                {confirmDialog?.containerName}
              </span>
              을(를) {confirmDialog && actionLabel[confirmDialog.action]}
              하시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmDialog(null)}
            >
              취소
            </Button>
            <Button
              variant={
                confirmDialog?.action === "remove" ? "destructive" : "default"
              }
              onClick={handleAction}
            >
              {confirmDialog && actionLabel[confirmDialog.action]}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
