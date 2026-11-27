import React from "react";
import { BookOpen, Mic, PhoneCall, ShieldAlert } from "lucide-react";
import type { AppLanguage } from "../../shared/constants.ts";
import { getStrings } from "../i18n/translations.ts";

interface ParentHomeProps {
  language: AppLanguage;
  parentName: string;
  onOpenCheck: (prefillText?: string) => void;
  onOpenLiveGuard: () => void;
  onOpenVoiceAssistant: () => void;
  onOpenLessons: () => void;
}

export const ParentHome: React.FC<ParentHomeProps> = ({
  language,
  parentName,
  onOpenCheck,
  onOpenLiveGuard,
  onOpenVoiceAssistant,
  onOpenLessons,
}) => {
  const t = getStrings(language);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 sm:py-12 pb-28">
      <div className="mb-8">
        <p className="text-xl text-slate-600 dark:text-slate-300 mb-1">
          Hello {parentName}, your protection is active
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          How can ScamShield help?
        </h1>
      </div>

      {/* 2 Giant Primary Elder-Mode Action Buttons */}
      <div className="grid sm:grid-cols-2 gap-5 mb-6">
        <button
          type="button"
          onClick={() => onOpenCheck()}
          className="min-h-[172px] rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] text-white p-7 text-left flex flex-col justify-between transition-colors shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1a73e8]"
        >
          <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8 text-white" />
          </div>
          <div>
            <span className="block font-display text-2xl sm:text-3xl font-extrabold leading-tight">
              {t.checkThisBtn}
            </span>
            <span className="block text-lg text-blue-100 mt-2">
              WhatsApp, SMS, link, screenshot, or video
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenLiveGuard}
          className="min-h-[172px] rounded-2xl bg-[#188038] hover:bg-[#146c2e] text-white p-7 text-left flex flex-col justify-between transition-colors shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#188038]"
        >
          <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center">
            <PhoneCall className="w-8 h-8 text-white" />
          </div>
          <div>
            <span className="block font-display text-2xl sm:text-3xl font-extrabold leading-tight">
              {t.listenCallLabels[language]}
            </span>
            <span className="block text-lg text-emerald-100 mt-2">
              Put call on speakerphone — live captions & instant warning
            </span>
          </div>
        </button>
      </div>

      {/* Big Voice Assistant Launcher + Safety Lessons */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={onOpenVoiceAssistant}
          className="w-full min-h-[68px] px-6 py-4 rounded-2xl border-2 border-[#1a73e8] bg-white dark:bg-slate-900 hover:bg-[#1a73e8]/5 dark:hover:bg-[#1a73e8]/15 text-[#1a73e8] dark:text-blue-400 text-xl font-extrabold flex items-center justify-center gap-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a73e8]"
        >
          <Mic className="w-7 h-7 shrink-0" />
          <span>{t.voicePromptBtn}</span>
        </button>

        <button
          type="button"
          onClick={onOpenLessons}
          className="w-full min-h-[64px] px-6 py-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-lg font-bold flex items-center justify-center gap-3 transition-colors"
        >
          <BookOpen className="w-6 h-6 text-[#1a73e8] shrink-0" />
          <span>Listen to 8 Scam Safety Lessons</span>
        </button>
      </div>
    </div>
  );
};
