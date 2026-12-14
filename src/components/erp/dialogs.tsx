import { ReactNode, useEffect, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { Button, inputClass } from './ui';

/**
 * In-app replacements for window.confirm / window.prompt.
 * Mount <DialogHost /> once (App.tsx), then call from anywhere:
 *
 *   confirmThen('Delete this task?', () => act.mutate(...));
 *   promptThen({ title: 'Reject quotation', label: 'Reason' }, (reason) => ...);
 */

type ConfirmOpts = { title?: string; message?: ReactNode; confirmLabel?: string; danger?: boolean };
type PromptOpts = { title: string; label?: string; placeholder?: string; required?: boolean; confirmLabel?: string; danger?: boolean; initial?: string };

type Request =
  | { kind: 'confirm'; opts: ConfirmOpts; resolve: (v: boolean) => void }
  | { kind: 'prompt'; opts: PromptOpts; resolve: (v: string | null) => void };

let push: ((r: Request) => void) | null = null;

const DANGER = /^(delete|remove|release|cancel|reject|reverse|void)/i;

export function confirmDialog(opts: ConfirmOpts | string): Promise<boolean> {
  const o: ConfirmOpts = typeof opts === 'string' ? { title: opts } : opts;
  if (o.danger === undefined && typeof o.title === 'string') o.danger = DANGER.test(o.title);
  return new Promise((resolve) => (push ? push({ kind: 'confirm', opts: o, resolve }) : resolve(window.confirm(String(o.title ?? '')))));
}

export function promptDialog(opts: PromptOpts): Promise<string | null> {
  return new Promise((resolve) => (push ? push({ kind: 'prompt', opts, resolve }) : resolve(window.prompt(opts.title))));
}

/** Runs `fn` only if the user confirms. */
export function confirmThen(opts: ConfirmOpts | string, fn: () => void) {
  void confirmDialog(opts).then((ok) => ok && fn());
}

/** Runs `fn(value)` unless the user cancels; empty optional answers come through as ''. */
export function promptThen(opts: PromptOpts, fn: (value: string) => void) {
  void promptDialog(opts).then((v) => v !== null && fn(v));
}

export function DialogHost() {
  const [queue, setQueue] = useState<Request[]>([]);
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const current = queue[0];

  useEffect(() => {
    push = (r) => setQueue((q) => [...q, r]);
    return () => {
      push = null;
    };
  }, []);

  useEffect(() => {
    if (current?.kind === 'prompt') {
      setValue(current.opts.initial ?? '');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [current]);

  if (!current) return null;

  const close = (answer: boolean) => {
    if (current.kind === 'confirm') current.resolve(answer);
    else current.resolve(answer ? value.trim() : null);
    setQueue((q) => q.slice(1));
  };
  const danger = current.opts.danger;
  const blocked = current.kind === 'prompt' && current.opts.required && !value.trim();
  const Icon = danger ? AlertTriangle : HelpCircle;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150"
      onMouseDown={() => close(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close(false);
        if (e.key === 'Enter' && !e.shiftKey && !blocked) {
          e.preventDefault();
          close(true);
        }
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        className="w-full max-w-md bg-card rounded-2xl shadow-2xl border border-border p-6 animate-in zoom-in-95 duration-150"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex gap-4">
          <div className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${danger ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-foreground">{current.opts.title ?? 'Are you sure?'}</h2>
            {current.kind === 'confirm' && current.opts.message && <div className="text-sm text-muted-foreground mt-1.5">{current.opts.message}</div>}
            {current.kind === 'prompt' && (
              <label className="block mt-3">
                {current.opts.label && <span className="block text-sm font-medium mb-1.5">{current.opts.label}</span>}
                <textarea
                  ref={inputRef}
                  rows={3}
                  value={value}
                  placeholder={current.opts.placeholder ?? (current.opts.required ? '' : 'Optional')}
                  onChange={(e) => setValue(e.target.value)}
                  className={inputClass}
                />
              </label>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Button variant="outline" onClick={() => close(false)}>
            Go back
          </Button>
          <AutoFocusButton danger={danger} disabled={blocked} onClick={() => close(true)} focus={current.kind === 'confirm'}>
            {current.opts.confirmLabel ?? (current.kind === 'prompt' ? 'Submit' : danger ? 'Yes, continue' : 'Confirm')}
          </AutoFocusButton>
        </div>
      </div>
    </div>
  );
}

function AutoFocusButton({ danger, focus, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean; focus: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) ref.current?.querySelector('button')?.focus();
  }, [focus]);
  return (
    <div ref={ref}>
      <Button variant={danger ? 'danger' : 'primary'} {...rest} />
    </div>
  );
}
