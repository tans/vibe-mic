package com.moontalk.app

import android.app.Service
import android.content.Intent
import android.os.IBinder

class MoontalkService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // TODO: Move the voice session loop here with a foreground notification.
        return START_NOT_STICKY
    }
}
