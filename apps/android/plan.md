# Moontalk Android App Plan

## 1. 目标

Moontalk Android App 是一个轻量语音网关，用于连接用户与 Moontalk Agent Server。

它的核心体验是：

> 戴上耳机，说一句话，Agent 在后台执行任务，并在关键时刻用语音播报结果。

Android App 不负责执行任务、不分析代码、不做复杂 Agent 决策。它只负责：

* 语音输入
* 语音识别
* WebSocket 通信
* TTS 播报
* 耳机按键触发
* 前台服务保活
* 驾驶 / 移动场景下的低打扰体验

当前 slogan：

> Moontalk lets things get done, while you keep moving.

---

## 2. MVP 范围

第一版只做一个完整闭环：

```text
耳机触发
→ 语音识别
→ 发送文本到 Agent Server
→ 接收 speak 事件
→ TTS 播报到耳机
```

MVP 不做：

* 登录系统
* 聊天记录
* 多任务 UI
* 完整设置页
* 复杂通知系统
* Android Auto 深度集成
* 手机端 Agent 逻辑

---

## 3. 推荐技术栈

* Language: Kotlin
* UI: Jetpack Compose
* Network: OkHttp WebSocket
* STT: Android `SpeechRecognizer`
* TTS: Android `TextToSpeech`
* Headset button: `MediaSession`
* Long-running session: Foreground Service
* Min SDK: 26+
* Target SDK: latest stable

Android 14 起，前台服务需要声明具体 foreground service type 与对应权限，计划里需要把 microphone / mediaPlayback 等用途拆清楚。([Android Developers][1])

---

## 4. 项目结构

```text
apps/android/
├── app/
│   ├── src/main/
│   │   ├── AndroidManifest.xml
│   │   ├── java/com/moontalk/app/
│   │   │   ├── MainActivity.kt
│   │   │   ├── MoontalkService.kt
│   │   │   ├── VoiceRecognizer.kt
│   │   │   ├── TtsSpeaker.kt
│   │   │   ├── AgentSocket.kt
│   │   │   ├── HeadsetController.kt
│   │   │   ├── AudioSession.kt
│   │   │   └── AppState.kt
│   │   └── res/
│   ├── build.gradle.kts
│   └── proguard-rules.pro
├── build.gradle.kts
├── settings.gradle.kts
└── plan.md
```

---

## 5. 核心模块

### 5.1 MainActivity

职责：

* 显示极简 debug UI
* 启动 / 停止 MoontalkService
* 显示连接状态
* 显示最近识别文本
* 显示最近播报文本
* 允许手动输入测试命令

MVP UI 只需要：

```text
Server URL 输入框
Connect / Disconnect
Start Work Session
Stop Work Session
Last recognized text
Last agent message
```

不要做聊天 UI。

---

### 5.2 MoontalkService

职责：

* 作为前台服务保持语音会话
* 管理 VoiceRecognizer、TtsSpeaker、AgentSocket、HeadsetController
* 显示持续 notification
* 在驾驶 / 移动状态下保持后台可用

服务状态：

```text
idle
→ connecting
→ connected
→ listening
→ sending
→ waiting
→ speaking
→ error
```

前台服务必须有可见通知，不能做无感后台常驻。

---

### 5.3 VoiceRecognizer

职责：

* 使用 Android `SpeechRecognizer`
* 支持耳机按钮触发识别
* 支持短语音输入
* 支持自动结束
* 支持错误后恢复

注意：

* `SpeechRecognizer` 需要通过 `createSpeechRecognizer` 或 `createOnDeviceSpeechRecognizer` 创建
* 方法调用需要在主线程执行
* 不要直接实例化该类 ([Android Developers][2])

MVP 识别策略：

```text
耳机按钮触发
→ 播放提示音
→ 开始识别
→ 最多监听 5 秒
→ 拿到结果
→ 发送给 Agent
```

驾驶场景下不建议持续自由监听。第一版用耳机按钮更安全。

---

### 5.4 TtsSpeaker

职责：

