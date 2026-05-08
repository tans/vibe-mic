package com.moontalk.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    private lateinit var ttsSpeaker: TtsSpeaker
    private lateinit var agentSocket: AgentSocket

    private var connectionStatus by mutableStateOf(ConnectionStatus.Disconnected)
    private var lastReceivedMessage by mutableStateOf("No messages yet")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        ttsSpeaker = TtsSpeaker(this)
        agentSocket = AgentSocket(
            ttsSpeaker = ttsSpeaker,
            onConnectionStatus = { status -> connectionStatus = status },
            onMessage = { message -> lastReceivedMessage = message },
        )

        setContent {
            MoontalkDebugApp(
                connectionStatus = connectionStatus,
                lastReceivedMessage = lastReceivedMessage,
                onConnect = { url -> agentSocket.connect(url) },
                onDisconnect = { agentSocket.disconnect() },
                onSendTest = { agentSocket.sendTest() },
            )
        }
    }

    override fun onDestroy() {
        agentSocket.disconnect()
        ttsSpeaker.shutdown()
        super.onDestroy()
    }
}

@Composable
private fun MoontalkDebugApp(
    connectionStatus: ConnectionStatus,
    lastReceivedMessage: String,
    onConnect: (String) -> Unit,
    onDisconnect: () -> Unit,
    onSendTest: () -> Unit,
) {
    var serverUrl by rememberSaveable { mutableStateOf("ws://10.0.2.2:8787/ws") }
    val scrollState = rememberScrollState()

    MaterialTheme {
        Surface(modifier = Modifier.fillMaxSize()) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(scrollState)
                    .padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Text(
                    text = "Moontalk",
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.SemiBold,
                )

                Text(
                    text = "Debug voice gateway",
                    style = MaterialTheme.typography.bodyMedium,
                )

                OutlinedTextField(
                    value = serverUrl,
                    onValueChange = { serverUrl = it },
                    label = { Text("Server URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Button(
                        onClick = { onConnect(serverUrl) },
                        modifier = Modifier.weight(1f),
                    ) {
                        Text("Connect")
                    }

                    Button(
                        onClick = onDisconnect,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text("Disconnect")
                    }
                }

                Button(
                    onClick = onSendTest,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Send Test")
                }

                Spacer(modifier = Modifier.height(8.dp))

                StatusBlock(
                    label = "Connection status",
                    value = connectionStatus.name,
                )

                StatusBlock(
                    label = "Last received message",
                    value = lastReceivedMessage,
                )
            }
        }
    }
}

@Composable
private fun StatusBlock(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.SemiBold,
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}
