import { Fragment } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FlaskConical } from 'lucide-react';
import { usePlant } from '@/store/plantStore';
import { Button, Card, PageHeader } from '@/components/common/ui';
import { stateVisual } from '@/utils/stateVisual';
import { EQUIPMENT } from '@sim/plant/config';
import { CHAPTERS, LESSONS, type Lesson } from './lessons';
import { useLearn } from './learnStore';

const NAME = Object.fromEntries(EQUIPMENT.map((e) => [e.id, e.name]));

/** What flows through the plant, in order. */
const FLOWS: { title: string; note: string; chain: string[] }[] = [
  {
    title: 'Power',
    note: 'Grid power is lowered to 400 V and shared by every machine.',
    chain: ['GRID-01', 'TX-01', 'CB-01', 'BUS-01', 'MCC-01'],
  },
  {
    title: 'Products',
    note: 'The drive turns the motor, the motor moves the belt, and good units are counted.',
    chain: ['VFD-101', 'M-101', 'CV-101', 'DV-101', 'PE-102'],
  },
  {
    title: 'Water',
    note: 'A pump fills the process tank while a valve controls how fast.',
    chain: ['XV-200', 'T-201', 'P-201', 'XV-201', 'T-202'],
  },
  {
    title: 'Heat',
    note: 'The vessel makes its own heat, and cooling water carries it away to the tower.',
    chain: ['TK-301', 'TCV-301', 'P-401', 'CT-401'],
  },
  {
    title: 'Air',
    note: 'Compressed air moves the arm that removes rejects.',
    chain: ['C-401', 'R-401', 'DV-101'],
  },
];

function FlowNode({ id }: { id: string }) {
  const select = usePlant((s) => s.select);
  const state = usePlant((s) => s.snapshot?.equipment[id]?.state);
  const v = stateVisual(state, { breaker: id === 'CB-01' });
  return (
    <button
      type="button"
      onClick={() => select(id)}
      className="rounded-md border border-line-2 bg-panel-2 px-2.5 py-1.5 text-left hover:border-select"
    >
      <span className="flex items-center gap-1.5 font-mono text-xs font-semibold">
        <span aria-hidden="true" style={{ color: v.css }}>
          {v.glyph}
        </span>
        {id}
        <span className="sr-only">, {v.label}</span>
      </span>
      <span className="block text-[11px] text-muted">{NAME[id]}</span>
    </button>
  );
}

function PlantFlows() {
  return (
    <Card title="How the plant fits together">
      <p className="mb-4 max-w-[70ch] text-[13px] text-muted">
        Each row shows how something moves through the plant, from left to right. Select an item to see its live values.
      </p>
      <dl className="flex flex-col gap-4">
        {FLOWS.map((f) => (
          <div key={f.title} className="grid gap-2 lg:grid-cols-[220px_1fr] lg:items-center">
            <dt>
              <span className="text-[13px] font-semibold">{f.title}</span>
              <span className="block text-xs text-muted">{f.note}</span>
            </dt>
            <dd className="flex flex-wrap items-center gap-1.5">
              {f.chain.map((id, i) => (
                <Fragment key={id}>
                  {i > 0 && <ArrowRight size={14} aria-hidden="true" className="text-faint" />}
                  <FlowNode id={id} />
                </Fragment>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function LessonRow({ lesson }: { lesson: Lesson }) {
  const navigate = useNavigate();
  const done = useLearn((s) => s.done.includes(lesson.id));
  const step = useLearn((s) => s.step[lesson.id] ?? 0);
  const restart = useLearn((s) => s.restart);
  const started = step > 0;
  const status = done && !started ? 'Finished' : started ? 'In progress' : `${lesson.steps.length} steps`;
  return (
    <li className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
      <span className="flex w-6 shrink-0 justify-center font-mono text-[13px] text-muted">
        {done ? <CheckCircle2 size={18} aria-hidden="true" className="text-run" /> : LESSONS.indexOf(lesson) + 1}
      </span>
      <div className="min-w-0 flex-1">
        <Link to={`/learn/${lesson.id}`} className="text-[13px] font-semibold hover:underline">
          {lesson.title}
        </Link>
        <p className="text-xs text-muted">{lesson.goal}</p>
      </div>
      <span className="hidden shrink-0 text-xs text-muted sm:block">{status}</span>
      <Button
        size="sm"
        aria-label={`${started ? 'Continue' : done ? 'Repeat' : 'Start'} ${lesson.title}`}
        onClick={() => {
          if (!started) restart(lesson.id);
          navigate(`/learn/${lesson.id}`);
        }}
      >
        {started ? 'Continue' : done ? 'Repeat' : 'Start'}
      </Button>
    </li>
  );
}

export default function LearnPage() {
  const done = useLearn((s) => s.done);
  const next = useLearn((s) => LESSONS.find((l) => l.id === s.active) ?? LESSONS.find((l) => !s.done.includes(l.id)));
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Learn"
        subtitle="Learn how the plant works and how to use this platform, one step at a time, on the live simulation."
      >
        {next && (
          <Button tone="select" onClick={() => navigate(`/learn/${next.id}`)}>
            {done.length ? 'Continue' : 'Start'}: {next.title}
          </Button>
        )}
      </PageHeader>
      <div className="flex items-center gap-3">
        <progress
          value={done.length}
          max={LESSONS.length}
          aria-label="Lessons finished"
          className="h-2 w-full max-w-sm overflow-hidden rounded-full [&::-moz-progress-bar]:bg-run [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-run"
        />
        <span className="tabular shrink-0 text-xs text-muted">
          {done.length} of {LESSONS.length} lessons finished
        </span>
      </div>
      <PlantFlows />
      {CHAPTERS.map((c) => (
        <Card key={c.id} title={c.title}>
          <p className="-mt-2 mb-2 max-w-[70ch] text-[13px] text-muted">{c.summary}</p>
          <ul>
            {c.lessons.map((l) => (
              <LessonRow key={l.id} lesson={l} />
            ))}
          </ul>
        </Card>
      ))}
      <Link to="/lab" className="inline-flex items-center gap-2 self-start text-[13px] text-link hover:underline">
        <FlaskConical size={15} aria-hidden="true" /> Already know the plant? Go straight to the Simulation Lab
      </Link>
    </div>
  );
}
