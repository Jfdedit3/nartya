package com.nartya.app.cast;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import com.nartya.app.MainActivity;
import com.nartya.app.core.NartyaCore;

import org.json.JSONObject;

import java.util.Objects;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Pendant un cast, la TV lit la vidéo à travers le téléphone : le processus, le processeur et la
 * Wi-Fi doivent rester actifs écran éteint. La notification permet la pause et l'arrêt.
 */
public class CastForegroundService extends Service {

    private static final String CHANNEL_ID = "nartya_cast";
    private static final int NOTIFICATION_ID = 4202;
    private static final String ACTION_CONTROL = "com.nartya.app.cast.CONTROL";
    private static final String EXTRA_CONTROL = "control";
    /** Garde-fou, si le service n'est jamais arrêté. */
    private static final long WAKE_LOCK_TIMEOUT_MS = 6L * 60 * 60 * 1000;

    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final ExecutorService CONTROL_EXECUTOR = Executors.newSingleThreadExecutor();

    // Lus et écrits sur le fil principal uniquement.
    @Nullable private static CastForegroundService instance;
    private static String title = "Nartya";
    @Nullable private static String deviceName;
    private static boolean paused;

    @Nullable private PowerManager.WakeLock wakeLock;
    @Nullable private WifiManager.WifiLock wifiLock;

    /** À appeler quand un cast est demandé, app au premier plan. */
    public static void start(Context context, @Nullable JSONObject media) {
        String mediaTitle = media != null ? media.optString("title", "") : "";
        MAIN.post(() -> {
            title = mediaTitle.isEmpty() ? "Nartya" : mediaTitle;
            deviceName = null;
            paused = false;
            try {
                // Pas startForegroundService : un échec immédiat du cast l'arrêterait avant
                // startForeground, ce qu'Android punit d'un plantage.
                context.startService(new Intent(context, CastForegroundService.class));
            } catch (Exception ignored) {
                // App déjà en arrière-plan : le cast marche tant que le processus vit.
            }
        });
    }

    public static void stop(Context context) {
        MAIN.post(() -> context.stopService(new Intent(context, CastForegroundService.class)));
    }

    /** Statut du cœur (« cast:status »), reçu chaque seconde. */
    public static void onStatus(Context context, String payloadJson) {
        final JSONObject status;
        try {
            status = new JSONObject(payloadJson);
        } catch (Exception ignored) {
            return;
        }
        if (status.optBoolean("ended", false)) {
            // « switch » : un nouveau cast prend la suite.
            if (!"switch".equals(status.optString("reason"))) stop(context);
            return;
        }
        String device = status.isNull("deviceName") ? null : status.optString("deviceName");
        boolean nowPaused = "PAUSED".equals(status.optString("playerState"));
        MAIN.post(() -> {
            if (Objects.equals(device, deviceName) && nowPaused == paused) return;
            deviceName = device;
            paused = nowPaused;
            if (instance != null) instance.showNotification();
        });
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "Cast vers la TV", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Lecture en cours sur une TV");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        acquireLocks();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_CONTROL.equals(intent.getAction())) {
            String control = intent.getStringExtra(EXTRA_CONTROL);
            CONTROL_EXECUTOR.execute(() -> {
                try {
                    NartyaCore.nativeCall("cast_control", new JSONObject().put("action", control).toString());
                } catch (Throwable ignored) {}
            });
            if ("stop".equals(control)) stopSelf();
            return START_NOT_STICKY;
        }
        showNotification();
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        if (instance == this) instance = null;
        releaseLocks();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void showNotification() {
        try {
            int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
                    : 0;
            ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), type);
        } catch (Exception ignored) {
            // Refusé depuis l'arrière-plan : le cast continue sans cette protection.
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_upload_done)
                .setContentTitle(title)
                .setContentText(deviceName == null ? "Connexion à la TV…" : "Cast sur " + deviceName)
                .setContentIntent(contentIntent)
                .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setOngoing(true);
        if (deviceName != null) {
            builder.addAction(0, paused ? "Lecture" : "Pause", control(1, paused ? "play" : "pause"));
            builder.addAction(0, "Arrêter", control(2, "stop"));
        }
        return builder.build();
    }

    private PendingIntent control(int requestCode, String action) {
        Intent intent = new Intent(this, CastForegroundService.class)
                .setAction(ACTION_CONTROL)
                .putExtra(EXTRA_CONTROL, action);
        return PendingIntent.getService(
                this, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void acquireLocks() {
        try {
            PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (power != null) {
                wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nartya:cast");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
            }
        } catch (Exception ignored) {}
        try {
            WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null) {
                @SuppressWarnings("deprecation")
                int mode = WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wifi.createWifiLock(mode, "nartya:cast");
                wifiLock.setReferenceCounted(false);
                wifiLock.acquire();
            }
        } catch (Exception ignored) {}
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {}
        try {
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Exception ignored) {}
        wakeLock = null;
        wifiLock = null;
    }
}
