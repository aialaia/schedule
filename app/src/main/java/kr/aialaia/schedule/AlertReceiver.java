package kr.aialaia.schedule;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONObject;

/** 화면이 계산한 '언제, 무슨 말' 목록을 받아 그 시각에 알림을 띄워요. 다시 켜면 남은 알림을 다시 맞춰요. */
public class AlertReceiver extends BroadcastReceiver {
    private static final String ACTION = "kr.aialaia.schedule.ALERT";
    private static final String CHANNEL = "plan";
    private static final String PREFS = "alerts";
    private static final int MAX = 20;

    @Override
    public void onReceive(Context c, Intent intent) {
        String act = intent == null ? null : intent.getAction();
        if (ACTION.equals(act)) {
            show(c, intent.getIntExtra("id", 0), intent.getStringExtra("title"), intent.getStringExtra("text"));
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(act) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(act)) {
            schedule(c, c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("list", "[]"));
        }
    }

    private static PendingIntent pi(Context c, int id, String title, String text, int flags) {
        Intent i = new Intent(c, AlertReceiver.class).setAction(ACTION);
        if (title != null) {
            i.putExtra("id", id);
            i.putExtra("title", title);
            i.putExtra("text", text);
        }
        return PendingIntent.getBroadcast(c, 7000 + id, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    /** json: [{at(ms), title, text}] — 예전 알림은 모두 지우고 새로 맞춰요 */
    static void schedule(Context c, String json) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (int id = 1; id <= MAX; id++) {
            PendingIntent old = pi(c, id, null, null, PendingIntent.FLAG_NO_CREATE);
            if (old != null) {
                am.cancel(old);
                old.cancel();
            }
        }
        JSONArray keep = new JSONArray();
        long now = System.currentTimeMillis();
        try {
            JSONArray arr = new JSONArray(json == null ? "[]" : json);
            int id = 0;
            for (int k = 0; k < arr.length() && id < MAX; k++) {
                JSONObject o = arr.optJSONObject(k);
                if (o == null || o.optLong("at", 0) <= now) continue;
                id++;
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, o.optLong("at"),
                        pi(c, id, o.optString("title"), o.optString("text"), PendingIntent.FLAG_UPDATE_CURRENT));
                keep.put(o);
            }
        } catch (Exception ignored) {
        }
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("list", keep.toString()).apply();
    }

    private static void show(Context c, int id, String title, String text) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || !nm.areNotificationsEnabled()) return;
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "일정 알림", NotificationManager.IMPORTANCE_DEFAULT));
            Intent open = new Intent(c, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent tap = PendingIntent.getActivity(c, 7100, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            // 잠금화면에는 자세한 내용이 보이지 않게 해요
            Notification pub = new Notification.Builder(c, CHANNEL)
                    .setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle("스케줄")
                    .setContentText("새 알림이 있어요")
                    .build();
            Notification n = new Notification.Builder(c, CHANNEL)
                    .setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle(title == null ? "스케줄" : title)
                    .setContentText(text == null ? "" : text)
                    .setStyle(new Notification.BigTextStyle().bigText(text == null ? "" : text))
                    .setVisibility(Notification.VISIBILITY_PRIVATE)
                    .setPublicVersion(pub)
                    .setContentIntent(tap)
                    .setAutoCancel(true)
                    .build();
            nm.notify(7200 + id, n);
        } catch (Exception ignored) {
        }
    }
}
