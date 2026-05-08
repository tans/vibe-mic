// index.ts
// Run:
//   PORT=8787 REPO_PATH=/your/repo CODEX_CMD=codex CODEX_MODEL=gpt-5.4 bun run apps/agent-server/index.ts

import type { ServerWebSocket } from "bun";

type WsMsg =
  | { type: "user_input"; payload: { text: string } }
  | { type: "status_query"; payload?: { task_id?: string } }
  | { type: "control"; payload: { action: "cancel" | "pause" | "resume" } }
  | { type: "ping" };

type RpcMsg = {
  id?: number;
  method?: string;
  params?: any;
  result?: any;
  error?: { code: number; message: string; data?: any };
};

type Task = {
  id: string;
  goal: string;
  status:
    | "starting"
    | "running"
    | "waiting_approval"
    | "done"
    | "failed"
    | "cancelled";
  threadId?: string;
  turnId?: string;
  lastText?: string;
  error?: string;
  updatedAt: number;
};

type ClientSocket = ServerWebSocket<undefined>;

const PORT = Number(Bun.env.PORT ?? 8787);
const REPO_PATH = Bun.env.REPO_PATH ?? process.cwd();
const CODEX_CMD = Bun.env.CODEX_CMD ?? "codex";
const CODEX_MODEL = Bun.env.CODEX_MODEL ?? "gpt-5.4";

const clients = new Set<ClientSocket>();
let task: Task | null = null;
let pendingApproval: { id: number; method: string; params: any } | null = null;
let lastProgressAt = 0;

