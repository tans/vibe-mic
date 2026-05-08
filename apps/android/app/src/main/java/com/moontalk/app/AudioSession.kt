package com.moontalk.app

import android.content.Context

class AudioSession(private val context: Context) {
    fun requestForListening() {
        // TODO: Request audio focus for speech recognition.
    }

    fun requestForSpeaking() {
        // TODO: Request audio focus for TTS playback.
    }

    fun release() {
        // TODO: Abandon audio focus and release routing state.
    }
}
