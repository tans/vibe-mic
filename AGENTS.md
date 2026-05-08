# AGENTS.md

## Project

This repository contains **Moontalk**, a voice-first asynchronous work agent.

Moontalk lets things get done while the user keeps moving.

The core product is not a chat app or an IDE. It is a low-attention, audio-first task system that lets a user delegate work through voice, receive concise spoken updates, and make key decisions without looking at a screen.

## Core Architecture

The system has three major parts:

```text
Mobile App
  ↓ WebSocket / Push
Moontalk Agent Server
  ↓ Codex app-server
Execution Environment
```

### Mobile App

Located in:

```text
apps/android
```

Responsibilities:

* Capture voice input.
* Support headset-first interaction.
* Send recognized text to the Agent Server.
* Play concise TTS responses.
* Run as a foreground service when needed.
* Support driving / low-attention usage.

The mobile app should stay thin. It should not execute tasks, inspect code, or contain complex agent logic.

### Agent Server

Located in:

```text
apps/agent-server
```

Responsibilities:

* Maintain task state.
* Connect to Codex app-server.
* Translate user input into Codex turns.
* Convert Codex events into audio-friendly messages.
* Decide when to interrupt the user.
* Handle approvals, status queries, and cancellation.

### Codex Integration

Codex should be integrated through:

```text
codex app-server
```

Do not use `codex exec` as the main product path unless explicitly prototyping a throwaway flow.

Moontalk Agent Server should treat Codex app-server as the long-running coding brain, not as a one-off command.

## Product Principles

### 1. Voice-first, not chat-first

All user-facing output should be suitable for audio playback.

Avoid long explanations, raw logs, stack traces, full diffs, or verbose progress updates.

Prefer short spoken summaries.

### 2. Asynchronous by default

Tasks may run for several minutes or longer.

The user should not need to keep the app open, watch progress, or maintain continuous conversation.

### 3. Low interruption

Only interrupt the user for:

* Task completion
* Task failure
* Approval required
* Safety risk
* Long-running task stuck or uncertain

### 4. User remains in control

Dangerous actions must require explicit confirmation.

Examples:

* Push
* Deploy
* Delete files
* Change credentials
* Install dependencies
* Modify system configuration

### 5. Mobile and driving scenarios matter

Assume the user may be walking, commuting, or driving.

Design for:

* Short commands
* Hands-free operation
* Minimal cognitive load
* Clear audio feedback
* No need to look at the screen

## Android Guidelines

Android app lives in:

```text
apps/android
```

Preferred stack:

* Kotlin
* Jetpack Compose
* Foreground Service for long-running voice session
* SpeechRecognizer or platform speech APIs for STT
* TextToSpeech for MVP TTS
* OkHttp WebSocket for Agent Server communication
* MediaSession for headset button handling

The primary interaction should be:

```text
Headset button or wake trigger
→ short voice input
→ send text to Agent Server
→ wait silently
→ speak only important events
```

Do not build a full chat UI for the MVP.

A simple debug screen is allowed for:

* WebSocket endpoint
* Connection status
* Last recognized text
* Last agent message
* Foreground service status

## Agent Server Guidelines

Preferred runtime:

```text
Bun + TypeScript
```

The server may start as a single-file implementation during MVP.

Avoid premature modularization.

The server should expose:

```text
GET /health
WS  /ws
```

WebSocket message types should remain simple.

Client to server:

```json
{ "type": "user_input", "payload": { "text": "..." } }
```

```json
{ "type": "status_query", "payload": { "task_id": "current" } }
```

```json
{ "type": "control", "payload": { "action": "cancel" } }
```

Server to client:

```json
{ "type": "speak", "payload": { "text": "...", "priority": "normal" } }
```

```json
{ "type": "task_done", "payload": { "task_id": "...", "text": "..." } }
```

```json
{ "type": "needs_approval", "payload": { "task_id": "...", "text": "...", "options": ["继续", "取消"] } }
```

## Audio Output Rules

Every spoken message should follow these rules:

* Short enough to be heard while moving.
* Prefer one idea per message.
* No raw logs.
* No full code.
* No long diffs.
* No more than three options.
* Use calm, direct language.

Good:

```text
测试通过了。改了两个文件，主要修复登录状态解析。要提交吗？
```

Bad:

```text
AssertionError: expected 200 but got 401 at auth_session_test line 42...
```

## Naming

Current product name:

```text
Moontalk
```

Current tagline:

```text
Moontalk lets things get done, while you keep moving.
```

Older internal names or concepts may appear in docs:

* Walkmoon
* Work Session
* Mobile Agent
* Voice Gateway

Prefer `Moontalk` in new user-facing copy.

## Development Style

Prefer small, working increments.

For MVP work:

1. Make the loop work.
2. Make it reliable.
3. Make it pleasant.
4. Then expand capability.

Avoid overbuilding:

* No account system unless needed.
* No complex UI unless needed.
* No multi-agent orchestration unless needed.
* No premature cloud deployment.
* No complex memory system in MVP.

## Safety

When uncertain, do less.

The system should ask for confirmation before irreversible or high-risk actions.

Do not silently push, deploy, publish, delete, or modify credentials.

## Documentation

Important docs live in:

```text
docs/
```

Current core docs:

```text
PRODUCT_VISION.md
CORE_EXPERIENCE.md
AGENT_ARCHITECTURE.md
MOBILE_APP_SPEC.md
WEBSOCKET_PROTOCOL.md
```

Keep docs concise and implementation-oriented.

## Agent Instructions

When an AI coding agent works in this repo:

* Read this file first.
* Preserve the voice-first product direction.
* Keep Android thin.
* Keep Agent Server responsible for task logic.
* Prefer simple protocols over complex abstractions.
* Do not introduce large dependencies without a clear reason.
* Do not split files aggressively during MVP.
* Keep user-facing messages audio-friendly.
