import React, { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  Activity,
  ArrowLeft,
  Bell,
  Clock,
  Home,
  Loader2,
  LogOut,
  Mic,
  Moon,
  Radio,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from "lucide-react";
import type { AppLanguage } from "../shared/constants.ts";
import type {
  FamilyDoc,
  GlobalCounterDoc,
  GuardianAlertDoc,
  PilotStudyDoc,
  RadarReportDoc,
  ScamCheckDoc,
  ScamPatternDoc,
  WeeklySummaryDoc,
} from "../shared/types.ts";
import { CheckScreen } from "./components/CheckScreen.tsx";
import { GuardianDashboard } from "./components/GuardianDashboard.tsx";
import { HistoryScreen } from "./components/HistoryScreen.tsx";
import { ImpactScreen } from "./components/ImpactScreen.tsx";
import { LandingScreen } from "./components/LandingScreen.tsx";
import { LessonsScreen } from "./components/LessonsScreen.tsx";
import { LiveCallGuard } from "./components/LiveCallGuard.tsx";
import { ParentHome } from "./components/ParentHome.tsx";
import { PauseBeforePayModal } from "./components/PauseBeforePayModal.tsx";
import { OfflineIndicator, PWAInstallButton } from "./components/PWAInstall.tsx";
import { ScamRadarScreen } from "./components/ScamRadarScreen.tsx";
import { SettingsScreen } from "./components/SettingsScreen.tsx";
import { SetupScreen } from "./components/SetupScreen.tsx";
import { StagePresenterView } from "./components/StagePresenterView.tsx";
import { ToastBanner, type ToastMessage } from "./components/ToastAndDialog.tsx";
import { VoiceAssistant } from "./components/VoiceAssistant.tsx";
import { auth, signInWithGoogle, signOutUser } from "./firebase.ts";
import { getStrings } from "./i18n/translations.ts";
import {
  getUserProfile,
  subscribeAlerts,
  subscribeChecks,
  subscribeFamily,
  subscribeGlobalCounters,
  subscribePilotStudies,
  subscribeRadarReports,
  subscribeScamPatterns,
  subscribeSummaries,
  updateFamilyLanguage,
} from "./services/firestoreService.ts";
import { playGuardianChime } from "./utils/media.ts";

type ParentTab = "home" | "check" | "voice" | "history" | "live" | "lessons";
type GuardianTab = "alerts" | "radar" | "impact" | "settings";

const EMPTY_COUNTERS: GlobalCounterDoc = {
  familiesProtected: 0,
  scamsCaught: 0,
  protectedInr: 0,
  checksTotal: 0,
  decisionLatencySumMs: 0,
  decisionLatencyCount: 0,
  confirmedTrueCount: 0,
  groundTruthTotalCount: 0,
  escalationsToNeon: 0,
  linksInspected: 0,
  videosAnalyzed: 0,
  legitimacyReports: 0,
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      const saved = localStorage.getItem("scamshield-theme");
      if (saved === "dark" || saved === "light") return saved;
    } catch {
      // ignore storage restrictions
    }
    return "light";
  });

  const [language, setLanguage] = useState<AppLanguage>("en");
  const [activeRole, setActiveRole] = useState<"parent" | "guardian">("parent");
  const [setupRole, setSetupRole] = useState<"parent" | "guardian" | null>(null);
  const [initialPairCode, setInitialPairCode] = useState<string>("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [showImpactPreview, setShowImpactPreview] = useState(false);
  const [isStageRoute, setIsStageRoute] = useState<boolean>(
    () => window.location.pathname === "/stage" || window.location.pathname.startsWith("/stage/")
  );

  const [familyId, setFamilyId] = useState<string | null>(null);
  const [family, setFamily] = useState<FamilyDoc | null>(null);
  const [checks, setChecks] = useState<ScamCheckDoc[]>([]);
  const [alerts, setAlerts] = useState<GuardianAlertDoc[]>([]);
  const [summaries, setSummaries] = useState<WeeklySummaryDoc[]>([]);
  const [radarReports, setRadarReports] = useState<RadarReportDoc[]>([]);
  const [patterns, setPatterns] = useState<ScamPatternDoc[]>([]);
  const [pilotStudies, setPilotStudies] = useState<PilotStudyDoc[]>([]);
  const [counters, setCounters] = useState<GlobalCounterDoc>(EMPTY_COUNTERS);

  const [parentTab, setParentTab] = useState<ParentTab>("home");
  const [guardianTab, setGuardianTab] = useState<GuardianTab>("alerts");
  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activePauseAlert, setActivePauseAlert] = useState<{
    alertId: string;
    openedAtMs: number;
  } | null>(null);
  const [checkPrefill, setCheckPrefill] = useState<{ text: string; autoRun: boolean }>({
    text: "",
    autoRun: false,
  });

  const handleTriggerPauseAlert = useCallback((alertId: string) => {
    setVoiceDrawerOpen(false);
    setActivePauseAlert({ alertId, openedAtMs: Date.now() });
  }, []);

  const showToast = useCallback((text: string, tone: "success" | "error" | "info" = "info") => {
    const id = Date.now();
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3500);
  }, []);

  // Apply light/dark theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("scamshield-theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  // Sync /stage browser route on back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const onStage =
        window.location.pathname === "/stage" || window.location.pathname.startsWith("/stage/");
      setIsStageRoute(onStage);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const openStageView = useCallback(() => {
    if (window.location.pathname !== "/stage") {
      window.history.pushState({}, "", "/stage");
    }
    setActiveRole("guardian");
    setIsStageRoute(true);
  }, []);

  const exitStageView = useCallback(() => {
    if (window.location.pathname !== "/") {
      window.history.pushState({}, "", "/");
    }
    setIsStageRoute(false);
    setActiveRole("guardian");
  }, []);

  // Read PWA Web Share Target (?title=...&text=...&url=...) and QR Pairing (?pair=123456)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pairCode = params.get("pair") || "";
    if (/^[0-9]{6}$/.test(pairCode.trim())) {
      setInitialPairCode(pairCode.trim());
      setActiveRole("guardian");
      setSetupRole("guardian");
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    const sharedTitle = params.get("title") || "";
    const sharedText = params.get("text") || "";
    const sharedUrl = params.get("url") || "";
    const combined = [sharedTitle, sharedText, sharedUrl]
      .map((s) => s.trim())
      .filter(Boolean)
      .join("\n");
    if (combined) {
      setCheckPrefill({ text: combined, autoRun: true });
      setActiveRole("parent");
      setParentTab("check");
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setFamilyId(null);
        setFamily(null);
        setChecks([]);
        setAlerts([]);
        setSummaries([]);
        return;
      }
      setProfileLoading(true);
      try {
        const prof = await getUserProfile(fbUser.uid);
        if (prof?.familyId) {
          setFamilyId(prof.familyId);
          setActiveRole(prof.role || "parent");
          setSetupRole(null);
        }
      } catch {
        // User may not have created profile yet
      } finally {
        setProfileLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to Family Doc
  useEffect(() => {
    if (!authReady || !user || !familyId) return;
    const unsub = subscribeFamily(familyId, (famDoc) => {
      setFamily(famDoc);
      if (famDoc?.language) {
        setLanguage(famDoc.language);
      }
    });
    return () => unsub();
  }, [authReady, user, familyId]);

  const seenAlertIdsRef = useRef<Set<string> | null>(null);

  // Subscribe to Family subcollections & community collections once family is loaded
  useEffect(() => {
    if (!authReady || !user || !family) {
      seenAlertIdsRef.current = null;
      return;
    }
    seenAlertIdsRef.current = null;
    const unsubs = [
      subscribeChecks(family, user.uid, setChecks),
      subscribeAlerts(family, user.uid, setAlerts),
      subscribeSummaries(family, user.uid, setSummaries),
      subscribeRadarReports(setRadarReports),
      subscribeScamPatterns(setPatterns),
      subscribePilotStudies(user.uid, setPilotStudies),
      subscribeGlobalCounters(setCounters),
    ];
    return () => unsubs.forEach((u) => u());
  }, [authReady, user, family]);

  // Real-time Guardian alert feedback: sound, vibration, and browser Notification on new alerts
  useEffect(() => {
    if (!family) return;
    if (seenAlertIdsRef.current === null) {
      seenAlertIdsRef.current = new Set(alerts.map((a) => a.id));
      return;
    }
    const newAlerts = alerts.filter((a) => !seenAlertIdsRef.current!.has(a.id));
    alerts.forEach((a) => seenAlertIdsRef.current!.add(a.id));

    if (newAlerts.length > 0 && (activeRole === "guardian" || isStageRoute)) {
      const latest = newAlerts[0];
      playGuardianChime();
      if (navigator.vibrate) {
        navigator.vibrate([350, 120, 350, 120, 450]);
      }
      const strings = getStrings(language);
      const scamLabel = strings.scamTypeLabels[latest.scamType] || latest.scamType;
      const bodyText = [latest.maskedEntities, latest.evidenceQuote.slice(0, 140)]
        .filter(Boolean)
        .join(" — ");
      showToast(
        `${latest.urgent ? "URGENT" : latest.verdict} alert for ${family.parentName}: ${scamLabel}`,
        "error"
      );
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification(`ScamShield: ${latest.urgent ? "URGENT ALERT" : latest.verdict} (${scamLabel})`, {
            body: bodyText || `Potential scam detected for ${family.parentName}.`,
            tag: latest.id,
          });
        } catch {
          // Notification constructor may be unavailable in restricted contexts
        }
      }
    }
  }, [alerts, activeRole, isStageRoute, family, language, showToast]);

  const handleLanguageChange = (nextLang: AppLanguage) => {
    setLanguage(nextLang);
    if (family) {
      void updateFamilyLanguage(family.id, nextLang);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Could not sign in with Google.");
    } finally {
      setSigningIn(false);
    }
  };

  const handleStartRole = (role: "parent" | "guardian") => {
    setActiveRole(role);
    setSetupRole(role);
    setShowImpactPreview(false);
  };

  const t = getStrings(language);
  const newAlertsCount = alerts.filter((a) => a.status === "new").length;

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-4 p-6">
        <div className="w-14 h-14 rounded-2xl bg-[#1a73e8] text-white flex items-center justify-center">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <div className="flex items-center gap-2 text-lg font-bold text-slate-700 dark:text-slate-200">
          <Loader2 className="w-5 h-5 animate-spin text-[#1a73e8]" />
          <span>Loading ScamShield…</span>
        </div>
      </div>
    );
  }

  // Impact preview accessible from landing when signed in
  if (showImpactPreview && (!user || !family)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <OfflineIndicator />
        <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-30">
          <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowImpactPreview(false)}
              className="font-bold text-[#1a73e8] dark:text-blue-400 text-base min-h-[44px] flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to ScamShield</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center"
              >
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <PWAInstallButton compact />
            </div>
          </div>
        </header>
        <ImpactScreen counters={counters} pilotStudies={pilotStudies} />
      </div>
    );
  }

  // Sign-in gate before Setup
  if (!user && setupRole) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <OfflineIndicator />
        <div className="max-w-md w-full border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-6 text-center bg-white dark:bg-slate-900 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-[#1a73e8] text-white flex items-center justify-center mx-auto">
            <ShieldCheck className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {setupRole === "parent" ? t.iAmParent : t.protectMyParent}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Sign in with Google so your family's alerts, check history, and 6-digit pairing code stay private and secure.
            </p>
          </div>
          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-[#d93025]/30 bg-[#d93025]/5 p-3 text-sm font-semibold text-[#d93025] dark:text-red-400"
            >
              {authError}
            </div>
          )}
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogleSignIn()}
            className="w-full min-h-[60px] rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] disabled:opacity-60 text-white text-lg font-bold flex items-center justify-center gap-3 transition-colors"
          >
            {signingIn && <Loader2 className="w-5 h-5 animate-spin" />}
            <span>Continue with Google</span>
          </button>
          <button
            type="button"
            onClick={() => setSetupRole(null)}
            className="w-full min-h-[44px] text-base font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  // Authenticated but not paired to a family yet -> SetupScreen
  if (user && !familyId) {
    return (
      <>
        <OfflineIndicator />
        <SetupScreen
          initialRole={setupRole || activeRole}
          language={language}
          initialPairCode={initialPairCode}
          onLanguageChange={setLanguage}
          onBack={() => setSetupRole(null)}
          onComplete={(newFamId, role) => {
            setFamilyId(newFamId);
            setActiveRole(role);
            setSetupRole(null);
            setInitialPairCode("");
            showToast("Family setup complete", "success");
          }}
          onToast={showToast}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  // Sign-in gate when visiting /stage directly without an active session
  if (isStageRoute && !user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <OfflineIndicator />
        <div className="max-w-md w-full border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-6 text-center bg-white dark:bg-slate-900 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-[#1a73e8] text-white flex items-center justify-center mx-auto">
            <ShieldCheck className="w-9 h-9" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Guardian Stage View (/stage)
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Sign in with the guardian Google account to project your live family dashboard and parent phone mirror.
            </p>
          </div>
          {authError && (
            <div
              role="alert"
              className="rounded-xl border border-[#d93025]/30 bg-[#d93025]/5 p-3 text-sm font-semibold text-[#d93025] dark:text-red-400"
            >
              {authError}
            </div>
          )}
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleGoogleSignIn()}
            className="w-full min-h-[60px] rounded-2xl bg-[#1a73e8] hover:bg-[#1557b0] disabled:opacity-60 text-white text-lg font-bold flex items-center justify-center gap-3 transition-colors"
          >
            {signingIn && <Loader2 className="w-5 h-5 animate-spin" />}
            <span>Continue with Google</span>
          </button>
          <button
            type="button"
            onClick={exitStageView}
            className="w-full min-h-[44px] text-base font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            Back to ScamShield
          </button>
        </div>
      </div>
    );
  }

  // Landing screen when no active family/setup
  if (!user || !family) {
    return (
      <>
        <OfflineIndicator />
        <LandingScreen
          language={language}
          theme={theme}
          onToggleTheme={toggleTheme}
          onStartRole={handleStartRole}
          onViewImpact={() => setShowImpactPreview(true)}
          isSignedIn={!!user}
        />
      </>
    );
  }

  // Full-screen Projector Presenter View (/stage) for signed-in Guardian
  if (isStageRoute) {
    return (
      <>
        <OfflineIndicator />
        <StagePresenterView
          family={family}
          language={language}
          alerts={alerts}
          checks={checks}
          theme={theme}
          onToggleTheme={toggleTheme}
          onExitStage={exitStageView}
          onToast={showToast}
        />
        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </>
    );
  }

  const parentNavItems: Array<{ id: "home" | "check" | "voice" | "history"; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "home", label: t.navHome, icon: Home },
    { id: "check", label: t.navCheck, icon: ShieldAlert },
    { id: "voice", label: t.navVoice, icon: Mic },
    { id: "history", label: t.navHistory, icon: Clock },
  ];

  const guardianNavItems: Array<{ id: GuardianTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: "alerts", label: t.navAlerts, icon: Bell, badge: newAlertsCount },
    { id: "radar", label: t.navRadar, icon: Radio },
    { id: "impact", label: t.navImpact, icon: Activity },
    { id: "settings", label: t.navSettings, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <OfflineIndicator />

      {/* Top App Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              if (activeRole === "parent") setParentTab("home");
              else setGuardianTab("alerts");
            }}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1a73e8] to-[#0d47a1] flex items-center justify-center text-white shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              ScamShield
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Role Switcher */}
            <div
              className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => setActiveRole("parent")}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 min-h-[36px] transition-colors ${
                  activeRole === "parent"
                    ? "bg-white dark:bg-slate-900 text-[#1a73e8] dark:text-blue-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Parent
              </button>
              <button
                type="button"
                onClick={() => setActiveRole("guardian")}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 min-h-[36px] flex items-center gap-1.5 transition-colors ${
                  activeRole === "guardian"
                    ? "bg-white dark:bg-slate-900 text-[#1a73e8] dark:text-blue-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <span>Guardian</span>
                {newAlertsCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#d93025] text-white text-xs font-extrabold tabular-nums">
                    {newAlertsCount}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0"
            >
              {theme === "dark" ? <Sun className="w-4 h-4 text-[#f9ab00]" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveRole("guardian");
                setGuardianTab("settings");
              }}
              title="Settings"
              aria-label="Open Settings"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>

            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={() => void signOutUser()}
              title="Sign out"
              aria-label="Sign out"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeRole === "parent" ? (
          <>
            {(parentTab === "live" || parentTab === "lessons") && (
              <div className="max-w-3xl mx-auto px-4 pt-4">
                <button
                  type="button"
                  onClick={() => setParentTab("home")}
                  className="inline-flex items-center gap-1.5 text-base font-bold text-[#1a73e8] dark:text-blue-400 hover:underline min-h-[44px]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Home</span>
                </button>
              </div>
            )}

            {parentTab === "home" && (
              <ParentHome
                language={language}
                parentName={family.parentName}
                onOpenCheck={(spoken) => {
                  setCheckPrefill({ text: spoken || "", autoRun: Boolean(spoken) });
                  setParentTab("check");
                }}
                onOpenLiveGuard={() => setParentTab("live")}
                onOpenVoiceAssistant={() => setParentTab("voice")}
                onOpenLessons={() => setParentTab("lessons")}
              />
            )}
            {parentTab === "check" && (
              <CheckScreen
                family={family}
                language={language}
                prefillText={checkPrefill.text}
                autoRun={checkPrefill.autoRun}
                onTriggerPauseAlert={handleTriggerPauseAlert}
                onToast={showToast}
              />
            )}
            {parentTab === "voice" && (
              <VoiceAssistant
                family={family}
                voiceLanguage={language}
                onStartCallGuard={() => setParentTab("live")}
                onTriggerPauseAlert={handleTriggerPauseAlert}
                onToast={showToast}
              />
            )}
            {parentTab === "live" && (
              <LiveCallGuard
                family={family}
                language={language}
                onTriggerPauseAlert={handleTriggerPauseAlert}
              />
            )}
            {parentTab === "lessons" && <LessonsScreen language={language} />}
            {parentTab === "history" && (
              <HistoryScreen language={language} checks={checks} alerts={alerts} />
            )}
          </>
        ) : (
          <>
            {guardianTab === "alerts" && (
              <GuardianDashboard
                family={family}
                language={language}
                alerts={alerts}
                checks={checks}
                summaries={summaries}
                onOpenStage={openStageView}
                onToast={showToast}
              />
            )}
            {guardianTab === "radar" && (
              <ScamRadarScreen
                language={language}
                radarReports={radarReports}
                patterns={patterns}
              />
            )}
            {guardianTab === "impact" && (
              <ImpactScreen counters={counters} pilotStudies={pilotStudies} />
            )}
            {guardianTab === "settings" && (
              <SettingsScreen
                family={family}
                language={language}
                onLanguageChange={handleLanguageChange}
                theme={theme}
                onToggleTheme={toggleTheme}
                pilotStudies={pilotStudies}
                onToast={showToast}
                onFamilyDeleted={() => {
                  setFamilyId(null);
                  setFamily(null);
                  setChecks([]);
                  setAlerts([]);
                  setSummaries([]);
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Floating Voice Assistant Mic Button on every Parent screen (except full Voice tab) */}
      {activeRole === "parent" && parentTab !== "voice" && !voiceDrawerOpen && (
        <button
          type="button"
          onClick={() => setVoiceDrawerOpen(true)}
          aria-label="Open ScamShield Voice Assistant"
          title="Ask ScamShield by voice"
          className="fixed bottom-20 right-4 sm:right-6 z-30 h-14 px-5 rounded-full bg-[#1a73e8] hover:bg-[#1557b0] text-white shadow-lg flex items-center gap-2 font-bold text-base transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a73e8]"
        >
          <Mic className="w-6 h-6 shrink-0" />
          <span className="hidden sm:inline">Ask by voice</span>
        </button>
      )}

      {/* Voice Assistant Slide-Up Drawer */}
      {voiceDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ScamShield Voice Assistant"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl">
            <VoiceAssistant
              isDrawer
              family={family}
              voiceLanguage={language}
              onCloseDrawer={() => setVoiceDrawerOpen(false)}
              onStartCallGuard={() => setParentTab("live")}
              onTriggerPauseAlert={handleTriggerPauseAlert}
              onToast={showToast}
            />
          </div>
        </div>
      )}

      {/* Full-Screen Pause Before Pay Safety Step (live synced with Guardian decision) */}
      {activeRole === "parent" &&
        activePauseAlert &&
        (() => {
          const livePauseAlert = alerts.find((a) => a.id === activePauseAlert.alertId);
          if (!livePauseAlert) return null;
          const linkedCheck = livePauseAlert.checkId
            ? checks.find((c) => c.id === livePauseAlert.checkId)
            : undefined;
          return (
            <PauseBeforePayModal
              family={family}
              language={language}
              alert={livePauseAlert}
              linkedCheck={linkedCheck}
              openedAtMs={activePauseAlert.openedAtMs}
              onClose={() => setActivePauseAlert(null)}
              onToast={showToast}
            />
          );
        })()}

      {/* Bottom Navigation Bar with Icons + Labels */}
      <nav
        aria-label={activeRole === "parent" ? "Parent navigation" : "Guardian navigation"}
        className="fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs"
      >
        <div className="max-w-3xl mx-auto h-full grid grid-cols-4">
          {activeRole === "parent"
            ? parentNavItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  parentTab === item.id ||
                  (item.id === "home" && (parentTab === "live" || parentTab === "lessons"));
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setParentTab(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex flex-col items-center justify-center gap-0.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1a73e8] ${
                      isActive
                        ? "text-[#1a73e8] dark:text-blue-400"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })
            : guardianNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = guardianTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGuardianTab(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex flex-col items-center justify-center gap-0.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1a73e8] ${
                      isActive
                        ? "text-[#1a73e8] dark:text-blue-400"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <div className="relative">
                      <Icon className="w-5 h-5 shrink-0" />
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#d93025] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <span>{item.label}</span>
                  </button>
                );
              })}
        </div>
      </nav>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
