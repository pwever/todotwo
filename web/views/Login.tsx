import { useState } from 'preact/hooks';
import * as api from '../api';

export function Login({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function submit(e: Event) {
    e.preventDefault();
    try {
      await api.login(code);
      onDone();
    } catch (err) {
      setError(err instanceof api.ApiError && err.status === 429 ? 'Too many tries. Wait 15 minutes.' : 'That’s not the household passcode.');
    }
  }
  return (
    <form class="login card" onSubmit={submit}>
      <h1>TodoTwo</h1>
      <label for="passcode">Household passcode</label>
      <input id="passcode" type="password" autocomplete="current-password" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value)} />
      <button type="submit" class="primary">Open the list</button>
      {error && <p role="alert" class="entry-error">{error}</p>}
    </form>
  );
}
