package com.moontalk.app

enum class ConnectionStatus {
    Disconnected,
    Connecting,
    Connected,
    Error,
}

data class AppState(
    val serverUrl: String = "ws://10.0.2.2:8787/ws",
    val connectionStatus: ConnectionStatus = ConnectionStatus.Disconnected,
    val lastReceivedMessage: String = "No messages yet",
)
