import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Glasses,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getSolidById } from '../geometry/foldingMath';
import { StageViewport, type StageViewportHandle } from '../three/StageViewport';
import { playInvalidDiagnosticTone, playValidClosureChime } from '../utils/sound';
import {
  countTestedNetsForSolid,
  evaluatePredictionMatch,
  FOLD_COMPLETE_THRESHOLD,
  getNextNetIndex,
  MAX_STAGE_SCALE,
  MIN_STAGE_SCALE,
  stepStageScale,
} from '../utils/stageState';
import { NetMiniDiagram } from './NetMiniDiagram';
import type {
  NetAttempt,
  PredictionChoice,
  SolidId,
  XrSessionMode,
} from '../types/solids';

interface SolidWorkspaceProps {
  solidId: SolidId;
  attempts: Record<string, NetAttempt>;
  onRecordAttempt: (netId: string, attempt: NetAttempt) => void;
  onReturnToMenu: () => void;
}

const AUTO_FOLD_DURATION_SEC = 2.5;

export function SolidWorkspace({
  solidId,
  attempts,
  onRecordAttempt,
  onReturnToMenu,
}: SolidWorkspaceProps) {
  const solid = useMemo(() => getSolidById(solidId), [solidId]);
  const [netIndex, setNetIndex] = useState(0);
  const [foldProgress, setFoldProgress] = useState(0);
  const [isAutoFolding, setIsAutoFolding] = useState(false);
  const [stageScale, setStageScale] = useState(1.0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [prediction, setPrediction] = useState<PredictionChoice | null>(null);
  const [hasTriggeredFeedback, setHasTriggeredFeedback] = useState(false);
  const [xrSupport, setXrSupport] = useState({ vr: false, ar: false });
  const [xrMode, setXrMode] = useState<XrSessionMode>('desktop');

  const stageRef = useRef<StageViewportHandle | null>(null);
  const activeNet = solid.nets[netIndex] ?? solid.nets[0];

  const testedCount = useMemo(
    () =>
      countTestedNetsForSolid(
        attempts,
        solid.nets.map((n) => n.id)
      ),
    [attempts, solid.nets]
  );

  // Reset per-net interaction state when switching solid or net
  const resetNetInteraction = useCallback(() => {
    setIsAutoFolding(false);
    setFoldProgress(0);
    setPrediction(null);
    setHasTriggeredFeedback(false);
    setAutoRotate(false);
  }, []);

  useEffect(() => {
    setNetIndex(0);
    setStageScale(1.0);
    resetNetInteraction();
  }, [solidId, resetNetInteraction]);

  const handleSelectNet = (idx: number) => {
    if (idx === netIndex) return;
    setNetIndex(idx);
    resetNetInteraction();
  };

  const handleNextNet = () => {
    const nextIdx = getNextNetIndex(netIndex, solid.nets.length);
    setNetIndex(nextIdx);
    resetNetInteraction();
  };

  const handleReset = () => {
    setIsAutoFolding(false);
    setFoldProgress(0);
    setAutoRotate(false);
    setHasTriggeredFeedback(false);
    stageRef.current?.resetView();
  };

  // Trigger diagnostic feedback & soft chime once foldProgress crosses 0.98
  useEffect(() => {
    if (!prediction) return;
    if (foldProgress >= FOLD_COMPLETE_THRESHOLD && !hasTriggeredFeedback) {
      setHasTriggeredFeedback(true);
      const matched = evaluatePredictionMatch(prediction, activeNet.isValid);
      onRecordAttempt(activeNet.id, {
        prediction,
        completed: true,
        matchedPrediction: matched,
      });
      if (activeNet.isValid) {
        playValidClosureChime();
      } else {
        playInvalidDiagnosticTone();
      }
    } else if (foldProgress < FOLD_COMPLETE_THRESHOLD - 0.05 && hasTriggeredFeedback) {
      // Allow re-triggering if user unfolds back down
      setHasTriggeredFeedback(false);
    }
  }, [foldProgress, prediction, hasTriggeredFeedback, activeNet, onRecordAttempt]);

  // Smooth 2.5s auto-fold animation driver
  useEffect(() => {
    if (!isAutoFolding) return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      setFoldProgress((prev) => {
        const next = prev + dt / AUTO_FOLD_DURATION_SEC;
        if (next >= 1) {
          setIsAutoFolding(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isAutoFolding]);

  const handleAutoFoldButton = () => {
    if (!prediction) return;
    if (isAutoFolding) {
      setIsAutoFolding(false);
      return;
    }
    if (foldProgress >= 0.99) {
      setFoldProgress(0);
      setHasTriggeredFeedback(false);
      setIsAutoFolding(true);
    } else {
      setIsAutoFolding(true);
    }
  };

  const handleManualFoldChange = useCallback((nextT: number) => {
    setIsAutoFolding(false);
    setFoldProgress(Math.max(0, Math.min(1, nextT)));
  }, []);

  const showDiagnostic = prediction !== null && foldProgress >= FOLD_COMPLETE_THRESHOLD;
  const predictionMatched =
    prediction !== null ? evaluatePredictionMatch(prediction, activeNet.isValid) : false;

  const autoFoldLabel = isAutoFolding
    ? 'Παύση'
    : foldProgress >= 0.99
      ? 'Ξανά'
      : 'Αυτόματη Αργή Δίπλωση';

  return (
    <div
      data-testid="solid-workspace"
      data-solid-id={solid.id}
      data-active-net={activeNet.id}
      className="h-screen w-screen overflow-hidden flex flex-col bg-slate-100 text-slate-900 select-none"
    >
      {/* FIXED TOP BAR — NEVER SCALES WITH 3D STAGE */}
      <header className="shrink-0 z-20 bg-white border-b border-slate-200 px-2.5 sm:px-5 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onReturnToMenu}
          className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-bold hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-sky-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
          Αρχικό Μενού
        </button>

        <div className="min-w-0 flex items-center gap-2 sm:gap-3 text-center">
          <h1 className="text-sm sm:text-xl font-bold text-slate-900 truncate">
            {solid.name}
          </h1>
          <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
            ·
          </span>
          <span
            data-testid="tested-counter"
            className="text-xs sm:text-sm font-bold text-sky-700 tabular-nums whitespace-nowrap shrink-0"
          >
            Δοκιμασμένα: {testedCount} / 4
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {xrMode !== 'desktop' ? (
            <button
              type="button"
              onClick={() => void stageRef.current?.exitXR()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs sm:text-sm font-bold hover:bg-rose-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              Έξοδος XR
            </button>
          ) : (
            <>
              {xrSupport.ar && (
                <button
                  type="button"
                  onClick={() => void stageRef.current?.enterXR('immersive-ar')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs sm:text-sm font-bold hover:bg-sky-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Glasses className="w-4 h-4" aria-hidden="true" />
                  Λειτουργία MR
                </button>
              )}
              {xrSupport.vr && (
                <button
                  type="button"
                  onClick={() => void stageRef.current?.enterXR('immersive-vr')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-bold hover:bg-indigo-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Glasses className="w-4 h-4" aria-hidden="true" />
                  Λειτουργία VR
                </button>
              )}
              {!xrSupport.ar && !xrSupport.vr && (
                <span className="hidden md:inline text-xs font-semibold text-slate-500 whitespace-nowrap">
                  Σύρε για περιστροφή · Ροδέλα για ζουμ
                </span>
              )}
            </>
          )}
        </div>
      </header>

      {/* CENTRAL UNOBSTRUCTED 3D STAGE */}
      <main className="relative flex-1 min-h-0 w-full overflow-hidden">
        <StageViewport
          ref={stageRef}
          net={activeNet}
          foldProgress={foldProgress}
          stageScale={stageScale}
          autoRotate={autoRotate}
          canFold={prediction !== null}
          diagnosticActive={showDiagnostic}
          onManualFoldChange={handleManualFoldChange}
          onXrSupportChange={setXrSupport}
          onXrModeChange={setXrMode}
        />

        {/* STEP 2: MANDATORY PREDICTION PROMPT ABOVE STAGE */}
        {prediction === null && (
          <div
            data-testid="prediction-panel"
            className="pointer-events-none absolute top-3 left-0 right-0 z-10 flex justify-center px-3"
          >
            <div className="pointer-events-auto bg-white border border-slate-200 rounded-2xl shadow-md px-4 py-3 max-w-xl w-full flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-center sm:text-left">
                <p className="text-sm sm:text-base font-bold text-slate-900">
                  Πρόβλεψη: Φτιάχνει το στερεό;
                </p>
                <p className="text-xs text-slate-500 font-medium">
                  Διάλεξε πριν διπλώσεις το {activeNet.label.toLowerCase()}.
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPrediction('valid')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Φτιάχνει το στερεό
                </button>
                <button
                  type="button"
                  onClick={() => setPrediction('invalid')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-rose-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Δεν το φτιάχνει
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: DIAGNOSTIC FEEDBACK BANNER AT t >= 0.98 */}
        {showDiagnostic && (
          <div
            data-testid="diagnostic-banner"
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-3 left-0 right-0 z-10 flex justify-center px-3"
          >
            <div
              className={`pointer-events-auto max-w-2xl w-full rounded-2xl border shadow-md px-4 py-3 flex items-start gap-3 ${
                activeNet.isValid
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              {activeNet.isValid ? (
                <CheckCircle2
                  className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="w-6 h-6 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <p className="text-sm sm:text-base font-extrabold leading-snug">
                    {activeNet.isValid
                      ? 'Μπράβο! Το στερεό έκλεισε σωστά!'
                      : 'Δεν έκλεισε! Γύρισε γύρω-γύρω για να δεις πού πέφτουν 2 έδρες η μία πάνω στην άλλη ή πού μένει κενό.'}
                  </p>
                </div>
                <p className="mt-1 text-xs sm:text-sm font-semibold opacity-90">
                  <span
                    className={
                      predictionMatched ? 'text-emerald-700 font-bold' : 'text-amber-800 font-bold'
                    }
                  >
                    {predictionMatched ? 'Σωστή πρόβλεψη!' : 'Δες τι συνέβη!'}
                  </span>{' '}
                  <span aria-hidden="true">·</span> {activeNet.diagnosticHint}
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* FIXED BOTTOM CONTROL DOCK & 4-CARD NET TRAY — NEVER SCALES WITH 3D STAGE */}
      <section
        aria-label="Χειριστήρια δίπλωσης και επιλογή αναπτύγματος"
        className="shrink-0 z-20 bg-white border-t border-slate-200 px-3 sm:px-5 py-2.5 flex flex-col gap-2.5"
      >
        {/* ROW 1: FOLDING CONTROLS + SPATIAL CONTROLS */}
        <div className="w-full max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-2.5">
          {/* Folding controls */}
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <button
              type="button"
              onClick={handleAutoFoldButton}
              disabled={prediction === null}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 text-white text-sm font-bold hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-sky-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAutoFolding ? (
                <Pause className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              {autoFoldLabel}
            </button>

            <div className="flex items-center gap-2.5 flex-1 min-w-[200px] max-w-md">
              <label
                htmlFor="fold-slider"
                className="text-xs sm:text-sm font-bold text-slate-700 whitespace-nowrap shrink-0"
              >
                Δίπλωσε μόνος σου
              </label>
              <input
                id="fold-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={prediction === null}
                value={Math.round(foldProgress * 100)}
                onChange={(e) => handleManualFoldChange(Number(e.target.value) / 100)}
                aria-label="Δίπλωσε μόνος σου"
                className="fold-slider flex-1 min-w-[90px] disabled:opacity-45 disabled:cursor-not-allowed"
              />
              <span className="text-sm font-extrabold text-sky-700 tabular-nums w-11 text-right shrink-0">
                {Math.round(foldProgress * 100)}%
              </span>
            </div>
          </div>

          {/* Spatial controls */}
          <div className="flex items-center gap-1.5 shrink-0 max-w-full overflow-x-auto pb-0.5 sm:pb-0">
            <button
              type="button"
              onClick={() => setStageScale((s) => stepStageScale(s, 'out'))}
              disabled={stageScale <= MIN_STAGE_SCALE}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold hover:bg-slate-100 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              Σμίκρυνση (−)
            </button>

            <button
              type="button"
              onClick={() => setStageScale((s) => stepStageScale(s, 'in'))}
              disabled={stageScale >= MAX_STAGE_SCALE}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold hover:bg-slate-100 disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              Μεγέθυνση (+)
            </button>

            <button
              type="button"
              aria-pressed={autoRotate}
              onClick={() => setAutoRotate((r) => !r)}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl border text-xs sm:text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                autoRotate
                  ? 'bg-sky-600 border-sky-600 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              Περιστροφή
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              Επαναφορά
            </button>

            <button
              type="button"
              onClick={handleNextNet}
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-amber-500 text-slate-950 text-xs sm:text-sm font-extrabold hover:bg-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Επόμενο Ανάπτυγμα
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* ROW 2: HORIZONTAL TRAY OF 4 SELECTABLE NET CARDS */}
        <div className="w-full max-w-[1280px] mx-auto grid grid-cols-4 gap-1.5 sm:gap-3">
          {solid.nets.map((netItem, idx) => {
            const isSelected = idx === netIndex;
            const attempt = attempts[netItem.id];
            const isCompleted = Boolean(attempt?.completed);

            return (
              <button
                key={netItem.id}
                type="button"
                onClick={() => handleSelectNet(idx)}
                aria-pressed={isSelected}
                className={`relative rounded-xl border px-1.5 sm:px-2.5 py-1.5 sm:py-2 text-left transition-all focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-sky-500 cursor-pointer flex flex-col items-center justify-between ${
                  isSelected
                    ? 'bg-sky-50 border-sky-500 ring-2 ring-sky-200'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                }`}
              >
                <NetMiniDiagram net={netItem} />
                <div className="mt-1 w-full flex items-center justify-center gap-1">
                  <span className="text-[11px] sm:text-sm font-bold text-slate-800 truncate">
                    {netItem.label}
                  </span>
                  {isCompleted &&
                    (netItem.isValid ? (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 shrink-0"
                        aria-label="Σωστό ανάπτυγμα"
                      />
                    ) : (
                      <XCircle
                        className="w-4 h-4 text-rose-600 shrink-0"
                        aria-label="Δεν φτιάχνει το στερεό"
                      />
                    ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
