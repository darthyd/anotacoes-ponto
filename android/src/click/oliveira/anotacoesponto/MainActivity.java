package click.oliveira.anotacoesponto;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Anotações do Ponto — app offline. A interface é HTML/CSS/JS local
 * (assets/www); esta Activity só cuida de persistência interna, clipboard,
 * backup via seletor de arquivos do Android e abertura dos PDFs embutidos.
 * Sem permissão de INTERNET: nenhum dado sai do aparelho.
 */
public class MainActivity extends Activity {

    private static final int REQ_EXPORT = 1001;
    private static final int REQ_IMPORT = 1002;
    private static final int REQ_SAVE_PDF = 1003;

    private WebView webView;
    private String pendingExport;
    private String pendingPdfName;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webView.setBackgroundColor(Color.parseColor("#eef2f5"));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setSupportZoom(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                // Só os assets locais; qualquer outra navegação é bloqueada.
                return !url.startsWith("file:///android_asset/");
            }
        });
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        setContentView(webView);
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    public void onBackPressed() {
        webView.evaluateJavascript(
                "window.__handleBack ? window.__handleBack() : false",
                value -> {
                    if (!"true".equals(value)) finish();
                });
    }

    private void jsCallback(String fn, String argJson) {
        runOnUiThread(() -> webView.evaluateJavascript(
                "window." + fn + " && window." + fn + "(" + argJson + ")", null));
    }

    private void toast(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }

    /* ---------------- persistência interna ---------------- */

    private File dataFile() {
        return new File(getFilesDir(), "dados.json");
    }

    private synchronized String readData() {
        File f = dataFile();
        if (!f.exists()) return "";
        try (InputStream in = new FileInputStream(f)) {
            return new String(readAll(in), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    private synchronized boolean writeData(String json) {
        File tmp = new File(getFilesDir(), "dados.json.tmp");
        try (OutputStream out = new FileOutputStream(tmp)) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
            out.flush();
        } catch (IOException e) {
            return false;
        }
        File target = dataFile();
        if (target.exists() && !target.delete()) return false;
        return tmp.renameTo(target);
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        return bos.toByteArray();
    }

    /* ---------------- backup / PDFs (Storage Access Framework) ---------------- */

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        Uri uri = (data != null) ? data.getData() : null;
        boolean ok = resultCode == RESULT_OK && uri != null;

        if (requestCode == REQ_EXPORT) {
            boolean done = false;
            if (ok && pendingExport != null) {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    if (out != null) {
                        out.write(pendingExport.getBytes(StandardCharsets.UTF_8));
                        done = true;
                    }
                } catch (IOException ignored) { }
            }
            pendingExport = null;
            jsCallback("__onExportDone", Boolean.toString(done));
        } else if (requestCode == REQ_IMPORT) {
            if (!ok) return; // cancelado: nada a fazer
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IOException("arquivo vazio");
                String text = new String(readAll(in), StandardCharsets.UTF_8);
                jsCallback("__onImport", JSONObject.quote(text));
            } catch (IOException e) {
                jsCallback("__onImportError",
                        JSONObject.quote("Não consegui ler esse arquivo de backup."));
            }
        } else if (requestCode == REQ_SAVE_PDF) {
            boolean done = false;
            if (ok && pendingPdfName != null) {
                try (InputStream in = getAssets().open("documentos/" + pendingPdfName);
                     OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    if (out != null) {
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        done = true;
                    }
                } catch (IOException ignored) { }
            }
            pendingPdfName = null;
            jsCallback("__onPdfSaved", Boolean.toString(done));
        }
    }

    /* ---------------- ponte JS ---------------- */

    public class Bridge {

        @JavascriptInterface
        public String loadData() {
            return readData();
        }

        @JavascriptInterface
        public boolean saveData(String json) {
            return writeData(json);
        }

        @JavascriptInterface
        public void copyText(String text) {
            runOnUiThread(() -> {
                ClipboardManager cm =
                        (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("Resumo do ponto", text));
                }
            });
        }

        @JavascriptInterface
        public void exportBackup(String json, String suggestedName) {
            pendingExport = json;
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, suggestedName);
                try {
                    startActivityForResult(intent, REQ_EXPORT);
                } catch (ActivityNotFoundException e) {
                    jsCallback("__onExportDone", "false");
                }
            });
        }

        @JavascriptInterface
        public void importBackup() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES,
                        new String[]{"application/json", "text/plain"});
                try {
                    startActivityForResult(intent, REQ_IMPORT);
                } catch (ActivityNotFoundException e) {
                    jsCallback("__onImportError",
                            JSONObject.quote("Nenhum seletor de arquivos disponível."));
                }
            });
        }

        @JavascriptInterface
        public void openPdf(String fileName, String title) {
            runOnUiThread(() -> {
                try {
                    PdfFiles.ensure(MainActivity.this, fileName);
                    Intent intent = new Intent(Intent.ACTION_VIEW);
                    intent.setDataAndType(PdfProvider.uriFor(fileName), "application/pdf");
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(intent, title));
                } catch (ActivityNotFoundException e) {
                    toast("Nenhum app para abrir PDF neste aparelho. Use \"Salvar cópia\".");
                } catch (IOException e) {
                    toast("Não consegui abrir o documento.");
                }
            });
        }

        @JavascriptInterface
        public void sharePdf(String fileName, String title) {
            runOnUiThread(() -> {
                try {
                    PdfFiles.ensure(MainActivity.this, fileName);
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType("application/pdf");
                    intent.putExtra(Intent.EXTRA_STREAM, PdfProvider.uriFor(fileName));
                    intent.putExtra(Intent.EXTRA_SUBJECT, title);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(intent, title));
                } catch (IOException e) {
                    toast("Não consegui compartilhar o documento.");
                }
            });
        }

        @JavascriptInterface
        public void savePdf(String fileName) {
            if (!PdfFiles.isSafeName(fileName)) return;
            pendingPdfName = fileName;
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/pdf");
                intent.putExtra(Intent.EXTRA_TITLE, fileName);
                try {
                    startActivityForResult(intent, REQ_SAVE_PDF);
                } catch (ActivityNotFoundException e) {
                    jsCallback("__onPdfSaved", "false");
                }
            });
        }
    }
}