const clean = (s = "", max = 360) =>
  s
    .replace(/\x1B\[[0-9;]*m/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max) || "有新的任务状态。";

const emit = (type: string, payload: Record<string, unknown> = {}) => {
  const msg = JSON.stringify({ type, payload });
  for (const ws of clients) if (ws.readyState === WebSocket.OPEN) ws.send(msg);
};

const send = (
  ws: ClientSocket,
  type: string,
  payload: Record<string, unknown> = {},
) => {
  ws.send(JSON.stringify({ type, payload }));
};

const speak = (
  text: string,
  priority: "low" | "normal" | "high" = "normal",
  extra = {},
) => emit("speak", { text: clean(text), priority, ...extra });

const progress = (text: string) => {
  const now = Date.now();
  if (now - lastProgressAt < 5000) return;
  lastProgressAt = now;
  emit("progress", { task_id: task?.id, text: clean(text) });
};

const promptFor = (goal: string) =>
  `
You are the coding execution layer behind Moontalk, a voice-first async work agent.

User goal:
${goal}

Rules:
- Work inside the current repository.
- Do not push, publish, deploy, or perform destructive operations.
- Ask for approval before risky actions.
- Prefer small, safe changes.
- Run relevant tests when possible.
- Final answer must be concise and suitable for voice playback.

End with:
1. What changed.
2. Whether tests passed.
3. Whether user approval is needed.
`.trim();

class Codex {
  private proc = Bun.spawn({
    cmd: [CODEX_CMD, "app-server", "--listen", "stdio://"],
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...Bun.env },
  });

  private nextId = 1;
  private ready = false;
  private waiters = new Map<
    number,
    { ok: (v: any) => void; fail: (e: Error) => void }
  >();

  constructor() {
    this.readLines(this.proc.stdout, (line) =>
      this.onMessage(JSON.parse(line)),
    );
    this.readLines(this.proc.stderr, (line) => console.error("[codex]", line));
  }

  async init() {
    if (this.ready) return;

    await this.call("initialize", {
      clientInfo: { name: "moontalk", title: "Moontalk", version: "0.1.0" },
      capabilities: { experimentalApi: true },
    });

    this.notify("initialized");
    this.ready = true;
  }

  async start(goal: string) {
    await this.init();

    const thread = await this.call("thread/start", { model: CODEX_MODEL });
    const threadId = thread.thread?.id ?? thread.threadId;

    await this.call("turn/start", {
      threadId,
      cwd: REPO_PATH,
      approvalPolicy: "on-request",
      sandbox: "workspaceWrite",
      input: [{ type: "text", text: promptFor(goal) }],
    });

    return threadId as string;
  }

  async steer(text: string) {
    if (!task?.threadId) throw new Error("No active thread");

    await this.call("turn/steer", {
      threadId: task.threadId,
      input: [{ type: "text", text }],
    });
  }

  async interrupt() {
    if (!task?.threadId) return;
    await this.call("turn/interrupt", { threadId: task.threadId });
  }

  answer(id: number, result: any) {
    this.write({ id, result });
  }

  private call(method: string, params: any = {}) {
    const id = this.nextId++;
    this.write({ id, method, params });

    return new Promise<any>((ok, fail) => {
      this.waiters.set(id, { ok, fail });

      setTimeout(() => {
        if (!this.waiters.delete(id)) return;
        fail(new Error(`Codex timeout: ${method}`));
      }, 120_000);
    });
  }

  private notify(method: string, params: any = {}) {
    this.write({ method, params });
  }

  private write(msg: RpcMsg) {
    this.proc.stdin.write(`${JSON.stringify(msg)}\n`);
  }

  private async readLines(
    stream: ReadableStream<Uint8Array>,
    onLine: (line: string) => void,
  ) {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buf += decoder.decode(value, { stream: true });

      for (;;) {
        const i = buf.indexOf("\n");
        if (i < 0) break;

        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);

        if (line) onLine(line);
      }
    }
  }

  private onMessage(msg: RpcMsg) {
    if (msg.id != null && !msg.method) return this.onResponse(msg);
    if (msg.id != null && msg.method) return this.onServerRequest(msg);
    if (msg.method) return this.onEvent(msg.method, msg.params ?? {});
  }

  private onResponse(msg: RpcMsg) {
    const waiter = this.waiters.get(msg.id!);
    if (!waiter) return;

    this.waiters.delete(msg.id!);
    msg.error
      ? waiter.fail(new Error(msg.error.message))
      : waiter.ok(msg.result);
  }

  private onServerRequest(msg: RpcMsg) {
    pendingApproval = {
      id: msg.id!,
      method: msg.method!,
      params: msg.params ?? {},
    };

    if (task) {
      task.status = "waiting_approval";
      task.updatedAt = Date.now();
    }

    speak(
      msg.params?.reason ||
        msg.params?.message ||
        "Codex 需要你的确认才能继续。你可以说继续、取消，或拒绝。",
      "high",
      {
        task_id: task?.id,
        request_id: msg.id,
        options: ["继续", "取消", "拒绝"],
      },
    );
  }

  private onEvent(method: string, p: any) {
    if (!task) return;

    task.updatedAt = Date.now();

    if (method === "turn/started") {
      task.status = "running";
      task.turnId = p.turn?.id;
      progress("Codex 已开始处理。");
      return;
    }

    if (method === "item/started") {
      const kind = p.item?.type ?? p.type ?? "step";
      if (["commandExecution", "command", "shell"].includes(kind))
        progress("正在执行命令。");
      else progress("正在继续处理。");
      return;
    }

    if (method === "item/agentMessage/delta") {
      const d = p.delta ?? p.text ?? "";
      if (typeof d === "string") task.lastText = (task.lastText ?? "") + d;
      return;
    }

    if (method === "item/completed") {
      const item = p.item ?? {};
      const text = item.text ?? item.summary ?? item.message ?? item.content;
      if (typeof text === "string" && text.trim()) task.lastText = text;
      return;
    }

    if (method === "turn/completed") {
      const status = p.turn?.status ?? p.status ?? "completed";

      if (task.status === "cancelled")
        return speak("任务已取消。", "high", { task_id: task.id });

      if (["completed", "success"].includes(status)) {
        task.status = "done";
        speak(task.lastText || "任务完成。", "high", { task_id: task.id });
        emit("task_done", {
          task_id: task.id,
          text: clean(task.lastText || "任务完成。"),
        });
      } else {
        task.status = "failed";
        task.error = task.lastText || `任务结束，状态为 ${status}。`;
        speak(task.error, "high", { task_id: task.id });
        emit("task_failed", { task_id: task.id, text: clean(task.error) });
      }
      return;
    }

    if (method === "error") {
      task.status = "failed";
      const text = p.error?.message ?? p.message ?? "任务失败。";
      task.error = text;
      speak(text, "high", { task_id: task.id });
      emit("task_failed", { task_id: task.id, text: clean(text) });
    }
  }
}

