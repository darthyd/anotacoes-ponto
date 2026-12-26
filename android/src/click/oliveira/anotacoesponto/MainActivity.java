package click.oliveira.anotacoesponto;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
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
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;

/**
 * Anotações do Ponto — app offline. A interface é HTML/CSS/JS local
 * (shared/www sincronizado para assets/www); esta Activity cuida de
 * persistência interna com cópia de segurança, clipboard, backup via
 * seletor de arquivos, PDFs embutidos (abrir/compartilhar/salvar/imprimir),
 * cor da barra de status por tema e feedback tátil.
 * Sem permissão de INTERNET (nem nenhuma outra): nenhum dado sai do aparelho.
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
        // Assets locais (file:///android_asset) continuam acessíveis mesmo
        // com acesso a arquivos desligado; o resto do sistema de arquivos e
        // provedores de conteúdo ficam fora do alcance da página.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSaveFormData(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        // Fonte do sistema (até 200%) vale dentro do WebView.
        float fontScale = getResources().getConfiguration().fontScale;
        settings.setTextZoom(Math.round(fontScale * 100));
        settings.setSupportZoom(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                // Única saída externa: o e-mail do desenvolvedor (seção
                // Sobre), aberto no app de e-mail do aparelho. Só este
                // endereço; qualquer outro mailto continua bloqueado.
                if (url.startsWith("mailto:lucasoliveira.dev@pm.me")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_SENDTO,
                                Uri.parse(url)));
                    } catch (ActivityNotFoundException e) {
                        toast("Nenhum app de e-mail neste aparelho.");
                    }
                    return true;
                }
                // Só os assets locais; qualquer outra navegação é bloqueada.
                return !url.startsWith("file:///android_asset/");
            }
        });
        Bridge bridge = new Bridge();
        webView.addJavascriptInterface(bridge, "PontoNative");
        // Nome antigo mantido para compatibilidade do núcleo compartilhado.
        webView.addJavascriptInterface(bridge, "AndroidBridge");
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

    /* ---------------- persistência interna com .bak ---------------- */

    private File dataFile() {
        return new File(getFilesDir(), "dados.json");
    }

    private File backupFile() {
        return new File(getFilesDir(), "dados.json.bak");
    }

    /* Cópia dedicada de antes da importação: arquivo próprio que os
       salvamentos comuns (writeData/.bak) nunca sobrescrevem. */
    private File preImportFile() {
        return new File(getFilesDir(), "dados.pre-import.json");
    }

    private String readFile(File f) {
        if (!f.exists()) return "";
        try (InputStream in = new FileInputStream(f)) {
            return new String(readAll(in), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    private synchronized String readData() {
        return readFile(dataFile());
    }

    private synchronized String readBackupData() {
        return readFile(backupFile());
    }

    /**
     * Escrita atômica sem janela de perda: valida o JSON, grava em .tmp com
     * fsync, copia o arquivo atual (se válido) para .bak e só então troca
     * o principal via rename atômico.
     */
    private synchronized boolean writeData(String json) {
        if (json == null) return false;
        try {
            new JSONObject(json); // nunca persiste lixo por cima dos dados bons
        } catch (Exception e) {
            return false;
        }
        File tmp = new File(getFilesDir(), "dados.json.tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
            out.flush();
            out.getFD().sync();
        } catch (IOException e) {
            return false;
        }
        File target = dataFile();
        try {
            if (target.exists()) {
                String current = readFile(target);
                try {
                    new JSONObject(current);
                    Files.copy(target.toPath(), backupFile().toPath(),
                            StandardCopyOption.REPLACE_EXISTING);
                } catch (Exception ignored) {
                    // atual já estava corrompido: mantém o .bak anterior
                }
            }
            try {
                Files.move(tmp.toPath(), target.toPath(),
                        StandardCopyOption.ATOMIC_MOVE,
                        StandardCopyOption.REPLACE_EXISTING);
            } catch (IOException atomicFailed) {
                Files.move(tmp.toPath(), target.toPath(),
                        StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            return false;
        }
        PontoWidgetProvider.requestUpdate(this);
        return true;
    }

    /** Grava a cópia dedicada pré-importação de forma atômica com fsync.
     *  Retorna false em qualquer falha — quem chama não importa nada. */
    private synchronized boolean writePreImportSnapshot(String json) {
        if (json == null) return false;
        try {
            new JSONObject(json);
        } catch (Exception e) {
            return false;
        }
        File tmp = new File(getFilesDir(), "dados.pre-import.json.tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
            out.flush();
            out.getFD().sync();
        } catch (IOException e) {
            return false;
        }
        try {
            try {
                Files.move(tmp.toPath(), preImportFile().toPath(),
                        StandardCopyOption.ATOMIC_MOVE,
                        StandardCopyOption.REPLACE_EXISTING);
            } catch (IOException atomicFailed) {
                Files.move(tmp.toPath(), preImportFile().toPath(),
                        StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            return false;
        }
        return true;
    }

    private synchronized String readPreImportSnapshot() {
        return readFile(preImportFile());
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
            if (ok && pendingPdfName != null && PdfFiles.isAllowed(pendingPdfName)) {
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

    /* ---------------- impressão de PDF ---------------- */

    private void printPdf(String fileName, String title) {
        if (!PdfFiles.isAllowed(fileName)) return;
        PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
        if (pm == null) {
            toast("Impressão indisponível neste aparelho.");
            return;
        }
        PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
            @Override
            public void onLayout(PrintAttributes oldAttributes,
                                 PrintAttributes newAttributes,
                                 CancellationSignal cancellationSignal,
                                 LayoutResultCallback callback,
                                 Bundle extras) {
                PrintDocumentInfo info = new PrintDocumentInfo.Builder(fileName)
                        .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                        .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                        .build();
                callback.onLayoutFinished(info, true);
            }

            @Override
            public void onWrite(PageRange[] pages,
                                ParcelFileDescriptor destination,
                                CancellationSignal cancellationSignal,
                                WriteResultCallback callback) {
                try (InputStream in = getAssets().open("documentos/" + fileName);
                     OutputStream out = new FileOutputStream(destination.getFileDescriptor())) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    callback.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
                } catch (IOException e) {
                    callback.onWriteFailed("Não consegui preparar o documento para imprimir.");
                }
            }
        };
        pm.print(title, adapter, new PrintAttributes.Builder().build());
    }

    /* ---------------- ponte JS ---------------- */

    public class Bridge {

        @JavascriptInterface
        public String loadData() {
            return readData();
        }

        @JavascriptInterface
        public String loadBackupData() {
            return readBackupData();
        }

        @JavascriptInterface
        public boolean saveData(String json) {
            return writeData(json);
        }

        @JavascriptInterface
        public boolean savePreImportSnapshot(String json) {
            return writePreImportSnapshot(json);
        }

        @JavascriptInterface
        public String loadPreImportSnapshot() {
            return readPreImportSnapshot();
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
        public void shareText(String text, String title) {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("text/plain");
                intent.putExtra(Intent.EXTRA_SUBJECT, title);
                intent.putExtra(Intent.EXTRA_TEXT, text);
                try {
                    startActivity(Intent.createChooser(intent, title));
                } catch (ActivityNotFoundException e) {
                    toast("Nenhum app para compartilhar neste aparelho.");
                }
            });
        }

        @JavascriptInterface
        public void setStatusBar(String hexColor, boolean darkIcons) {
            runOnUiThread(() -> {
                try {
                    int color = Color.parseColor(hexColor);
                    Window window = getWindow();
                    window.setStatusBarColor(color);
                    window.setNavigationBarColor(color);
                    View decor = window.getDecorView();
                    int flags = decor.getSystemUiVisibility();
                    if (darkIcons) {
                        flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                        }
                    } else {
                        flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                        }
                    }
                    decor.setSystemUiVisibility(flags);
                    webView.setBackgroundColor(color);
                } catch (IllegalArgumentException ignored) { }
            });
        }

        @JavascriptInterface
        public void haptic(String kind) {
            runOnUiThread(() -> {
                int feedback = HapticFeedbackConstants.KEYBOARD_TAP;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    if ("success".equals(kind)) {
                        feedback = HapticFeedbackConstants.CONFIRM;
                    } else if ("warning".equals(kind)) {
                        feedback = HapticFeedbackConstants.REJECT;
                    }
                }
                webView.performHapticFeedback(feedback);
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
            if (!PdfFiles.isAllowed(fileName)) return;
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
            if (!PdfFiles.isAllowed(fileName)) return;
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
        public void printPdf(String fileName, String title) {
            runOnUiThread(() -> MainActivity.this.printPdf(fileName, title));
        }

        @JavascriptInterface
        public void savePdf(String fileName) {
            if (!PdfFiles.isAllowed(fileName)) return;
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
