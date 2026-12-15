import { useEffect, useState } from 'preact/hooks';

type ToastMsg = { id: number; text: string; action?: { label: string; run: () => void } };
let listeners: ((t: ToastMsg | null) => void)[] = [];
let seq = 0;

export function showToast(text: string, action?: ToastMsg['action']) {
  const msg = { id: ++seq, text, action };
  listeners.forEach((l) => l(msg));
}

export function ToastHost() {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  useEffect(() => {
    const l = (t: ToastMsg | null) => setMsg(t);
    listeners.push(l);
    return () => { listeners = listeners.filter((x) => x !== l); };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg((m) => (m?.id === msg.id ? null : m)), 6000);
    return () => clearTimeout(id);
  }, [msg]);
  if (!msg) return null;
  return (
    <div class="toast" role="status">
      <span>{msg.text}</span>
      {msg.action && <button onClick={() => { msg.action!.run(); setMsg(null); }}>{msg.action.label}</button>}
    </div>
  );
}
