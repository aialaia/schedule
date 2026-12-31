package kr.aialaia.schedule;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.AtomicFile;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final int REQ_SAVE = 11;
    private static final int REQ_OPEN = 12;
    private static final int REQ_SOURCE = 14;
    private static final int REQ_NOTI = 21;
    private static final int MAX_FILE = 10 * 1024 * 1024;

    private static final ExecutorService BG = Executors.newSingleThreadExecutor();
    private static WeakReference<MainActivity> current = new WeakReference<>(null);

    private WebView web;
    private volatile int newVersion;
    private boolean updating;
    private String pendingSave;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        current = new WeakReference<>(this);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // 화면은 인터넷에 접속하지 못하게 막아요 (업데이트는 Updater 가 따로 해요)
        s.setBlockNetworkLoads(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !"file".equals(request.getUrl().getScheme());
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        emit("resume", "{}");
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("(window.onBack && window.onBack()) ? '1' : '0'", v -> {
            if (!"\"1\"".equals(v)) finish();
        });
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.removeJavascriptInterface("Android");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private void emit(String event, String payload) {
        if (web == null) return;
        web.evaluateJavascript("window.__native && window.__native(" + JSONObject.quote(event) + ","
                + JSONObject.quote(payload) + ")", null);
    }

    /** 설치 단계 알림: confirm(설치 창 뜸) / cancel / fail */
    static void updateEvent(String state) {
        MainActivity a = current.get();
        if (a == null) return;
        a.runOnUiThread(() -> {
            a.updating = false;
            a.emit("update", "{\"st\":\"" + state + "\"}");
        });
    }

    @SuppressWarnings("deprecation")
    private int myVersion() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private void startUpdate() {
        if (updating || newVersion <= myVersion()) return;
        updating = true;
        final int v = newVersion;
        final Context app = getApplicationContext();
        emit("update", "{\"st\":\"down\",\"p\":0}");
        BG.execute(() -> {
            try {
                Updater.install(app, v, p -> runOnUiThread(() -> emit("update", "{\"st\":\"down\",\"p\":" + p + "}")));
            } catch (Exception e) {
                updateEvent("fail");
            }
        });
    }

    private static String result(boolean ok, String key, String value) {
        JSONObject o = new JSONObject();
        try {
            o.put("ok", ok);
            o.put(key, value);
        } catch (Exception ignored) {
        }
        return o.toString();
    }

    private boolean notifAllowed() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.areNotificationsEnabled();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == REQ_NOTI) emit("notif", "{\"ok\":" + notifAllowed() + "}");
    }

    private static String read(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            if (out.size() > MAX_FILE) throw new IllegalStateException("파일이 너무 커요");
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    @Override
    protected void onActivityResult(int code, int resultCode, Intent data) {
        super.onActivityResult(code, resultCode, data);
        if (code == REQ_SOURCE) {
            if (getPackageManager().canRequestPackageInstalls()) startUpdate();
            else emit("update", "{\"st\":\"denied\"}");
            return;
        }
        Uri uri = resultCode == RESULT_OK && data != null ? data.getData() : null;
        if (code == REQ_SAVE) {
            String text = pendingSave;
            pendingSave = null;
            if (uri == null) return;
            if (text == null) {
                emit("saved", result(false, "msg", "다시 한 번 눌러 주세요"));
                return;
            }
            try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                if (os == null) throw new IllegalStateException("파일을 열 수 없어요");
                os.write(text.getBytes(StandardCharsets.UTF_8));
                emit("saved", result(true, "msg", ""));
            } catch (Exception e) {
                emit("saved", result(false, "msg", "저장하지 못했어요"));
            }
        } else if (code == REQ_OPEN) {
            if (uri == null) return;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IllegalStateException("파일을 열 수 없어요");
                emit("opened", result(true, "text", read(in)));
            } catch (Exception e) {
                emit("opened", result(false, "msg", "파일을 읽지 못했어요"));
            }
        }
    }

    private AtomicFile dataFile() {
        return new AtomicFile(new File(getFilesDir(), "data.json"));
    }

    private class Bridge {
        /** 기록이 없으면 "", 파일이 있는데 못 읽으면 "ERR" (덮어쓰지 않게) */
        @JavascriptInterface
        public String load() {
            AtomicFile f = dataFile();
            try (InputStream in = f.openRead()) {
                return read(in);
            } catch (java.io.FileNotFoundException e) {
                return "";
            } catch (Exception e) {
                return "ERR";
            }
        }

        @JavascriptInterface
        public boolean save(String json) {
            AtomicFile f = dataFile();
            FileOutputStream out = null;
            try {
                out = f.startWrite();
                out.write(json.getBytes(StandardCharsets.UTF_8));
                f.finishWrite(out);
                return true;
            } catch (Exception e) {
                if (out != null) f.failWrite(out);
                return false;
            }
        }

        @JavascriptInterface
        public String version() {
            return "1.0." + myVersion();
        }

        @JavascriptInterface
        public void checkUpdate() {
            BG.execute(() -> {
                String r;
                try {
                    int v = Updater.latest();
                    newVersion = v;
                    r = v > myVersion() ? "{\"st\":\"has\",\"v\":\"1.0." + v + "\"}" : "{\"st\":\"latest\"}";
                } catch (Exception e) {
                    r = "{\"st\":\"offline\"}";
                }
                final String out = r;
                runOnUiThread(() -> emit("update", out));
            });
        }

        /** 처음 한 번은 '이 앱에서 설치 허용'을 켜야 해요 */
        @SuppressWarnings("deprecation")
        @JavascriptInterface
        public void installUpdate() {
            runOnUiThread(() -> {
                if (getPackageManager().canRequestPackageInstalls()) {
                    startUpdate();
                    return;
                }
                try {
                    startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName())), REQ_SOURCE);
                } catch (Exception e) {
                    emit("update", "{\"st\":\"denied\"}");
                }
            });
        }

        @JavascriptInterface
        public void setAlerts(String json) {
            AlertReceiver.schedule(getApplicationContext(), json);
        }

        @JavascriptInterface
        public boolean notifAllowed() {
            return MainActivity.this.notifAllowed();
        }

        @JavascriptInterface
        public void askNotif() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !MainActivity.this.notifAllowed()) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTI);
                } else {
                    emit("notif", "{\"ok\":" + MainActivity.this.notifAllowed() + "}");
                }
            });
        }

        @SuppressWarnings("deprecation")
        @JavascriptInterface
        public void saveFile(String name, String text) {
            runOnUiThread(() -> {
                try {
                    pendingSave = text;
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                            .putExtra(Intent.EXTRA_TITLE, name), REQ_SAVE);
                } catch (Exception e) {
                    emit("saved", result(false, "msg", "저장 화면을 열 수 없어요"));
                }
            });
        }

        /** 백업 파일을 붙인 메일 쓰기 화면을 열어요. 보내기는 메일 앱에서 직접 눌러요 */
        @JavascriptInterface
        public void mailBackup(String to, String name, String text) {
            runOnUiThread(() -> {
                try {
                    File dir = ShareProvider.dir(MainActivity.this);
                    dir.mkdirs();
                    File[] old = dir.listFiles();
                    if (old != null) for (File f : old) f.delete();
                    try (FileOutputStream out = new FileOutputStream(new File(dir, name))) {
                        out.write(text.getBytes(StandardCharsets.UTF_8));
                    }
                    Uri uri = ShareProvider.uri(name);
                    Intent i = new Intent(Intent.ACTION_SEND).setType("application/json")
                            .putExtra(Intent.EXTRA_SUBJECT, name.replace(".json", ""))
                            .putExtra(Intent.EXTRA_TEXT, "스케줄 앱 백업 파일이에요. 앱의 설정 → 불러오기에서 이 파일을 고르면 일정이 돌아와요.")
                            .putExtra(Intent.EXTRA_STREAM, uri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    if (!to.isEmpty()) i.putExtra(Intent.EXTRA_EMAIL, new String[]{to});
                    i.setClipData(ClipData.newRawUri("", uri));
                    // 메일 앱만 고르게 해요
                    i.setSelector(new Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:")));
                    startActivity(i);
                } catch (android.content.ActivityNotFoundException e) {
                    emit("mail", result(false, "msg", "메일 앱을 찾지 못했어요"));
                } catch (Exception e) {
                    emit("mail", result(false, "msg", "메일을 준비하지 못했어요"));
                }
            });
        }

        @SuppressWarnings("deprecation")
        @JavascriptInterface
        public void openFile() {
            runOnUiThread(() -> {
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), REQ_OPEN);
                } catch (Exception e) {
                    emit("opened", result(false, "msg", "파일 화면을 열 수 없어요"));
                }
            });
        }
    }
}
