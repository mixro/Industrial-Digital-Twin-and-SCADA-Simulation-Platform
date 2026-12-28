import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import { usePermissions, usePlant } from '@/store/plantStore';
import { Button, ConfirmDialog } from '@/components/common/ui';
import { MeasurementCard } from '@/components/measurement/MeasurementCard';
import { NAV } from '@/app/router/routes';
import { SCENARIO_BY_ID } from '@sim/scenarios/scenarios';
import { taskKey, useLearn } from './learnStore';
import type { Lesson, LessonStep, StepAction } from './lessons';

const pageLabel = (path: string) => NAV.find((n) => n.path === path)?.label ?? path;

function ActionButton({ action, disabled }: { action: StepAction; disabled: boolean }) {
  const control = usePlant((s) => s.control);
  const running = usePlant((s) => s.snapshot?.scenario?.status === 'RUNNING');
  const hasScenario = usePlant((s) => !!s.snapshot?.scenario);
  const [confirm, setConfirm] = useState(false);
  if (action.kind === 'scenario') {
    return (
      <Button
        tone="warn"
        size="sm"
        disabled={disabled || running}
        onClick={() => void control({ kind: 'START_SCENARIO', scenarioId: action.id })}
      >
        {running ? 'Scenario running' : `Start "${SCENARIO_BY_ID[action.id].name}"`}
      </Button>
    );
  }
  if (action.kind === 'clear-scenario') {
    return (
      <Button
        tone="go"
        size="sm"
        disabled={disabled || !hasScenario}
        onClick={() => void control({ kind: 'STOP_SCENARIO' })}
      >
        Stop scenario and clear its faults
      </Button>
    );
  }
  return (
    <>
      <Button tone="warn" size="sm" disabled={disabled} onClick={() => setConfirm(true)}>
        Reset the plant
      </Button>
      <ConfirmDialog
        open={confirm}
        title="Reset the plant to its baseline?"
        body="All equipment returns to normal production, faults are cleared and the simulation clock restarts. Your lesson progress and stored history are kept."
        confirmLabel="Reset simulation"
        onConfirm={() => {
          setConfirm(false);
          void control({ kind: 'RESET' });
        }}
        onCancel={() => setConfirm(false)}
      />
    </>
  );
}

function RoleHint({ needs }: { needs: NonNullable<LessonStep['needs']> }) {
  const perm = usePermissions();
  const setRole = usePlant((s) => s.setRole);
  if (needs === 'engineer' ? perm.engineer : perm.operate) return null;
  const role = needs === 'engineer' ? 'Simulation Engineer' : 'Operator';
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-warn bg-warn-bg px-3 py-2 text-xs">
      <span>This step needs the {role} role.</span>
      <Button size="sm" onClick={() => setRole(role)}>
        Switch to {role}
      </Button>
    </div>
  );
}

/** One lesson step: explanation, live values, shortcuts and the task. `compact` is used by the guide on other pages. */
export function StepContent({ lesson, index, compact = false }: { lesson: Lesson; index: number; compact?: boolean }) {
  const step = lesson.steps[index];
  const { pathname } = useLocation();
  const select = usePlant((s) => s.select);
  const perm = usePermissions();
  const taskDone = useLearn((s) => !!s.tasks[taskKey(lesson.id, index)]);
  const allowed = !step.needs || (step.needs === 'engineer' ? perm.engineer : perm.operate);
  return (
    <div className="flex flex-col gap-3">
      <div className={`flex max-w-[70ch] flex-col gap-2 leading-relaxed ${compact ? 'text-[13px]' : 'text-sm'}`}>
        {step.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      {step.tags && (
        <div className={`grid grid-cols-2 gap-2 ${compact ? 'sm:grid-cols-4' : 'md:grid-cols-4'}`}>
          {step.tags.map((t) => (
            <MeasurementCard key={t} tag={t} compact={compact} />
          ))}
        </div>
      )}
      {step.needs && !(taskDone && !allowed) && <RoleHint needs={step.needs} />}
      {step.task && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[13px] ${compact ? 'order-first' : ''} ${taskDone ? 'border-run bg-go-bg' : 'border-select bg-select-bg'}`}
        >
          {taskDone ? (
            <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-run" />
          ) : (
            <Circle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-select" />
          )}
          <span>
            <b>{taskDone ? 'Task done: ' : 'Your task: '}</b>
            {step.task.text}
          </span>
        </div>
      )}
      {(step.action || step.equipment || (step.page && step.page !== pathname)) && (
        <div className="flex flex-wrap items-center gap-2">
          {step.action && !(taskDone && !allowed) && <ActionButton action={step.action} disabled={!allowed} />}
          {step.page && step.page !== pathname && (
            <Link
              to={step.page}
              className="inline-flex items-center gap-1.5 rounded-md border border-line-2 bg-raised px-2.5 py-1 text-xs font-medium text-ink hover:bg-raised-hover"
            >
              Open {pageLabel(step.page)} <ArrowRight size={13} aria-hidden="true" />
            </Link>
          )}
          {step.equipment?.map((id) => (
            <Button key={id} size="sm" onClick={() => select(id)}>
              Inspect <span className="font-mono">{id}</span>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The question that ends a lesson. Any number of tries; the right answer unlocks Finish. */
export function QuizContent({ lesson, onCorrect }: { lesson: Lesson; onCorrect: () => void }) {
  const { question, options, answer, why } = lesson.quiz;
  const [picked, setPicked] = useState<number | null>(null);
  const correct = picked === answer;
  return (
    <fieldset className="flex max-w-[70ch] flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{question}</legend>
      {options.map((o, i) => (
        <label
          key={o}
          className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-[13px] ${picked === i ? (correct ? 'border-run bg-go-bg' : 'border-warn bg-warn-bg') : 'border-line-2 bg-panel-2 hover:border-select'}`}
        >
          <input
            type="radio"
            name={`quiz-${lesson.id}`}
            checked={picked === i}
            onChange={() => {
              setPicked(i);
              if (i === answer) onCorrect();
            }}
          />
          {o}
        </label>
      ))}
      <p role="status" className="min-h-5 text-[13px] text-muted">
        {picked !== null &&
          (correct ? (
            <>
              <b className="text-ink">Correct.</b> {why}
            </>
          ) : (
            'Not quite. Think it through and try again.'
          ))}
      </p>
    </fieldset>
  );
}
