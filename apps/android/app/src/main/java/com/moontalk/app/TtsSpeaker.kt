package com.moontalk.app

import android.content.Context
import android.os.SystemClock
import android.speech.tts.TextToSpeech
import java.util.Locale

class TtsSpeaker(context: Context) : TextToSpeech.OnInitListener {
    private val textToSpeech = TextToSpeech(context.applicationContext, this)
    private var isReady = false
    private var pendingText: String? = null

    override fun onInit(status: Int) {
        isReady = status == TextToSpeech.SUCCESS
        if (!isReady) return

        textToSpeech.language = Locale.getDefault()
        pendingText?.let { text ->
            pendingText = null
            speak(text)
        }
    }

    fun speak(text: String) {
        if (text.isBlank()) return

        if (!isReady) {
            pendingText = text
            return
        }

        textToSpeech.speak(
            text,
            TextToSpeech.QUEUE_FLUSH,
            null,
            "moontalk-${SystemClock.elapsedRealtime()}",
        )
    }

    fun stop() {
        textToSpeech.stop()
    }

    fun shutdown() {
        pendingText = null
        textToSpeech.stop()
        textToSpeech.shutdown()
    }
}
