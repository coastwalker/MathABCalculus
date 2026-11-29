import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Award,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Lock,
  Menu,
  Moon,
  Sun,
  Target,
  X,
} from 'lucide-react';
import { ALL_PROBLEMS, getProblemsForModule, MODULES, ModuleMeta } from './data';
import { ModuleId, PartProgress, PortalState, Problem } from './types';
import { ProblemCard } from './components/ProblemCard';
import { Big4Banner } from './components/Big4Banner';
import { Big10Banner } from './components/Big10Banner';
import { TeacherStudyBanner } from './components/TeacherStudyBanner';
import { CheatSheetDrawer } from './components/CheatSheetDrawer';
import { MockExamBanner } from './components/MockExamBanner';

const STORAGE_KEY = 'ap_calc_ab_unit4_portal_v3';
const PREV_STORAGE_KEYS = ['ap_calc_ab_unit4_portal_v2', 'ap_calc_ab_unit4_portal_v1'];

const DEFAULT_PART_PROGRESS: PartProgress = {
  status: 'unattempted',
  attempts: 0,
  usedHints: 0,
  needsDrill: false,
  inErrorBank: false,
  frqSubmitted: false,
  flagged: false,
};

function normalizeMigratedProgress(
  rawMap: Record<string, PartProgress> | undefined
): Record<string, PartProgress> {
  if (!rawMap) return {};
  const next: Record<string, PartProgress> = {};
  for (const [k, v] of Object.entries(rawMap)) {
    if (!v) continue;
    const isErr = v.status === 'incorrect' || Boolean(v.inErrorBank);
    next[k] = {
      ...DEFAULT_PART_PROGRESS,
      ...v,
      usedHints: 0,
      needsDrill: isErr,
      inErrorBank: isErr,
      frqSubmitted: v.frqSubmitted ?? v.status !== 'unattempted',
    };
  }
  return next;
}

function loadInitialState(): PortalState {
  const validIds = new Set(MODULES.map((m) => m.id));
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        darkMode: typeof parsed.darkMode === 'boolean' ? parsed.darkMode : true,
        activeModule: validIds.has(parsed.activeModule) ? parsed.activeModule : 'lesson-4-1',
        drillMissedOnly: false,
        cheatSheetOpen: false,
        partProgress: normalizeMigratedProgress(parsed.partProgress),
      };
    }
    for (const key of PREV_STORAGE_KEYS) {
      const legacyRaw = localStorage.getItem(key);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw);
        return {
          darkMode: true,
          activeModule: validIds.has(legacy.activeModule) ? legacy.activeModule : 'lesson-4-1',
          drillMissedOnly: false,
          cheatSheetOpen: false,
          partProgress: normalizeMigratedProgress(legacy.partProgress),
        };
      }
    }
  } catch {
    // fallback to default
  }
  return {
    darkMode: true,
    activeModule: 'lesson-4-1',
    drillMissedOnly: false,
    cheatSheetOpen: false,
    partProgress: {},
  };
}

