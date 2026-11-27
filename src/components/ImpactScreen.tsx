import React from "react";
import { Activity, CheckSquare, Globe2, Layers } from "lucide-react";
import type { GlobalCounterDoc, PilotStudyDoc } from "../../shared/types.ts";

interface ImpactScreenProps {
  counters: GlobalCounterDoc;
  pilotStudies: PilotStudyDoc[];
}

export const ImpactScreen: React.FC<ImpactScreenProps> = ({ counters, pilotStudies }) => {
  const avgLatencyMs =
    counters.decisionLatencyCount > 0
      ? Math.round(counters.decisionLatencySumMs / counters.decisionLatencyCount)
      : 0;
  const accuracyPct =
    counters.groundTruthTotalCount > 0
      ? Math.round((counters.confirmedTrueCount / counters.groundTruthTotalCount) * 100)
      : null;

  const pilotIdentified = pilotStudies.filter((p) => p.identifiedScam).length;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-28 space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          Impact & How It Works
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          All counters below come live from Firestore records — zero hardcoded metrics.
        </p>
      </div>

      {/* Live Firestore Counters */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: "Families protected", val: counters.familiesProtected.toLocaleString("en-IN") },
          { label: "Scams caught", val: counters.scamsCaught.toLocaleString("en-IN") },
          { label: "Protected INR", val: `₹${counters.protectedInr.toLocaleString("en-IN")}` },
          { label: "Avg Decision latency", val: avgLatencyMs > 0 ? `${avgLatencyMs} ms` : "—" },
          { label: "Family accuracy", val: accuracyPct !== null ? `${accuracyPct}%` : "—" },
          { label: "Escalations to Neon", val: counters.escalationsToNeon.toLocaleString("en-IN") },
          { label: "Links in sandbox", val: counters.linksInspected.toLocaleString("en-IN") },
          { label: "Videos analyzed", val: counters.videosAnalyzed.toLocaleString("en-IN") },
          { label: "Legitimacy reports", val: counters.legitimacyReports.toLocaleString("en-IN") },
          { label: "Total checks", val: counters.checksTotal.toLocaleString("en-IN") },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
              {item.val}
            </p>
          </div>
        ))}
      </section>

      {/* Pilot Study Results from Real Firestore Data */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Activity className="w-6 h-6 text-[#1a73e8] dark:text-blue-400" />
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Real Pilot Study Results
          </h2>
        </div>

        {pilotStudies.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No pilot tests recorded yet. Record real user tests in Settings → Pilot Study.
          </p>
        ) : (
          <>
            <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              Tested with {pilotStudies.length} real {pilotStudies.length === 1 ? "person" : "people"} —{" "}
              {pilotIdentified}/{pilotStudies.length} identified the scam with ScamShield
            </p>
            <div className="grid sm:grid-cols-2 gap-4">
              {pilotStudies.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-sm text-slate-900 dark:text-white">
                    <strong>
                      {p.testerFirstName} ({p.ageGroup}, {p.language.toUpperCase()})
                    </strong>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {p.timeTakenSec}s · {p.identifiedScam ? "Identified" : "Missed"}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200">“{p.quote}”</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Checked: {p.messagesChecked}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Architecture Diagram */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Layers className="w-6 h-6 text-[#1a73e8] dark:text-blue-400" />
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            System Architecture
          </h2>
        </div>
        <div className="overflow-x-auto pb-2">
          <div className="flex items-center gap-2 min-w-[780px] text-sm font-semibold">
            {[
              "Parent PWA (Share / Voice / Mic)",
              "Cloud Run Backend",
              "Gemini Live · Decision 1 · Neon · Hydrogen · Antigravity Sandbox · Deep Research",
              "Cloud Firestore",
              "Guardian Dashboard",
            ].map((node, i, arr) => (
              <React.Fragment key={node}>
                <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-3 text-slate-900 dark:text-white text-center flex-1">
                  {node}
                </div>
                {i < arr.length - 1 && (
                  <span className="text-[#1a73e8] dark:text-blue-400 font-bold">→</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* Human in the Loop & Path to Scale */}
      <div className="grid md:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-[#188038]" />
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Human in the Loop
            </h2>
          </div>
          <ul className="text-sm text-slate-700 dark:text-slate-300 space-y-2 list-disc pl-5">
            <li>Calling 1930 Cyber Helpline or calling the family guardian always requires an explicit tap.</li>
            <li>Cybercrime portal drafts are generated for review (“Draft — review before filing”) and never auto-submitted.</li>
            <li>Blocking a caller number or UPI handle requires guardian confirmation in the checklist.</li>
            <li>Marking “Confirmed scam” or “False alarm” requires a human tap to train community pattern memory.</li>
            <li>Saving live call transcripts requires explicit parent consent; call audio is never stored.</li>
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-[#1a73e8] dark:text-blue-400" />
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Path to Scale
            </h2>
          </div>
          <ul className="text-sm text-slate-700 dark:text-slate-300 space-y-2 list-disc pl-5">
            <li>Works with WhatsApp, SMS, Telegram, and any messaging app via Android PWA Web Share Target.</li>
            <li>Expands cleanly from English, Tamil, and Hindi spoken voice support to Telugu, Kannada, Malayalam, Bengali, and Marathi.</li>
            <li>Anonymized scam pattern hashes can plug into bank/telecom fraud desks and the 1930 I4C helpline.</li>
            <li>Runs on serverless Cloud Run + Firestore with zero-output-token Decision 1 triage for low cost per check.</li>
          </ul>
        </section>
      </div>
    </div>
  );
};
