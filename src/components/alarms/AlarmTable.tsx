import type { Alarm, PlantEvent } from '@/types/contracts';
import { usePermissions, usePlant } from '@/store/plantStore';
import { PRIORITY_CSS, PRIORITY_GLYPH } from '@/utils/stateVisual';
import { fmtNum, fmtSimTime } from '@/utils/format';
import { Button, EmptyState } from '@/components/common/ui';

const STATE_LABEL: Record<Alarm['state'], string> = {
  ACTIVE_UNACK: 'Active · unacked',
  ACTIVE_ACK: 'Active · acked',
  CLEARED_UNACK: 'Cleared · unacked',
  CLEARED_ACK: 'Cleared · acked',
};

export function AlarmTable({ alarms, compact, readOnly }: { alarms: Alarm[]; compact?: boolean; readOnly?: boolean }) {
  const send = usePlant((s) => s.send);
  const select = usePlant((s) => s.select);
  const perm = usePermissions();
  if (!alarms.length) return <EmptyState>No alarms. Alarms are raised by process and protection logic in the engine.</EmptyState>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="px-2 py-1.5 font-medium">Priority</th>
            <th className="font-medium">Raised</th>
            {!compact && <th className="font-medium">ID</th>}
            <th className="font-medium">Source</th>
            <th className="font-medium">Alarm</th>
            {!compact && <th className="font-medium">Value / limit</th>}
            <th className="font-medium">State</th>
            {!compact && <th className="font-medium">Cleared</th>}
            <th className="font-medium">Ack</th>
          </tr>
        </thead>
        <tbody>
          {alarms.map((a) => {
            const unackActive = a.state === 'ACTIVE_UNACK';
            return (
              <tr key={`${a.id}@${a.raisedAt}`} className="border-t border-line-soft" style={{ background: unackActive ? 'var(--color-alarm-row)' : undefined }}>
                <td className="px-2 py-1.5 font-bold" style={{ color: PRIORITY_CSS[a.priority] }}>
                  <span className={unackActive ? 'alarm-blink' : ''} aria-hidden="true">
                    {PRIORITY_GLYPH[a.priority]}
                  </span>{' '}
                  {a.priority}
                </td>
                <td className="font-mono">{fmtSimTime(a.raisedAt)}</td>
                {!compact && <td className="font-mono text-muted">{a.id}</td>}
                <td>
                  <button type="button" className="font-mono text-link hover:underline" onClick={() => select(a.equipmentId)}>
                    {a.equipmentId}
                  </button>
                </td>
                <td title={a.description}>{a.name}</td>
                {!compact && (
                  <td className="font-mono text-muted">
                    {a.value !== null ? `${fmtNum(a.value, 1)} / ${fmtNum(a.threshold ?? NaN, 1)} ${a.unit}` : '—'}
                  </td>
                )}
                <td className={a.state.startsWith('ACTIVE') ? 'text-ink' : 'text-muted'}>{STATE_LABEL[a.state]}</td>
                {!compact && <td className="font-mono text-muted">{a.clearedAt !== undefined ? fmtSimTime(a.clearedAt) : ''}</td>}
                <td>
                  {!readOnly && (a.state === 'ACTIVE_UNACK' || a.state === 'CLEARED_UNACK') ? (
                    <Button size="sm" tone="select" disabled={!perm.operate} onClick={() => void send(a.equipmentId, 'ACK_ALARM', a.id)}>
                      Acknowledge
                    </Button>
                  ) : (
                    <span className="text-muted">{a.ackedBy ? `${a.ackedBy} ${fmtSimTime(a.ackedAt ?? 0)}` : ''}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const EVENT_COLOR: Record<PlantEvent['type'], string> = {
  EQUIPMENT: 'var(--color-muted)',
  COMMAND: 'var(--color-link)',
  ALARM: 'var(--color-med)',
  FAULT: 'var(--color-fault)',
  INTERLOCK: 'var(--color-warn)',
  PROTECTION: 'var(--color-high)',
  SIMULATION: 'var(--color-sim-event)',
};

export function EventTimeline({ events, limit = 50 }: { events: PlantEvent[]; limit?: number }) {
  if (!events.length) return <EmptyState>No events yet.</EmptyState>;
  return (
    <ol className="flex flex-col">
      {events.slice(0, limit).map((e) => (
        <li key={`${e.id}@${e.simTime}`} className="flex gap-3 border-b border-line-soft py-1.5 text-xs">
          <span className="shrink-0 font-mono text-faint">{fmtSimTime(e.simTime)}</span>
          <span className="w-20 shrink-0 font-semibold" style={{ color: EVENT_COLOR[e.type] }}>
            {e.type}
          </span>
          <span className="min-w-0 flex-1">
            {e.message}
            {e.user && <span className="text-faint"> · {e.user}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
