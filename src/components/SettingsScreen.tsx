import React, { useEffect, useState } from "react";
import {
  Check,
  ClipboardList,
  Copy,
  Moon,
  RotateCcw,
  Settings as SettingsIcon,
  Share2,
  Sun,
  Trash2,
} from "lucide-react";
import QRCode from "qrcode";
import {
  getRegionConfig,
  REGION_CONFIG,
  type AppLanguage,
  type AppRegion,
} from "../../shared/constants.ts";
import type { FamilyDoc, PilotStudyDoc } from "../../shared/types.ts";
import { getStrings } from "../i18n/translations.ts";
import {
  createPilotStudyRecord,
  deleteAllFamilyData,
  resetDemoFamilyData,
  updateFamilyLanguage,
  updateFamilyRegion,
} from "../services/firestoreService.ts";
import { ConfirmDialog } from "./ToastAndDialog.tsx";

interface SettingsScreenProps {
  family: FamilyDoc;
  language: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  pilotStudies: PilotStudyDoc[];
  onFamilyDeleted: () => void;
  onToast?: (text: string, tone?: "success" | "error" | "info") => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  family,
  language,
  onLanguageChange,
  theme,
  onToggleTheme,
  pilotStudies,
  onFamilyDeleted,
  onToast,
}) => {
  const t = getStrings(language);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);

  // Pilot study form state (never pre-fill numbers)
  const [testerFirstName, setTesterFirstName] = useState("");
  const [ageGroup, setAgeGroup] = useState<"50-59" | "60-69" | "70-79" | "80+">("60-69");
  const [pilotLang, setPilotLang] = useState<AppLanguage>("en");
  const [messagesChecked, setMessagesChecked] = useState("");
  const [identifiedScam, setIdentifiedScam] = useState(true);
  const [timeTakenSec, setTimeTakenSec] = useState("");
  const [quote, setQuote] = useState("");
  const [pilotSaving, setPilotSaving] = useState(false);
  const [pilotMsg, setPilotMsg] = useState<string | null>(null);

  const [confirmKind, setConfirmKind] = useState<"reset" | "delete" | null>(null);
  const [busyAction, setBusyAction] = useState<"reset" | "delete" | null>(null);

  useEffect(() => {
    const pairUrl = `${window.location.origin}/?pair=${family.familyCode}`;
    QRCode.toDataURL(pairUrl, {
      width: 160,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [family.familyCode]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(family.familyCode);
      setCopied(true);
      onToast?.("Family code copied", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.("Could not copy code", "error");
    }
  };

  const handleSavePilot = async (e: React.FormEvent) => {
    e.preventDefault();
    setPilotMsg(null);
    const secs = Number(timeTakenSec);
    if (!testerFirstName.trim() || !messagesChecked.trim() || !quote.trim() || !Number.isFinite(secs)) {
      setPilotMsg("Please fill all pilot study fields.");
      return;
    }
    setPilotSaving(true);
    try {
      await createPilotStudyRecord({
        testerFirstName,
        ageGroup,
        language: pilotLang,
        messagesChecked,
        identifiedScam,
        timeTakenSec: secs,
        quote,
      });
      setTesterFirstName("");
      setMessagesChecked("");
      setTimeTakenSec("");
      setQuote("");
      setPilotMsg("Pilot test saved to Firestore.");
      onToast?.("Pilot study record saved", "success");
    } catch (err) {
      setPilotMsg(err instanceof Error ? err.message : "Failed to save pilot test.");
    } finally {
      setPilotSaving(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmKind) return;
    setBusyAction(confirmKind);
    try {
      if (confirmKind === "reset") {
        await resetDemoFamilyData(family);
        onToast?.("Family checks and alerts cleared (Pilot Study records preserved).", "info");
      } else {
        await deleteAllFamilyData(family);
        onToast?.("All family data deleted.", "info");
        onFamilyDeleted();
      }
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : "Action failed.", "error");
    } finally {
      setBusyAction(null);
      setConfirmKind(null);
    }
  };

  const shareText = `Join our ScamShield family circle to protect ${family.parentName}. Use code ${family.familyCode} or open: ${window.location.origin}/?pair=${family.familyCode}`;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 pb-28 space-y-8">
      <div className="flex items-center gap-3">
        <SettingsIcon className="w-7 h-7 text-[#1a73e8] dark:text-blue-400" />
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          Settings
        </h1>
      </div>

      {/* Voice Language & Appearance */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div>
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Voice language for parent
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 mb-3">
            The entire interface remains in English. Only spoken output (Voice Assistant, Live Call Guard warnings, and verdict read-aloud) uses this language.
          </p>
          <div className="flex flex-wrap gap-2">
            {(["en", "ta", "hi"] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  onLanguageChange(code);
                  void updateFamilyLanguage(family.id, code);
                  onToast?.(`Spoken voice language set to ${t.voiceLanguageLabels[code]}`, "success");
                }}
                className={`min-h-[44px] px-5 rounded-xl font-bold text-sm border transition-colors ${
                  language === code
                    ? "bg-[#1a73e8] text-white border-[#1a73e8]"
                    : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                }`}
              >
                {t.voiceLanguageLabels[code]}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Region
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 mb-3">
            Select your family's region to match emergency reporting links and cybercrime report draft formats.
          </p>
          <div className="flex flex-wrap gap-2">
            {(["IN", "US"] as AppRegion[]).map((code) => {
              const activeRegion = getRegionConfig(family.region).code;
              const cfg = REGION_CONFIG[code];
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    void updateFamilyRegion(family.id, code);
                    onToast?.(
                      `Region set to ${cfg.label} (${cfg.reportPortalName})`,
                      "success"
                    );
                  }}
                  className={`min-h-[44px] px-5 rounded-xl font-bold text-sm border transition-colors ${
                    activeRegion === code
                      ? "bg-[#1a73e8] text-white border-[#1a73e8]"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Active reporting:{" "}
            {getRegionConfig(family.region).code === "US"
              ? "Report to the FTC (reportfraud.ftc.gov) & FTC fraud report drafts"
              : "1930 Cyber Helpline & cybercrime.gov.in report drafts"}
          </p>
        </div>

        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Appearance
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Switch between light and dark mode across the app.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold text-sm flex items-center gap-2 shrink-0"
          >
            {theme === "dark" ? <Sun className="w-4 h-4 text-[#f9ab00]" /> : <Moon className="w-4 h-4 text-[#1a73e8]" />}
            <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
          </button>
        </div>
      </section>

      {/* Family Pairing & QR Code */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
          Family pairing
        </h2>
        <div className="grid sm:grid-cols-3 gap-4 items-center">
          <div className="sm:col-span-2 space-y-3">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">6-digit family code</p>
              <p className="font-mono text-3xl font-extrabold text-[#1a73e8] dark:text-blue-400 tracking-[0.2em] mt-1 tabular-nums">
                {family.familyCode}
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#188038]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#188038] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share via WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
              <p className="text-slate-500 dark:text-slate-400">Protected parent & guardian</p>
              <p className="text-base font-bold text-slate-900 dark:text-white mt-1">
                {family.parentName} · {family.guardianName} ({family.guardianPhone})
              </p>
            </div>
          </div>

          {qrDataUrl && (
            <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <img
                src={qrDataUrl}
                alt={`QR code for family code ${family.familyCode}`}
                className="w-36 h-36 rounded-lg bg-white p-1"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Scan to pair guardian</p>
            </div>
          )}
        </div>
      </section>

      {/* Pilot Study Logger */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <ClipboardList className="w-6 h-6 text-[#1a73e8] dark:text-blue-400" />
          <div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              Pilot Study Recorder ({pilotStudies.length} logged)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Log real user tests (first name only). Saved permanently to Firestore for Impact.
            </p>
          </div>
        </div>

        <form onSubmit={handleSavePilot} className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tester first name only
            </label>
            <input
              type="text"
              value={testerFirstName}
              onChange={(e) => setTesterFirstName(e.target.value)}
              required
              placeholder="e.g. Lakshmi"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Age group
            </label>
            <select
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value as typeof ageGroup)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            >
              <option value="50-59">50-59</option>
              <option value="60-69">60-69</option>
              <option value="70-79">70-79</option>
              <option value="80+">80+</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Voice language tested
            </label>
            <select
              value={pilotLang}
              onChange={(e) => setPilotLang(e.target.value as AppLanguage)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            >
              <option value="en">English</option>
              <option value="ta">Tamil</option>
              <option value="hi">Hindi</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Time taken (seconds)
            </label>
            <input
              type="number"
              min={1}
              max={3600}
              value={timeTakenSec}
              onChange={(e) => setTimeTakenSec(e.target.value)}
              required
              placeholder="Seconds"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Test messages checked
            </label>
            <input
              type="text"
              value={messagesChecked}
              onChange={(e) => setMessagesChecked(e.target.value)}
              required
              placeholder="e.g. Fake 300% WhatsApp stock tip + digital arrest call"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={identifiedScam}
                onChange={(e) => setIdentifiedScam(e.target.checked)}
                className="w-4 h-4 accent-[#188038]"
              />
              <span>Tester correctly identified the scam using ScamShield</span>
            </label>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Short quote
            </label>
            <textarea
              rows={2}
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              required
              placeholder="What did the tester say?"
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2 flex items-center justify-between gap-4">
            <button
              type="submit"
              disabled={pilotSaving}
              className="min-h-[48px] px-6 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-sm font-bold"
            >
              {pilotSaving ? "Saving..." : "Record Pilot Test"}
            </button>
            {pilotMsg && (
              <span className="text-sm font-semibold text-[#188038] dark:text-emerald-400">
                {pilotMsg}
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Demo Controls & Privacy */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
          Privacy & Data Controls
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          We never store call audio. “Reset demo family” clears only this family's checks and alerts while preserving Pilot Study records.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => setConfirmKind("reset")}
            className="min-h-[48px] px-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-bold flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset demo family</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => setConfirmKind("delete")}
            className="min-h-[48px] px-5 rounded-xl bg-[#d93025] hover:bg-[#b72219] text-white text-sm font-bold flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete my data</span>
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmKind !== null}
        title={confirmKind === "delete" ? "Delete all family data?" : "Reset family checks & alerts?"}
        description={
          confirmKind === "delete"
            ? "This permanently deletes your family profile, pairing code, checks, and alerts from Firestore."
            : "This clears all checks, alerts, and weekly summaries for this family while keeping Pilot Study records."
        }
        confirmLabel={confirmKind === "delete" ? "Delete everything" : "Reset family data"}
        destructive={confirmKind === "delete"}
        busy={busyAction !== null}
        onCancel={() => setConfirmKind(null)}
        onConfirm={() => void handleConfirmAction()}
      />
    </div>
  );
};
