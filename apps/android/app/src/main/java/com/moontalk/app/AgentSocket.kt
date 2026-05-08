package com.moontalk.app

import android.os.Handler
import android.os.Looper
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject

class AgentSocket(
    private val ttsSpeaker: TtsSpeaker,
    private val onConnectionStatus: (ConnectionStatus) -> Unit,
    private val onMessage: (String) -> Unit,
) {
    private val client = OkHttpClient()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var webSocket: WebSocket? = null

    fun connect(serverUrl: String) {
        disconnect()
        postStatus(ConnectionStatus.Connecting)

        val request = Request.Builder()
            .url(serverUrl)
            .build()

        webSocket = client.newWebSocket(request, listener)
    }

    fun disconnect() {
        webSocket?.close(1000, "Client disconnected")
        webSocket = null
        postStatus(ConnectionStatus.Disconnected)
    }

    fun sendTest() {
        sendUserInput("检查这个 repo 并总结结构")
    }

    fun sendUserInput(text: String) {
        val socket = webSocket
        if (socket == null) {
            postMessage("Not connected.")
            postStatus(ConnectionStatus.Disconnected)
            return
        }

        val message = JSONObject()
            .put("type", "user_input")
            .put(
                "payload",
                JSONObject().put("text", text),
            )
            .toString()

        socket.send(message)
        postMessage("Sent: $text")
    }

    private val listener = object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) {
            postStatus(ConnectionStatus.Connected)
            postMessage("Connected.")
        }

        override fun onMessage(webSocket: WebSocket, text: String) {
            postMessage(text)
            handleServerMessage(text)
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
            webSocket.close(code, reason)
            postStatus(ConnectionStatus.Disconnected)
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
            postStatus(ConnectionStatus.Disconnected)
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            postStatus(ConnectionStatus.Error)
            postMessage("WebSocket error: ${t.message ?: "unknown error"}")
        }
    }

    private fun handleServerMessage(text: String) {
        runCatching {
            val message = JSONObject(text)
            if (message.optString("type") != "speak") return

            val spokenText = message
                .optJSONObject("payload")
                ?.optString("text")
                .orEmpty()

            if (spokenText.isNotBlank()) {
                ttsSpeaker.speak(spokenText)
            }
        }.onFailure {
            postMessage("Received non-JSON message: $text")
        }
    }

    private fun postStatus(status: ConnectionStatus) {
        mainHandler.post { onConnectionStatus(status) }
    }

    private fun postMessage(message: String) {
        mainHandler.post { onMessage(message) }
    }
}
