import { useState, type FormEvent } from 'react';
import { useApp } from '../data/AppData';

export function Login() {
  const { actions } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await actions.signIn(email, password);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="card narrow stack" onSubmit={submit}>
        <div>
          <h1 className="h1">Calo</h1>
          <p className="muted">Ghi ăn uống, theo dõi calo và protein mỗi ngày.</p>
        </div>
        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Mật khẩu</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-dark btn-block" disabled={busy}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>
        <p className="muted small">
          Đăng nhập một lần, máy này sẽ nhớ — không cần đăng nhập lại mỗi lần mở. Tài khoản được tạo trong Supabase →
          Authentication → Users (xem README).
        </p>
      </form>
    </div>
  );
}
