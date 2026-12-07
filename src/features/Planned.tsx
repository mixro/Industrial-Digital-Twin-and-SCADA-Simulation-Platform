import { PageHeader, Card } from '@/components/common/ui';

export function PlannedPage({ title, phase, items }: { title: string; phase: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={title} subtitle={`Planned for ${phase}. No model runs behind this page yet, so it shows no values.`} />
      <Card title="What this page will contain">
        <ul className="list-disc pl-5 text-[13px] leading-7 text-muted">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
