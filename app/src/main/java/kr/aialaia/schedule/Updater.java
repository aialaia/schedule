package kr.aialaia.schedule;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 새 버전 확인·받기·설치. 이 앱에서 인터넷을 쓰는 곳은 여기뿐이에요.
 * 정해진 깃허브 주소에서 받기만 하고, 기록은 아무것도 보내지 않아요.
 * 서명이 다른 파일은 안드로이드가 설치를 막아요.
 */
public class Updater extends BroadcastReceiver {
    private static final String BASE = "https://github.com/aialaia/schedule/releases/";
    private static final Pattern TAG = Pattern.compile("/releases/tag/v1\\.0\\.(\\d{1,6})$");
    private static final long MAX = 100L * 1024 * 1024;

    interface Progress {
        void at(int percent);
    }

    private static HttpURLConnection open(String url, boolean follow) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setInstanceFollowRedirects(follow);
        c.setRequestProperty("User-Agent", "schedule");
        return c;
    }

    /** 가장 새 버전 번호 (v1.0.N 의 N) */
    static int latest() throws Exception {
        HttpURLConnection c = open(BASE + "latest", false);
        try {
            c.getResponseCode();
            String to = c.getHeaderField("Location");
            Matcher m = TAG.matcher(to == null ? "" : to);
            if (!m.find()) throw new IllegalStateException("no release");
            return Integer.parseInt(m.group(1));
        } finally {
            c.disconnect();
        }
    }

    /** 받으면서 바로 설치 준비를 하고, 끝나면 휴대폰의 설치 확인 창을 띄워요 */
    static void install(Context ctx, int version, Progress progress) throws Exception {
        PackageInstaller pi = ctx.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(ctx.getPackageName());
        int id = pi.createSession(params);
        HttpURLConnection c = null;
        try (PackageInstaller.Session s = pi.openSession(id)) {
            c = open(BASE + "download/v1.0." + version + "/schedule.apk", true);
            if (c.getResponseCode() != 200) throw new IllegalStateException("download");
            long total = c.getContentLengthLong(), done = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = s.openWrite("app.apk", 0, -1)) {
                byte[] buf = new byte[16384];
                int n, last = -1;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    done += n;
                    if (done > MAX) throw new IllegalStateException("size");
                    int p = total > 0 ? (int) (done * 100 / total) : 0;
                    if (p / 10 != last / 10 || last < 0) progress.at(p);
                    last = p;
                }
                s.fsync(out);
            }
            if (total > 0 && done != total) throw new IllegalStateException("incomplete");
            // 설치 결과를 휴대폰이 채워 넣어야 해서 MUTABLE 이 필요해요 (받는 곳은 이 앱으로 고정)
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(ctx, id, new Intent(ctx, Updater.class), flags).getIntentSender());
        } catch (Exception e) {
            try {
                pi.abandonSession(id);
            } catch (Exception ignored) {
            }
            throw e;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onReceive(Context ctx, Intent intent) {
        int st = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Object o = Build.VERSION.SDK_INT >= 33
                    ? intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                    : intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (o instanceof Intent) {
                try {
                    ctx.startActivity(((Intent) o).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                    MainActivity.updateEvent("confirm");
                    return;
                } catch (Exception ignored) {
                }
            }
            MainActivity.updateEvent("fail");
        } else if (st == PackageInstaller.STATUS_FAILURE_ABORTED) {
            MainActivity.updateEvent("cancel");
        } else if (st != PackageInstaller.STATUS_SUCCESS) {
            MainActivity.updateEvent("fail");
        }
    }
}
