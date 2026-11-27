import React from "react";
import { AlertTriangle, CheckCircle2, Clock, Hand, ShieldAlert } from "lucide-react";
import type { AppLanguage } from "../../shared/constants.ts";
import type {
  GuardianAlertDoc,
  PauseTimelineEvent,
  ScamCheckDoc,
} from "../../shared/types.ts";
import { getStrings } from "../i18n/translations.ts";
import { WhyScamShieldDecided } from "./WhyScamShieldDecided.tsx";

interface HistoryScreenProps {
  language: AppLanguage;
  checks: ScamCheckDoc[];
  alerts?: GuardianAlertDoc[];
}

function renderTimeline(timeline?: PauseTimelineEvent[]) {
  if (!timeline || timeline.length === 0) return null;
  return (
    <div className="rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 mt-2">
      <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
        <Hand className="w-3.5 h-3.5 text-[#1a73e8]" />
        <span>Pause Before Pay Timeline</span>
      </p>
      <ol className="space-y-1.5 text-sm text-slate-800 dark:text-slate-200">
        {timeline.map((ev, idx) => (
          <li key={idx} className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {new Date(ev.atIso).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
            <span className="font-semibold">{ev.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  language,
  checks,
  alerts = [],
}) => {
  const t = getStrings(language);
  const checkIds = new Set(checks.map((c) => c.id));
  const alertByCheckId = new Map<string, GuardianAlertDoc>();
  for (const a of alerts) {
    if (a.checkId && !alertByCheckId.has(a.checkId)) {
      alertByCheckId.set(a.checkId, a);
    }
  }

  // Standalone alerts (e.g. Live Call Guard pause events where parent did not save full transcript)
  const standalonePauseAlerts = alerts.filter(
    (a) =>
      (!a.checkId || !checkIds.has(a.checkId)) &&
      (a.pauseBeforePay || (a.pauseTimeline && a.pauseTimeline.length > 0))
  );

  const isEmpty = checks.length === 0 && standalonePauseAlerts.length === 0;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 pb-28 space-y-5">
      <div className="flex items-center gap-3">
        <Clock className="w-7 h-7 text-[#1a73e8] dark:text-blue-400" />
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          {t.navHistory}
        </h1>
      </div>

      {isEmpty ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
          <div className="w-20 h-20 rounded-2xl bg-[#1a73e8]/10 mx-auto flex items-center justify-center">
            <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
              <path
                d="M32 6 L54 15 V31 C54 45 44 55 32 59 C20 55 10 45 10 31 V15 Z"
                fill="#1a73e8"
                fillOpacity="0.18"
                stroke="#1a73e8"
                strokeWidth="3"
              />
              <path
                d="M23 32 L29 38 L42 25"
                fill="none"
                stroke="#188038"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="text-xl font-bold text-slate-800 dark:text-white">No checks yet</p>
          <p className="text-lg text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Checked messages, screenshots, links, and call transcripts will appear here for your
            family.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {standalonePauseAlerts.map((alert) => {
            const isScam = alert.verdict === "SCAM" || alert.guardianDecision === "hold_scam";
            const cardCls = isScam
              ? "border-[#d93025]/40 bg-[#d93025]/5 dark:bg-[#d93025]/10"
              : alert.guardianDecision === "safe"
                ? "border-[#188038]/35 bg-[#188038]/5 dark:bg-[#188038]/10"
                : "border-[#f9ab00]/50 bg-[#f9ab00]/8 dark:bg-[#f9ab00]/12";
            const asksLabel = alert.asksFor
              ? t.asksForLabels[alert.asksFor] || alert.asksFor
              : "";

            return (
              <div key={alert.id} className={`rounded-2xl border p-5 space-y-2.5 ${cardCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-lg font-extrabold flex items-center gap-2 text-[#d93025] dark:text-red-400">
                    <Hand className="w-5 h-5 shrink-0" />
                    <span>
                      {alert.verdict} · {t.scamTypeLabels[alert.scamType] || alert.scamType}
                    </span>
                  </span>
                  <span className="text-sm text-slate-600 dark:text-slate-400">
                    {alert.sourceType}
                  </span>
                </div>
                {asksLabel && (
                  <p className="text-base font-semibold text-slate-900 dark:text-white">
                    Asked for: {asksLabel}
                  </p>
                )}
                {alert.evidenceQuote && (
                  <p className="text-base text-slate-600 dark:text-slate-300 line-clamp-2">
                    “{alert.evidenceQuote}”
                  </p>
                )}
                {renderTimeline(alert.pauseTimeline)}
                <WhyScamShieldDecided
                  audience="parent"
                  language={language}
                  scamType={alert.scamType}
                  asksFor={alert.asksFor}
                  decisionLatencyMs={alert.decisionDetails?.decisionLatencyMs}
                  triageMode={alert.decisionDetails?.triageMode}
                  escalatedToNeon={alert.decisionDetails?.escalatedToNeon}
                  reasonLocal={alert.decisionDetails?.reasonLocal}
                  whyDetails={alert.decisionDetails?.whyDetails}
                />
              </div>
            );
          })}

          {checks.map((chk) => {
            const linkedAlert = alertByCheckId.get(chk.id);
            const isScam = chk.verdict === "SCAM";
            const isSuspicious = chk.verdict === "SUSPICIOUS";
            const cardCls = isScam
              ? "border-[#d93025]/40 bg-[#d93025]/5 dark:bg-[#d93025]/10"
              : isSuspicious
                ? "border-[#f9ab00]/50 bg-[#f9ab00]/8 dark:bg-[#f9ab00]/12"
                : "border-[#188038]/35 bg-[#188038]/5 dark:bg-[#188038]/10";
            const badgeTextCls = isScam
              ? "text-[#d93025] dark:text-red-400"
              : isSuspicious
                ? "text-amber-700 dark:text-amber-300"
                : "text-[#188038] dark:text-emerald-400";
            const Icon = isScam ? ShieldAlert : isSuspicious ? AlertTriangle : CheckCircle2;

            return (
              <div key={chk.id} className={`rounded-2xl border p-5 space-y-2.5 ${cardCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`font-display text-lg font-extrabold flex items-center gap-2 ${badgeTextCls}`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>
                      {chk.verdict === "SAFE" ? t.verdictSafe : chk.verdict} ·{" "}
                      {t.scamTypeLabels[chk.scamType] || chk.scamType}
                    </span>
                  </span>
                  <span className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                    {chk.sourceType} · {chk.decisionLatencyMs} ms
                  </span>
                </div>
                <p className="text-xl text-slate-900 dark:text-white font-medium">
                  {chk.reasonLocal}
                </p>
                {chk.originalText && (
                  <p className="text-base text-slate-600 dark:text-slate-300 line-clamp-2">
                    “{chk.originalText}”
                  </p>
                )}
                {chk.linkXray && (
                  <p className="text-sm font-semibold text-[#1a73e8] dark:text-blue-400">
                    Link X-Ray: {chk.linkXray.verdict} · {chk.linkXray.finalUrl}
                  </p>
                )}
                {linkedAlert && renderTimeline(linkedAlert.pauseTimeline)}
                <WhyScamShieldDecided
                  audience="parent"
                  language={language}
                  scamType={chk.scamType}
                  asksFor={chk.asksFor}
                  decisionLatencyMs={chk.decisionLatencyMs}
                  triageMode={chk.triageMode}
                  escalatedToNeon={chk.escalatedToNeon}
                  reasonLocal={chk.reasonLocal}
                  whyDetails={chk.whyDetails}
                  linkXray={chk.linkXray}
                  researchReport={chk.researchReport}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
