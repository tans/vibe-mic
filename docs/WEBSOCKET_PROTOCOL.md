# WEBSOCKET PROTOCOL

Moontalk 使用 WebSocket 作为移动端与 Agent 之间的主要实时通信通道，用于传递用户输入与任务事件流。

---

## 1. 连接建立

客户端（Mobile App）连接：

```text
ws://<server>/ws
```

连接成功后：

* 建立 session
* 绑定 device_id / user_id（MVP 可简化）

---

## 2. 消息格式

统一使用 JSON：

```json
{
  "type": "<event_type>",
  "payload": { ... }
}
```

---

## 3. 客户端 → Agent

### 3.1 用户输入

```json
{
  "type": "user_input",
  "payload": {
    "text": "修一下登录测试"
  }
}
```

---

### 3.2 控制指令

```json
{
  "type": "control",
  "payload": {
    "action": "pause" | "resume" | "cancel"
  }
}
```

---

### 3.3 状态查询

```json
{
  "type": "status_query",
  "payload": {
    "task_id": "current"
  }
}
```

---

## 4. Agent → 客户端

### 4.1 任务开始

```json
{
  "type": "task_started",
  "payload": {
    "task_id": "abc123",
    "text": "开始修复登录测试"
  }
}
```

---

### 4.2 进度更新（低频）

```json
{
  "type": "progress",
  "payload": {
    "task_id": "abc123",
    "text": "已定位问题，正在修改"
  }
}
```

---

### 4.3 需要用户确认

```json
{
  "type": "needs_approval",
  "payload": {
    "task_id": "abc123",
    "text": "需要提交代码，是否继续？",
    "options": ["提交", "取消", "查看改动"]
  }
}
```

---

### 4.4 任务完成

```json
{
  "type": "task_done",
  "payload": {
    "task_id": "abc123",
    "text": "任务完成，测试已通过"
  }
}
```

---

### 4.5 任务失败

```json
{
  "type": "task_failed",
  "payload": {
    "task_id": "abc123",
    "text": "任务失败，原因是依赖缺失"
  }
}
```

---

## 5. 心跳机制

客户端每 30 秒发送：

```json
{
  "type": "ping"
}
```

服务端返回：

```json
{
  "type": "pong"
}
```

用于保持连接与检测断线。

---

## 6. 重连与恢复

断线后：

* 客户端自动重连
* 发送当前 task_id

```json
{
  "type": "resume",
  "payload": {
    "task_id": "abc123"
  }
}
```

服务端返回当前状态。

---

## 7. 播报策略约束

服务端发送的 `text` 必须满足：

```text
可在 10 秒内播完
不包含原始日志或代码
只表达状态与决策
```

---

## 8. 错误处理

统一错误结构：

```json
{
  "type": "error",
  "payload": {
    "message": "something went wrong"
  }
}
```

---

## 9. MVP 简化

第一版可以：

```text
只支持单任务
不做多用户
不做复杂认证
```

---

# ✅ 当前阶段完成

你现在已经有了：

```text
PRODUCT_VISION
CORE_EXPERIENCE
AGENT_ARCHITECTURE
MOBILE_APP_SPEC
WEBSOCKET_PROTOCOL
```
