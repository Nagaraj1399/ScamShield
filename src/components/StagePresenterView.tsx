import React, { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  Hand,
  Loader2,
  Mic,
  Moon,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  XCircle,
} from "lucide-react";
import {
  formatRegionAmount,
  getRegionConfig,
  type AppLanguage,
  type AppRegion,
} from "../../shared/constants.ts";

const LANG_NAME: Record<AppLanguage, string> = {
  ta: "Tamil",
  hi: "Hindi",
  en: "English",
};
import type {
  CybercrimeDraft,
  FamilyDoc,
  GuardianAlertDoc,
  ParentLivePhase,
  ScamCheckDoc,
} from "../../shared/types.ts";
import { getStrings } from "../i18n/translations.ts";
import {
  saveAlertCybercrimeDraft,
  submitGuardianPauseDecision,
  updateFamilyRegion,
} from "../services/firestoreService.ts";
import { fetchWithRetry } from "../utils/media.ts";
import { WhyScamShieldDecided } from "./WhyScamShieldDecided.tsx";

interface StagePresenterViewProps {
  family: FamilyDoc;
  language: AppLanguage;
  alerts: GuardianAlertDoc[];
  checks: ScamCheckDoc[];
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onExitStage: () => void;
  onToast?: (text: string, tone?: "success" | "error" | "info") => void;
}

