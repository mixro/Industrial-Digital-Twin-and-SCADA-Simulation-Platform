import { useState } from 'react';
import type { CommandType } from '@/types/contracts';
import { usePlant } from '@/store/plantStore';
import { Button, ConfirmDialog } from './ui';

/**
 * Sends a command to the engine, shows a pending state and surfaces accept/reject (via toast).
 * Disruptive commands pass `confirm` to require a confirmation dialog first.
 */
export function CommandButton({
  target,
  type,
  value,
  children,
  tone,
  size,
  confirm,
  disabled,
}: {
  target: string;
  type: CommandType;
  value?: number | string | boolean;
  children: React.ReactNode;
  tone?: Parameters<typeof Button>[0]['tone'];
  size?: 'sm' | 'md';
  confirm?: { title: string; body: string };
  disabled?: boolean;
}) {
  const send = usePlant((s) => s.send);
  const [pending, setPending] = useState(false);
  const [asking, setAsking] = useState(false);
  const run = async () => {
    setAsking(false);
    setPending(true);
    try {
      await send(target, type, value);
    } finally {
      setPending(false);
    }
  };
  return (
    <>
      <Button tone={tone} size={size} disabled={disabled || pending} aria-busy={pending} onClick={() => (confirm ? setAsking(true) : void run())}>
        {pending ? '…' : children}
      </Button>
      {confirm && <ConfirmDialog open={asking} title={confirm.title} body={confirm.body} onConfirm={() => void run()} onCancel={() => setAsking(false)} />}
    </>
  );
}
