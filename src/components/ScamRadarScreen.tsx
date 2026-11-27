import React, { useMemo, useState } from "react";
import { Loader2, Radio, Share2 } from "lucide-react";
import type { AppLanguage } from "../../shared/constants.ts";
import type { RadarReportDoc, ScamPatternDoc } from "../../shared/types.ts";
import { getStrings } from "../i18n/translations.ts";
import { fetchWithRetry } from "../utils/media.ts";

interface ScamRadarScreenProps {
  language: AppLanguage;
  radarReports: RadarReportDoc[];
  patterns: ScamPatternDoc[];
}

export const ScamRadarScreen: React.FC<ScamRadarScreenProps> = ({
  language,
  radarReports,
  patterns,
}) => {
  const t = getStrings(language);
  const [sotwLoading, setSotwLoading] = useState(false);
  const [sotwError, setSotwError] = useState<string | null>(null);
  const [sotw, setSotw] = useState<{
    headline: string;
    explainer: string;
    whatsappShareText: string;
  } | null>(null);

  const byType = useMemo(() => {
    const counts: Record<string, number> = {};
    radarReports.forEach((r) => {
      counts[r.scamType] = (counts[r.scamType] || 0) + 1;
    });
    return Object.entries(counts).sort(([, a], [, b]) => b - a);
  }, [radarReports]);

  const last7Days = useMemo(() => {
    const days: Array<{ key: string; label: string; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-IN", { weekday: "short" });
      days.push({
        key,
        label,
        count: radarReports.filter((r) => r.dayKey === key).length,
      });
    }
    return days;
  }, [radarReports]);

  const maxDayCount = Math.max(1, ...last7Days.map((d) => d.count));

  const generateScamOfWeek = async () => {
    setSotwLoading(true);
    setSotwError(null);
    try {
      const countsObj = Object.fromEntries(byType);
      const resp = await fetchWithRetry(
        "/api/scam-of-the-week",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            language,
            radarCounts: countsObj,
            totalConfirmed: radarReports.length,
          }),
        },
        1
      );
      const data = (await resp.json()) as {
        headline?: string;
        explainer?: string;
        whatsappShareText?: string;
        error?: string;
      };
      if (!resp.ok || !data.headline) {
        throw new Error(data.error || "Could not generate Scam of the Week.");
      }
      setSotw({
        headline: data.headline,
        explainer: data.explainer || "",
        whatsappShareText: data.whatsappShareText || data.explainer || "",
      });
    } catch (err) {
      setSotwError(err instanceof Error ? err.message : "Failed to generate explainer");
    } finally {
      setSotwLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-28 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Radio className="w-7 h-7 text-[#d93025] dark:text-red-400" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Scam Radar (Community Impact)
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
              Anonymized confirmed scams across all ScamShield families ({radarReports.length} confirmed)
            </p>
          </div>
        </div>
      </div>

      {/* 7-Day Trend + Category Breakdown */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            7-Day Confirmed Scam Trend
          </h2>
          <div className="h-44 flex items-end justify-between gap-2 pt-4">
            {last7Days.map((day) => {
              const pct = Math.round((day.count / maxDayCount) * 100);
              return (
                <div key={day.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    {day.count}
                  </span>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-t-lg h-28 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-[#1a73e8] rounded-t-lg transition-all"
                      style={{ height: `${Math.max(day.count > 0 ? 14 : 4, pct)}%` }}
                    />
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Confirmed Scams by Type
          </h2>
          {byType.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No confirmed scams logged yet. Mark an alert as "Confirmed scam" on Alerts to publish anonymously here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {byType.map(([type, count]) => (
                <div
                  key={type}
                  className="flex items-center justify-between text-sm py-1.5 border-b border-slate-100 dark:border-slate-800"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {t.scamTypeLabels[type] || type}
                  </span>
                  <span className="font-mono font-bold text-[#d93025] dark:text-red-400 tabular-nums">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top Masked Reported Indicators */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
          Top Reported Indicators (Masked for Privacy)
        </h2>
        {patterns.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No indicators reported yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Masked Indicator</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 text-right">Reports</th>
                </tr>
              </thead>
              <tbody>
                {patterns.slice(0, 10).map((pat) => (
                  <tr key={pat.id} className="border-b border-slate-100 dark:border-slate-800/70">
                    <td className="py-2.5 pr-4 uppercase text-xs font-bold text-slate-600 dark:text-slate-400">
                      {pat.kind}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-900 dark:text-white">
                      {pat.maskedValue}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">
                      {t.scamTypeLabels[pat.scamType] || pat.scamType}
                    </td>
                    <td className="py-2.5 text-right font-mono font-bold text-[#d93025] dark:text-red-400 tabular-nums">
                      {pat.reportCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Scam of the Week Explainer + Share to WhatsApp */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Scam of the Week (Gemini 4 Neon)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Generated from real confirmed scam data in clear English
            </p>
          </div>
          <button
            type="button"
            disabled={sotwLoading}
            onClick={() => void generateScamOfWeek()}
            className="min-h-[44px] px-4 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-bold flex items-center gap-2"
          >
            {sotwLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Generate Explainer</span>
          </button>
        </div>

        {sotwError && (
          <p className="text-sm font-semibold text-[#d93025] dark:text-red-400">{sotwError}</p>
        )}

        {sotw && (
          <div className="rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-[#f9ab00]/40 p-5 space-y-3">
            <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              {sotw.headline}
            </h3>
            <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
              {sotw.explainer}
            </p>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(sotw.whatsappShareText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#188038] text-white text-sm font-bold hover:bg-[#146c2e]"
            >
              <Share2 className="w-4 h-4" />
              <span>Share via WhatsApp</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
