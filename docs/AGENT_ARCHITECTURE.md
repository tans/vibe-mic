# AGENT ARCHITECTURE

Moontalk 的核心是一个长期运行的 Agent 系统，负责将用户意图转化为可执行任务，并在无持续交互的情况下完成任务推进。

---

## 1. 系统角色划分

系统由三个主要层组成：

```text
User (voice)
↓
Mobile Gateway
↓
Agent Runtime
↓
Execution Layer (Codex / APIs / Shell)
```

---

## 2. 核心模块

### 2.1 Intent Router

负责解析用户输入，将自然语言转化为结构化意图：

```json
{
  "type": "new_task",
  "goal": "fix failing login test"
}
```

支持类型包括：

* 新任务创建
* 任务控制（继续 / 停止）
* 状态查询
* 执行动作（commit / test）

---

### 2.2 Task Manager（核心）

负责管理所有任务生命周期：

```text
idle
→ planning
→ running
→ waiting_for_approval
→ executing
→ summarizing
→ done / failed
```

能力包括：

* task_id 管理
* 状态持久化
* 中断与恢复
* 当前任务上下文维护

---

### 2.3 Event Bus

统一事件分发机制：

```json
task_started
progress
needs_approval
task_done
task_failed
```

所有模块通过 Event Bus 通信，避免耦合。

---

### 2.4 Execution Adapter

封装执行环境：

* Codex CLI
* Shell commands
* External APIs

统一接口：

```ts
execute(task): ExecutionResult
```

---

### 2.5 Result Parser

从执行结果中提取结构化信息：

```text
修改文件
成功 / 失败
错误原因
风险等级
```

---

### 2.6 Summarizer（关键模块）

将复杂输出转为语音友好信息：

```text
log → 原因总结
diff → 修改意图
error → 根因说明
```

输出要求：

* 10 秒内可听完
* 不包含原始代码
* 只保留关键决策信息

---

### 2.7 Broadcast Policy

控制“什么时候说话”：

只在以下情况触发播报：

* 任务完成
* 任务失败
* 需要用户确认
* 长时间无进展

支持模式：

```text
quiet（默认）
verbose
interval
```

---

### 2.8 Safety Layer

识别高风险操作：

```text
git push
删除文件
安装依赖
修改配置
```

自动转为：

```json
needs_approval
```

---

## 3. 数据流

```text
User Input
→ Intent Router
→ Task Manager
→ Execution Adapter
→ Result Parser
→ Summarizer
→ Event Bus
→ Mobile Gateway
→ Audio Output
```

---

## 4. 设计原则

### 异步优先

任务必须可在无用户参与下持续运行

---

### 低打扰

避免中间过程输出，只在关键节点交互

---

### 可恢复

任何任务都可以：

```text
查询状态
继续执行
重新规划
```

---

### 可扩展

Execution Adapter 可扩展至：

* coding
* research
* ops
* automation

---

## 5. 核心目标

Agent 的目标不是执行命令，而是承担“推进任务”的责任：

```text
从：
用户驱动操作

转变为：
Agent 主动推进
用户只做关键决策
```