* 使用 Android `TextToSpeech`
* 播放 Agent 返回的 `speak` 消息
* 用户开始说话时立即停止当前播报
* 控制语速、音调和队列策略

`TextToSpeech` 需要初始化完成后才能使用，并且结束时要调用 `shutdown()` 释放资源。([Android Developers][3])

播报规则：

```text
不读代码
不读日志
不读完整 diff
不超过 8 秒
最多给 3 个选项
```

好例子：

> 测试通过了。改了两个文件，主要修复登录状态解析。要提交吗？

坏例子：

> AssertionError expected 200 but got 401 at auth_session_test line 42...

---

### 5.5 AgentSocket

职责：

* 连接 Moontalk Agent Server
* 发送用户输入
* 接收 Agent 事件
* 自动重连
* 心跳检测

连接地址：

```text
ws://<agent-host>:8787/ws
```

客户端发送：

```json
{ "type": "user_input", "payload": { "text": "检查这个 repo 并总结结构" } }
```

```json
{ "type": "status_query", "payload": { "task_id": "current" } }
```

```json
{ "type": "control", "payload": { "action": "cancel" } }
```

服务端接收：

```json
{ "type": "speak", "payload": { "text": "任务完成。", "priority": "normal" } }
```

```json
{ "type": "needs_approval", "payload": { "text": "需要确认是否提交。", "options": ["继续", "取消"] } }
```

---

### 5.6 HeadsetController

职责：

* 使用 `MediaSession`
* 接收耳机媒体按键
* 把按键转成语音窗口触发

`MediaSession` 是 Android 管理媒体会话、媒体按钮和控制器交互的标准 API。([Android Developers][4])

MVP 按键映射：

```text
单击：开始语音识别
识别中单击：停止识别
播报中单击：打断播报并开始识别
双击：查询当前任务状态
长按：暂不处理，避免和系统助手冲突
```

不同耳机的按键行为不完全一致，所以 MVP 不依赖复杂多击逻辑。

---

### 5.7 AudioSession

职责：

* 管理录音 / 播放焦点
* 避免 TTS 和 STT 同时抢音频
* 处理蓝牙耳机输入输出
* 处理音频焦点变化

核心原则：

```text
用户说话优先于系统播报
识别时停止 TTS
播报时不录音
断开耳机时降级到手机扬声器 / 麦克风
```

---

## 6. 驾驶场景安全策略

驾驶场景是核心场景，但必须限制复杂交互。

允许：

* 发起简单任务
* 查询状态
* 听完成结果
* 做简单确认
* 取消任务

不鼓励：

* 听长 diff
* 处理复杂审批
* 多轮 debug 细节
* 长时间自由对话
* 阅读代码内容

驾驶模式下默认播报策略：

```text
只播高优先级事件
每次播报 ≤ 6 秒
每次最多 2 个选项
复杂问题延后处理
```

示例：

> 任务完成。测试通过。要提交吗？你可以说提交或稍后。

---

## 7. 权限