export const App: React.FC = () => {
  const [state, setState] = useState<PortalState>(loadInitialState);
  const [lastNonErrorModule, setLastNonErrorModule] = useState<ModuleId>('lesson-4-1');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (state.darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          darkMode: state.darkMode,
          activeModule: state.activeModule,
          drillMissedOnly: false,
          partProgress: state.partProgress,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const getPartProgress = (problemId: string, partId: string): PartProgress => {
    return state.partProgress[`${problemId}::${partId}`] ?? DEFAULT_PART_PROGRESS;
  };

  const updatePartProgress = (
    problemId: string,
    partId: string,
    updater: (prev: PartProgress) => PartProgress
  ) => {
    const key = `${problemId}::${partId}`;
    setState((prev) => {
      const current = prev.partProgress[key] ?? DEFAULT_PART_PROGRESS;
      return {
        ...prev,
        partProgress: {
          ...prev.partProgress,
          [key]: updater(current),
        },
      };
    });
  };

  const moduleTitleMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of MODULES) {
      map[m.id] = m.shortTitle;
    }
    return map;
  }, []);

  const stats = useMemo(() => {
    const calcForList = (problems: Problem[]) => {
      let total = 0;
      let correct = 0;
      let submitted = 0;
      let errorParts = 0;
      let errorProblems = 0;
      for (const p of problems) {
        let problemHasError = false;
        for (const pt of p.parts) {
          total++;
          const prog = state.partProgress[`${p.id}::${pt.partId}`] ?? DEFAULT_PART_PROGRESS;
          if (prog.status !== 'unattempted') submitted++;
          if (prog.status === 'correct') correct++;
          if (prog.status === 'incorrect' || prog.inErrorBank) {
            errorParts++;
            problemHasError = true;
          }
        }
        if (problemHasError) errorProblems++;
      }
      return {
        total,
        correct,
        submitted,
        errorParts,
        errorProblems,
        pct: total > 0 ? Math.round((correct / total) * 100) : 0,
      };
    };

    const overall = calcForList(ALL_PROBLEMS);
    const byModule = {} as Record<ModuleId, ReturnType<typeof calcForList>>;
    for (const mod of MODULES) {
      if (mod.id === 'error-bank') {
        byModule['error-bank'] = overall;
      } else {
        byModule[mod.id] = calcForList(getProblemsForModule(mod.id));
      }
    }

    return { overall, byModule };
  }, [state.partProgress]);

  const activeMeta = MODULES.find((m) => m.id === state.activeModule) ?? MODULES[1];

  const errorBankProblems = useMemo(() => {
    return ALL_PROBLEMS.filter((p) =>
      p.parts.some((pt) => {
        const prog = state.partProgress[`${p.id}::${pt.partId}`] ?? DEFAULT_PART_PROGRESS;
        return prog.status === 'incorrect' || prog.inErrorBank;
      })
    );
  }, [state.partProgress]);

  const visibleProblems = useMemo(() => {
    if (state.activeModule === 'error-bank') {
      return errorBankProblems;
    }
    return getProblemsForModule(state.activeModule);
  }, [state.activeModule, errorBankProblems]);

  const groupedSections = useMemo(() => {
    const groups: { section: string; problems: Problem[] }[] = [];
    for (const p of visibleProblems) {
      const groupTitle =
        state.activeModule === 'error-bank'
          ? `${moduleTitleMap[p.module] ?? p.module} — ${p.section}`
          : p.section;
      const last = groups[groups.length - 1];
      if (last && last.section === groupTitle) {
        last.problems.push(p);
      } else {
        groups.push({ section: groupTitle, problems: [p] });
      }
    }
    return groups;
  }, [visibleProblems, state.activeModule, moduleTitleMap]);

  const handleSelectModule = (modId: ModuleId) => {
    if (modId !== 'error-bank') {
      setLastNonErrorModule(modId);
    }
    setState((prev) => ({ ...prev, activeModule: modId }));
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderModuleButton = (mod: ModuleMeta) => {
    const mStat = stats.byModule[mod.id];
    const isActive = state.activeModule === mod.id;
    const isMock = mod.id === 'mock-test';

    return (
      <button
        key={mod.id}
        type="button"
        onClick={() => handleSelectModule(mod.id)}
        className={`w-full text-left p-2.5 rounded-xl border transition ${
          isActive
            ? isMock
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-500/50 text-indigo-950 dark:text-white'
            : 'bg-transparent border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs sm:text-[13px] font-bold truncate">
            {isMock ? '⏱️ ' : ''}
            {mod.shortTitle}
          </span>
          <span
            className={`text-xs font-extrabold ${
              isActive && isMock
                ? 'text-indigo-100'
                : mStat.pct === 100
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {mStat.pct}%
          </span>
        </div>
        <div
          className={`w-full h-1.5 rounded-full mt-1.5 overflow-hidden ${
            isActive && isMock ? 'bg-indigo-800' : 'bg-slate-200 dark:bg-slate-800'
          }`}
        >
          <div
            className={`h-full transition-all duration-300 ${
              isActive && isMock
                ? 'bg-amber-300'
                : mStat.pct === 100
                ? 'bg-emerald-500'
                : 'bg-indigo-600 dark:bg-indigo-400'
            }`}
            style={{ width: `${mStat.pct}%` }}
          />
        </div>
        <div
          className={`text-[10px] mt-1 flex items-center justify-between ${
            isActive && isMock ? 'text-indigo-100' : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          <span>
            {mStat.correct}/{mStat.total} correct
          </span>
          {mStat.errorParts > 0 && (
            <span
              className={
                isActive && isMock
                  ? 'text-rose-200 font-bold'
                  : 'text-rose-600 dark:text-rose-400 font-bold'
              }
            >
              {mStat.errorParts} missed
            </span>
          )}
        </div>
      </button>
    );
  };

  const coreModules = MODULES.filter((m) => m.group === 'core');
  const teacherPrepModules = MODULES.filter((m) => m.group === 'teacher-prep');
  const examModules = MODULES.filter((m) => m.group === 'exam');

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm flex-shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
              AP Calculus AB • Runqi
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Ch. 4 Mastery &amp; Test Prep
            </p>
          </div>
        </div>

        {/* Overall Readiness Score Card */}
        <div className="mt-3.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/90 dark:border-slate-700/70">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
            <span className="flex items-center gap-1.5">
              <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              First-Attempt Score
            </span>
            <span className="text-indigo-600 dark:text-indigo-400 text-sm">
              {stats.overall.pct}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-600 to-emerald-500 transition-all duration-300"
              style={{ width: `${stats.overall.pct}%` }}
            />
          </div>
          <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 flex justify-between">
            <span>
              {stats.overall.correct} / {stats.overall.total} correct
            </span>
            <span className="text-rose-600 dark:text-rose-400 font-semibold">
              {stats.overall.errorParts} in Error Bank
            </span>
          </div>
        </div>

        {/* Dedicated Error Bank Nav Button */}
        <button
          type="button"
          onClick={() => handleSelectModule('error-bank')}
          className={`mt-2.5 w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-extrabold transition ${
            state.activeModule === 'error-bank'
              ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
              : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
          }`}
        >
          <span className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4" />
            Error Bank Review
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] ${
              state.activeModule === 'error-bank'
                ? 'bg-white/20 text-white'
                : 'bg-rose-200/80 dark:bg-rose-900/80 text-rose-800 dark:text-rose-200'
            }`}
          >
            {stats.overall.errorParts}
          </span>
        </button>
      </div>

      {/* Module Navigation */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-3">
        <div className="space-y-1">
          <div className="px-2 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            ★ Ch. 4 Teacher Test Prep
          </div>
          {teacherPrepModules.map(renderModuleButton)}
        </div>

        <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="px-2 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Lesson Notes &amp; WebAssign HW
          </div>
          {coreModules.map(renderModuleButton)}
        </div>

        <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="px-2 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-500 dark:text-indigo-400">
            Readiness Assessment
          </div>
          {examModules.map(renderModuleButton)}
        </div>
      </nav>

      {/* Bottom Quick Tools (No Reset / No Answer Modification!) */}
      <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
        <button
          type="button"
          onClick={() => {
            setState((prev) => ({ ...prev, cheatSheetOpen: true }));
            setMobileNavOpen(false);
          }}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-sm transition"
        >
          <BookOpen className="w-4 h-4" />
          Open Quick Reference Cheat Sheet
        </button>

        <button
          type="button"
          onClick={() => setState((prev) => ({ ...prev, darkMode: !prev.darkMode }))}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition"
        >
          {state.darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {state.darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        </button>
      </div>
    </div>
  );

  const activeStats = stats.byModule[state.activeModule];

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-80 flex-shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / iPad Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] bg-white dark:bg-slate-900 h-full shadow-2xl z-10">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close Navigation"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header Bar */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 py-3.5">
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                aria-label="Open Modules Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {activeMeta.pages}
                </div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {activeMeta.fullTitle}
                </h2>
              </div>
            </div>

            {/* Action Pills: Error Bank & Cheat Sheet */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleSelectModule(
                    state.activeModule === 'error-bank'
                      ? lastNonErrorModule
                      : 'error-bank'
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  state.activeModule === 'error-bank'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70'
                }`}
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                <span>
                  {state.activeModule === 'error-bank'
                    ? '← Back to Practice'
                    : `Error Bank (${stats.overall.errorParts})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, cheatSheetOpen: true }))}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/60 transition"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Cheat Sheet
              </button>
            </div>
          </div>
        </header>

        {/* Module Body */}
        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Eastlake Teacher Study Plan Collapsible Banner */}
            <TeacherStudyBanner onSelectModule={handleSelectModule} />

            {/* Module Intro / Error Bank Banner / Mock Test Banner */}
            {state.activeModule === 'mock-test' ? (
              <MockExamBanner
                correctCount={activeStats.correct}
                totalCount={activeStats.total}
              />
            ) : state.activeModule === 'error-bank' ? (
              <div className="rounded-2xl bg-gradient-to-r from-rose-950/90 via-slate-900 to-slate-900 border border-rose-500/40 p-5 sm:p-6 text-white shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-300">
                      <Lock className="w-3.5 h-3.5" />
                      Permanent First-Attempt Mistake Log
                    </div>
                    <h3 className="text-base sm:text-lg font-extrabold">
                      Error Bank ({stats.overall.errorParts} Missed Part{stats.overall.errorParts === 1 ? '' : 's'} Across {stats.overall.errorProblems} Problem{stats.overall.errorProblems === 1 ? '' : 's'})
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                      Answers lock immediately after your first submission. Every missed question is saved here with your original submitted answer and the full Step-by-Step Guide for careful review.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                <div className="space-y-1">
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeMeta.subtitle}
                  </p>
                  <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 flex-shrink-0" />
                    Strict Exam Mode: No hints • Answers lock after initial submit • Step-by-Step Guide unlocks after submit • Missed answers go to Error Bank.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 flex-shrink-0 bg-slate-50 dark:bg-slate-800/80 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                  <Target className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                      First-Attempt Score
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {activeStats.correct} / {activeStats.total} ({activeStats.pct}%)
                    </div>
                  </div>
                </div>
              </div>
            )}

            {state.activeModule === 'lesson-4-1' && (
              <Big4Banner />
            )}

            {state.activeModule === 'big-10-puzzle' && (
              <Big10Banner
                problems={visibleProblems}
                getPartProgress={getPartProgress}
              />
            )}

            {/* Empty State when Error Bank has 0 errors! */}
            {visibleProblems.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3 shadow-sm">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Error Bank Is Currently Empty!
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  No incorrect submissions yet! Any problem you miss on your initial submission will automatically appear here with its Step-by-Step Guide for review.
                </p>
                <button
                  type="button"
                  onClick={() => handleSelectModule(lastNonErrorModule)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-bold hover:bg-indigo-500 transition"
                >
                  Return to Practice Modules
                </button>
              </div>
            ) : (
              groupedSections.map((group) => (
                <section key={group.section} className="space-y-4">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {group.section}
                    </h3>
                    <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="space-y-6">
                    {group.problems.map((prob) => (
                      <ProblemCard
                        key={prob.id}
                        problem={prob}
                        sourceModuleLabel={
                          state.activeModule === 'error-bank'
                            ? moduleTitleMap[prob.module]
                            : undefined
                        }
                        getPartProgress={getPartProgress}
                        onUpdatePart={updatePartProgress}
                      />
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        </main>
      </div>

      {/* Quick Reference Cheat Sheet Drawer */}
      <CheatSheetDrawer
        open={state.cheatSheetOpen}
        onClose={() => setState((prev) => ({ ...prev, cheatSheetOpen: false }))}
      />
    </div>
  );
};
