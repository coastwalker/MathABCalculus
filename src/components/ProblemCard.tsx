import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookOpenCheck,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  XCircle,
} from 'lucide-react';
import { Problem, ProblemPart, PartProgress } from '../types';
import { MathText } from './MathText';
import { VisualDiagram } from './VisualDiagrams';
import {
  checkAlgebraicInput,
  checkLineEquation,
  checkNumericInput,
} from '../utils/mathEval';

interface ProblemCardProps {
  problem: Problem;
  sourceModuleLabel?: string;
  getPartProgress: (problemId: string, partId: string) => PartProgress;
  onUpdatePart: (
    problemId: string,
    partId: string,
    updater: (prev: PartProgress) => PartProgress
  ) => void;
}

const PartRow: React.FC<{
  problemId: string;
  part: ProblemPart;
  progress: PartProgress;
  onUpdate: (updater: (prev: PartProgress) => PartProgress) => void;
}> = ({ part, progress, onUpdate }) => {
  const isSubmitted = progress.status !== 'unattempted';
  const isFrqWrittenLocked = Boolean(progress.frqSubmitted || isSubmitted);

  // Step-by-step guide is strictly locked until final submission.
  // Automatically expand when an answer is submitted and incorrect so student reviews immediately.
  const [solutionOpen, setSolutionOpen] = useState<boolean>(
    progress.status === 'incorrect'
  );
  const [draftMcq, setDraftMcq] = useState<number | undefined>(undefined);
  const [draftRubricIds, setDraftRubricIds] = useState<string[]>(
    progress.checkedRubricIds ?? []
  );

  useEffect(() => {
    if (progress.status === 'incorrect') {
      setSolutionOpen(true);
    }
  }, [progress.status]);

  // 1. Numeric / Algebraic / Equation single-shot submit
  const handleCheckInput = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitted) return; // Locked after initial submit!

    const raw = (progress.userInput ?? '').trim();
    if (!raw) return;

    let isCorrect = false;
    if (part.inputType === 'numeric' && part.numericAnswer !== undefined) {
      isCorrect = checkNumericInput(
        raw,
        part.numericAnswer,
        part.tolerance ?? 0.005,
        part.acceptedStrings ?? []
      );
    } else if (part.inputType === 'algebraic' && part.algebraicExpr) {
      isCorrect = checkAlgebraicInput(
        raw,
        part.algebraicExpr,
        part.variables ?? ['x', 'y', 't'],
        part.acceptedStrings ?? []
      );
    } else if (part.inputType === 'equation' && part.equationConfig) {
      isCorrect = checkLineEquation(
        raw,
        part.equationConfig,
        part.acceptedStrings ?? []
      );
    }

    onUpdate((prev) => {
      if (prev.status !== 'unattempted') return prev;
      return {
        ...prev,
        userInput: raw,
        status: isCorrect ? 'correct' : 'incorrect',
        attempts: 1,
        needsDrill: !isCorrect,
        inErrorBank: !isCorrect || prev.inErrorBank,
      };
    });

    if (!isCorrect) {
      setSolutionOpen(true);
    }
  };

  // 2. Multiple-choice explicit two-step submit (select -> lock on Submit Answer)
  const handleSubmitMcq = () => {
    if (isSubmitted || draftMcq === undefined) return;
    const isCorrect = draftMcq === part.correctIndex;

    onUpdate((prev) => {
      if (prev.status !== 'unattempted') return prev;
      return {
        ...prev,
        selectedMcq: draftMcq,
        status: isCorrect ? 'correct' : 'incorrect',
        attempts: 1,
        needsDrill: !isCorrect,
        inErrorBank: !isCorrect || prev.inErrorBank,
      };
    });

    if (!isCorrect) {
      setSolutionOpen(true);
    }
  };

  // 3. Matching single-shot submit (requires all dropdowns chosen)
  const handleCheckMatching = () => {
    if (isSubmitted) return;
    const items = part.matchingItems ?? [];
    const ans = progress.matchingAnswers ?? {};
    if (!items.every((item) => Boolean(ans[item.id]))) return;

    const allCorrect = items.every((item) => ans[item.id] === item.correctOptionId);
    onUpdate((prev) => {
      if (prev.status !== 'unattempted') return prev;
      return {
        ...prev,
        status: allCorrect ? 'correct' : 'incorrect',
        attempts: 1,
        needsDrill: !allCorrect,
        inErrorBank: !allCorrect || prev.inErrorBank,
      };
    });

    if (!allCorrect) {
      setSolutionOpen(true);
    }
  };

  // 4. FRQ Written Response Lock -> Self-Grade Lock
  const handleLockFrqWrittenResponse = () => {
    if (isFrqWrittenLocked) return;
    const text = (progress.scratchpad ?? '').trim();
    if (!text) return;

    onUpdate((prev) => ({
      ...prev,
      scratchpad: text,
      frqSubmitted: true,
    }));
  };

  const toggleDraftRubric = (id: string) => {
    if (isSubmitted) return;
    setDraftRubricIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleFinalizeFrqSelfGrade = (earnedAllOverride?: boolean) => {
    if (isSubmitted || !isFrqWrittenLocked) return;
    const totalItems = part.rubricItems?.length ?? 0;
    const finalChecked =
      earnedAllOverride === true
        ? (part.rubricItems ?? []).map((r) => r.id)
        : draftRubricIds;
    const allEarned =
      earnedAllOverride !== undefined
        ? earnedAllOverride
        : totalItems > 0 && finalChecked.length === totalItems;

    onUpdate((prev) => {
      if (prev.status !== 'unattempted') return prev;
      return {
        ...prev,
        frqSubmitted: true,
        checkedRubricIds: finalChecked,
        status: allEarned ? 'correct' : 'incorrect',
        attempts: 1,
        needsDrill: !allEarned,
        inErrorBank: !allEarned || prev.inErrorBank,
      };
    });

    setSolutionOpen(true);
  };

  const allMatchesChosen =
    part.inputType === 'matching' &&
    (part.matchingItems ?? []).every((it) =>
      Boolean((progress.matchingAnswers ?? {})[it.id])
    );

  return (
    <div
      className={`py-4 first:pt-0 last:pb-0 border-b last:border-b-0 border-slate-200/80 dark:border-slate-800 ${
        progress.status === 'incorrect'
          ? 'bg-rose-950/10 -mx-3 px-3 rounded-xl'
          : ''
      }`}
    >
      {/* Part Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-2">
          {part.label && (
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-500/30">
              {part.label}
            </span>
          )}
          {progress.status === 'correct' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" /> Correct
            </span>
          )}
          {progress.status === 'incorrect' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400">
              <XCircle className="w-4 h-4" /> Incorrect • Saved to Error Bank
            </span>
          )}
        </div>

        {isSubmitted && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <Lock className="w-3 h-3" /> Answer Locked
          </span>
        )}
      </div>

      {/* Prompt */}
      <MathText
        block
        className="text-sm sm:text-base text-slate-800 dark:text-slate-100 leading-relaxed mb-3.5"
        text={part.prompt}
      />

      {/* 1. Numeric / Algebraic / Equation Input */}
      {(part.inputType === 'numeric' ||
        part.inputType === 'algebraic' ||
        part.inputType === 'equation') && (
        <form onSubmit={handleCheckInput} className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <input
              type="text"
              value={progress.userInput ?? ''}
              disabled={isSubmitted}
              readOnly={isSubmitted}
              onChange={(e) => {
                if (isSubmitted) return;
                const val = e.target.value;
                onUpdate((prev) =>
                  prev.status !== 'unattempted' ? prev : { ...prev, userInput: val }
                );
              }}
              placeholder={part.placeholder ?? 'Type your answer...'}
              className={`w-full px-3.5 py-2.5 rounded-xl font-mono text-sm border-2 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none transition ${
                progress.status === 'correct'
                  ? 'border-emerald-500 ring-2 ring-emerald-500/15 opacity-90 cursor-not-allowed'
                  : progress.status === 'incorrect'
                  ? 'border-rose-500 ring-2 ring-rose-500/15 opacity-90 cursor-not-allowed'
                  : 'border-slate-300 dark:border-slate-700 focus:border-indigo-500'
              }`}
            />
          </div>
          {part.unitLabel && (
            <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700">
              {part.unitLabel}
            </span>
          )}
          {!isSubmitted && (
            <button
              type="submit"
              disabled={!(progress.userInput ?? '').trim()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              Submit Answer
            </button>
          )}
        </form>
      )}

      {/* 2. Multiple Choice Input */}
      {part.inputType === 'mcq' && part.options && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5">
            {part.options.map((opt, idx) => {
              const activeChoice = isSubmitted ? progress.selectedMcq : draftMcq;
              const isSelected = activeChoice === idx;
              const isRightOption = idx === part.correctIndex;

              let cardCls =
                'bg-slate-50/80 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100';
              if (isSubmitted) {
                if (isRightOption) {
                  cardCls =
                    'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-500 text-emerald-950 dark:text-emerald-100 cursor-default';
                } else if (isSelected) {
                  cardCls =
                    'bg-rose-50/90 dark:bg-rose-950/50 border-rose-500 text-rose-950 dark:text-rose-100 cursor-default';
                } else {
                  cardCls =
                    'bg-slate-50/50 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400 opacity-75 cursor-default';
                }
              } else if (isSelected) {
                cardCls =
                  'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 ring-2 ring-indigo-500/20 text-indigo-950 dark:text-white';
              }

              return (
                <div key={opt.label} className="space-y-1">
                  <button
                    type="button"
                    disabled={isSubmitted}
                    onClick={() => {
                      if (!isSubmitted) setDraftMcq(idx);
                    }}
                    className={`math-option w-full text-left px-3.5 py-3 rounded-xl border-2 transition flex items-center gap-3 ${cardCls}`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center flex-shrink-0 border ${
                        isSubmitted && isRightOption
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : isSubmitted && isSelected
                          ? 'bg-rose-600 text-white border-rose-600'
                          : !isSubmitted && isSelected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {opt.label}
                    </span>
                    <div className="flex-1 min-w-0 overflow-x-auto py-0.5 text-sm sm:text-base">
                      <MathText text={opt.text} />
                    </div>
                  </button>

                  {isSubmitted && (isSelected || isRightOption) && (
                    <div
                      className={`ml-10 text-xs px-3 py-1.5 rounded-lg ${
                        isRightOption
                          ? 'bg-emerald-100/70 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-100/70 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      <MathText text={opt.explanation} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!isSubmitted && (
            <button
              type="button"
              disabled={draftMcq === undefined}
              onClick={handleSubmitMcq}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              Submit Answer
            </button>
          )}
        </div>
      )}

      {/* 3. Matching Input */}
      {part.inputType === 'matching' && part.matchingItems && part.matchingChoices && (
        <div className="space-y-3">
          {part.matchingItems.map((item) => {
            const chosen = progress.matchingAnswers?.[item.id] ?? '';
            const rowRight = chosen === item.correctOptionId;

            return (
              <div
                key={item.id}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  isSubmitted
                    ? rowRight
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-400/70'
                      : 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-400/70'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80'
                }`}
              >
                <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 font-medium">
                  {item.prompt}
                  {isSubmitted && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {item.explanation}
                    </div>
                  )}
                </div>
                <select
                  aria-label={item.prompt}
                  value={chosen}
                  disabled={isSubmitted}
                  onChange={(e) => {
                    if (isSubmitted) return;
                    const val = e.target.value;
                    onUpdate((prev) =>
                      prev.status !== 'unattempted'
                        ? prev
                        : {
                            ...prev,
                            matchingAnswers: {
                              ...(prev.matchingAnswers ?? {}),
                              [item.id]: val,
                            },
                          }
                    );
                  }}
                  className="px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white sm:w-64 flex-shrink-0 disabled:opacity-80 disabled:cursor-not-allowed"
                >
                  <option value="">Select match...</option>
                  {part.matchingChoices!.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
          {!isSubmitted && (
            <button
              type="button"
              disabled={!allMatchesChosen}
              onClick={handleCheckMatching}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              Submit All Matches
            </button>
          )}
        </div>
      )}

      {/* 4. FRQ Justification Scratchpad & Rubric Self-Grader (Locked After Initial Submit) */}
      {part.inputType === 'frq-rubric' && (
        <div className="space-y-3">
          <textarea
            rows={3}
            value={progress.scratchpad ?? ''}
            disabled={isFrqWrittenLocked}
            readOnly={isFrqWrittenLocked}
            onChange={(e) => {
              if (isFrqWrittenLocked) return;
              const val = e.target.value;
              onUpdate((prev) =>
                prev.frqSubmitted || prev.status !== 'unattempted'
                  ? prev
                  : { ...prev, scratchpad: val }
              );
            }}
            placeholder="Write your complete AP-style response here before submitting..."
            className={`w-full p-3.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 ${
              isFrqWrittenLocked ? 'opacity-85 cursor-not-allowed' : ''
            }`}
          />

          {!isFrqWrittenLocked ? (
            <button
              type="button"
              disabled={!(progress.scratchpad ?? '').trim()}
              onClick={handleLockFrqWrittenResponse}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              Submit Written Response
            </button>
          ) : (
            part.rubricItems && (
              <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/60 p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Official AP Scoring Rubric — Compare Against Your Locked Response Above:
                </div>
                <div className="space-y-2">
                  {part.rubricItems.map((ri) => {
                    const activeList = isSubmitted
                      ? progress.checkedRubricIds ?? []
                      : draftRubricIds;
                    const isChecked = activeList.includes(ri.id);
                    return (
                      <label
                        key={ri.id}
                        className={`flex items-start gap-3 p-2.5 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-emerald-200 dark:border-slate-800 ${
                          isSubmitted ? 'cursor-default' : 'cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={isSubmitted}
                          checked={isChecked}
                          onChange={() => toggleDraftRubric(ri.id)}
                          className="mt-0.5 accent-emerald-600 w-4 h-4 rounded"
                        />
                        <span className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            +{ri.points} pt:{' '}
                          </strong>
                          {ri.criterion}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {part.modelResponse && (
                  <div className="pt-2 border-t border-emerald-200/80 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                    <div className="font-bold text-emerald-800 dark:text-emerald-300 mb-1">
                      Full-Credit Model Response:
                    </div>
                    <MathText block text={part.modelResponse} />
                  </div>
                )}

                {!isSubmitted && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleFinalizeFrqSelfGrade()}
                      className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-500 transition"
                    >
                      Confirm Rubric Score ({draftRubricIds.length}/{part.rubricItems.length} pts)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFinalizeFrqSelfGrade(true)}
                      className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 transition"
                    >
                      Earned All Points ✅
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFinalizeFrqSelfGrade(false)}
                      className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-500 transition"
                    >
                      Missed Point(s) → Add to Error Bank ❌
                    </button>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* Step-by-Step Guide (Strictly Gated Until After Initial Answer Submission — Zero Hints!) */}
      <div className="mt-3.5">
        {!isSubmitted ? (
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500 font-medium">
            <Lock className="w-3.5 h-3.5" />
            <span>Submit your answer above to unlock the Step-by-Step Guide.</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setSolutionOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 border border-indigo-200 dark:border-indigo-700/60 px-3.5 py-2 rounded-xl transition"
            >
              <BookOpenCheck className="w-4 h-4" />
              <span>
                {solutionOpen
                  ? 'Hide Step-by-Step Guide'
                  : 'Read Step-by-Step Guide'}
              </span>
              {solutionOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {solutionOpen && (
              <div className="p-4 rounded-xl bg-slate-100/90 dark:bg-slate-950/90 border-l-4 border-l-indigo-600 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                <div className="font-bold text-indigo-700 dark:text-indigo-400 text-xs uppercase tracking-wider mb-2">
                  Official Step-by-Step Guide
                </div>
                <MathText block text={part.solution} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const ProblemCard: React.FC<ProblemCardProps> = ({
  problem,
  sourceModuleLabel,
  getPartProgress,
  onUpdatePart,
}) => {
  const partProgresses = problem.parts.map((pt) => getPartProgress(problem.id, pt.partId));
  const completedCount = partProgresses.filter((p) => p.status === 'correct').length;
  const hasAnyError = partProgresses.some(
    (p) => p.status === 'incorrect' || p.inErrorBank
  );
  const allPartsSubmitted = partProgresses.every((p) => p.status !== 'unattempted');
  const allComplete = completedCount === problem.parts.length;
  const anyFlagged = partProgresses.some((p) => p.flagged);

  const toggleFlagAll = () => {
    const nextFlag = !anyFlagged;
    problem.parts.forEach((pt) => {
      onUpdatePart(problem.id, pt.partId, (prev) => ({ ...prev, flagged: nextFlag }));
    });
  };

  return (
    <article
      className={`rounded-2xl bg-white dark:bg-slate-900 border shadow-sm overflow-hidden transition ${
        hasAnyError
          ? 'border-rose-400/80 dark:border-rose-500/50'
          : allComplete
          ? 'border-emerald-400/80 dark:border-emerald-500/50'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {/* Card Header */}
      <div className="px-5 py-4 bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {sourceModuleLabel && (
            <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-700/50 text-xs font-extrabold">
              {sourceModuleLabel}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold">
            {problem.badge}
          </span>

          {/* Calculator Policy Badge */}
          {problem.calculator === 'allowed' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300 border border-sky-200 dark:border-sky-700/50 text-xs font-bold">
              <Calculator className="w-3.5 h-3.5" /> Calculator Allowed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800/90 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-semibold">
              Non-Calculator
            </span>
          )}

          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
            {problem.title}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-full ${
              hasAnyError
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                : allComplete
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {completedCount} / {problem.parts.length} Correct
          </span>
          <button
            type="button"
            onClick={toggleFlagAll}
            title={anyFlagged ? 'Remove Bookmark' : 'Bookmark for Review'}
            className={`p-1.5 rounded-lg border transition ${
              anyFlagged
                ? 'bg-amber-100 border-amber-300 text-amber-700 dark:bg-amber-950/80 dark:border-amber-600 dark:text-amber-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white'
            }`}
          >
            <Bookmark className="w-4 h-4" fill={anyFlagged ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-5 sm:p-6">
        {/* Shared Problem Stem */}
        <MathText
          block
          className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed mb-4"
          text={problem.stem}
        />

        {/* Interactive Diagram if present */}
        {problem.visual && <VisualDiagram id={problem.visual} />}

        {/* Sub-parts */}
        <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800">
          {problem.parts.map((pt) => (
            <PartRow
              key={pt.partId}
              problemId={problem.id}
              part={pt}
              progress={getPartProgress(problem.id, pt.partId)}
              onUpdate={(updater) => onUpdatePart(problem.id, pt.partId, updater)}
            />
          ))}
        </div>

        {/* AP Exam Pitfall Callout — Shown ONLY after all parts on the card have been submitted (never acts as a pre-submit hint!) */}
        {allPartsSubmitted && problem.watchOut && (
          <div className="mt-5 p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-xs sm:text-sm text-rose-950 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-bold uppercase tracking-wider text-xs text-rose-700 dark:text-rose-300 mr-1.5">
                Key AP Takeaway / Watch Out:
              </span>
              <MathText text={problem.watchOut} />
            </div>
          </div>
        )}
      </div>
    </article>
  );
};
