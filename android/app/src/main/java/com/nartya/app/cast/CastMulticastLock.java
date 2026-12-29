package com.nartya.app.cast;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.Looper;

/** Sans ce verrou, la Wi-Fi d'Android jette les réponses mDNS et aucune TV n'apparaît. */
public final class CastMulticastLock {
    // Durée d'écoute du cœur sans nouvel appel (DISCOVERY_IDLE, crates/nartya-core/src/cast/mod.rs).
    private static final long HOLD_MS = 3 * 60 * 1000;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final Runnable RELEASE = CastMulticastLock::release;
    private static WifiManager.MulticastLock lock;

    private CastMulticastLock() {}

    /** Prend le verrou ou le prolonge. */
    public static synchronized void hold(Context context) {
        MAIN.removeCallbacks(RELEASE);
        try {
            if (lock == null) {
                WifiManager wifi = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wifi == null) return;
                lock = wifi.createMulticastLock("nartya:cast");
                lock.setReferenceCounted(false);
            }
            lock.acquire();
        } catch (Exception ignored) {
            // L'ajout par adresse IP reste possible.
        }
        MAIN.postDelayed(RELEASE, HOLD_MS);
    }

    private static synchronized void release() {
        try {
            if (lock != null && lock.isHeld()) lock.release();
        } catch (Exception ignored) {}
    }
}
