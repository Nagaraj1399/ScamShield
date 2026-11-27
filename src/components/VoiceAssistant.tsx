import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  X,
} from "lucide-react";
import { getRegionConfig, type AppLanguage } from "../../shared/constants.ts";
import type {
  CheckAnalysisResult,
  FamilyDoc,
  LinkXrayResult,
  ScamLesson,
} from "../../shared/types.ts";
import { getStrings } from "../i18n/translations.ts";
import {
  createGuardianAlert,
  lookupPatternMemory,
  saveCheckAndMaybeAlert,
} from "../services/firestoreService.ts";
import { base64PcmToFloat32, pcmFloatToBase64 } from "../utils/media.ts";
import { WhyScamShieldDecided } from "./WhyScamShieldDecided.tsx";

interface VoiceAssistantProps {
  family: FamilyDoc;
  voiceLanguage: AppLanguage;
  onStartCallGuard: () => void;
  onTriggerPauseAlert?: (alertId: string) => void;
  onToast?: (text: string, tone?: "success" | "error" | "info") => void;
  onCloseDrawer?: () => void;
  isDrawer?: boolean;
}

export const VoiceAssistant: React.FC<VoiceAssistantProps> = ({
  family,
  voiceLanguage,
  onStartCallGuard,
  onTriggerPauseAlert,
  onToast,
  onCloseDrawer,
  isDrawer = false,
}) => {
  const t = getStrings(voiceLanguage);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [textDraft, setTextDraft] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [runningTool, setRunningTool] = useState<string | null>(null);

  const [transcripts, setTranscripts] = useState<Array<{ who: "parent" | "assistant"; text: string }>>([]);
  const [latestCheck, setLatestCheck] = useState<{
    result: CheckAnalysisResult;
    patternMatches: number;
  } | null>(null);
  const [latestLinkXray, setLatestLinkXray] = useState<LinkXrayResult | null>(null);
  const [latestLesson, setLatestLesson] = useState<ScamLesson | null>(null);
  const [showCallGuardian, setShowCallGuardian] = useState(false);
  const [showCallHelpline, setShowCallHelpline] = useState(false);
  const [guardianAlertBanner, setGuardianAlertBanner] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const readyRef = useRef(false);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const mutedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    return () => {
      stopSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopQueuedPlayback = () => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextPlayTimeRef.current = outputCtxRef.current.currentTime;
    }
  };

  const stopSession = () => {
    readyRef.current = false;
    stopQueuedPlayback();
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceRef.current = null;
    }
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    try {
      void inputCtxRef.current?.close();
      void outputCtxRef.current?.close();
    } catch {
      // ignore
    }
    inputCtxRef.current = null;
    outputCtxRef.current = null;
    setConnected(false);
    setConnecting(false);
    setRunningTool(null);
  };

  const play24kPcmChunk = (b64: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === "suspended") {
      void outCtx.resume();
    }
    const float32 = base64PcmToFloat32(b64);
    if (float32.length === 0) return;
    const buffer = outCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);
    activeSourcesRef.current.add(src);
    src.onended = () => {
      activeSourcesRef.current.delete(src);
    };

    const now = outCtx.currentTime;
    const startAt = Math.max(now, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;
  };

  const startSession = async () => {
    if (connected || connecting) return;
    setErrorMsg(null);
    setConnecting(true);
    readyRef.current = false;

    try {
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      await Promise.all([inputCtx.resume(), outputCtx.resume()]);
      nextPlayTimeRef.current = outputCtx.currentTime;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(
        `${proto}//${window.location.host}/live-guard?mode=assistant&lang=${voiceLanguage}`
      );
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        sourceRef.current = source;
        processorRef.current = processor;
        source.connect(processor);
        processor.connect(inputCtx.destination);
        processor.onaudioprocess = (e) => {
          if (readyRef.current && ws.readyState === WebSocket.OPEN && !mutedRef.current) {
            const b64 = pcmFloatToBase64(e.inputBuffer.getChannelData(0));
            ws.send(JSON.stringify({ audio: b64 }));
          }
        };
      };

      ws.onmessage = async (ev) => {
        const msg = JSON.parse(String(ev.data)) as {
          type: string;
          data?: unknown;
          text?: string;
          tool?: string;
          status?: string;
          reason?: string;
          error?: string;
        };

        if (msg.type === "ready") {
          readyRef.current = true;
          setConnecting(false);
          setConnected(true);
        } else if (msg.type === "audio" && typeof msg.data === "string") {
          play24kPcmChunk(msg.data);
        } else if (msg.type === "interrupted") {
          stopQueuedPlayback();
        } else if (msg.type === "input_transcript" && msg.text) {
          setTranscripts((prev) => [...prev.slice(-14), { who: "parent", text: msg.text! }]);
        } else if (msg.type === "output_transcript" && msg.text) {
          setTranscripts((prev) => [...prev.slice(-14), { who: "assistant", text: msg.text! }]);
        } else if (msg.type === "tool_status" && msg.tool) {
          setRunningTool(msg.tool);
        } else if (msg.type === "tool_error") {
          setRunningTool(null);
          setErrorMsg(msg.error || "Feature unavailable — retry");
        } else if (msg.type === "tool_result") {
          setRunningTool(null);
          if (msg.tool === "check_message" && msg.data) {
            const result = msg.data as CheckAnalysisResult;
            const matches = await lookupPatternMemory({
              phones: result.extracted.phone_numbers,
              upis: result.extracted.upi_ids,
              links: result.extracted.links,
              apps: result.extracted.app_or_company_names,
            });
            setLatestCheck({ result, patternMatches: matches.totalReports });
            if (result.verdict === "SCAM" || result.verdict === "SUSPICIOUS") {
              setShowCallGuardian(true);
              setShowCallHelpline(true);
            }
            const { alertId } = await saveCheckAndMaybeAlert({
              family,
              sourceType: "audio",
              language: voiceLanguage,
              analysis: result,
              patternMatchesCount: matches.totalReports,
            });
            if (result.pauseBeforePay && alertId) {
              onCloseDrawer?.();
              onTriggerPauseAlert?.(alertId);
            }
          } else if (msg.tool === "inspect_link" && msg.data) {
            setLatestLinkXray(msg.data as LinkXrayResult);
          } else if (msg.tool === "explain_scam" && msg.data) {
            setLatestLesson(msg.data as ScamLesson);
          }
        } else if (msg.type === "tool_action") {
          if (msg.tool === "alert_guardian") {
            const reasonText = msg.reason || "Parent asked for immediate help via Voice Assistant";
            await createGuardianAlert({
              family,
              checkId: "",
              urgent: true,
              verdict: "URGENT",
              scamType: "other",
              maskedEntities: "Voice Assistant Alert",
              amountInr: 0,
              evidenceQuote: reasonText,
              sourceType: "check",
            });
            setGuardianAlertBanner(`Urgent alert sent to ${family.guardianName}: ${reasonText}`);
            setShowCallGuardian(true);
            onToast?.(`Alert sent to ${family.guardianName}`, "success");
          } else if (msg.tool === "call_guardian") {
            setShowCallGuardian(true);
          } else if (msg.tool === "call_helpline") {
            setShowCallHelpline(true);
          } else if (msg.tool === "start_call_guard") {
            stopSession();
            onCloseDrawer?.();
            onStartCallGuard();
          }
        } else if (msg.type === "error") {
          setErrorMsg(msg.error || t.errorBody);
          stopSession();
        } else if (msg.type === "closed") {
          stopSession();
        }
      };

      ws.onerror = () => {
        setErrorMsg(t.errorBody);
        stopSession();
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          stopSession();
        }
      };
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.errorBody);
      stopSession();
    }
  };

  const sendTextToAssistant = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = textDraft.trim();
    if (!txt || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text: txt }));
    setTranscripts((prev) => [...prev.slice(-14), { who: "parent", text: txt }]);
    setTextDraft("");
  };

  const toolLabel = (name: string | null) => {
    if (name === "check_message") return "Checking message with ScamShield AI…";
    if (name === "inspect_link") return "Inspecting link in isolated cloud sandbox…";
    if (name === "explain_scam") return "Preparing clear scam guide…";
    return "Working…";
  };

  return (
    <div className={`${isDrawer ? "" : "max-w-3xl mx-auto px-4 py-6 pb-28"} space-y-5`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Voice Assistant
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 mt-1">
            Speak naturally anytime — ScamShield speaks back in{" "}
            <strong className="text-[#1a73e8] dark:text-blue-400">
              {t.voiceLanguageLabels[voiceLanguage]}
            </strong>
            . You can interrupt mid-sentence.
          </p>
        </div>
        {isDrawer && onCloseDrawer && (
          <button
            type="button"
            onClick={() => {
              stopSession();
              onCloseDrawer();
            }}
            aria-label="Close voice assistant"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Main Voice Control Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col items-center text-center space-y-4">
          <button
            type="button"
            onClick={() => (connected ? stopSession() : void startSession())}
            disabled={connecting}
            aria-label={connected ? "Stop voice assistant" : "Start voice assistant"}
            className={`w-24 h-24 rounded-full flex items-center justify-center text-white shadow-md transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1a73e8] ${
              connected
                ? "bg-[#d93025] hover:bg-[#b72219]"
                : "bg-[#1a73e8] hover:bg-[#1557b0]"
            }`}
          >
            {connecting ? (
              <Loader2 className="w-10 h-10 animate-spin" />
            ) : connected ? (
              <Volume2 className="w-10 h-10" />
            ) : (
              <Mic className="w-10 h-10" />
            )}
          </button>

          <div>
            <p className="text-xl font-extrabold text-slate-900 dark:text-white">
              {connecting
                ? "Connecting live voice…"
                : connected
                  ? "Listening — speak or interrupt anytime"
                  : "Tap microphone to talk"}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Try asking: “Someone claiming to be police asked for my OTP — is this real?”
            </p>
          </div>

          {connected && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setMuted(!muted)}
                className="min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold text-base flex items-center gap-2"
              >
                {muted ? <MicOff className="w-5 h-5 text-[#d93025]" /> : <Mic className="w-5 h-5 text-[#188038]" />}
                <span>{muted ? "Unmute mic" : "Mute mic"}</span>
              </button>
              <button
                type="button"
                onClick={stopSession}
                className="min-h-[48px] px-5 rounded-xl bg-[#d93025] text-white font-bold text-base"
              >
                End session
              </button>
            </div>
          )}
        </div>

        {/* Optional text prompt while connected */}
        {connected && (
          <form onSubmit={sendTextToAssistant} className="flex gap-2">
            <input
              type="text"
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="Or type a message / URL to ask about..."
              className="flex-1 min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white focus:outline-none focus:border-[#1a73e8]"
            />
            <button
              type="submit"
              className="min-h-[48px] px-4 rounded-xl bg-[#1a73e8] text-white font-bold flex items-center gap-1.5 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        )}

        {runningTool && (
          <div className="rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-[#1a73e8]/30 px-4 py-3 flex items-center gap-3 text-base font-semibold text-[#1a73e8] dark:text-blue-300">
            <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            <span>{toolLabel(runningTool)}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-[#d93025]/40 bg-[#d93025]/5 p-4 flex items-center justify-between gap-3">
            <p className="text-base font-semibold text-[#d93025] dark:text-red-400">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void startSession()}
              className="min-h-[44px] px-4 rounded-xl bg-[#d93025] text-white font-bold text-sm shrink-0"
            >
              {t.retry}
            </button>
          </div>
        )}
      </div>

      {/* Guardian Alert Confirmation Banner */}
      {guardianAlertBanner && (
        <div className="rounded-2xl bg-[#188038] text-white p-4 flex items-center gap-3">
          <Bell className="w-6 h-6 shrink-0" />
          <p className="text-base font-bold">{guardianAlertBanner}</p>
        </div>
      )}

      {/* One-Tap Emergency Action Buttons triggered by Assistant tools */}
      {(showCallHelpline || showCallGuardian) && (() => {
        const regionCfg = getRegionConfig(family.region);
        return (
          <div className="grid sm:grid-cols-2 gap-3">
            {showCallHelpline && (
              <a
                href={regionCfg.helplineHref}
                target={regionCfg.helplineIsExternal ? "_blank" : undefined}
                rel={regionCfg.helplineIsExternal ? "noopener noreferrer" : undefined}
                className="min-h-[64px] px-5 rounded-2xl bg-[#d93025] hover:bg-[#b72219] text-white text-xl font-extrabold flex items-center justify-center gap-3"
              >
                {regionCfg.helplineIsExternal ? (
                  <ExternalLink className="w-6 h-6 shrink-0" />
                ) : (
                  <PhoneCall className="w-6 h-6 shrink-0" />
                )}
                <span>{regionCfg.helplineLabel}</span>
              </a>
            )}
            {showCallGuardian && (
              <a
                href={`tel:${family.guardianPhone}`}
                className="min-h-[64px] px-5 rounded-2xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xl font-extrabold flex items-center justify-center gap-3 border border-slate-700"
              >
                <PhoneCall className="w-6 h-6 shrink-0" />
                <span>{t.callGuardian} ({family.guardianName})</span>
              </a>
            )}
          </div>
        );
      })()}

      {/* Verdict Card returned from check_message tool */}
      {latestCheck && (
        <div
          className={`rounded-2xl border-2 p-5 space-y-3 ${
            latestCheck.result.verdict === "SCAM"
              ? "border-[#d93025] bg-[#d93025]/5"
              : latestCheck.result.verdict === "SUSPICIOUS"
                ? "border-[#f9ab00] bg-[#f9ab00]/10"
                : "border-[#188038] bg-[#188038]/5"
          }`}
        >
          <div className="flex items-center gap-3">
            {latestCheck.result.verdict === "SAFE" ? (
              <CheckCircle2 className="w-7 h-7 text-[#188038] shrink-0" />
            ) : latestCheck.result.verdict === "SUSPICIOUS" ? (
              <AlertTriangle className="w-7 h-7 text-[#f9ab00] shrink-0" />
            ) : (
              <ShieldAlert className="w-7 h-7 text-[#d93025] shrink-0" />
            )}
            <div>
              <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                {latestCheck.result.verdict === "SAFE"
                  ? t.verdictSafe
                  : latestCheck.result.verdict === "SUSPICIOUS"
                    ? t.verdictSuspicious
                    : t.verdictScam}{" "}
                · {t.scamTypeLabels[latestCheck.result.scamType] || latestCheck.result.scamType}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Decision: {latestCheck.result.decisionLatencyMs} ms · triage: {latestCheck.result.triageMode}
              </p>
            </div>
          </div>

          {latestCheck.patternMatches > 0 && (
            <div className="rounded-xl bg-[#d93025] text-white px-4 py-2.5 text-base font-bold flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Reported in {latestCheck.patternMatches} earlier scams</span>
            </div>
          )}

          <p className="text-lg font-semibold text-slate-900 dark:text-white">
            {latestCheck.result.reasonLocal}
          </p>
          <p className="text-base text-slate-700 dark:text-slate-200">
            <strong>{t.whatToDo}:</strong> {latestCheck.result.whatToDoLocal}
          </p>
          <p className="text-base font-semibold text-[#188038] dark:text-emerald-400">
            {latestCheck.result.rememberTipLocal}
          </p>
          <WhyScamShieldDecided
            audience="parent"
            language={voiceLanguage}
            scamType={latestCheck.result.scamType}
            asksFor={latestCheck.result.asksFor}
            decisionLatencyMs={latestCheck.result.decisionLatencyMs}
            triageMode={latestCheck.result.triageMode}
            escalatedToNeon={latestCheck.result.escalatedToNeon}
            reasonLocal={latestCheck.result.reasonLocal}
            whyDetails={latestCheck.result.whyDetails}
            linkXray={latestLinkXray ?? undefined}
          />
        </div>
      )}

      {/* Link X-Ray Card returned from inspect_link tool */}
      {latestLinkXray && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#1a73e8]" />
              <span>Link X-Ray · {latestLinkXray.verdict}</span>
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Sandboxed</span>
          </div>
          <p className="text-base text-slate-800 dark:text-slate-200">{latestLinkXray.summaryLocal}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 break-all">
            Destination (not clickable): <code className="font-mono">{latestLinkXray.finalUrl}</code>
          </p>
          {!latestCheck && (
            <WhyScamShieldDecided
              audience="parent"
              language={voiceLanguage}
              linkXray={latestLinkXray}
            />
          )}
        </div>
      )}

      {/* Scam Explanation Card returned from explain_scam tool */}
      {latestLesson && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            {latestLesson.title}
          </h3>
          <p className="text-base text-slate-800 dark:text-slate-200">{latestLesson.howItWorks}</p>
          <p className="text-base font-semibold text-[#188038] dark:text-emerald-400">
            {latestLesson.rememberTip}
          </p>
        </div>
      )}

      {/* Live Conversation Transcript */}
      {transcripts.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-2.5 max-h-60 overflow-y-auto">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Live conversation</p>
          {transcripts.map((item, idx) => (
            <div
              key={idx}
              className={`rounded-xl px-3.5 py-2.5 text-base ${
                item.who === "parent"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700"
                  : "bg-[#1a73e8]/10 dark:bg-[#1a73e8]/20 text-slate-900 dark:text-blue-100"
              }`}
            >
              <span className="font-bold mr-1.5">
                {item.who === "parent" ? `${family.parentName}:` : "ScamShield:"}
              </span>
              <span>{item.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
