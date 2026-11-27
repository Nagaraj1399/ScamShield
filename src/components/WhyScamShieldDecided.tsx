import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Link2,
  MessageSquare,
  Mic,
  Microscope,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { AppLanguage } from "../../shared/constants.ts";
import type {
  CallGuardScoreResult,
  LinkXrayResult,
  ParallelWorkerItemResult,
  ResearchReportResult,
  WhyDetails,
} from "../../shared/types.ts";
import { getStrings } from "../i18n/translations.ts";

export interface WhyScamShieldDecidedProps {
  audience: "parent" | "guardian";
  language: AppLanguage;
  scamType?: string;
  asksFor?: string;
  decisionLatencyMs?: number;
  triageMode?: "decision-1" | "hydrogen";
  escalatedToNeon?: boolean;
  reasonLocal?: string;
  whyDetails?: WhyDetails;
  callGuardScore?: CallGuardScoreResult;
  linkXray?: LinkXrayResult;
  sandboxResults?: LinkXrayResult[];
  researchReport?: ResearchReportResult;
  defaultOpen?: boolean;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function clampPct(prob: number): number {
  return Math.max(0, Math.min(100, Math.round(prob * 100)));
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isSafeScreenshotPath(url?: string): boolean {
  if (!url) return false;
  return /^\/api\/sandbox-screenshot\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(url);
}

function cleanDomainAge(val?: string): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  if (/^(unknown|unavailable|n\/a|none|not available)$/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

interface NormalizedQuestionRow {
  id: string;
  question: string;
  answerLabel: string;
  barPercent?: number;
  barValueLabel?: string;
  confidence?: number;
  barTone: "danger" | "warn" | "safe" | "primary";
  topBreakdown?: Array<{ label: string; pct: number }>;
}

function getChoiceProb(
  map: Record<string, number> | undefined,
  key: string
): number | undefined {
  if (!map || !key) return undefined;
  if (isFiniteNum(map[key])) return map[key];
  const entries = Object.entries(map).filter(([, v]) => isFiniteNum(v));
  if (entries.length === 0) return undefined;
  entries.sort(([, a], [, b]) => b - a);
  return entries[0][1];
}

function formatPressureLabel(score: number, label?: string): string {
  if (label && label.trim()) return label.trim();
  if (score >= 2) return "High";
  if (score === 1) return "Medium";
  return "Low";
}

export const WhyScamShieldDecided: React.FC<WhyScamShieldDecidedProps> = ({
  audience,
  language,
  scamType,
  asksFor,
  decisionLatencyMs,
  triageMode,
  escalatedToNeon,
  reasonLocal,
  whyDetails,
  callGuardScore,
  linkXray,
  sandboxResults,
  researchReport,
  defaultOpen = false,
}) => {
  const t = getStrings(language);
  const [open, setOpen] = useState(defaultOpen);
  const [showFullDetails, setShowFullDetails] = useState(audience === "guardian");
  const [failedScreenshots, setFailedScreenshots] = useState<Record<string, boolean>>({});

  // Merge callGuardScore and whyDetails into unified real fields
  const effectiveLatencyMs = isFiniteNum(callGuardScore?.decisionLatencyMs)
    ? callGuardScore.decisionLatencyMs
    : isFiniteNum(decisionLatencyMs)
      ? decisionLatencyMs
      : undefined;

  const effectiveTriageMode = callGuardScore?.triageMode ?? triageMode;
  const effectiveEscalated = callGuardScore?.escalatedToNeon ?? escalatedToNeon;
  const effectiveScamType = callGuardScore?.scamType ?? scamType ?? "";
  const effectiveAsksFor = callGuardScore?.asksFor ?? whyDetails?.asksFor ?? asksFor ?? "";

  const isScamProb = isFiniteNum(callGuardScore?.isScamProb)
    ? callGuardScore.isScamProb
    : isFiniteNum(whyDetails?.isScamProb)
      ? whyDetails.isScamProb
      : undefined;

  const isScamConfidence = isFiniteNum(callGuardScore?.isScamConfidence)
    ? callGuardScore.isScamConfidence
    : isFiniteNum(whyDetails?.isScamConfidence)
      ? whyDetails.isScamConfidence
      : undefined;

  const scamTypeConfidence = isFiniteNum(callGuardScore?.scamTypeConfidence)
    ? callGuardScore.scamTypeConfidence
    : isFiniteNum(whyDetails?.scamTypeConfidence)
      ? whyDetails.scamTypeConfidence
      : undefined;

  const scamTypeProbs = callGuardScore?.scamTypeProbabilities ?? whyDetails?.scamTypeProbabilities;

  const pressureScore = isFiniteNum(callGuardScore?.pressureScore)
    ? callGuardScore.pressureScore
    : isFiniteNum(whyDetails?.pressureScore)
      ? whyDetails.pressureScore
      : undefined;

  const pressureLabel =
    pressureScore !== undefined
      ? formatPressureLabel(pressureScore, whyDetails?.pressureLabel)
      : undefined;

  const pressureConfidence = isFiniteNum(callGuardScore?.pressureConfidence)
    ? callGuardScore.pressureConfidence
    : isFiniteNum(whyDetails?.pressureConfidence)
      ? whyDetails.pressureConfidence
      : undefined;

  const pressureProbs = callGuardScore?.pressureProbabilities ?? whyDetails?.pressureProbabilities;

  const asksForConfidence = isFiniteNum(callGuardScore?.asksForConfidence)
    ? callGuardScore.asksForConfidence
    : isFiniteNum(whyDetails?.asksForConfidence)
      ? whyDetails.asksForConfidence
      : undefined;

  const asksForProbs = callGuardScore?.asksForProbabilities ?? whyDetails?.asksForProbabilities;

  const impersonatesProb = isFiniteNum(callGuardScore?.impersonatesAuthorityProb)
    ? callGuardScore.impersonatesAuthorityProb
    : isFiniteNum(whyDetails?.impersonatesAuthorityProb)
      ? whyDetails.impersonatesAuthorityProb
      : undefined;

  const impersonatesConf = isFiniteNum(callGuardScore?.impersonatesAuthorityConfidence)
    ? callGuardScore.impersonatesAuthorityConfidence
    : isFiniteNum(whyDetails?.impersonatesAuthorityConfidence)
      ? whyDetails.impersonatesAuthorityConfidence
      : undefined;

  const minConfidence = isFiniteNum(callGuardScore?.minConfidence)
    ? callGuardScore.minConfidence
    : isFiniteNum(whyDetails?.minConfidence)
      ? whyDetails.minConfidence
      : undefined;

  const neonReason = callGuardScore?.neonReason ?? whyDetails?.neonReason;
  const neonRedFlags = (callGuardScore?.neonRedFlags ?? whyDetails?.neonRedFlags ?? []).filter(
    (f) => typeof f === "string" && f.trim().length > 0
  );

  // Build real Decision 1 triage rows (only including questions with real values)
  const questionRows: NormalizedQuestionRow[] = [];

  if (isScamProb !== undefined) {
    const pct = clampPct(isScamProb);
    questionRows.push({
      id: "is_scam",
      question: "Is this a scam?",
      answerLabel: isScamProb >= 0.7 ? "Likely scam" : isScamProb >= 0.4 ? "Uncertain / suspicious" : "Likely safe",
      barPercent: pct,
      barValueLabel: `${pct}%`,
      confidence: isScamConfidence,
      barTone: isScamProb >= 0.7 ? "danger" : isScamProb >= 0.4 ? "warn" : "safe",
    });
  }

  if (effectiveScamType) {
    const typeLabel = t.scamTypeLabels[effectiveScamType] || effectiveScamType.replace(/_/g, " ");
    const chosenProb = getChoiceProb(scamTypeProbs, effectiveScamType);
    const topBreakdown = scamTypeProbs
      ? Object.entries(scamTypeProbs)
          .filter(([, v]) => isFiniteNum(v) && v >= 0.05)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 3)
          .map(([k, v]) => ({
            label: t.scamTypeLabels[k] || k.replace(/_/g, " "),
            pct: clampPct(v),
          }))
      : undefined;
    if (chosenProb !== undefined || scamTypeConfidence !== undefined) {
      questionRows.push({
        id: "scam_type",
        question: "Scam category",
        answerLabel: typeLabel,
        barPercent: chosenProb !== undefined ? clampPct(chosenProb) : undefined,
        barValueLabel: chosenProb !== undefined ? `${clampPct(chosenProb)}%` : undefined,
        confidence: scamTypeConfidence,
        barTone: effectiveScamType === "legitimate" || effectiveScamType === "legitimate_call" ? "safe" : "primary",
        topBreakdown: topBreakdown && topBreakdown.length > 1 ? topBreakdown : undefined,
      });
    }
  }

  if (effectiveAsksFor) {
    const asksLabel = t.asksForLabels[effectiveAsksFor] || effectiveAsksFor.replace(/_/g, " ");
    const chosenProb = getChoiceProb(asksForProbs, effectiveAsksFor);
    const isSensitiveAsk =
      effectiveAsksFor !== "nothing" &&
      effectiveAsksFor !== "nothing_yet" &&
      effectiveAsksFor !== "other";
    if (chosenProb !== undefined || asksForConfidence !== undefined) {
      questionRows.push({
        id: "asks_for",
        question: "What it asks for",
        answerLabel: asksLabel,
        barPercent: chosenProb !== undefined ? clampPct(chosenProb) : undefined,
        barValueLabel: chosenProb !== undefined ? `${clampPct(chosenProb)}%` : undefined,
        confidence: asksForConfidence,
        barTone: isSensitiveAsk ? "danger" : "safe",
      });
    }
  }

  if (pressureScore !== undefined && pressureLabel) {
    const roundedBucket = Math.max(0, Math.min(2, Math.round(pressureScore)));
    const formattedScore = Number.isInteger(pressureScore)
      ? String(pressureScore)
      : pressureScore.toFixed(1);
    const pressureProb =
      getChoiceProb(pressureProbs, String(roundedBucket)) ??
      getChoiceProb(pressureProbs, pressureLabel.toLowerCase());
    questionRows.push({
      id: "pressure",
      question: "Urgency / pressure",
      answerLabel: `${pressureLabel} (${formattedScore}/2)`,
      barPercent:
        pressureProb !== undefined ? clampPct(pressureProb) : Math.round((pressureScore / 2) * 100),
      barValueLabel:
        pressureProb !== undefined ? `${clampPct(pressureProb)}%` : `${formattedScore}/2`,
      confidence: pressureConfidence,
      barTone: pressureScore >= 1.5 ? "danger" : pressureScore >= 0.75 ? "warn" : "safe",
    });
  }

  if (impersonatesProb !== undefined) {
    const pct = clampPct(impersonatesProb);
    questionRows.push({
      id: "impersonates_authority",
      question: "Impersonating police, bank, or government?",
      answerLabel: impersonatesProb >= 0.65 ? "Yes — authority impersonation" : impersonatesProb >= 0.35 ? "Possibly" : "No",
      barPercent: pct,
      barValueLabel: `${pct}%`,
      confidence: impersonatesConf,
      barTone: impersonatesProb >= 0.65 ? "danger" : impersonatesProb >= 0.35 ? "warn" : "safe",
    });
  }

  const workerItems: ParallelWorkerItemResult[] = Array.isArray(whyDetails?.workerItems)
    ? whyDetails.workerItems
    : [];

  // Deduplicate all sandbox inspection results (parallel auto-sandboxed + manually inspected linkXray)
  const allLinkXrays: LinkXrayResult[] = [];
  const seenSandboxUrls = new Set<string>();
  for (const candidate of [
    ...(sandboxResults ?? []),
    ...(whyDetails?.sandboxResults ?? []),
    ...(linkXray ? [linkXray] : []),
  ]) {
    if (!candidate) continue;
    const key = (candidate.url || candidate.finalUrl || "").trim().toLowerCase();
    if (!key || !seenSandboxUrls.has(key)) {
      if (key) seenSandboxUrls.add(key);
      allLinkXrays.push(candidate);
    }
  }

  const hasRoutingInfo =
    typeof effectiveEscalated === "boolean" ||
    Boolean(whyDetails?.escalationReason) ||
    Boolean(neonReason) ||
    neonRedFlags.length > 0;

  const hasTriageInfo = questionRows.length > 0 || (effectiveLatencyMs !== undefined && effectiveLatencyMs > 0);
  const hasWorkers = workerItems.length > 0;
  const hasLinkEvidence = allLinkXrays.length > 0;
  const hasResearch = Boolean(researchReport);

  if (!hasTriageInfo && !hasRoutingInfo && !hasWorkers && !hasLinkEvidence && !hasResearch) {
    return null;
  }

  // Routing headline
  let routingHeadline = "";
  if (effectiveEscalated) {
    if (whyDetails?.escalationReason) {
      routingHeadline = whyDetails.escalationReason;
    } else if (minConfidence !== undefined) {
      routingHeadline = `Escalated to Gemini 4 Neon because confidence was ${clampPct(minConfidence)}%`;
    } else {
      routingHeadline = "Escalated to Gemini 4 Neon for deeper reasoning";
    }
  } else if (effectiveEscalated === false) {
    routingHeadline =
      effectiveTriageMode === "hydrogen"
        ? "Handled by Hydrogen triage (Decisions API unavailable)"
        : "Handled by Decision 1";
  } else if (whyDetails?.escalationReason) {
    routingHeadline = whyDetails.escalationReason;
  }

  const routingExplanation = effectiveEscalated ? neonReason || reasonLocal : undefined;

  const validCitations = (researchReport?.citations ?? []).filter(
    (c) => c && typeof c.url === "string" && isSafeHttpUrl(c.url)
  );

  // Plain-English bullet takeaways for Parent simple view
  const simplePoints: string[] = [];
  if (isScamProb !== undefined) {
    const pct = clampPct(isScamProb);
    if (isScamProb >= 0.7) {
      simplePoints.push(`Strong scam signals detected (${pct}% scam likelihood).`);
    } else if (isScamProb >= 0.4) {
      simplePoints.push(`Some warning signs detected (${pct}% scam likelihood) — worth double-checking.`);
    } else {
      simplePoints.push(`No strong scam signals found (${pct}% scam likelihood).`);
    }
  }
  if (effectiveScamType && effectiveScamType !== "legitimate" && effectiveScamType !== "legitimate_call") {
    const typeLabel = t.scamTypeLabels[effectiveScamType] || effectiveScamType.replace(/_/g, " ");
    simplePoints.push(`Matches pattern: ${typeLabel}.`);
  }
  if (
    effectiveAsksFor &&
    effectiveAsksFor !== "nothing" &&
    effectiveAsksFor !== "nothing_yet" &&
    effectiveAsksFor !== "other"
  ) {
    const asksLabel = t.asksForLabels[effectiveAsksFor] || effectiveAsksFor.replace(/_/g, " ");
    simplePoints.push(`Asks for something sensitive: ${asksLabel}.`);
  }
  if (pressureScore !== undefined && pressureScore >= 0.75) {
    simplePoints.push(
      pressureScore >= 1.5
        ? "Uses high urgency or fear to rush you into acting quickly."
        : "Uses moderate urgency to push for a quick reply."
    );
  }
  if (impersonatesProb !== undefined && impersonatesProb >= 0.6) {
    simplePoints.push("Caller appears to be claiming authority (police, bank, or government).");
  }

  const barColorClass = (tone: NormalizedQuestionRow["barTone"]) => {
    if (tone === "danger") return "bg-[#d93025]";
    if (tone === "warn") return "bg-[#f9ab00]";
    if (tone === "safe") return "bg-[#188038]";
    return "bg-[#1a73e8]";
  };

  return (
    <div className="border border-slate-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 overflow-hidden text-left">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[52px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-base font-bold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <HelpCircle className="w-5 h-5 text-[#1a73e8] dark:text-blue-400 shrink-0" />
          <span className="truncate">Why ScamShield decided</span>
        </span>
        <span className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
          {effectiveLatencyMs !== undefined && effectiveLatencyMs > 0 && (
            <span className="hidden sm:inline">{Math.round(effectiveLatencyMs)} ms</span>
          )}
          {open ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </span>
      </button>

      {open && (
        <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-5">
          {/* Audience Detail Switcher */}
          {questionRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {showFullDetails ? "Full technical detail" : "Simple explanation"}
              </span>
              <button
                type="button"
                onClick={() => setShowFullDetails((prev) => !prev)}
                className="text-xs font-bold text-[#1a73e8] dark:text-blue-400 hover:underline"
              >
                {showFullDetails ? "Switch to simple view" : "Show full scores & probabilities"}
              </button>
            </div>
          )}

          {/* 0. Parallel Item Workers (gemini-4-hydrogen · Interactions API) */}
          {hasWorkers && (
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#1a73e8] dark:text-blue-400" />
                  <span>Parallel Item Workers (gemini-4-hydrogen)</span>
                </h4>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {workerItems.length} items checked in parallel
                </span>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {workerItems.map((w, idx) => {
                  const ItemIcon =
                    w.kind === "link"
                      ? Link2
                      : w.kind === "screenshot"
                        ? ImageIcon
                        : w.kind === "audio"
                          ? Mic
                          : MessageSquare;
                  const hasFlags = w.status === "done" && w.red_flags.length > 0;
                  const statusTone =
                    w.status === "error" || w.sandboxVerdict === "SCAM" || hasFlags
                      ? "border-[#d93025]/40 bg-[#d93025]/5 dark:bg-[#d93025]/12"
                      : w.sandboxVerdict === "SUSPICIOUS"
                        ? "border-[#f9ab00]/50 bg-[#f9ab00]/10 dark:bg-[#f9ab00]/15"
                        : "border-[#188038]/35 bg-[#188038]/5 dark:bg-[#188038]/12";

                  const statusLabel =
                    w.status === "error"
                      ? "Worker error"
                      : w.sandboxStatus === "inspected" && w.sandboxVerdict
                        ? `Sandboxed · ${w.sandboxVerdict}`
                        : w.sandboxStatus === "unavailable"
                          ? "Sandbox unavailable"
                          : hasFlags
                            ? `${w.red_flags.length} red ${w.red_flags.length === 1 ? "flag" : "flags"}`
                            : "Clean";

                  const badgeCls =
                    w.status === "error" || w.sandboxVerdict === "SCAM" || hasFlags
                      ? "bg-[#d93025] text-white"
                      : w.sandboxVerdict === "SUSPICIOUS" || w.sandboxStatus === "unavailable"
                        ? "bg-[#f9ab00] text-slate-950"
                        : "bg-[#188038] text-white";

                  return (
                    <div
                      key={`${w.kind}-${idx}`}
                      className={`flex-1 min-w-[200px] rounded-xl border p-3 space-y-1.5 ${statusTone}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white min-w-0">
                          <ItemIcon className="w-3.5 h-3.5 text-[#1a73e8] dark:text-blue-400 shrink-0" />
                          <span className="truncate">{w.item}</span>
                        </span>
                        <span
                          className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md shrink-0 ${badgeCls}`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      {w.summary && (
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-snug">
                          {w.summary}
                        </p>
                      )}

                      {showFullDetails && w.red_flags.length > 0 && (
                        <ul className="list-disc pl-4 text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                          {w.red_flags.map((rf, rfIdx) => (
                            <li key={rfIdx}>{rf}</li>
                          ))}
                        </ul>
                      )}

                      {w.status === "error" && w.errorMessage && (
                        <p className="text-xs text-[#d93025] dark:text-red-400">{w.errorMessage}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="uppercase">{w.kind}</span>
                        {isFiniteNum(w.latencyMs) && w.latencyMs > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{w.latencyMs} ms</span>
                          </>
                        )}
                        {w.needs_sandbox && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>needs_sandbox: true</span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 1. Decision 1 Triage */}
          {hasTriageInfo && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-[#1a73e8] dark:text-blue-400" />
                  <span>
                    {effectiveTriageMode === "hydrogen" ? "Hydrogen Triage" : "Decision 1 Triage"}
                  </span>
                </h4>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums">
                  {effectiveLatencyMs !== undefined && effectiveLatencyMs > 0 && (
                    <span>Decided in {Math.round(effectiveLatencyMs)} ms</span>
                  )}
                  {effectiveTriageMode && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      triage: {effectiveTriageMode}
                    </span>
                  )}
                </div>
              </div>

              {!showFullDetails ? (
                /* Parent Simple View */
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                  {simplePoints.length > 0 ? (
                    <ul className="space-y-1.5 text-base text-slate-800 dark:text-slate-100 list-disc pl-5">
                      {simplePoints.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-base text-slate-700 dark:text-slate-200">
                      ScamShield checked this message for common scam patterns.
                    </p>
                  )}
                </div>
              ) : (
                /* Full Detail View with Probability Bars & Confidences */
                <div className="space-y-3">
                  {questionRows.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 tabular-nums"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {row.question}
                          </p>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {row.answerLabel}
                          </p>
                        </div>
                        <div className="text-right text-xs font-semibold text-slate-600 dark:text-slate-300 space-x-2">
                          {row.barValueLabel && (
                            <span className="font-extrabold text-slate-900 dark:text-white">
                              {row.barValueLabel}
                            </span>
                          )}
                          {row.confidence !== undefined && (
                            <span className="text-slate-500 dark:text-slate-400">
                              Confidence {clampPct(row.confidence)}%
                            </span>
                          )}
                        </div>
                      </div>

                      {row.barPercent !== undefined && (
                        <div
                          className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
                          role="progressbar"
                          aria-valuenow={row.barPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${row.question}: ${row.barValueLabel ?? `${row.barPercent}%`}`}
                        >
                          <div
                            className={`h-full rounded-full transition-all ${barColorClass(row.barTone)}`}
                            style={{ width: `${row.barPercent}%` }}
                          />
                        </div>
                      )}

                      {row.topBreakdown && row.topBreakdown.length > 0 && (
                        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {row.topBreakdown.map((item) => (
                            <span key={item.label}>
                              {item.label}: {item.pct}%
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 2. Routing (Decision 1 vs Gemini 4 Neon) */}
          {hasRoutingInfo && (
            <section className="space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                {effectiveEscalated ? (
                  <ShieldAlert className="w-4 h-4 text-[#1a73e8] dark:text-blue-400" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#188038] dark:text-emerald-400" />
                )}
                <span>Model Routing</span>
              </h4>
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  effectiveEscalated
                    ? "border-[#1a73e8]/30 bg-blue-50/50 dark:bg-blue-950/30"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70"
                }`}
              >
                {routingHeadline && (
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {routingHeadline}
                  </p>
                )}
                {routingExplanation && (
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    <span className="font-bold">Gemini 4 Neon assessment: </span>
                    {routingExplanation}
                  </p>
                )}
                {neonRedFlags.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <p className="text-xs font-bold text-[#d93025] dark:text-red-400">
                      Red flags identified by Gemini 4 Neon
                    </p>
                    <ul className="list-disc pl-5 text-sm text-slate-700 dark:text-slate-200 space-y-1">
                      {neonRedFlags.map((flag, idx) => (
                        <li key={idx}>{flag}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 3. Link Evidence from Antigravity Sandbox (supports 1 or multiple parallel inspections) */}
          {hasLinkEvidence && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Microscope className="w-4 h-4 text-[#1a73e8] dark:text-blue-400" />
                  <span>
                    Link Evidence (Isolated Sandbox
                    {allLinkXrays.length > 1 ? ` · ${allLinkXrays.length} links` : ""})
                  </span>
                </h4>
              </div>

              {allLinkXrays.map((xray, xrayIdx) => {
                const domainAge = cleanDomainAge(xray.domainAge);
                const screenshotKey = xray.screenshotUrl || `idx_${xrayIdx}`;
                const screenshot =
                  !failedScreenshots[screenshotKey] && isSafeScreenshotPath(xray.screenshotUrl)
                    ? xray.screenshotUrl
                    : undefined;
                const imitatedBrand =
                  xray.imitatedBrand &&
                  !/^(none|n\/a|unknown|)$/i.test(xray.imitatedBrand.trim())
                    ? xray.imitatedBrand.trim()
                    : undefined;
                const pageTitle =
                  xray.pageTitle && !/^(unknown|n\/a|none|)$/i.test(xray.pageTitle.trim())
                    ? xray.pageTitle.trim()
                    : undefined;

                return (
                  <div
                    key={`${xray.url || xray.finalUrl}-${xrayIdx}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Opened safely inside our cloud sandbox — never opened in your browser.
                        </span>
                      </p>
                      <span
                        className={`text-xs font-extrabold px-2 py-0.5 rounded-md ${
                          xray.verdict === "SCAM"
                            ? "bg-[#d93025] text-white"
                            : xray.verdict === "SUSPICIOUS"
                              ? "bg-[#f9ab00] text-slate-950"
                              : "bg-[#188038] text-white"
                        }`}
                      >
                        {xray.verdict}
                      </span>
                    </div>

                    {xray.summaryLocal && (
                      <p className="text-slate-800 dark:text-slate-100 font-medium">
                        {xray.summaryLocal}
                      </p>
                    )}

                    <div className="space-y-2">
                      {xray.finalUrl && (
                        <div>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            Final URL after redirects (not clickable for your safety)
                          </p>
                          <code className="block mt-0.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200 break-all select-all">
                            {xray.finalUrl}
                          </code>
                        </div>
                      )}

                      {xray.redirectChain && xray.redirectChain.length > 0 && (
                        <div>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            Redirect chain ({xray.redirectChain.length}{" "}
                            {xray.redirectChain.length === 1 ? "hop" : "hops"})
                          </p>
                          <ol className="mt-1 space-y-1 text-xs font-mono text-slate-700 dark:text-slate-300">
                            {xray.redirectChain.map((hop, idx) => (
                              <li key={idx} className="break-all">
                                <span className="text-slate-400 mr-1.5">{idx + 1}.</span>
                                {hop}
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-200 dark:border-slate-700">
                      {domainAge && (
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Domain age: </span>
                          <strong className="text-slate-900 dark:text-white">{domainAge}</strong>
                        </div>
                      )}
                      {pageTitle && (
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Page title: </span>
                          <strong className="text-slate-900 dark:text-white">{pageTitle}</strong>
                        </div>
                      )}
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">
                          Asks for login / OTP:{" "}
                        </span>
                        <strong
                          className={
                            xray.asksLoginOrOtp
                              ? "text-[#d93025] dark:text-red-400"
                              : "text-slate-900 dark:text-white"
                          }
                        >
                          {xray.asksLoginOrOtp ? "Yes" : "No"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">
                          Asks for payment:{" "}
                        </span>
                        <strong
                          className={
                            xray.requestsPayment
                              ? "text-[#d93025] dark:text-red-400"
                              : "text-slate-900 dark:text-white"
                          }
                        >
                          {xray.requestsPayment ? "Yes" : "No"}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">
                          App / APK download:{" "}
                        </span>
                        <strong
                          className={
                            xray.downloadsApk
                              ? "text-[#d93025] dark:text-red-400"
                              : "text-slate-900 dark:text-white"
                          }
                        >
                          {xray.downloadsApk ? "Yes" : "No"}
                        </strong>
                      </div>
                      {imitatedBrand && (
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">
                            Imitated brand:{" "}
                          </span>
                          <strong className="text-[#d93025] dark:text-red-400">
                            {imitatedBrand}
                          </strong>
                        </div>
                      )}
                    </div>

                    {screenshot && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          Landing page screenshot (captured inside isolated sandbox)
                        </p>
                        <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-slate-600 bg-slate-200 dark:bg-slate-950">
                          <img
                            src={screenshot}
                            alt="Sandboxed landing page preview"
                            loading="lazy"
                            onError={() =>
                              setFailedScreenshots((prev) => ({ ...prev, [screenshotKey]: true }))
                            }
                            className="w-full max-h-72 object-contain bg-slate-950"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {/* 4. Deep Research Findings (Investment / Company Verification) */}
          {hasResearch && researchReport && (
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <SearchCheck className="w-4 h-4 text-[#1a73e8] dark:text-blue-400" />
                  <span>Deep Research Verification</span>
                </h4>
                <span
                  className={`text-xs font-extrabold uppercase px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                    researchReport.isRegistered === "registered"
                      ? "bg-[#188038] text-white"
                      : researchReport.isRegistered === "flagged" ||
                          researchReport.isRegistered === "unregistered"
                        ? "bg-[#d93025] text-white"
                        : "bg-[#f9ab00] text-slate-950"
                  }`}
                >
                  {researchReport.isRegistered === "registered" ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  <span>{researchReport.isRegistered}</span>
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-2.5 text-sm">
                <p className="font-extrabold text-slate-900 dark:text-white">
                  {researchReport.entityName} — Registration status:{" "}
                  <span className="uppercase">{researchReport.isRegistered}</span>
                </p>

                {researchReport.summaryLocal && (
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                    {researchReport.summaryLocal}
                  </p>
                )}

                {researchReport.findings && researchReport.findings.length > 0 && (
                  <ul className="list-disc pl-5 text-slate-700 dark:text-slate-200 space-y-1">
                    {researchReport.findings.map((finding, idx) => (
                      <li key={idx}>{finding}</li>
                    ))}
                  </ul>
                )}

                {validCitations.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      Cited sources
                    </p>
                    <ul className="space-y-1">
                      {validCitations.map((c, idx) => (
                        <li key={idx}>
                          <a
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#1a73e8] dark:text-blue-400 hover:underline break-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span>{c.title || c.url}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
