import React, { useEffect, useState } from "react";
import { AlertTriangle, BookOpen, Loader2, ShieldCheck, Volume2, VolumeX } from "lucide-react";
import type { AppLanguage } from "../../shared/constants.ts";
import type { ScamLesson } from "../../shared/types.ts";
import { getStrings } from "../i18n/translations.ts";
import { fetchWithRetry, speakWithGeminiTTS, stopSpokenAudio } from "../utils/media.ts";

interface LessonsScreenProps {
  language: AppLanguage;
}

export const LessonsScreen: React.FC<LessonsScreenProps> = ({ language }) => {
  const t = getStrings(language);
  const [lessons, setLessons] = useState<ScamLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);

  const loadLessons = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetchWithRetry(
        "/api/scam-lessons",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ language }),
        },
        1
      );
      const data = (await resp.json()) as { lessons?: ScamLesson[]; error?: string };
      if (!resp.ok || !data.lessons) {
        throw new Error(data.error || t.errorBody);
      }
      setLessons(data.lessons);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errorBody);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLessons();
    return () => stopSpokenAudio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePlay = async (idx: number, lesson: ScamLesson) => {
    if (playingIdx === idx) {
      stopSpokenAudio();
      setPlayingIdx(null);
      return;
    }
    setPlayingIdx(idx);
    try {
      const text = `${lesson.title}. ${lesson.howItWorks}. ${lesson.whatToDo}. ${lesson.rememberTip}`;
      await speakWithGeminiTTS(text, language);
    } catch {
      // ignore autoplay block
    } finally {
      setPlayingIdx(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 pb-28 space-y-6">
      <div className="flex items-center gap-3">
        <BookOpen className="w-8 h-8 text-[#1a73e8] dark:text-blue-400" />
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Safety Lessons
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300">
            Tap Read aloud on any card to hear it in {t.voiceLanguageLabels[language]}
          </p>
        </div>
      </div>

      {loading && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 text-lg font-semibold text-[#1a73e8] dark:text-blue-400">
            <Loader2 className="w-6 h-6 animate-spin" />
            <span>Loading 8 voice safety lessons…</span>
          </div>
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-[#d93025]/40 bg-[#d93025]/5 p-6 space-y-3">
          <p className="text-xl font-bold text-[#d93025] dark:text-red-400">{t.errorTitle}</p>
          <p className="text-base text-slate-700 dark:text-slate-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadLessons()}
            className="min-h-[52px] px-6 rounded-xl bg-[#d93025] text-white font-bold"
          >
            {t.retry}
          </button>
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-5">
          {lessons.map((lesson, idx) => (
            <article
              key={lesson.scamType + idx}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  {lesson.title}
                </h2>
                <button
                  type="button"
                  onClick={() => void togglePlay(idx, lesson)}
                  className="min-h-[56px] px-5 rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] text-white font-bold flex items-center gap-2 shrink-0"
                >
                  {playingIdx === idx ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
                  <span>{playingIdx === idx ? t.stopReading : t.readAloud}</span>
                </button>
              </div>

              <p className="text-xl text-slate-800 dark:text-slate-200 leading-relaxed">
                {lesson.howItWorks}
              </p>

              <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-[#f9ab00]/40 rounded-2xl p-4">
                <p className="text-sm font-bold text-slate-700 dark:text-amber-300 mb-2 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-[#f9ab00]" />
                  <span>Warning signs</span>
                </p>
                <ul className="space-y-1.5 text-lg text-slate-800 dark:text-slate-200 list-disc pl-5">
                  {lesson.warningSigns.map((sign, sIdx) => (
                    <li key={sIdx}>{sign}</li>
                  ))}
                </ul>
              </div>

              <p className="text-lg font-semibold text-[#188038] dark:text-emerald-400">
                {lesson.whatToDo}
              </p>
              <p className="text-base font-bold text-slate-700 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#188038] shrink-0" />
                <span>{lesson.rememberTip}</span>
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
