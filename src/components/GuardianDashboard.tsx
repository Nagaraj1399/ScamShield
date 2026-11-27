import React, { useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Hand,
  Loader2,
  Monitor,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  formatRegionAmount,
  getRegionConfig,
  type AppLanguage,
} from "../../shared/constants.ts";
import type {
  CybercrimeDraft,
  FamilyDoc,
  GuardianAlertDoc,
  ScamCheckDoc,
  WeeklySummaryDoc,
} from "../../shared/types.ts";
import { getStrings } from "../i18n/translations.ts";
import {
  saveAlertCybercrimeDraft,
  saveWeeklySummary,
  submitGuardianPauseDecision,
  updateAlertChecklist,
} from "../services/firestoreService.ts";
import { fetchWithRetry } from "../utils/media.ts";
import { WhyScamShieldDecided } from "./WhyScamShieldDecided.tsx";

interface GuardianDashboardProps {
  family: FamilyDoc;
  language: AppLanguage;
  alerts: GuardianAlertDoc[];
  checks: ScamCheckDoc[];
  summaries: WeeklySummaryDoc[];
  onOpenStage?: () => void;
  onToast?: (text: string, tone?: "success" | "error" | "info") => void;
}

export const GuardianDashboard: React.FC<GuardianDashboardProps> = ({
  family,
  language,
  alerts,
  checks,
  summaries,
  onOpenStage,
  onToast,
}) => {
  const t = getStrings(language);
  const regionCfg = getRegionConfig(family.region);
  const [displayInr, setDisplayInr] = useState(family.protectedInr);
  const [draftLoadingId, setDraftLoadingId] = useState<string | null>(null);
  const [decidingAlertId, setDecidingAlertId] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [weeklyLoading, setWeeklyLoading] = useState(false);
  const [weeklyError, setWeeklyError] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  useEffect(() => {
    const target = family.protectedInr || 0;
    const start = displayInr;
    if (start === target) return;
    const startTime = performance.now();
    const duration = 600;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      setDisplayInr(Math.round(start + (target - start) * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family.protectedInr]);

  const requestBrowserNotifications = async () => {
    if (typeof Notification === "undefined") return;
    try {
      const res = await Notification.requestPermission();
      setNotifPermission(res);
      if (res === "granted") {
        onToast?.("Browser alerts enabled for new scams", "success");
      }
    } catch {
      // ignore permission prompt errors
    }
  };

  const sortedAlerts = [...alerts].sort((a, b) => {
    const aPendingPause =
      Boolean(a.pauseBeforePay) &&
      !a.guardianDecision &&
      a.status !== "confirmed_scam" &&
      a.status !== "false_alarm";
    const bPendingPause =
      Boolean(b.pauseBeforePay) &&
      !b.guardianDecision &&
      b.status !== "confirmed_scam" &&
      b.status !== "false_alarm";
    if (aPendingPause !== bPendingPause) return aPendingPause ? -1 : 1;
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    return 0;
  });

  const checkById = new Map(checks.map((c) => [c.id, c]));

  const handlePauseDecision = async (
    alert: GuardianAlertDoc,
    decision: "hold_scam" | "safe",
    linkedCheck?: ScamCheckDoc
  ) => {
    setDecidingAlertId(alert.id);
    try {
      await submitGuardianPauseDecision({
        familyId: family.id,
        guardianName: family.guardianName,
        alert,
        decision,
        check: linkedCheck,
      });
      onToast?.(
        decision === "hold_scam"
          ? `HOLD sent — ${family.parentName}'s screen updated`
          : `Marked safe — ${family.parentName}'s screen updated`,
        decision === "hold_scam" ? "error" : "success"
      );
    } catch (err) {
      onToast?.(
        err instanceof Error ? err.message : "Could not record guardian decision",
        "error"
      );
    } finally {
      setDecidingAlertId(null);
    }
  };

  const handleGenerateDraft = async (alert: GuardianAlertDoc) => {
    setDraftLoadingId(alert.id);
    setDraftError(null);
    try {
      const linkedCheck = alert.checkId ? checkById.get(alert.checkId) : undefined;
      const resp = await fetchWithRetry(
        "/api/cybercrime-report",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            alert,
            check: linkedCheck,
            parentName: family.parentName,
            region: regionCfg.code,
          }),
        },
        1
      );
      const draft = (await resp.json()) as CybercrimeDraft & { error?: string };
      if (!resp.ok || !draft.incidentSummary) {
        throw new Error(draft.error || "Could not generate report draft.");
      }
      await saveAlertCybercrimeDraft(family.id, alert.id, draft);
      onToast?.(`${regionCfg.draftHeading} ready for review`, "success");
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : "Failed to generate report");
    } finally {
      setDraftLoadingId(null);
    }
  };

  const handleGenerateWeekly = async () => {
    if (checks.length === 0) return;
    setWeeklyLoading(true);
    setWeeklyError(null);
    try {
      const resp = await fetchWithRetry(
        "/api/weekly-summary",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            checks: checks.slice(0, 25),
            parentName: family.parentName,
            language,
          }),
        },
        1
      );
      const data = (await resp.json()) as {
        summaryText?: string;
        riskTrend?: "rising" | "stable" | "improving";
        checksAnalyzed?: number;
        scamsBlocked?: number;
        avgRiskScore?: number;
        error?: string;
      };
      if (!resp.ok || !data.summaryText) {
        throw new Error(data.error || "Could not compute weekly summary.");
      }
      await saveWeeklySummary(family, {
        summaryText: data.summaryText,
        riskTrend: data.riskTrend || "stable",
        checksAnalyzed: data.checksAnalyzed || checks.length,
        scamsBlocked: data.scamsBlocked || 0,
        avgRiskScore: data.avgRiskScore || 0,
      });
      onToast?.("Weekly risk summary updated", "success");
    } catch (err) {
      setWeeklyError(err instanceof Error ? err.message : "Weekly summary failed");
    } finally {
      setWeeklyLoading(false);
    }
  };

  const latestSummary = summaries[0];

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-28 space-y-6">
      {/* Hero Metric: Protected amount + Presenter View launcher */}
      <section className="rounded-2xl bg-gradient-to-br from-[#1a73e8] to-[#0d47a1] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-xs">
        <div>
          <p className="text-sm font-semibold text-blue-100">
            Protecting {family.parentName} · Code {family.familyCode} · {regionCfg.label}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tabular-nums mt-1">
            {formatRegionAmount(displayInr, family.region)}
          </h1>
          <p className="text-lg text-blue-100 mt-1">
            Protected for your family ({family.scamsCaughtCount} threats caught)
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          {onOpenStage && (
            <button
              type="button"
              onClick={onOpenStage}
              className="min-h-[56px] px-5 py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-base font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Monitor className="w-5 h-5" />
              <span>Presenter View (/stage)</span>
            </button>
          )}
          <a
            href={`tel:${family.guardianPhone}`}
            className="min-h-[56px] px-6 py-3 rounded-2xl bg-white text-[#1a73e8] text-lg font-extrabold flex items-center justify-center gap-2.5 hover:bg-blue-50 transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-5 h-5" />
            <span>Call {family.parentName} now</span>
          </a>
        </div>
      </section>

      {/* Weekly Family Risk Summary */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              Weekly Family Risk Summary
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Batched Decision 1 rubric re-score and Gemini 4 Neon trend analysis
            </p>
          </div>
          <button
            type="button"
            disabled={weeklyLoading || checks.length === 0}
            onClick={() => void handleGenerateWeekly()}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-[#1a73e8] hover:bg-slate-800 dark:hover:bg-[#1557b0] disabled:opacity-50 text-white text-sm font-bold flex items-center gap-2"
          >
            {weeklyLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span>Analyze Week ({checks.length} checks)</span>
          </button>
        </div>

        {weeklyError && (
          <p className="text-sm font-semibold text-[#d93025] dark:text-red-400">{weeklyError}</p>
        )}

        {latestSummary ? (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
            <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              <span>
                Risk trend: <strong className="uppercase">{latestSummary.riskTrend}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Checks: {latestSummary.checksAnalyzed}</span>
              <span aria-hidden="true">·</span>
              <span>Scams blocked: {latestSummary.scamsBlocked}</span>
              <span aria-hidden="true">·</span>
              <span>Avg risk score: {latestSummary.avgRiskScore}/3</span>
            </div>
            <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed">
              {latestSummary.summaryText}
            </p>
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {checks.length === 0
              ? "Run at least one check on the Parent view to generate a weekly family summary."
              : "Tap Analyze Week to score all checks in one Decision 1 call."}
          </p>
        )}
      </section>

      {draftError && (
        <div
          role="alert"
          className="rounded-xl border border-[#d93025]/40 bg-[#d93025]/5 p-4 text-sm font-semibold text-[#d93025] dark:text-red-400"
        >
          {draftError}
        </div>
      )}

      {/* Real-time Alert Feed */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Real-Time Guardian Alerts ({alerts.length})
          </h2>
          {notifPermission === "default" && (
            <button
              type="button"
              onClick={() => void requestBrowserNotifications()}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#1a73e8] text-[#1a73e8] dark:text-blue-400 hover:bg-[#1a73e8]/5 text-sm font-bold flex items-center gap-2"
            >
              <Bell className="w-4 h-4" />
              <span>Enable browser alerts</span>
            </button>
          )}
        </div>

        {sortedAlerts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-[#188038]/10 mx-auto flex items-center justify-center">
              <ShieldCheck className="w-9 h-9 text-[#188038]" />
            </div>
            <p className="text-lg font-bold text-slate-800 dark:text-white">
              All quiet for {family.parentName}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Scam or suspicious detections from checks, links, video calls, or Live Call Guard appear here immediately.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {sortedAlerts.map((alert) => {
              const linkedCheck = alert.checkId ? checkById.get(alert.checkId) : undefined;
              const isConfirmed =
                alert.status === "confirmed_scam" || alert.guardianDecision === "hold_scam";
              const isFalseAlarm =
                alert.status === "false_alarm" || alert.guardianDecision === "safe";
              const isPendingPause = Boolean(alert.pauseBeforePay) && !isConfirmed && !isFalseAlarm;
              const asksForKey = alert.asksFor || linkedCheck?.asksFor || "";
              const asksForLabel = asksForKey
                ? t.asksForLabels[asksForKey] || asksForKey.replace(/_/g, " ")
                : "";
              const VerdictIcon = isPendingPause
                ? Hand
                : alert.urgent
                  ? AlertOctagon
                  : alert.verdict === "SCAM"
                    ? ShieldAlert
                    : AlertTriangle;

              return (
                <article
                  key={alert.id}
                  className={`rounded-2xl border-2 p-6 space-y-4 ${
                    isPendingPause
                      ? "border-[#d93025] bg-[#d93025]/8 dark:bg-[#d93025]/15 shadow-sm"
                      : alert.urgent
                        ? "border-[#d93025] bg-[#d93025]/5 dark:bg-[#d93025]/12"
                        : alert.verdict === "SCAM"
                          ? "border-[#d93025]/40 bg-white dark:bg-slate-900"
                          : "border-[#f9ab00]/50 bg-white dark:bg-slate-900"
                  }`}
                >
                  {isPendingPause && (
                    <div className="rounded-xl bg-[#d93025] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-extrabold text-sm sm:text-base">
                        <Hand className="w-5 h-5 shrink-0" />
                        <span>
                          PAUSE BEFORE PAY ACTIVE — {family.parentName} is waiting for your decision
                        </span>
                      </div>
                      <span className="text-xs font-bold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-lg">
                        Action needed now
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <VerdictIcon
                          className={`w-6 h-6 shrink-0 ${
                            alert.verdict === "SUSPICIOUS" && !isPendingPause
                              ? "text-[#f9ab00]"
                              : "text-[#d93025]"
                          }`}
                        />
                        <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                          {alert.urgent ? "URGENT ALERT" : alert.verdict} ·{" "}
                          {t.scamTypeLabels[alert.scamType] || alert.scamType}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                        <span>Source: {alert.sourceType}</span>
                        {asksForLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              Asked for: {asksForLabel}
                            </span>
                          </>
                        )}
                        {alert.amountInr > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-[#d93025] dark:text-red-400">
                              {formatRegionAmount(alert.amountInr, family.region)}
                            </span>
                          </>
                        )}
                        {alert.maskedEntities && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{alert.maskedEntities}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <span
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${
                        isConfirmed
                          ? "bg-[#d93025] text-white"
                          : isFalseAlarm
                            ? "bg-[#188038] text-white"
                            : "bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200"
                      }`}
                    >
                      {isConfirmed ? (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      ) : isFalseAlarm ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {alert.guardianDecision === "hold_scam"
                          ? "HOLD — SCAM"
                          : alert.guardianDecision === "safe"
                            ? "MARKED SAFE"
                            : alert.status.replace("_", " ").toUpperCase()}
                      </span>
                    </span>
                  </div>

                  {alert.evidenceQuote && (
                    <blockquote className="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 text-base text-slate-800 dark:text-slate-200">
                      “{alert.evidenceQuote}”
                    </blockquote>
                  )}

                  {/* Urgent Pause-Before-Pay Decision Controls */}
                  {alert.pauseBeforePay && !isConfirmed && !isFalseAlarm && (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#d93025]/40 p-4 space-y-3">
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        Your decision updates {family.parentName}’s screen immediately:
                      </p>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          disabled={decidingAlertId === alert.id}
                          onClick={() => void handlePauseDecision(alert, "hold_scam", linkedCheck)}
                          className="min-h-[56px] px-5 rounded-xl bg-[#d93025] hover:bg-[#b72219] disabled:opacity-60 text-white text-base font-extrabold flex items-center justify-center gap-2 shadow-xs"
                        >
                          {decidingAlertId === alert.id ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <ShieldAlert className="w-5 h-5" />
                          )}
                          <span>HOLD — it's a scam</span>
                        </button>

                        <button
                          type="button"
                          disabled={decidingAlertId === alert.id}
                          onClick={() => void handlePauseDecision(alert, "safe", linkedCheck)}
                          className="min-h-[56px] px-5 rounded-xl bg-[#188038] hover:bg-[#146c2e] disabled:opacity-60 text-white text-base font-extrabold flex items-center justify-center gap-2 shadow-xs"
                        >
                          <CheckCircle2 className="w-5 h-5" />
                          <span>It's safe</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Pause Timeline */}
                  {alert.pauseTimeline && alert.pauseTimeline.length > 0 && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#1a73e8]" />
                        <span>Safety Timeline</span>
                      </p>
                      <ol className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                        {alert.pauseTimeline.map((ev, idx) => (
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
                  )}

                  <WhyScamShieldDecided
                    audience="guardian"
                    language={language}
                    scamType={linkedCheck?.scamType || alert.scamType}
                    asksFor={linkedCheck?.asksFor || alert.asksFor}
                    decisionLatencyMs={
                      linkedCheck?.decisionLatencyMs ?? alert.decisionDetails?.decisionLatencyMs
                    }
                    triageMode={linkedCheck?.triageMode ?? alert.decisionDetails?.triageMode}
                    escalatedToNeon={
                      linkedCheck?.escalatedToNeon ?? alert.decisionDetails?.escalatedToNeon
                    }
                    reasonLocal={linkedCheck?.reasonLocal ?? alert.decisionDetails?.reasonLocal}
                    whyDetails={linkedCheck?.whyDetails ?? alert.decisionDetails?.whyDetails}
                    linkXray={linkedCheck?.linkXray}
                    researchReport={linkedCheck?.researchReport}
                  />

                  {linkedCheck?.videoFlags && linkedCheck.videoFlags.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-red-50/40 dark:bg-red-950/30 p-4 text-sm space-y-1">
                      <p className="font-bold text-[#d93025] dark:text-red-400">
                        Video-Call Red Flags ({linkedCheck.videoFlags.length})
                      </p>
                      {linkedCheck.videoFlags.map((vf, idx) => (
                        <p key={idx} className="text-slate-800 dark:text-slate-200">
                          <span className="font-mono font-bold">{vf.timestampLabel}</span> —{" "}
                          {vf.category}: {vf.evidence}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 pt-2">
                    <a
                      href={`tel:${family.guardianPhone}`}
                      className="min-h-[48px] px-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-sm font-bold flex items-center gap-2 border border-slate-700"
                    >
                      <PhoneCall className="w-4 h-4" />
                      <span>Call {family.parentName}</span>
                    </a>

                    <button
                      type="button"
                      disabled={draftLoadingId === alert.id}
                      onClick={() => void handleGenerateDraft(alert)}
                      className="min-h-[48px] px-4 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-bold flex items-center gap-2"
                    >
                      {draftLoadingId === alert.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                      <span>{regionCfg.draftButtonLabel}</span>
                    </button>

                    {!alert.pauseBeforePay && !isConfirmed && !isFalseAlarm && (
                      <>
                        <button
                          type="button"
                          disabled={decidingAlertId === alert.id}
                          onClick={() => void handlePauseDecision(alert, "hold_scam", linkedCheck)}
                          className="min-h-[48px] px-4 rounded-xl border border-[#d93025] text-[#d93025] dark:text-red-400 hover:bg-[#d93025]/5 disabled:opacity-60 text-sm font-bold flex items-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>HOLD — it's a scam</span>
                        </button>

                        <button
                          type="button"
                          disabled={decidingAlertId === alert.id}
                          onClick={() => void handlePauseDecision(alert, "safe", linkedCheck)}
                          className="min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-sm font-bold flex items-center gap-2"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>It's safe</span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Block Checklist */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <ClipboardCheck className="w-4 h-4 text-[#1a73e8]" />
                      <span>Guardian Block Checklist</span>
                    </p>
                    <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alert.blockedPhoneDone}
                        onChange={(e) =>
                          void updateAlertChecklist(
                            family.id,
                            alert.id,
                            e.target.checked,
                            alert.blockedUpiDone
                          )
                        }
                        className="w-4 h-4 accent-[#188038]"
                      />
                      <span>Blocked caller / WhatsApp number on {family.parentName}'s phone</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alert.blockedUpiDone}
                        onChange={(e) =>
                          void updateAlertChecklist(
                            family.id,
                            alert.id,
                            alert.blockedPhoneDone,
                            e.target.checked
                          )
                        }
                        className="w-4 h-4 accent-[#188038]"
                      />
                      <span>Blocked UPI ID / suspicious handle in bank app</span>
                    </label>
                  </div>

                  {/* Draft Cybercrime Report */}
                  {alert.cybercrimeDraft && (
                    <div className="rounded-2xl border border-[#1a73e8]/40 bg-blue-50/40 dark:bg-blue-950/30 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                          {alert.cybercrimeDraft.title}
                        </h4>
                        <span className="text-xs font-bold text-[#d93025] dark:text-red-400">
                          {alert.cybercrimeDraft.disclaimer}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        {alert.cybercrimeDraft.incidentSummary}
                      </p>
                      {alert.cybercrimeDraft.timeline.length > 0 && (
                        <div>
                          <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                            Timeline
                          </p>
                          <ul className="text-sm text-slate-700 dark:text-slate-300 list-disc pl-5 space-y-1">
                            {alert.cybercrimeDraft.timeline.map((tItem, tIdx) => (
                              <li key={tIdx}>{tItem}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <p className="text-sm text-slate-700 dark:text-slate-300">
                        <strong>Suspected entities:</strong> {alert.cybercrimeDraft.suspectedEntities}
                      </p>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <a
                          href={regionCfg.reportPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-bold inline-flex items-center"
                        >
                          {regionCfg.reportButtonLabel}
                        </a>
                        {regionCfg.code === "IN" && (
                          <a
                            href="tel:1930"
                            className="min-h-[44px] px-4 rounded-xl bg-[#d93025] text-white text-sm font-bold inline-flex items-center"
                          >
                            Call 1930 Helpline
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
