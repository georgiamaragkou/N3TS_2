import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { ALL_SOLIDS } from '../geometry/foldingMath';
import { countTestedNetsForSolid } from '../utils/stageState';
import { SolidPreview3D } from './SolidPreview3D';
import type { NetAttempt, SolidId } from '../types/solids';

interface MainMenuProps {
  attempts: Record<string, NetAttempt>;
  onSelectSolid: (solidId: SolidId) => void;
}

export function MainMenu({ attempts, onSelectSolid }: MainMenuProps) {
  const totalTested = ALL_SOLIDS.reduce(
    (sum, s) =>
      sum +
      countTestedNetsForSolid(
        attempts,
        s.nets.map((n) => n.id)
      ),
    0
  );
  const totalNets = ALL_SOLIDS.length * 4;

  return (
    <div
      data-testid="main-menu"
      className="h-screen w-screen overflow-y-auto bg-slate-50 text-slate-900 flex flex-col"
    >
      <header className="w-full max-w-[1200px] mx-auto px-6 pt-7 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200/80">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
            Αναπτύγματα Στερεών
          </h1>
          <p className="mt-1.5 text-base text-slate-600 font-medium">
            Διάλεξε ένα στερεό, κάνε την πρόβλεψή σου και δίπλωσέ το σε 3D!
          </p>
        </div>

        <div className="text-sm font-semibold text-slate-600 tabular-nums shrink-0 flex items-center gap-2">
          <span>Συνολική πρόοδος</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-sky-700 font-bold">
            {totalTested} / {totalNets}
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-6 py-6 flex flex-col justify-center">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {ALL_SOLIDS.map((solid) => {
            const tested = countTestedNetsForSolid(
              attempts,
              solid.nets.map((n) => n.id)
            );
            const allDone = tested === solid.nets.length;

            return (
              <button
                key={solid.id}
                type="button"
                onClick={() => onSelectSolid(solid.id)}
                className="group text-left bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-sky-400 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-sky-500 transition-all duration-150 flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div
                    className="w-full rounded-xl py-3 mb-4 flex items-center justify-center border border-slate-100"
                    style={{ backgroundColor: solid.cardBg }}
                  >
                    <SolidPreview3D solidId={solid.id} accentColor={solid.accentColor} />
                  </div>

                  <h2 className="text-lg font-bold text-slate-900 leading-snug group-hover:text-sky-700 transition-colors">
                    {solid.name}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500 font-medium">
                    {solid.shortSubtitle}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-sm">
                  <span
                    className={`font-semibold tabular-nums flex items-center gap-1.5 ${
                      allDone ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {allDone && <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />}
                    Δοκιμασμένα: {tested} / 4
                  </span>

                  <span
                    className="font-bold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform whitespace-nowrap"
                    style={{ color: solid.accentColor }}
                  >
                    Άνοιγμα
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
