import React from "react";
import {
  ArrowRight,
  MessageSquareWarning,
  Moon,
  PhoneCall,
  ShieldCheck,
  Sun,
  Users,
} from "lucide-react";
import type { AppLanguage } from "../../shared/constants.ts";
import { getStrings } from "../i18n/translations.ts";
import { PWAInstallButton } from "./PWAInstall.tsx";

interface LandingScreenProps {
  language: AppLanguage;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onStartRole: (role: "parent" | "guardian") => void;
  onViewImpact: () => void;
  isSignedIn: boolean;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({
  language,
  theme,
  onToggleTheme,
  onStartRole,
  onViewImpact,
  isSignedIn,
}) => {
  const t = getStrings(language);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1a73e8] to-[#0d47a1] flex items-center justify-center text-white shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              ScamShield
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[#1a73e8]"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-16">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-sm font-semibold text-[#1a73e8] dark:text-blue-400 mb-3">
              {t.tagline}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-slate-900 dark:text-white leading-[1.15] mb-5 text-balance">
              {t.heroTitle}
            </h1>
            <p className="text-lg sm:text-xl text-slate-700 dark:text-slate-300 leading-relaxed mb-8 max-w-2xl">
              {t.heroSub}
            </p>

            {/* Primary Dual CTAs */}
            <div className="flex flex-col sm:flex-row gap-4 mb-6">
              <button
                type="button"
                onClick={() => onStartRole("parent")}
                className="min-h-[64px] px-7 py-4 rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xl font-bold flex items-center justify-center gap-3 transition-colors shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a73e8]"
              >
                <span>{t.iAmParent}</span>
                <ArrowRight className="w-6 h-6 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => onStartRole("guardian")}
                className="min-h-[64px] px-7 py-4 rounded-2xl border-2 border-[#1a73e8] bg-white dark:bg-slate-900 hover:bg-[#1a73e8]/5 dark:hover:bg-[#1a73e8]/15 text-[#1a73e8] dark:text-blue-400 text-xl font-bold flex items-center justify-center gap-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a73e8]"
              >
                <span>{t.protectMyParent}</span>
                <Users className="w-6 h-6 shrink-0" />
              </button>
            </div>

            {isSignedIn && (
              <div className="flex items-center gap-4 text-sm text-slate-600 dark:text-slate-400">
                <button
                  type="button"
                  onClick={onViewImpact}
                  className="font-semibold text-[#1a73e8] dark:text-blue-400 hover:underline min-h-[40px]"
                >
                  View live community impact →
                </button>
              </div>
            )}
          </div>

          {/* Warm Family Protection Illustration in pure CSS/SVG */}
          <div className="lg:col-span-5 flex items-center justify-center">
            <div className="w-full h-full min-h-[320px] rounded-2xl bg-gradient-to-br from-[#1a73e8] via-[#1565c0] to-[#0d47a1] p-6 sm:p-8 flex flex-col justify-between text-white relative overflow-hidden shadow-sm">
              <svg
                viewBox="0 0 420 300"
                className="w-full h-auto"
                role="img"
                aria-label="Illustration of ScamShield protecting an elderly parent while alerting their guardian"
              >
                <circle cx="340" cy="60" r="90" fill="#ffffff" fillOpacity="0.08" />
                <circle cx="80" cy="240" r="110" fill="#ffffff" fillOpacity="0.07" />

                <path
                  d="M125 145 Q210 65 295 145"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="4"
                  strokeDasharray="8 6"
                  strokeOpacity="0.85"
                />

                <g transform="translate(174, 48)">
                  <path
                    d="M36 4 L68 17 V42 C68 63 54 82 36 88 C18 82 4 63 4 42 V17 Z"
                    fill="#ffffff"
                  />
                  <path
                    d="M25 46 L33 54 L49 36"
                    fill="none"
                    stroke="#188038"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Parent Figure */}
                <g transform="translate(52, 130)">
                  <path d="M12 135 C12 95 96 95 96 135 Z" fill="#f9ab00" />
                  <path d="M24 135 C30 105 68 98 88 135 Z" fill="#fef08a" fillOpacity="0.4" />
                  <circle cx="54" cy="62" r="24" fill="#fde68a" />
                  <circle cx="34" cy="48" r="12" fill="#e2e8f0" />
                  <path d="M32 56 C35 38 73 38 76 56 C64 48 44 48 32 56 Z" fill="#e2e8f0" />
                  <circle cx="54" cy="56" r="2.2" fill="#d93025" />
                  <path d="M47 71 Q54 77 61 71" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
                  <rect x="74" y="88" width="24" height="38" rx="5" fill="#0f172a" stroke="#ffffff" strokeWidth="2" />
                  <circle cx="86" cy="107" r="6" fill="#188038" />
                </g>

                {/* Guardian Figure */}
                <g transform="translate(262, 130)">
                  <path d="M12 135 C12 95 96 95 96 135 Z" fill="#e0f2fe" />
                  <circle cx="54" cy="62" r="23" fill="#fde68a" />
                  <path d="M33 54 C36 35 72 35 75 54 Z" fill="#1e293b" />
                  <path d="M47 70 Q54 76 61 70" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
                  <rect x="10" y="88" width="24" height="38" rx="5" fill="#0f172a" stroke="#ffffff" strokeWidth="2" />
                  <rect x="15" y="96" width="14" height="8" rx="2" fill="#f9ab00" />
                  <rect x="15" y="108" width="14" height="4" rx="2" fill="#ffffff" />
                </g>
              </svg>

              <div className="bg-white/14 backdrop-blur-xs rounded-2xl p-4 border border-white/20">
                <p className="text-base font-semibold">
                  “This is a scam call. Do not send money. Hang up now.”
                </p>
                <p className="text-sm text-blue-100 mt-1">
                  Real-time voice warning + instant guardian alert
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Official Reported Cyber Fraud Statistics */}
        <section className="mt-12 pt-10 border-t border-slate-200 dark:border-slate-800">
          <div className="grid md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <p className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug tabular-nums">
                {t.stat1}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <p className="font-display text-lg sm:text-xl font-extrabold text-[#d93025] dark:text-red-400 leading-snug tabular-nums">
                {t.stat2}
              </p>
            </div>
          </div>
        </section>

        {/* How It Works — 3 Steps */}
        <section className="mt-12 pt-10 border-t border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mb-6">
            How it works
          </h2>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 bg-white dark:bg-slate-900">
              <div className="w-11 h-11 rounded-xl bg-[#d93025]/10 text-[#d93025] dark:text-red-400 flex items-center justify-center mb-4">
                <MessageSquareWarning className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{t.step1Title}</h3>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">{t.step1Desc}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 bg-white dark:bg-slate-900">
              <div className="w-11 h-11 rounded-xl bg-[#1a73e8]/10 text-[#1a73e8] dark:text-blue-400 flex items-center justify-center mb-4">
                <PhoneCall className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{t.step2Title}</h3>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">{t.step2Desc}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-6 bg-white dark:bg-slate-900">
              <div className="w-11 h-11 rounded-xl bg-[#188038]/10 text-[#188038] dark:text-emerald-400 flex items-center justify-center mb-4">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{t.step3Title}</h3>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">{t.step3Desc}</p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
