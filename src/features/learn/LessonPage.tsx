import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { Button, Card, EmptyState, PageHeader } from '@/components/common/ui';
import { LESSONS, lessonById, type Lesson } from './lessons';
import { taskKey, useLearn } from './learnStore';
import { QuizContent, StepContent } from './StepContent';

function LessonView({ lesson }: { lesson: Lesson }) {
  const navigate = useNavigate();
  const index = useLearn((s) => s.step[lesson.id] ?? 0);
  const tasks = useLearn((s) => s.tasks);
  const goTo = useLearn((s) => s.goTo);
  const [answered, setAnswered] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const step = lesson.steps[index];
  const number = LESSONS.indexOf(lesson) + 1;
  const next = LESSONS[number];

  // Follow this lesson, so its guide stays visible when you go to another page.
  useEffect(() => useLearn.getState().open(lesson.id), [lesson.id]);

  // Move keyboard and screen-reader focus to the new step.
  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else heading.current?.focus();
  }, [index]);

  const finish = () => {
    useLearn.getState().finish(lesson.id);
    // Reopening a finished lesson starts at its first step.
    goTo(lesson.id, 0);
    navigate(next ? `/learn/${next.id}` : '/learn');
  };

  return (
    <div className="flex flex-col gap-4">
      <Link to="/learn" className="inline-flex items-center gap-1 self-start text-xs text-link hover:underline">
        <ArrowLeft size={13} aria-hidden="true" /> All lessons
      </Link>
      <PageHeader title={`${number}. ${lesson.title}`} subtitle={lesson.goal} />
      <div className="grid items-start gap-4 lg:grid-cols-[230px_1fr]">
        <nav aria-label="Lesson steps">
          <ol className="flex flex-col gap-0.5">
            {[...lesson.steps.map((s) => s.title), 'Question'].map((title, i) => {
              const done = !!tasks[taskKey(lesson.id, i)] || (i < index && !lesson.steps[i]?.task);
              return (
                <li key={title}>
                  <button
                    type="button"
                    aria-current={i === index ? 'step' : undefined}
                    onClick={() => goTo(lesson.id, i)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] ${i === index ? 'bg-active font-semibold text-ink' : 'text-nav-ink hover:bg-hover'}`}
                  >
                    <span className="flex w-4 shrink-0 justify-center font-mono text-xs text-muted">
                      {done ? (
                        <Check size={14} aria-label="Done" className="text-run" />
                      ) : i === lesson.steps.length ? (
                        '?'
                      ) : (
                        i + 1
                      )}
                    </span>
                    {title}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <Card
          title={
            <span ref={heading} tabIndex={-1} className="outline-none">
              {step ? step.title : 'Check what you learned'}
            </span>
          }
        >
          {step ? (
            <StepContent key={index} lesson={lesson} index={index} />
          ) : (
            <QuizContent lesson={lesson} onCorrect={() => setAnswered(true)} />
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <Button disabled={index === 0} onClick={() => goTo(lesson.id, index - 1)}>
              Back
            </Button>
            {step ? (
              <Button tone="select" onClick={() => goTo(lesson.id, index + 1)}>
                Next
              </Button>
            ) : (
              <Button tone="go" disabled={!answered} onClick={finish}>
                {next ? 'Finish and open next lesson' : 'Finish the course'}
              </Button>
            )}
            {step?.task && !tasks[taskKey(lesson.id, index)] && (
              <span className="text-xs text-muted">You can go on without doing the task and come back later.</span>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function LessonPage() {
  const { lessonId } = useParams();
  const lesson = lessonById(lessonId);
  if (!lesson) {
    return (
      <EmptyState>
        This lesson does not exist.{' '}
        <Link to="/learn" className="text-link hover:underline">
          See all lessons
        </Link>
      </EmptyState>
    );
  }
  return <LessonView key={lesson.id} lesson={lesson} />;
}
