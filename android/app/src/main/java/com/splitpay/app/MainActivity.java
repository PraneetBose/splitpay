package com.splitpay.app;

import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(true);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void shareAppApk(String message) {
                    runOnUiThread(() -> {
                        try {
                            ApplicationInfo appInfo = getApplicationContext().getApplicationInfo();
                            File srcApk = new File(appInfo.sourceDir);

                            File cacheDir = new File(getCacheDir(), "shared_apk");
                            if (!cacheDir.exists()) {
                                cacheDir.mkdirs();
                            }
                            File destApk = new File(cacheDir, "SplitPay.apk");

                            // Copy APK to cache directory if not already copied or if size changed
                            if (!destApk.exists() || destApk.length() != srcApk.length()) {
                                FileInputStream in = new FileInputStream(srcApk);
                                FileOutputStream out = new FileOutputStream(destApk);
                                byte[] buf = new byte[8192];
                                int len;
                                while ((len = in.read(buf)) > 0) {
                                    out.write(buf, 0, len);
                                }
                                in.close();
                                out.close();
                            }

                            Uri apkUri = FileProvider.getUriForFile(
                                MainActivity.this,
                                getPackageName() + ".fileprovider",
                                destApk
                            );

                            Intent intent = new Intent(Intent.ACTION_SEND);
                            intent.setType("application/vnd.android.package-archive");
                            intent.putExtra(Intent.EXTRA_STREAM, apkUri);
                            intent.putExtra(Intent.EXTRA_TEXT, message);
                            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                            // Attempt WhatsApp direct share first, fallback to system chooser
                            intent.setPackage("com.whatsapp");
                            try {
                                startActivity(intent);
                            } catch (Exception e) {
                                Intent chooser = Intent.createChooser(intent, "Share SplitPay APK via");
                                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                startActivity(chooser);
                            }
                        } catch (Exception err) {
                            err.printStackTrace();
                        }
                    });
                }
            }, "AndroidNative");
        }
    }
}
