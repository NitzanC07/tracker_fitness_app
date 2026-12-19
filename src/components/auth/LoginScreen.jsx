import { useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../supabase';

export default function LoginScreen({ configurationError = '' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(configurationError);
  const [loading, setLoading] = useState(false);

  const submitLogin = async (event) => {
    event.preventDefault();
    if (!isSupabaseConfigured || !supabase) {
      setError('חיבור Supabase עדיין לא הוגדר.');
      return;
    }

    setLoading(true);
    setError('');
    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);

    if (loginError) {
      setError('כתובת המייל או הסיסמה שגויים.');
    }
  };

  return (
    <main className="login-page">
      <form className="card login-card" onSubmit={submitLogin}>
        <img
          src="/wellness-full-logo.png"
          alt="Wellness Diary"
          className="login-logo"
        />
        <p className="login-subtitle">התחברות לחשבון מורשה בלבד</p>

        {error && <div className="login-error">{error}</div>}

        <div className="form-group">
          <label className="form-label" htmlFor="loginEmail">כתובת מייל</label>
          <input
            id="loginEmail"
            type="email"
            dir="ltr"
            className="input"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
            disabled={Boolean(configurationError)}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="loginPassword">סיסמה</label>
          <input
            id="loginPassword"
            type="password"
            dir="ltr"
            className="input"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            disabled={Boolean(configurationError)}
          />
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={loading || Boolean(configurationError)}>
          {loading ? 'מתחבר...' : 'התחבר'}
        </button>
      </form>
    </main>
  );
}
