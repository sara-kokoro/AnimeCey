package online.magistream.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private long lastBack = 0;

    /**
     * Fonctions du téléphone mises à disposition de l'interface (window.MagiNative).
     */
    /** Page à ouvrir après un clic sur une notification (lue par le site au démarrage). */
    static String pendingPath = null;

    private void readPath(Intent i) {
        if (i == null) return;
        String p = i.getStringExtra("magi_path");
        if (p != null && p.startsWith("/")) {
            pendingPath = p;
            i.removeExtra("magi_path");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        readPath(intent);
        if (pendingPath != null) {
            try {
                final String path = org.json.JSONObject.quote(pendingPath);
                pendingPath = null;
                // l'interface est déjà ouverte : elle change d'écran sans se recharger (voir src/mobile/main.tsx)
                getBridge().getWebView().evaluateJavascript("window.__magiOpen && window.__magiOpen(" + path + ")", null);
            } catch (Exception ignored) {
                // le site lira pendingPath au prochain démarrage
            }
        }
    }

    class OfflineApi {
        private final Context ctx;

        OfflineApi(Context ctx) {
            this.ctx = ctx;
        }

        /** Épisodes téléchargés (JSON). */
        @JavascriptInterface
        public String list() {
            return DownloadStore.doneJson(ctx);
        }

        /** Supprime un épisode téléchargé (fichier + fiche), pour la page hors connexion. */
        @JavascriptInterface
        public void remove(int episodeId) {
            try {
                DownloadService.cancel(ctx, episodeId);
                DownloadService.deleteFiles(ctx, episodeId);
                DownloadStore.remove(ctx, episodeId);
            } catch (Exception ignored) {
                // suppression impossible : la page affichera l'erreur au rechargement de la liste
            }
        }

        /** Plein écran : paysage + barres système masquées, ou retour au mode normal. */
        @JavascriptInterface
        public void setFullscreen(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    setRequestedOrientation(on
                            ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                            : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                    WindowInsetsControllerCompat c =
                            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
                    if (on) {
                        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                        c.hide(WindowInsetsCompat.Type.systemBars());
                    } else {
                        c.show(WindowInsetsCompat.Type.systemBars());
                    }
                }
            });
        }

        /** Numéro de version de l'application installée (= numéro de build GitHub). */
        @JavascriptInterface
        public int appVersion() {
            try {
                PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
                return (int) (android.os.Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            } catch (Exception e) {
                return 0;
            }
        }

        /**
         * Icône de l'app (plan Pro) : "default", "maki", "bouh" ou "nuit". Les alias de lanceur sont créés par
         * scripts/prepare-android.py à partir de app/icons/*.png ; sans fichier, la fonction renvoie false.
         */
        @JavascriptInterface
        public boolean setAppIcon(String name) {
            try {
                String want = (name == null || name.isEmpty() || name.equals("default"))
                        ? "Default"
                        : Character.toUpperCase(name.charAt(0)) + name.substring(1).toLowerCase();
                String[] all = {"Default", "Maki", "Bouh", "Nuit"};
                boolean known = false;
                for (String a : all) {
                    if (a.equals(want)) known = true;
                }
                if (!known) return false;
                PackageManager pm = ctx.getPackageManager();
                // on active d'abord la nouvelle icône, puis on éteint les autres : le lanceur n'est jamais sans icône
                try {
                    pm.setComponentEnabledSetting(new ComponentName(ctx, "online.magistream.app.Icon" + want),
                            PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
                } catch (Exception e) {
                    return false;
                }
                for (String a : all) {
                    if (a.equals(want)) continue;
                    try {
                        pm.setComponentEnabledSetting(new ComponentName(ctx, "online.magistream.app.Icon" + a),
                                PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                    } catch (Exception ignored) {
                        // alias absent : rien à éteindre
                    }
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** Icône actuellement active : "default", "maki", "bouh" ou "nuit". */
        @JavascriptInterface
        public String getAppIcon() {
            try {
                PackageManager pm = ctx.getPackageManager();
                String[] alts = {"maki", "bouh", "nuit"};
                for (String a : alts) {
                    String cls = "online.magistream.app.Icon" + Character.toUpperCase(a.charAt(0)) + a.substring(1);
                    if (pm.getComponentEnabledSetting(new ComponentName(ctx, cls)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) return a;
                }
            } catch (Exception ignored) {
                // doute : icône d'origine
            }
            return "default";
        }

        /** Envoie le fichier APK installé (WhatsApp, Telegram, Bluetooth...) : aucun lien vers le dépôt. */
        @JavascriptInterface
        public void shareApk() {
            new Thread(() -> {
                try {
                    java.io.File out = new java.io.File(ctx.getCacheDir(), "MagiStream.apk");
                    try (java.io.InputStream in = new java.io.FileInputStream(ctx.getApplicationInfo().sourceDir);
                         java.io.OutputStream os = new java.io.FileOutputStream(out)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                    }
                    Uri uri = androidx.core.content.FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", out);
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("application/vnd.android.package-archive");
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.setClipData(android.content.ClipData.newRawUri("MagiStream", uri));
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    runOnUiThread(() -> startActivity(Intent.createChooser(send, "Envoyer MagiStream")));
                } catch (Exception e) {
                    runOnUiThread(() -> Toast.makeText(MainActivity.this, "Impossible de préparer le fichier", Toast.LENGTH_SHORT).show());
                }
            }).start();
        }

        /** Ouvre un lien https dans le navigateur du téléphone (téléchargement de la mise à jour). */
        @JavascriptInterface
        public void openExternal(final String url) {
            if (url == null || !url.startsWith("https://")) return;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {
                        // aucun navigateur : rien à faire
                    }
                }
            });
        }

        /** true si la connexion active est du Wi-Fi (ou Ethernet) ; utilisé par « Wi-Fi seulement ». */
        @JavascriptInterface
        public boolean isWifi() {
            try {
                ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
                Network n = cm.getActiveNetwork();
                if (n == null) return false;
                NetworkCapabilities c = cm.getNetworkCapabilities(n);
                return c != null && (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                        || c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET));
            } catch (Exception e) {
                return true; // doute : on ne bloque pas le téléchargement
            }
        }

        /** Le site donne l'adresse de l'API : active les notifications du bot (vérification toutes les ~15 min). */
        @JavascriptInterface
        public void configure(String apiBase) {
            if (apiBase == null || !apiBase.startsWith("https://")) return;
            ctx.getSharedPreferences(MagiNotifyWorker.PREFS, Context.MODE_PRIVATE).edit().putString("api", apiBase).apply();
            try {
                MagiNotifyWorker.schedule(ctx);
                MagiFirebaseService.syncToken(ctx);
            } catch (Exception ignored) {
                // WorkManager indisponible : pas de notifications
            }
        }

        /** Page demandée par un clic sur une notification (une seule lecture). */
        @JavascriptInterface
        public String consumeOpenPath() {
            String p = pendingPath;
            pendingPath = null;
            return p == null ? "" : p;
        }

        /** Dernière pub « hors ligne » (JSON avec image en data-URL), gardée pour la page sans connexion. */
        @JavascriptInterface
        public void saveOfflineAd(String json) {
            if (json == null || json.length() > 3_000_000) return;
            ctx.getSharedPreferences(MagiNotifyWorker.PREFS, Context.MODE_PRIVATE).edit().putString("offline_ad", json).apply();
        }

        @JavascriptInterface
        public String getOfflineAd() {
            return ctx.getSharedPreferences(MagiNotifyWorker.PREFS, Context.MODE_PRIVATE).getString("offline_ad", "");
        }

        /** Vignettes paysage des animés téléchargés (data-URL JPEG réduites), par identifiant d'animé. */
        @JavascriptInterface
        public void saveCover(String animeId, String dataUrl) {
            if (animeId == null || dataUrl == null || dataUrl.length() > 400_000) return;
            ctx.getSharedPreferences("magi_covers", Context.MODE_PRIVATE).edit().putString(animeId, dataUrl).apply();
        }

        @JavascriptInterface
        public void removeCover(String animeId) {
            if (animeId == null) return;
            ctx.getSharedPreferences("magi_covers", Context.MODE_PRIVATE).edit().remove(animeId).apply();
        }

        @JavascriptInterface
        public String getCovers() {
            java.util.Map<String, ?> all = ctx.getSharedPreferences("magi_covers", Context.MODE_PRIVATE).getAll();
            org.json.JSONObject o = new org.json.JSONObject();
            try {
                for (java.util.Map.Entry<String, ?> e : all.entrySet()) {
                    if (e.getValue() instanceof String) o.put(e.getKey(), (String) e.getValue());
                }
            } catch (Exception ignored) {
            }
            return o.toString();
        }

        /** Garde l'écran allumé pendant la lecture. */
        @JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MagiDownloaderPlugin.class);
        super.onCreate(savedInstanceState);
        try {
            WebView webView = getBridge().getWebView();
            webView.addJavascriptInterface(new OfflineApi(getApplicationContext()), "MagiNative");
        } catch (Exception ignored) {
            // la page hors connexion affichera alors un message d'erreur
        }

        readPath(getIntent());

        // Android 13+ : autorisation d'afficher les notifications (téléchargements et nouveautés)
        if (android.os.Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 4242);
        }

        // Bouton « retour » : revient à la page précédente ; il faut le presser deux fois de suite pour quitter l'app.
        // (ajouté après celui de Capacitor : il passe en premier)
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                final WebView wv = getBridge().getWebView();
                if (wv.canGoBack()) {
                    wv.goBack();
                    return;
                }
                // Historique du site (pages ouvertes sans rechargement) : on laisse la page revenir en arrière
                wv.evaluateJavascript("(function(){return history.length})()", new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        int n = 0;
                        try {
                            n = Integer.parseInt(value.replace("\"", "").trim());
                        } catch (Exception ignored) {
                            // valeur illisible : on considère qu'il n'y a pas d'historique
                        }
                        if (n > 1) {
                            wv.evaluateJavascript("history.back()", null);
                            return;
                        }
                        long now = System.currentTimeMillis();
                        if (now - lastBack < 2000) {
                            finish();
                        } else {
                            lastBack = now;
                            Toast.makeText(MainActivity.this, "Appuie encore une fois pour quitter", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
            }
        });
    }
}
