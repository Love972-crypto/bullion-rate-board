import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { FormInput } from '../components/FormInput';
import { ErrorState, LoadingState } from '../components/StateViews';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';

export default function LoginPage() {
  const { token, user, ready, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!ready) return <LoadingState label="Preparing session" />;
  if (token && user?.role === 'admin') return <Navigate to="/admin/dashboard" replace />;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(username, password);
      showToast('Logged in', 'success');
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <form className="w-full max-w-sm rounded-md bg-white p-6 shadow-soft" onSubmit={submit}>
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-md bg-bullion-gold text-slate-950">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-950">Admin Login</h1>
            <p className="text-sm text-slate-500">Bullion Rate Board</p>
          </div>
        </div>
        <div className="grid gap-4">
          <FormInput label="Username" value={username} onChange={setUsername} required />
          <FormInput label="Password" value={password} onChange={setPassword} type="password" required />
          {error ? <ErrorState label={error} /> : null}
          <button className="h-10 rounded-md bg-slate-950 px-4 text-sm font-semibold text-white disabled:opacity-60" disabled={loading}>
            {loading ? 'Signing in' : 'Login'}
          </button>
        </div>
      </form>
    </main>
  );
}