function formatClock(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export const StagePresenterView: React.FC<StagePresenterViewProps> = ({
  family,
  language,
  alerts,
  checks,
  theme,
  onToggleTheme,
  onExitStage,
  onToast,
}) => {
  const t = getStrings(language);
  const regionCfg = getRegionConfig(family.region);
  const [decidingAlertId, setDecidingAlertId] = useState<string | null>(null);
  const [draftLoadingId, setDraftLoadingId] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [updatingRegion, setUpdatingRegion] = useState(false);

  const checkById = new Map(checks.map((c) => [c.id, c]));

  const sortedAlerts = [...alerts].sort((a, b) => {
    const aPending =
      Boolean(a.pauseBeforePay) &&
      !a.guardianDecision &&
      a.status !== "confirmed_scam" &&
      a.status !== "false_alarm";
    const bPending =
      Boolean(b.pauseBeforePay) &&
      !b.guardianDecision &&
      b.status !== "confirmed_scam" &&
      b.status !== "false_alarm";
    if (aPending !== bPending) return aPending ? -1 : 1;
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    return 0;
  });

  const pendingAlertsCount = alerts.filter(
    (a) =>
      a.status === "new" ||
      (Boolean(a.pauseBeforePay) && !a.guardianDecision && a.status !== "false_alarm")
  ).length;

  // Derive live parent mirror state from Firestore family.parentLiveState + matching alert
  const liveState = family.parentLiveState;
  const linkedLiveAlert = liveState?.alertId
    ? alerts.find((a) => a.id === liveState.alertId)
    : undefined;

  let phase: ParentLivePhase = liveState?.phase || "idle";
  let mirrorDecision = liveState?.guardianDecision || linkedLiveAlert?.guardianDecision;
  if (phase === "paused" && linkedLiveAlert?.guardianDecision) {
    phase = "guardian_decision";
    mirrorDecision = linkedLiveAlert.guardianDecision;
  }

  const mirrorScamType = liveState?.scamType || linkedLiveAlert?.scamType;
  const mirrorAsksFor = liveState?.asksFor || linkedLiveAlert?.asksFor;
  const mirrorCaption = liveState?.caption || linkedLiveAlert?.evidenceQuote || "";
  const mirrorUpdated = formatClock(liveState?.updatedAtIso);

  const handleRegionSwitch = async (nextRegion: AppRegion) => {
    if (nextRegion === regionCfg.code || updatingRegion) return;
    setUpdatingRegion(true);
    try {
      await updateFamilyRegion(family.id, nextRegion);
      onToast?.(
        `Region set to ${nextRegion === "US" ? "United States (FTC)" : "India (1930)"}`,
        "success"
      );
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : "Could not update region", "error");
    } finally {
      setUpdatingRegion(false);
    }
  };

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

  const phaseStyle = (() => {
    if (phase === "listening") {
      return {
        frame:
          "border-[#188038] bg-[#188038]/5 dark:bg-emerald-950/30",
        headerBg: "bg-[#188038] text-white",
        label: "LISTENING TO CALL",
        headline: "Live Call Guard active",
      };
    }
    if (phase === "warning") {
      return {
        frame: "border-[#d93025] bg-[#d93025] text-white",
        headerBg: "bg-black/25 text-white",
        label: "SCAM WARNING ON PHONE",
        headline: "Full-screen red warning",
      };
    }
    if (phase === "paused") {
      return {
        frame: "border-[#f9ab00] bg-slate-950 text-white",
        headerBg: "bg-[#f9ab00] text-slate-950",
        label: "PAUSE BEFORE PAY",
        headline: `Stop. Call ${family.guardianName} before you pay or share anything.`,
      };
    }
    if (phase === "guardian_decision") {
      const isHold = mirrorDecision === "hold_scam";
      return isHold
        ? {
            frame: "border-[#d93025] bg-[#d93025] text-white",
            headerBg: "bg-black/25 text-white",
            label: "GUARDIAN DECISION · HOLD",
            headline: `Do not pay. ${family.guardianName} confirmed this is a scam.`,
          }
        : {
            frame: "border-[#188038] bg-[#188038] text-white",
            headerBg: "bg-black/20 text-white",
            label: "GUARDIAN DECISION · SAFE",
            headline: `${family.guardianName} says this is safe.`,
          };
    }
    return {
      frame:
        "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900",
      headerBg: "bg-[#1a73e8] text-white",
      label: "READY",
      headline: `Protecting ${family.parentName}`,
    };
  })();

  const isDarkMirrorSurface =
    phase === "warning" || phase === "paused" || phase === "guardian_decision";

  return (
    <div className="min-h-screen w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Projector Top Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 lg:px-10 h-20 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#1a73e8] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
              ScamShield · Guardian Stage
            </h1>
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-400 truncate">
              Guardian: {family.guardianName} · Paired with {family.parentName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {/* Live Region Switcher */}
          <div
            className="hidden sm:flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            role="group"
            aria-label="Family region"
          >
            {(["IN", "US"] as AppRegion[]).map((code) => (
              <button
                key={code}
                type="button"
                disabled={updatingRegion}
                onClick={() => void handleRegionSwitch(code)}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1.5 transition-colors ${
                  regionCfg.code === code
                    ? "bg-white dark:bg-slate-900 text-[#1a73e8] dark:text-blue-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{code === "IN" ? "India" : "United States"}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
          >
            {theme === "dark" ? <Sun className="w-5 h-5 text-[#f9ab00]" /> : <Moon className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onExitStage}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit Stage</span>
          </button>
        </div>
      </header>

      {/* Main Projector Split Layout */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto px-6 lg:px-10 py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* LEFT COLUMN: LIVE MIRROR OF PAIRED PARENT PHONE */}
        <section
          aria-label="Live mirror of paired parent phone"
          className="lg:col-span-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
              <Smartphone className="w-6 h-6 text-[#1a73e8]" />
              <span>{family.parentName}&apos;s Phone · Live Mirror</span>
            </h2>
            {mirrorUpdated && (
              <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                Updated {mirrorUpdated}
              </span>
            )}
          </div>

          <div
            className={`flex-1 rounded-3xl border-4 overflow-hidden flex flex-col shadow-sm transition-colors ${phaseStyle.frame}`}
          >
            {/* Mirror Status Strip */}
            <div
              className={`px-6 py-4 flex items-center justify-between gap-3 ${phaseStyle.headerBg}`}
            >
              <div className="flex items-center gap-2.5">
                {phase === "listening" ? (
                  <Mic className="w-6 h-6 shrink-0" />
                ) : phase === "warning" ? (
                  <AlertOctagon className="w-6 h-6 shrink-0" />
                ) : phase === "paused" ? (
                  <Hand className="w-6 h-6 shrink-0" />
                ) : phase === "guardian_decision" && mirrorDecision === "hold_scam" ? (
                  <ShieldAlert className="w-6 h-6 shrink-0" />
                ) : (
                  <ShieldCheck className="w-6 h-6 shrink-0" />
                )}
                <span className="text-base font-extrabold tracking-wide uppercase">
                  {phaseStyle.label}
                </span>
              </div>
              <span className="text-sm font-bold opacity-90">
                {LANG_NAME[family.language]} · {regionCfg.label}
              </span>
            </div>

            {/* Mirror Body */}
            <div className="flex-1 p-7 lg:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <p
                  className={`font-display text-3xl lg:text-4xl font-extrabold leading-tight ${
                    isDarkMirrorSurface ? "text-white" : "text-slate-900 dark:text-white"
                  }`}
                >
                  {phaseStyle.headline}
                </p>

                {phase === "idle" && (
                  <p className="text-xl text-slate-600 dark:text-slate-300 leading-relaxed">
                    Waiting for {family.parentName} to start Live Call Guard, check a message, or trigger Pause Before Pay. Updates appear here automatically from Firestore.
                  </p>
                )}

                {phase === "listening" && (
                  <div className="space-y-3">
                    <p className="text-sm font-extrabold uppercase tracking-wide text-[#188038] dark:text-emerald-400">
                      Live speakerphone captions
                    </p>
                    <div className="rounded-2xl border-2 border-[#188038]/30 bg-white dark:bg-slate-900 p-5 min-h-[160px]">
                      <p className="text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white leading-snug">
                        {mirrorCaption || "Listening for caller speech on speakerphone…"}
                      </p>
                    </div>
                  </div>
                )}

                {(phase === "warning" || phase === "paused" || phase === "guardian_decision") && (
                  <div className="space-y-4">
                    {(mirrorScamType || mirrorAsksFor) && (
                      <div className="rounded-2xl bg-black/25 p-5 space-y-2 border border-white/20">
                        {mirrorScamType && (
                          <p className="text-xl font-extrabold text-white">
                            Category: {t.scamTypeLabels[mirrorScamType] || mirrorScamType}
                          </p>
                        )}
                        {mirrorAsksFor && mirrorAsksFor !== "nothing_yet" && (
                          <p className="text-lg font-bold text-white/95">
                            Asked for: {mirrorAsksFor.replace(/_/g, " ")}
                          </p>
                        )}
                      </div>
                    )}

                    {mirrorCaption && (
                      <div className="rounded-2xl bg-black/25 p-5 border border-white/20">
                        <p className="text-xs font-extrabold uppercase tracking-wide text-white/75 mb-1.5">
                          Key evidence on parent&apos;s screen
                        </p>
                        <p className="text-xl lg:text-2xl font-bold text-white leading-snug">
                          &ldquo;{mirrorCaption}&rdquo;
                        </p>
                      </div>
                    )}

                    {phase === "paused" && (
                      <div className="rounded-2xl bg-[#f9ab00]/15 border-2 border-[#f9ab00] p-5 flex items-center gap-3 text-[#f9ab00]">
                        <Clock className="w-6 h-6 shrink-0" />
                        <p className="text-xl font-extrabold">
                          Waiting for {family.guardianName} to decide…
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Mirror Footer */}
              <div
                className={`pt-4 border-t flex flex-wrap items-center justify-between gap-3 text-base font-semibold ${
                  isDarkMirrorSurface
                    ? "border-white/20 text-white/90"
                    : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                <span>
                  Helpline: <strong>{regionCfg.helplineLabel}</strong>
                </span>
                <span>
                  Report portal: <strong>{regionCfg.reportPortalName}</strong>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: FULL-SCREEN GUARDIAN DASHBOARD */}
        <section
          aria-label="Guardian live dashboard"
          className="lg:col-span-7 flex flex-col gap-6 min-w-0"
        >
          {/* Projector KPI Strip */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                Protected
              </p>
              <p className="font-display text-3xl lg:text-4xl font-extrabold text-[#188038] dark:text-emerald-400 tabular-nums mt-1">
                {formatRegionAmount(family.protectedInr || 0, family.region)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                Scams Caught
              </p>
              <p className="font-display text-3xl lg:text-4xl font-extrabold text-[#d93025] dark:text-red-400 tabular-nums mt-1">
                {family.scamsCaughtCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                Checks Run
              </p>
              <p className="font-display text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {family.checksCount}
              </p>
            </div>
            <div
              className={`rounded-2xl border p-5 ${
                pendingAlertsCount > 0
                  ? "border-[#d93025] bg-[#d93025]/5 dark:bg-red-950/30"
                  : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              }`}
            >
              <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                Needs Action
              </p>
              <p
                className={`font-display text-3xl lg:text-4xl font-extrabold tabular-nums mt-1 ${
                  pendingAlertsCount > 0
                    ? "text-[#d93025] dark:text-red-400"
                    : "text-slate-900 dark:text-white"
                }`}
              >
                {pendingAlertsCount}
              </p>
            </div>
          </div>

          {draftError && (
            <div
              role="alert"
              className="rounded-2xl border border-[#d93025]/30 bg-[#d93025]/10 px-5 py-4 text-base font-bold text-[#d93025] dark:text-red-400"
            >
              {draftError}
            </div>
          )}

          {/* Live Alerts Feed */}
          <div className="flex-1 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
                <Bell className="w-6 h-6 text-[#d93025]" />
                <span>Live Guardian Alerts</span>
              </h2>
              <span className="text-base font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                {alerts.length} total
              </span>
            </div>

            {sortedAlerts.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                <ShieldCheck className="w-14 h-14 text-[#188038] mx-auto" />
                <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  All clear right now
                </p>
                <p className="text-lg text-slate-600 dark:text-slate-300 max-w-xl mx-auto">
                  When {family.parentName} checks a suspicious message or Live Call Guard flags a scam call, the alert and Hold / Safe controls appear here immediately.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {sortedAlerts.slice(0, 6).map((alert) => {
                  const linkedCheck = alert.checkId ? checkById.get(alert.checkId) : undefined;
                  const isPausePending =
                    Boolean(alert.pauseBeforePay) &&
                    !alert.guardianDecision &&
                    alert.status !== "confirmed_scam" &&
                    alert.status !== "false_alarm";
                  const draftRegionCfg = getRegionConfig(
                    alert.cybercrimeDraft?.region || family.region
                  );

                  return (
                    <article
                      key={alert.id}
                      className={`rounded-3xl border-2 p-6 lg:p-7 space-y-5 bg-white dark:bg-slate-900 ${
                        isPausePending
                          ? "border-[#d93025] shadow-md"
                          : alert.verdict === "SCAM"
                            ? "border-[#d93025]/60"
                            : "border-[#f9ab00]"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            {isPausePending && (
                              <span className="px-3 py-1 rounded-lg bg-[#d93025] text-white text-sm font-extrabold uppercase tracking-wide flex items-center gap-1.5">
                                <Hand className="w-4 h-4" />
                                PAUSE BEFORE PAY
                              </span>
                            )}
                            <span
                              className={`px-3 py-1 rounded-lg text-sm font-extrabold uppercase ${
                                alert.verdict === "SCAM"
                                  ? "bg-[#d93025]/15 text-[#d93025] dark:text-red-400"
                                  : "bg-[#f9ab00]/20 text-amber-800 dark:text-amber-300"
                              }`}
                            >
                              {alert.verdict}
                            </span>
                            {alert.guardianDecision === "hold_scam" && (
                              <span className="px-3 py-1 rounded-lg bg-[#d93025] text-white text-sm font-extrabold">
                                HOLD — CONFIRMED SCAM
                              </span>
                            )}
                            {alert.guardianDecision === "safe" && (
                              <span className="px-3 py-1 rounded-lg bg-[#188038] text-white text-sm font-extrabold">
                                MARKED SAFE
                              </span>
                            )}
                          </div>
                          <h3 className="font-display text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white">
                            {t.scamTypeLabels[alert.scamType] || alert.scamType}
                          </h3>
                        </div>

                        {alert.amountInr > 0 && (
                          <div className="text-right">
                            <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              Amount at risk
                            </p>
                            <p className="font-display text-2xl lg:text-3xl font-extrabold text-[#d93025] dark:text-red-400 tabular-nums">
                              {formatRegionAmount(alert.amountInr, family.region)}
                            </p>
                          </div>
                        )}
                      </div>

                      {alert.asksFor && alert.asksFor !== "nothing_yet" && (
                        <p className="text-lg font-extrabold text-[#d93025] dark:text-red-400">
                          Asked for: {alert.asksFor.replace(/_/g, " ")}
                        </p>
                      )}

                      {alert.evidenceQuote && (
                        <blockquote className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-l-4 border-[#d93025] px-5 py-4 text-xl font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          &ldquo;{alert.evidenceQuote}&rdquo;
                        </blockquote>
                      )}

                      {/* Primary Guardian Decision Buttons */}
                      {!alert.guardianDecision && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <button
                            type="button"
                            disabled={decidingAlertId === alert.id}
                            onClick={() => void handlePauseDecision(alert, "hold_scam", linkedCheck)}
                            className="min-h-[64px] px-5 rounded-2xl bg-[#d93025] hover:bg-[#b3261e] disabled:opacity-60 text-white text-xl font-extrabold flex items-center justify-center gap-2.5"
                          >
                            {decidingAlertId === alert.id ? (
                              <Loader2 className="w-6 h-6 animate-spin" />
                            ) : (
                              <XCircle className="w-6 h-6 shrink-0" />
                            )}
                            <span>HOLD — it&apos;s a scam</span>
                          </button>

                          <button
                            type="button"
                            disabled={decidingAlertId === alert.id}
                            onClick={() => void handlePauseDecision(alert, "safe", linkedCheck)}
                            className="min-h-[64px] px-5 rounded-2xl bg-[#188038] hover:bg-[#136c2f] disabled:opacity-60 text-white text-xl font-extrabold flex items-center justify-center gap-2.5"
                          >
                            {decidingAlertId === alert.id ? (
                              <Loader2 className="w-6 h-6 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-6 h-6 shrink-0" />
                            )}
                            <span>It&apos;s safe</span>
                          </button>
                        </div>
                      )}

                      {/* Secondary Actions: Helpline + Draft Report */}
                      <div className="flex flex-wrap items-center gap-3">
                        <a
                          href={regionCfg.helplineHref}
                          target={regionCfg.helplineIsExternal ? "_blank" : undefined}
                          rel={regionCfg.helplineIsExternal ? "noopener noreferrer" : undefined}
                          className="min-h-[48px] px-4 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-base font-bold flex items-center gap-2"
                        >
                          {regionCfg.helplineIsExternal ? (
                            <ExternalLink className="w-4 h-4" />
                          ) : (
                            <PhoneCall className="w-4 h-4" />
                          )}
                          <span>{regionCfg.helplineLabel}</span>
                        </a>

                        {alert.guardianDecision !== "safe" && (
                          <button
                            type="button"
                            disabled={draftLoadingId === alert.id}
                            onClick={() => void handleGenerateDraft(alert)}
                            className="min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
                          >
                            {draftLoadingId === alert.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <FileText className="w-4 h-4" />
                            )}
                            <span>
                              {alert.cybercrimeDraft
                                ? `Refresh ${regionCfg.draftHeading}`
                                : `Draft ${regionCfg.draftHeading}`}
                            </span>
                          </button>
                        )}
                      </div>

                      {/* Cybercrime / FTC Report Draft Preview */}
                      {alert.cybercrimeDraft && (
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                              <AlertTriangle className="w-4 h-4 text-[#d93025]" />
                              <span>{draftRegionCfg.draftHeading} (Draft Only)</span>
                            </p>
                            <a
                              href={draftRegionCfg.reportPortalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm font-bold text-[#1a73e8] dark:text-blue-400 hover:underline flex items-center gap-1"
                            >
                              <span>{draftRegionCfg.reportPortalName}</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                          <p className="text-base text-slate-800 dark:text-slate-200">
                            {alert.cybercrimeDraft.incidentSummary}
                          </p>
                        </div>
                      )}

                      {/* Expandable Why ScamShield Decided (Guardian detail) */}
                      <WhyScamShieldDecided
                        audience="guardian"
                        language={language}
                        scamType={alert.scamType}
                        asksFor={alert.asksFor}
                        decisionLatencyMs={linkedCheck?.decisionLatencyMs}
                        triageMode={linkedCheck?.triageMode}
                        escalatedToNeon={linkedCheck?.escalatedToNeon}
                        reasonLocal={linkedCheck?.reasonLocal}
                        whyDetails={linkedCheck?.whyDetails}
                        linkXray={linkedCheck?.linkXray}
                        researchReport={linkedCheck?.researchReport}
                      />
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