const codex = new Codex();

async function startTask(text: string) {
  task = {
    id: crypto.randomUUID(),
    goal: text,
    status: "starting",
    updatedAt: Date.now(),
  };

  emit("task_started", { task_id: task.id, text: "收到，开始处理。" });
  speak("收到。我会开始处理，只在关键节点通知你。", "normal", {
    task_id: task.id,
  });

  try {
    task.threadId = await codex.start(text);
    task.status = "running";
  } catch (e) {
    task.status = "failed";
    task.error = e instanceof Error ? e.message : "启动 Codex 失败。";
    speak(task.error, "high", { task_id: task.id });
  }
}

async function answerApproval(text: string) {
  if (!pendingApproval) return false;

  const req = pendingApproval;
  pendingApproval = null;

  const negative = /取消|拒绝|不要|decline|cancel|no/i.test(text);
  const positive = !negative;

  let result: any;

  if (req.method.includes("permissions")) {
    result = positive
      ? { scope: "session", permissions: req.params.permissions ?? {} }
      : { scope: "turn", permissions: {} };
  } else if (req.method.includes("elicitation")) {
    result = positive
      ? { action: "accept", content: text }
      : { action: "decline", content: null };
  } else if (req.method.includes("requestUserInput")) {
    result = { input: text };
  } else {
    result = { decision: positive ? "accept" : "decline" };
  }

  codex.answer(req.id, result);

  if (task) {
    task.status = "running";
    task.updatedAt = Date.now();
  }

  speak(positive ? "已确认，继续处理。" : "已拒绝，停止该操作。", "normal", {
    task_id: task?.id,
  });
  return true;
}

async function onUserInput(text: string) {
  if (await answerApproval(text)) return;

  if (task?.status === "running") {
    await codex.steer(text);
    speak("收到，已补充给当前任务。", "normal", { task_id: task.id });
    return;
  }

  await startTask(text);
}

async function onControl(action: string) {
  if (!task) return speak("当前没有任务。");

  if (action === "cancel") {
    task.status = "cancelled";
    await codex.interrupt();
    speak("任务已取消。", "high", { task_id: task.id });
    return;
  }

  speak(`暂不支持 ${action}。目前只支持取消。`, "normal", { task_id: task.id });
}

function onStatus(ws: ClientSocket) {
  if (!task) return send(ws, "status", { text: "当前没有任务。" });

  send(ws, "status", {
    task_id: task.id,
    status: task.status,
    thread_id: task.threadId,
    text:
      task.status === "running"
        ? `任务正在运行：${task.goal}`
        : clean(task.error || task.lastText || `任务状态：${task.status}`),
  });
}

Bun.serve({
  port: PORT,

  fetch(req, server) {
    const url = new URL(req.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        name: "moontalk",
        port: PORT,
        repo: REPO_PATH,
        codex: CODEX_CMD,
        model: CODEX_MODEL,
      });
    }

    if (url.pathname === "/ws") {
      return server.upgrade(req)
        ? undefined
        : new Response("WebSocket upgrade failed", { status: 400 });
    }

    return new Response("Moontalk Agent running. Connect to /ws.");
  },

  websocket: {
    open(ws) {
      clients.add(ws);
      send(ws, "connected", { text: "Moontalk 已连接。" });
    },

    async message(ws, raw) {
      try {
        const msg = JSON.parse(String(raw)) as WsMsg;

        if (msg.type === "ping") return send(ws, "pong");
        if (msg.type === "status_query") return onStatus(ws);
        if (msg.type === "control") return await onControl(msg.payload.action);
        if (msg.type === "user_input")
          return await onUserInput(msg.payload.text);

        send(ws, "error", { message: "Unknown message type" });
      } catch (e) {
        send(ws, "error", {
          message: e instanceof Error ? e.message : "Invalid message",
        });
      }
    },

    close(ws) {
      clients.delete(ws);
    },
  },
});

console.log(`Moontalk running: http://localhost:${PORT}`);
console.log(`WebSocket: ws://localhost:${PORT}/ws`);
console.log(`Repo: ${REPO_PATH}`);
