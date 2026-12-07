import { useEffect, useMemo, useState } from 'react';
import type { AlarmPriority, DepartmentId, EventType } from '@/types/contracts';
import { usePermissions, usePlant } from '@/store/plantStore';
import { Button, Card, PageHeader, Pill } from '@/components/common/ui';
import { AlarmTable, EventTimeline } from '@/components/alarms/AlarmTable';
import { loadHistory, SESSION_ID, type StoredAlarm, type StoredEvent } from '@/services/persistence/historyDb';
import { DEPT_LABEL } from '@/app/router/routes';
import { downloadText, fmtSimTime } from '@/utils/format';

const PRIS: (AlarmPriority | 'All')[] = ['All', 'Critical', 'High', 'Medium', 'Low'];
const DEPTS: (DepartmentId | 'all')[] = ['all', 'electrical', 'motors', 'fluid', 'production', 'instrumentation'];
const TYPES: (EventType | 'ALL')[] = ['ALL', 'ALARM', 'COMMAND', 'EQUIPMENT', 'INTERLOCK', 'PROTECTION', 'FAULT', 'SIMULATION'];

export default function AlarmsPage() {
  const snap = usePlant((s) => s.snapshot);
  const send = usePlant((s) => s.send);
  const perm = usePermissions();
  const [tab, setTab] = useState<'active' | 'history' | 'events'>('active');
  const [pri, setPri] = useState<AlarmPriority | 'All'>('All');
  const [dept, setDept] = useState<DepartmentId | 'all'>('all');
  const [text, setText] = useState('');
  const [evType, setEvType] = useState<EventType | 'ALL'>('ALL');
  const [stored, setStored] = useState<{ events: StoredEvent[]; alarms: StoredAlarm[] }>({ events: [], alarms: [] });

  useEffect(() => {
    if (tab !== 'active') void loadHistory().then(setStored);
  }, [tab]);

  const match = (a: { priority: AlarmPriority; department: DepartmentId; equipmentId: string; name: string }) =>
    (pri === 'All' || a.priority === pri) && (dept === 'all' || a.department === dept) && (!text || `${a.equipmentId} ${a.name}`.toLowerCase().includes(text.toLowerCase()));

  const active = useMemo(() => (snap?.alarms ?? []).filter((a) => a.state !== 'CLEARED_ACK').filter(match), [snap, pri, dept, text]); // eslint-disable-line react-hooks/exhaustive-deps
  const history = useMemo(() => {
    const m = new Map<string, StoredAlarm>();
    for (const a of stored.alarms) m.set(a.key2, a);
    return [...m.values()].filter(match).sort((a, b) => (a.sessionId === b.sessionId ? b.raisedAt - a.raisedAt : b.sessionId.localeCompare(a.sessionId)));
  }, [stored, pri, dept, text]); // eslint-disable-line react-hooks/exhaustive-deps
  const events = useMemo(() => {
    const live = snap?.events ?? [];
    const list = tab === 'events' ? live : [];
    return list.filter((e) => (evType === 'ALL' || e.type === evType) && (!text || `${e.equipmentId ?? ''} ${e.message}`.toLowerCase().includes(text.toLowerCase())));
  }, [snap, tab, evType, text]);

  const exportCsv = () => {
    const rows = [['session', 'id', 'priority', 'equipment', 'name', 'raised', 'cleared', 'state', 'acked_by'].join(',')];
    for (const a of history) rows.push([a.sessionId, a.id, a.priority, a.equipmentId, `"${a.name}"`, fmtSimTime(a.raisedAt), a.clearedAt !== undefined ? fmtSimTime(a.clearedAt) : '', a.state, a.ackedBy ?? ''].join(','));
    downloadText('alarm-history.csv', rows.join('\n'), 'text/csv');
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Alarms & Events" subtitle="Alarms come from process and protection logic in the engine, with deadband, on/off delays and acknowledgement.">
        <Button tone="select" disabled={!perm.operate || !active.some((a) => a.state.endsWith('UNACK'))} onClick={() => void send('PLANT', 'ACK_ALL')}>
          Acknowledge all
        </Button>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        {(['active', 'history', 'events'] as const).map((t) => (
          <Pill key={t} active={tab === t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t === 'active' ? `Active (${(snap?.alarms ?? []).filter((a) => a.state !== 'CLEARED_ACK').length})` : t === 'history' ? 'Alarm history' : 'Event log'}
          </Pill>
        ))}
        <input
          type="search"
          placeholder="Filter by equipment or text"
          aria-label="Filter by equipment or text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="ml-auto w-64 rounded-md border border-line-2 bg-panel-2 px-2.5 py-1.5 text-xs"
        />
      </div>
      {tab !== 'events' ? (
        <div className="flex flex-wrap gap-2">
          {PRIS.map((p) => (
            <Pill key={p} active={pri === p} onClick={() => setPri(p)}>
              {p}
            </Pill>
          ))}
          <span className="mx-1 w-px bg-line" />
          {DEPTS.map((d) => (
            <Pill key={d} active={dept === d} onClick={() => setDept(d)}>
              {d === 'all' ? 'All departments' : DEPT_LABEL[d]}
            </Pill>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <Pill key={t} active={evType === t} onClick={() => setEvType(t)}>
              {t === 'ALL' ? 'All types' : t}
            </Pill>
          ))}
        </div>
      )}
      {tab === 'active' && (
        <Card>
          <AlarmTable alarms={active} />
        </Card>
      )}
      {tab === 'history' && (
        <Card title={`Alarm history (${history.length}) · stored in this browser`} actions={<Button size="sm" onClick={exportCsv}>Export CSV</Button>}>
          <p className="mb-2 text-xs text-muted">Current session {SESSION_ID}. Earlier sessions are kept until cleared in System Settings.</p>
          <AlarmTable alarms={history} readOnly />
        </Card>
      )}
      {tab === 'events' && (
        <Card title={`Event log (${events.length})`}>
          <EventTimeline events={events} limit={200} />
        </Card>
      )}
    </div>
  );
}
