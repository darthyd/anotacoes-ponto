package click.oliveira.anotacoesponto;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Widget de tela inicial: período atual, pendências e saldos, lidos do
 * mesmo JSON local do app (sem rede, sem permissão). Toque abre o app.
 * A lógica de período aqui é um espelho mínimo da de shared/www/logic.js.
 */
public class PontoWidgetProvider extends AppWidgetProvider {

    private static final DateTimeFormatter BR =
            DateTimeFormatter.ofPattern("dd/MM/yyyy");

    static void requestUpdate(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(
                new ComponentName(context, PontoWidgetProvider.class));
        if (ids.length == 0) return;
        Intent intent = new Intent(context, PontoWidgetProvider.class);
        intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        context.sendBroadcast(intent);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            manager.updateAppWidget(id, buildViews(context));
        }
    }

    private RemoteViews buildViews(Context context) {
        RemoteViews views = new RemoteViews(
                context.getPackageName(), R.layout.widget_ponto);
        Intent open = new Intent(context, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(
                context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pending);

        try {
            JSONObject state = readState(context);
            JSONObject settings = state.optJSONObject("settings");
            JSONArray notes = state.optJSONArray("notes");
            if (settings == null) settings = new JSONObject();
            if (notes == null) notes = new JSONArray();

            int closingDay = clamp(settings.optInt("closingDay", 17), 1, 31);
            LocalDate today = LocalDate.now();
            YearMonth periodMonth = periodMonthFor(today, closingDay);
            LocalDate periodEnd = effectiveClosing(periodMonth, closingDay);
            LocalDate periodStart = effectiveClosing(
                    periodMonth.minusMonths(1), closingDay).plusDays(1);

            int pendingCount = 0;
            int olderPending = 0;
            int abonadaUsed = baseline(settings, "abonada", periodMonth.getYear());
            int justUsed = baseline(settings, "justificada", periodMonth.getYear());
            LocalDate latestAbonada = null;

            for (int i = 0; i < notes.length(); i++) {
                JSONObject n = notes.optJSONObject(i);
                if (n == null) continue;
                LocalDate date = parseDate(n.optString("date", ""));
                if (date == null) continue;
                YearMonth notePeriod = periodMonthFor(date, closingDay);
                boolean resolved = n.optBoolean("resolved", false);
                if (!resolved) {
                    if (notePeriod.equals(periodMonth)) pendingCount++;
                    else if (notePeriod.isBefore(periodMonth)) olderPending++;
                }
                int days = noteDays(n, date);
                if ("abonada".equals(absenceKind(n))) {
                    if (notePeriod.getYear() == periodMonth.getYear()) abonadaUsed += days;
                    LocalDate end = parseDate(n.optString("endDate", ""));
                    LocalDate ref = (end != null && end.isAfter(date)) ? end : date;
                    if (latestAbonada == null || ref.isAfter(latestAbonada)) {
                        latestAbonada = ref;
                    }
                }
                if ("justificada".equals(absenceKind(n))
                        && notePeriod.getYear() == periodMonth.getYear()) {
                    justUsed += days;
                }
            }

            String monthName = periodMonth.getMonth()
                    .getDisplayName(java.time.format.TextStyle.FULL, new Locale("pt", "BR"));
            views.setTextViewText(R.id.widget_period,
                    "Ponto · " + monthName + "/" + periodMonth.getYear());
            long daysLeft = periodEnd.toEpochDay() - today.toEpochDay();
            views.setTextViewText(R.id.widget_range,
                    BR.format(periodStart) + " a " + BR.format(periodEnd)
                            + (daysLeft == 0 ? " · fecha hoje"
                               : daysLeft == 1 ? " · fecha amanhã"
                               : " · fecha em " + daysLeft + " dias"));

            StringBuilder pendingText = new StringBuilder();
            if (pendingCount == 0) {
                pendingText.append("✅ Sem pendências no período");
            } else {
                pendingText.append("⏳ ").append(pendingCount)
                        .append(pendingCount > 1 ? " pendências" : " pendência")
                        .append(" no período");
            }
            if (olderPending > 0) {
                pendingText.append(" · ").append(olderPending).append(" antigas");
            }
            views.setTextViewText(R.id.widget_pending, pendingText.toString());

            StringBuilder saldo = new StringBuilder();
            if ("intervalo".equals(settings.optString("abonadaMode"))) {
                int months = Math.max(1, settings.optInt("intervalMonths", 2));
                LocalDate reference = latestAbonada;
                LocalDate field = parseDate(settings.optString("lastTaken", ""));
                if (field != null && (reference == null || field.isAfter(reference))) {
                    reference = field;
                }
                if (reference != null) {
                    LocalDate next = reference.plusMonths(months);
                    saldo.append(!today.isBefore(next)
                            ? "Abonada disponível desde " + BR.format(next)
                            : "Abonada a partir de " + BR.format(next));
                } else {
                    LocalDate start = parseDate(settings.optString("countStart", ""));
                    if (start != null) {
                        LocalDate next = start.plusMonths(months);
                        saldo.append(!today.isBefore(next)
                                ? "Abonada disponível desde " + BR.format(next)
                                : "Abonada a partir de " + BR.format(next));
                    } else {
                        saldo.append("Abonada disponível (configure o último gozo)");
                    }
                }
            } else {
                int quota = settings.optInt("abonadaQuota", 6);
                saldo.append("Abonadas: restam ")
                        .append(Math.max(0, quota - abonadaUsed))
                        .append(" de ").append(quota);
            }
            if (settings.optBoolean("justEnabled", true)) {
                int quota = settings.optInt("justQuota", 6);
                saldo.append(" · Justificadas: restam ")
                        .append(Math.max(0, quota - justUsed))
                        .append(" de ").append(quota);
            }
            views.setTextViewText(R.id.widget_saldo, saldo.toString());
        } catch (Exception e) {
            views.setTextViewText(R.id.widget_period, "Anotações do Ponto");
            views.setTextViewText(R.id.widget_range, "Toque para abrir");
            views.setTextViewText(R.id.widget_pending, "");
            views.setTextViewText(R.id.widget_saldo, "");
        }
        return views;
    }

    private JSONObject readState(Context context) throws Exception {
        String text = readFile(new File(context.getFilesDir(), "dados.json"));
        try {
            return new JSONObject(text);
        } catch (Exception corrupt) {
            String backup = readFile(new File(context.getFilesDir(), "dados.json.bak"));
            return new JSONObject(backup);
        }
    }

    private String readFile(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            byte[] buf = new byte[(int) Math.max(0, f.length())];
            int off = 0, n;
            while (off < buf.length && (n = in.read(buf, off, buf.length - off)) > 0) {
                off += n;
            }
            return new String(buf, 0, off, StandardCharsets.UTF_8);
        }
    }

    private int baseline(JSONObject settings, String kind, int year) {
        JSONObject baselines = settings.optJSONObject("baselines");
        if (baselines == null) return 0;
        JSONObject byYear = baselines.optJSONObject(kind);
        if (byYear == null) return 0;
        return Math.max(0, byYear.optInt(String.valueOf(year), 0));
    }

    /** Subtipo de falta, aceitando o formato antigo (v0.5.0). */
    private String absenceKind(JSONObject n) {
        String type = n.optString("type", "");
        if (type.equals("abonada") || type.equals("justificada")) return type;
        if (type.equals("falta")) return n.optString("absenceKind", "");
        return "";
    }

    private int noteDays(JSONObject note, LocalDate date) {
        // Abonada é de um dia só (v0.5.2), mesmo em dado antigo.
        if ("abonada".equals(absenceKind(note))) return 1;
        String type = note.optString("type");
        if (!type.equals("atestado") && !type.equals("falta")
                && !type.equals("abonada") && !type.equals("justificada")) {
            return 1;
        }
        LocalDate end = parseDate(note.optString("endDate", ""));
        if (end == null || end.isBefore(date)) return 1;
        return (int) (end.toEpochDay() - date.toEpochDay()) + 1;
    }

    private LocalDate parseDate(String iso) {
        try {
            return (iso == null || iso.isEmpty()) ? null : LocalDate.parse(iso);
        } catch (Exception e) {
            return null;
        }
    }

    private LocalDate effectiveClosing(YearMonth month, int closingDay) {
        return month.atDay(Math.min(closingDay, month.lengthOfMonth()));
    }

    private YearMonth periodMonthFor(LocalDate date, int closingDay) {
        YearMonth month = YearMonth.from(date);
        return date.isAfter(effectiveClosing(month, closingDay))
                ? month.plusMonths(1) : month;
    }

    private int clamp(int v, int min, int max) {
        return Math.min(max, Math.max(min, v));
    }
}
