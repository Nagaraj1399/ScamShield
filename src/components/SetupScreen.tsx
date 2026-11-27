import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  QrCode,
  Share2,
  ShieldCheck,
} from "lucide-react";
import QRCode from "qrcode";
import { REGION_CONFIG, type AppLanguage, type AppRegion } from "../../shared/constants.ts";
import { getStrings } from "../i18n/translations.ts";
import { createFamilySetup, pairGuardianWithCode } from "../services/firestoreService.ts";

interface SetupScreenProps {
  initialRole: "parent" | "guardian";
  language: AppLanguage;
  initialPairCode?: string;
  onLanguageChange: (lang: AppLanguage) => void;
  onBack: () => void;
  onComplete: (familyId: string, role: "parent" | "guardian") => void;
  onToast?: (text: string, tone?: "success" | "error" | "info") => void;
}

function validatePhoneForRegion(
  raw: string,
  region: AppRegion,
  allowEither = false
): { valid: boolean; normalized: string; error?: string } {
  const cleaned = raw.replace(/[\s\-().]/g, "");
  const tryIndian = () => {
    const m = cleaned.match(/^(?:\+?91)?([6-9]\d{9})$/);
    if (!m) return null;
    const ten = m[1];
    return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
  };
  const tryUs = () => {
    const m = cleaned.match(/^(?:\+?1)?([2-9]\d{2}[2-9]\d{6})$/);
    if (!m) return null;
    const ten = m[1];
    return `+1 (${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
  };

  if (region === "US") {
    const us = tryUs();
    if (us) return { valid: true, normalized: us };
    if (allowEither) {
      const ind = tryIndian();
      if (ind) return { valid: true, normalized: ind };
    }
    return {
      valid: false,
      normalized: raw,
      error: "Enter a valid US phone number (+1 followed by 10 digits).",
    };
  }

  const ind = tryIndian();
  if (ind) return { valid: true, normalized: ind };
  if (allowEither) {
    const us = tryUs();
    if (us) return { valid: true, normalized: us };
  }
  return {
    valid: false,
    normalized: raw,
    error: "Enter a valid Indian mobile number (+91 followed by 10 digits starting with 6–9).",
  };
}

export const SetupScreen: React.FC<SetupScreenProps> = ({
  initialRole,
  language,
  initialPairCode = "",
  onLanguageChange,
  onBack,
  onComplete,
  onToast,
}) => {
  const t = getStrings(language);
  const [mode, setMode] = useState<"create" | "join">(
    initialPairCode ? "join" : "create"
  );
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [region, setRegion] = useState<AppRegion>("IN");
  const [parentName, setParentName] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("+91 ");
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const [familyCodeInput, setFamilyCodeInput] = useState(initialPairCode);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [createdFamilyId, setCreatedFamilyId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!createdCode) return;
    const pairUrl = `${window.location.origin}/?pair=${createdCode}`;
    QRCode.toDataURL(pairUrl, {
      width: 220,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [createdCode]);

  const handleDetailsContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPhoneError(null);

    if (!parentName.trim()) {
      setError("Please enter the parent's name.");
      return;
    }
    if (!guardianName.trim()) {
      setError("Please enter the guardian's name.");
      return;
    }
    const phoneCheck = validatePhoneForRegion(guardianPhone, region);
    if (!phoneCheck.valid) {
      setPhoneError(phoneCheck.error || "Invalid phone number.");
      return;
    }

    setLoading(true);
    try {
      const fam = await createFamilySetup({
        parentName: parentName.trim(),
        guardianName: guardianName.trim(),
        guardianPhone: phoneCheck.normalized,
        language,
        region,
        role: initialRole,
      });
      setGuardianPhone(phoneCheck.normalized);
      setCreatedCode(fam.familyCode);
      setCreatedFamilyId(fam.id);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete setup. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPhoneError(null);

    if (!/^[0-9]{6}$/.test(familyCodeInput.trim())) {
      setError("Please enter the 6-digit family code shown on the parent's phone.");
      return;
    }
    if (!guardianName.trim()) {
      setError("Please enter your name.");
      return;
    }
    const phoneCheck = validatePhoneForRegion(guardianPhone, region, true);
    if (!phoneCheck.valid) {
      setPhoneError(phoneCheck.error || "Invalid phone number.");
      return;
    }

    setLoading(true);
    try {
      const familyId = await pairGuardianWithCode({
        code: familyCodeInput.trim(),
        guardianName: guardianName.trim(),
        guardianPhone: phoneCheck.normalized,
      });
      setCreatedFamilyId(familyId);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join family.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!createdCode) return;
    try {
      await navigator.clipboard.writeText(createdCode);
      setCopied(true);
      onToast?.("Family code copied to clipboard", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.("Could not copy code automatically", "error");
    }
  };

  const shareText = createdCode
    ? `Join our ScamShield family circle to protect ${parentName || "our parent"}. Use code ${createdCode} or open: ${window.location.origin}/?pair=${createdCode}`
    : "";

  const steps = [
    { num: 1, label: "1 Details" },
    { num: 2, label: "2 Pair devices" },
    { num: 3, label: "3 Done" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 transition-colors">
      <div className="max-w-xl mx-auto">
        <button
          type="button"
          onClick={() => {
            if (step === 2 && mode === "join") setStep(1);
            else if (step === 3 && createdFamilyId) onComplete(createdFamilyId, initialRole);
            else onBack();
          }}
          className="inline-flex items-center gap-2 text-base font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white mb-6 min-h-[44px]"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Back</span>
        </button>

        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 bg-white dark:bg-slate-900 shadow-xs space-y-6">
          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#1a73e8] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Family setup
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Connect a parent and a guardian in under a minute.
              </p>
            </div>
          </div>

          {/* 3-Step Indicator */}
          <div className="grid grid-cols-3 gap-2" aria-label="Setup progress">
            {steps.map((s) => {
              const isActive = step === s.num;
              const isDone = step > s.num;
              return (
                <div
                  key={s.num}
                  className={`rounded-xl px-3 py-2 text-center text-xs sm:text-sm font-bold border transition-colors ${
                    isActive
                      ? "bg-[#1a73e8] text-white border-[#1a73e8]"
                      : isDone
                        ? "bg-[#188038]/10 text-[#188038] dark:text-emerald-400 border-[#188038]/30"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                  }`}
                >
                  {s.label}
                </div>
              );
            })}
          </div>

          {/* Step 1: Details */}
          {step === 1 && (
            <>
              {(initialRole === "guardian" || initialPairCode) && (
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("create");
                      setError(null);
                    }}
                    className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors min-h-[44px] ${
                      mode === "create"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Create new family
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("join");
                      setError(null);
                    }}
                    className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors min-h-[44px] ${
                      mode === "join"
                        ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Join with 6-digit code
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#d93025]/40 bg-[#d93025]/5 p-4 text-sm font-semibold text-[#d93025] dark:text-red-400"
                >
                  {error}
                </div>
              )}

              {mode === "create" ? (
                <form onSubmit={handleDetailsContinue} className="space-y-5">
                  <div>
                    <label
                      htmlFor="parent-name"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                    >
                      Parent's name
                    </label>
                    <input
                      id="parent-name"
                      type="text"
                      value={parentName}
                      onChange={(e) => setParentName(e.target.value)}
                      required
                      placeholder="e.g. Lakshmi or Dad"
                      className="w-full min-h-[52px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white focus:outline-none focus:border-[#1a73e8]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="guardian-name"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                    >
                      Guardian's name
                    </label>
                    <input
                      id="guardian-name"
                      type="text"
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      required
                      placeholder="e.g. Karthik"
                      className="w-full min-h-[52px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white focus:outline-none focus:border-[#1a73e8]"
                    />
                  </div>

                  <div>
                    <p className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      Region
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(["IN", "US"] as AppRegion[]).map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => {
                            setRegion(code);
                            setPhoneError(null);
                            if (
                              guardianPhone.trim() === "" ||
                              guardianPhone.trim() === "+91" ||
                              guardianPhone.trim() === "+1"
                            ) {
                              setGuardianPhone(`${REGION_CONFIG[code].phonePrefix} `);
                            }
                          }}
                          className={`min-h-[48px] rounded-xl font-bold text-base border transition-colors ${
                            region === code
                              ? "bg-[#1a73e8] text-white border-[#1a73e8]"
                              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                          }`}
                        >
                          {REGION_CONFIG[code].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="guardian-phone"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                    >
                      Guardian's phone ({REGION_CONFIG[region].phonePrefix})
                    </label>
                    <input
                      id="guardian-phone"
                      type="tel"
                      value={guardianPhone}
                      onChange={(e) => {
                        setGuardianPhone(e.target.value);
                        if (phoneError) setPhoneError(null);
                      }}
                      required
                      placeholder={REGION_CONFIG[region].phonePlaceholder}
                      aria-invalid={Boolean(phoneError)}
                      className={`w-full min-h-[52px] px-4 rounded-xl border bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white focus:outline-none ${
                        phoneError
                          ? "border-[#d93025] focus:border-[#d93025]"
                          : "border-slate-300 dark:border-slate-700 focus:border-[#1a73e8]"
                      }`}
                    />
                    {phoneError && (
                      <p className="mt-1.5 text-sm font-semibold text-[#d93025] dark:text-red-400">
                        {phoneError}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      Voice language for parent
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                      The app interface stays in English; only spoken warnings and voice replies use this language.
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(["en", "ta", "hi"] as const).map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => onLanguageChange(code)}
                          className={`min-h-[48px] rounded-xl font-bold text-base border transition-colors ${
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

                  <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Lock className="w-4 h-4 text-[#188038] shrink-0" />
                    <span>Your family's data is private and secure.</span>
                  </p>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={onBack}
                      className="min-h-[56px] px-5 rounded-2xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-base hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 min-h-[56px] rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] disabled:opacity-60 text-white text-lg font-bold transition-colors"
                    >
                      {loading ? "Saving..." : "Continue"}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleJoinCode} className="space-y-5">
                  <div>
                    <label
                      htmlFor="pair-code"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                    >
                      6-digit family code from parent's phone
                    </label>
                    <div className="relative">
                      <KeyRound className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        id="pair-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={familyCodeInput}
                        onChange={(e) => setFamilyCodeInput(e.target.value.replace(/\D/g, ""))}
                        required
                        placeholder="123456"
                        className="w-full min-h-[56px] pl-12 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-2xl tracking-[0.2em] text-slate-900 dark:text-white focus:outline-none focus:border-[#1a73e8]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="join-guardian-name"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                    >
                      Your name (Guardian)
                    </label>
                    <input
                      id="join-guardian-name"
                      type="text"
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      required
                      placeholder="e.g. Karthik"
                      className="w-full min-h-[52px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white focus:outline-none focus:border-[#1a73e8]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="join-guardian-phone"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                    >
                      Your phone number (+91 or +1)
                    </label>
                    <input
                      id="join-guardian-phone"
                      type="tel"
                      value={guardianPhone}
                      onChange={(e) => {
                        setGuardianPhone(e.target.value);
                        if (phoneError) setPhoneError(null);
                      }}
                      required
                      placeholder="+91 98765 43210 or +1 (555) 234-5678"
                      className={`w-full min-h-[52px] px-4 rounded-xl border bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white focus:outline-none ${
                        phoneError
                          ? "border-[#d93025]"
                          : "border-slate-300 dark:border-slate-700 focus:border-[#1a73e8]"
                      }`}
                    />
                    {phoneError && (
                      <p className="mt-1.5 text-sm font-semibold text-[#d93025] dark:text-red-400">
                        {phoneError}
                      </p>
                    )}
                  </div>

                  <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Lock className="w-4 h-4 text-[#188038] shrink-0" />
                    <span>Your family's data is private and secure.</span>
                  </p>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={onBack}
                      className="min-h-[56px] px-5 rounded-2xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-base hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 min-h-[56px] rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] disabled:opacity-60 text-white text-lg font-bold transition-colors"
                    >
                      {loading ? "Pairing..." : "Continue"}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          {/* Step 2: Pair Devices (6-Digit Code + Copy + WhatsApp + QR Code) */}
          {step === 2 && createdCode && (
            <div className="space-y-6 text-center">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Pair {guardianName || "Guardian"}'s device
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Have the guardian enter this 6-digit code or scan the QR code with their camera.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-6 space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  6-digit family code
                </p>
                <p className="font-mono text-4xl sm:text-5xl font-extrabold tracking-[0.22em] text-[#1a73e8] dark:text-blue-400 tabular-nums">
                  {createdCode}
                </p>

                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm font-bold flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {copied ? <Check className="w-4 h-4 text-[#188038]" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-[#188038] hover:bg-[#146c2e] text-white text-sm font-bold flex items-center gap-2"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share via WhatsApp</span>
                  </a>
                </div>
              </div>

              {qrDataUrl && (
                <div className="flex flex-col items-center gap-2">
                  <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-xs">
                    <img
                      src={qrDataUrl}
                      alt={`QR code to pair family code ${createdCode}`}
                      className="w-44 h-44"
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <QrCode className="w-4 h-4" />
                    <span>Scan to pair instantly</span>
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setStep(3)}
                className="w-full min-h-[56px] rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-lg font-bold transition-colors"
              >
                Continue
              </button>
            </div>
          )}

          {/* Step 3: Done */}
          {step === 3 && createdFamilyId && (
            <div className="space-y-6 text-center py-2">
              <div className="w-16 h-16 rounded-2xl bg-[#188038]/12 text-[#188038] dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  You're all set
                </h2>
                <p className="text-base text-slate-600 dark:text-slate-300">
                  ScamShield is active for {parentName || "your parent"} and linked to{" "}
                  {guardianName || "your guardian"}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onComplete(createdFamilyId, initialRole)}
                className="w-full min-h-[60px] rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xl font-bold transition-colors"
              >
                {initialRole === "parent" ? "Open Parent Home" : "Open Guardian Alerts"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
