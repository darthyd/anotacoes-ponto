package click.oliveira.anotacoesponto;

import android.content.Context;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Copia os PDFs dos assets para o cache interno para poder compartilhá-los
 *  via ContentProvider. Os bytes são exatamente os dos arquivos originais. */
final class PdfFiles {
    private PdfFiles() {}

    /** Somente as três folhas embutidas podem ser expostas — whitelist
     *  exata, sem margem para path traversal. */
    private static final java.util.Set<String> ALLOWED = new java.util.HashSet<>(
            java.util.Arrays.asList(
                    "Autorizacao_Hora_Extra_nova_2026.pdf",
                    "Requerimento_Compensacao_de_Horas.pdf",
                    "Requerimento_Falta_Justificada.pdf"));

    static boolean isAllowed(String name) {
        return name != null && ALLOWED.contains(name);
    }

    static boolean isSafeName(String name) {
        return isAllowed(name);
    }

    static File ensure(Context context, String name) throws IOException {
        if (!isAllowed(name)) throw new IOException("Documento não permitido: " + name);
        File dir = new File(context.getCacheDir(), "documentos");
        if (!dir.exists() && !dir.mkdirs()) throw new IOException("Sem acesso ao cache");
        File out = new File(dir, name);
        if (!out.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) {
            throw new IOException("Caminho inválido");
        }
        File tmp = new File(dir, name + ".tmp");
        try (InputStream in = context.getAssets().open("documentos/" + name);
             FileOutputStream fos = new FileOutputStream(tmp)) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) fos.write(buf, 0, n);
        }
        if (out.exists() && !out.delete()) throw new IOException("Não consegui atualizar o PDF");
        if (!tmp.renameTo(out)) throw new IOException("Não consegui preparar o PDF");
        return out;
    }
}
