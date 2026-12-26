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

    static boolean isSafeName(String name) {
        return name != null
                && name.matches("[A-Za-z0-9_.-]+\\.pdf")
                && !name.contains("..");
    }

    static File ensure(Context context, String name) throws IOException {
        if (!isSafeName(name)) throw new IOException("Nome de arquivo inválido: " + name);
        File dir = new File(context.getCacheDir(), "documentos");
        if (!dir.exists() && !dir.mkdirs()) throw new IOException("Sem acesso ao cache");
        File out = new File(dir, name);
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
