import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronUp, GraduationCap, X } from 'lucide-react';
import { usePlant } from '@/store/plantStore';
import { Button } from '@/components/common/ui';
import { lessonById } from './lessons';
import { taskKey, useLearn } from './learnStore';
import { StepContent } from './StepContent';

const onLearnPages = (path: string) => path === '/learn' || path.startsWith('/learn/');

/** Ticks off the current step's task when the live plant (or the page you are on) shows it happened. */
export function LearnTracker() {
  const { pathname } = useLocation();
  const lesson = useLearn((s) => lessonById(s.active ?? undefined));
  const index = useLearn((s) => (s.active ? (s.step[s.active] ?? 0) : 0));
  const task = lesson?.steps[index]?.task;
  const key = lesson ? taskKey(lesson.id, index) : '';
  const waiting = useLearn((s) => !!task && !s.tasks[key]);
  const done = usePlant(
    (s) =>
      waiting &&
      !!task &&
      s.status === 'connected' &&
      !!s.snapshot &&
      task.check({ snap: s.snapshot, path: pathname, selected: s.selected, role: s.user.role }),
  );
  useEffect(() => {
    if (done) useLearn.getState().completeTask(key);
  }, [done, key]);
  return null;
}

/** The lesson being followed, docked under every page except Learn itself. */
export function LearnCoach({ desktop }: { desktop: boolean }) {
  const { pathname } = useLocation();
  const lesson = useLearn((s) => lessonById(s.active ?? undefined));
  const index = useLearn((s) => (s.active ? (s.step[s.active] ?? 0) : 0));
  const taskDone = useLearn((s) => !!lesson && !!s.tasks[taskKey(lesson.id, index)]);
  const goTo = useLearn((s) => s.goTo);
  const close = useLearn((s) => s.close);
  const selected = usePlant((s) => s.selected);
  const [small, setSmall] = useState(false);

  // On a phone the inspector needs the room.
  useEffect(() => {
    if (selected && !desktop) setSmall(true);
  }, [selected, desktop]);

  if (!lesson || onLearnPages(pathname)) return null;
  const step = lesson.steps[index];
  const lessonLink = `/learn/${lesson.id}`;
  return (
    <aside aria-label="Lesson guide" className="shrink-0 border-t-2 border-select bg-chrome px-4 py-2.5">
      <div className="flex items-center gap-2">
        <GraduationCap size={16} aria-hidden="true" className="shrink-0 text-select" />
        <div className="min-w-0 flex-1">
          <Link to={lessonLink} className="block truncate text-[11px] text-muted hover:underline">
            {lesson.title} · {step ? `step ${index + 1} of ${lesson.steps.length}` : 'question'}
          </Link>
          <div className="flex items-center gap-1.5 text-[13px] font-semibold">
            <span className="truncate">{step ? step.title : 'One question to finish'}</span>
            {taskDone && <CheckCircle2 size={14} aria-label="Task done" className="shrink-0 text-run" />}
          </div>
        </div>
        {step && index > 0 && (
          <Button size="sm" onClick={() => goTo(lesson.id, index - 1)}>
            Back
          </Button>
        )}
        {step && index < lesson.steps.length - 1 && (
          <Button
            size="sm"
            tone={taskDone || !step.task ? 'select' : 'default'}
            onClick={() => goTo(lesson.id, index + 1)}
          >
            Next
          </Button>
        )}
        {(!step || index === lesson.steps.length - 1) && (
          <Link
            to={lessonLink}
            onClick={() => goTo(lesson.id, lesson.steps.length)}
            className="rounded-md border border-select bg-select-bg px-2.5 py-1 text-xs font-medium"
          >
            Question
          </Link>
        )}
        {step && (
          <button
            type="button"
            aria-expanded={!small}
            aria-label={small ? 'Show lesson text' : 'Hide lesson text'}
            onClick={() => setSmall(!small)}
            className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink"
          >
            {small ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        )}
        <button
          type="button"
          aria-label="Close lesson guide"
          title="Close lesson guide"
          onClick={close}
          className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink"
        >
          <X size={16} />
        </button>
      </div>
      {step && !small && (
        <div className="mt-2 max-h-[34vh] overflow-y-auto">
          <StepContent key={`${lesson.id}:${index}`} lesson={lesson} index={index} compact />
        </div>
      )}
      {step?.task && small && (
        <p className="mt-1 text-xs text-muted">
          {taskDone ? 'Task done: ' : 'Your task: '}
          {step.task.text}
        </p>
      )}
    </aside>
  );
}