MVP 需要：

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
```

根据 target SDK 和实际 foreground service type，权限可能需要调整。Android 14+ 对前台服务类型有更严格要求。([Android Developers][1])

---

## 8. Foreground Service 设计

服务启动条件：

```text
用户点击 Start Work Session
或调试模式手动启动
```

服务停止条件：

```text
用户点击 Stop Work Session
或 notification 中停止
或 App 主动断开连接
```

Notification 内容：

```text
Moontalk is listening for headset actions
Connected to <server>
```

Notification actions：

```text
Start Listening
Ask Status
Stop Session
```

---

## 9. WebSocket 行为

连接策略：

```text
App 启动服务
→ 建立 WebSocket
→ 发送 ping
→ 等待 speak / task events
```

断线策略：

```text
立即标记 disconnected
3 秒后重连
失败后指数退避，最多 30 秒
重连成功后发送 status_query
```

心跳：

```json
{ "type": "ping" }
```

---

## 10. 语音交互流程

### 10.1 发起任务

```text
用户按耳机按钮
→ App 播放“滴”
→ 开始 SpeechRecognizer
→ 用户说：“检查这个 repo 并总结结构”
→ App 发送 user_input
→ Agent 返回 speak
→ App TTS 播报
```

### 10.2 打断播报

```text
Agent 正在播报
→ 用户按耳机按钮
→ TTS stop
→ 开始识别
```

### 10.3 查询状态

```text
用户双击耳机
→ App 发送 status_query
→ Agent 返回 speak/status
→ App 播报
```

### 10.4 审批

```text
Agent: “需要确认是否提交。你可以说提交或取消。”
用户: “提交”
App → user_input: "提交"
Agent 继续任务
```

---

## 11. Debug UI

MVP 可以保留一个简单界面，便于开发：

```text
Server URL
Connection status
Service status
Mic status
TTS status
Last recognized text
Last sent message
Last received event
Manual text input
Send button
Start / Stop session
```

Debug UI 不代表最终产品形态。

最终产品应该是耳机优先，而不是屏幕优先。

---

## 12. 开发阶段

### Phase 1: 基础闭环

目标：

```text
手动点击按钮
→ 输入文本
→ 发给 Agent
→ 收到 speak
→ TTS 播报
```

完成标准：

* 能连接 `ws://<host>:8787/ws`
* 能发送 `user_input`
* 能播放 `speak.payload.text`

---

### Phase 2: 语音输入

目标：

```text
点击 App 按钮
→ 开始语音识别
→ 识别结果发送给 Agent
```

完成标准：

* SpeechRecognizer 可用
* 识别结果显示在 debug UI
* 识别结果发给 Agent
* 播报时可以被打断

---

### Phase 3: Foreground Service

目标：

```text
锁屏后仍然可以保持语音工作会话
```

完成标准：

* 服务有 notification
* WebSocket 在服务内运行
* TTS 可在后台播放
* 停止服务后资源释放

---

### Phase 4: 耳机按键

目标：

```text
耳机单击打开语音窗口
```

完成标准：

* MediaSession 激活
* 耳机按键能触发识别
* 播报中按键可打断

---

### Phase 5: 驾驶模式

目标：

```text
低打扰、短播报、少选项
```

完成标准：

* Driving Mode 开关
* 播报长度更短
* 默认只播 high priority
* 复杂信息提示稍后查看

---

## 13. 验收标准

第一版 Android App 完成后，应该能做到：

```text
1. 用户启动 Work Session
2. 戴上蓝牙耳机
3. 按耳机按钮
4. 说一句任务
5. 手机识别并发送到 Agent
6. Agent 返回 speak
7. 耳机播放结果
8. 用户可再次按键打断或回应
```

驾驶场景验收：

```text
1. 不需要看屏幕
2. 不需要手动操作手机
3. 每次播报足够短
4. 所有复杂决策延后
5. 用户始终可以说取消
```

---

## 14. 实现优先级

P0：

```text
AgentSocket
TtsSpeaker
VoiceRecognizer
MainActivity debug UI
```

P1：

```text
MoontalkService
Foreground notification
AudioSession
```

P2：

```text
HeadsetController
MediaSession
Driving Mode
```

P3：

```text
Push notification
Android Auto
Custom wake word
Better TTS voice
On-device STT fallback
```

---

## 15. 关键原则

* Android App 要薄
* Agent Server 要聪明
* 耳机是主入口
* 屏幕只是 debug 工具
* 驾驶时只做低认知交互
* 用户说话永远优先于系统播报
* 不要把 Moontalk 做成聊天 App
* 不要把 Moontalk 做成移动 IDE

[1]: https://developer.android.com/about/versions/14/changes/fgs-types-required?utm_source=chatgpt.com "Foreground service types are required | Android Developers"
[2]: https://developer.android.com/reference/android/speech/SpeechRecognizer?utm_source=chatgpt.com "SpeechRecognizer | API reference | Android Developers"
[3]: https://developer.android.com/reference/android/speech/tts/TextToSpeech?utm_source=chatgpt.com "TextToSpeech | API reference | Android Developers"
[4]: https://developer.android.com/reference/android/media/session/MediaSession?utm_source=chatgpt.com "MediaSession | API reference | Android Developers"
