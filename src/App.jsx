import { useEffect, useRef, useState } from 'react';
import {
  formatDateShort,
  getTodayStr,
  loadState,
  persistState,
} from './storage';
import { isSupabaseConfigured, supabase } from './supabase';
import {
  deleteRow,
  insertFavoriteMeal,
  insertNutrition,
  insertWeight,
  insertWorkout,
  loadCloudState,
  migrateLocalState,
  saveProfile,
} from './supabaseData';

const numberOrZero = (value) => Number(value) || 0;

function LoginScreen({ configurationError = '' }) {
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
        <h1 className="login-title">מעקב כושר ותזונה</h1>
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

function App() {
  const [state, setState] = useState(loadState);
  const [activeTab, setActiveTab] = useState('workouts');
  const [toast, setToast] = useState(null);
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(true);
  const toastTimer = useRef(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => setSession(nextSession),
    );

    return () => authListener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    persistState(state);
  }, [state]);

  useEffect(() => {
    if (!session?.user?.id) return;

    let cancelled = false;
    const loadData = async () => {
      setDataLoading(true);
      try {
        let cloudState = await loadCloudState(session.user.id);
        const migrationKey = `fit_tracker_supabase_migrated_${session.user.id}`;
        const hasCloudData =
          cloudState.workouts.length ||
          cloudState.nutrition.length ||
          cloudState.favorites.length ||
          cloudState.weights.length;

        if (!hasCloudData && !localStorage.getItem(migrationKey)) {
          const localState = loadState();
          await migrateLocalState(session.user.id, localState);
          localStorage.setItem(migrationKey, 'true');
          cloudState = await loadCloudState(session.user.id);
        }

        if (!cancelled) setState(cloudState);
      } catch (error) {
        console.error('Supabase data load failed:', error);
        if (!cancelled) showToast('טעינת הנתונים העננים נכשלה', 'error');
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  const showToast = (message, type = '') => {
    setToast({ message, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  };

  const switchTab = (tab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) showToast('יציאה מהחשבון נכשלה', 'error');
  };

  if (!isSupabaseConfigured) {
    return (
      <LoginScreen
        configurationError="חיבור Supabase עדיין לא הוגדר. הוסף את VITE_SUPABASE_URL ו־VITE_SUPABASE_ANON_KEY לקובץ .env.local."
      />
    );
  }

  if (authLoading) {
    return (
      <main className="login-page">
        <div className="card login-card"><div className="empty-state">טוען חשבון...</div></div>
      </main>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  if (dataLoading) {
    return (
      <main className="login-page">
        <div className="card login-card"><div className="empty-state">טוען נתונים מהענן...</div></div>
      </main>
    );
  }

  const cloud = {
    userId: session.user.id,
  };

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div>
            <h1 className="app-title">
              {state.settings.userName ? `המעקב של ${state.settings.userName}` : 'מעקב כושר ותזונה'}
            </h1>
            <p className="app-subtitle">היום: {formatDateShort(getTodayStr())}</p>
          </div>
          <div className="header-actions">
            <span className="goal-badge">{state.settings.goal}</span>
            <button type="button" className="logout-btn" onClick={logout} title="יציאה">
              יציאה
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className={`toast show ${toast.type}`}>{toast.message}</div>
      )}

      <main className="container">
        {activeTab === 'workouts' && (
          <Workouts
            state={state}
            setState={setState}
            showToast={showToast}
            cloud={cloud}
          />
        )}
        {activeTab === 'nutrition' && (
          <Nutrition
            state={state}
            setState={setState}
            showToast={showToast}
            cloud={cloud}
          />
        )}
        {activeTab === 'summary' && (
          <Summary
            state={state}
            setState={setState}
            showToast={showToast}
            cloud={cloud}
          />
        )}
        {activeTab === 'settings' && (
          <Settings
            state={state}
            setState={setState}
            showToast={showToast}
            cloud={cloud}
          />
        )}
      </main>

      <nav className="bottom-nav">
        <div className="nav-inner">
          <button type="button" className={`nav-btn ${activeTab === 'workouts' ? 'active' : ''}`} onClick={() => switchTab('workouts')}>
            <span className="nav-icon">💪</span><span>אימונים</span>
          </button>
          <button type="button" className={`nav-btn ${activeTab === 'nutrition' ? 'active' : ''}`} onClick={() => switchTab('nutrition')}>
            <span className="nav-icon">🥗</span><span>תזונה</span>
          </button>
          <button type="button" className={`nav-btn ${activeTab === 'summary' ? 'active' : ''}`} onClick={() => switchTab('summary')}>
            <span className="nav-icon">📊</span><span>משקל וסיכום</span>
          </button>
          <button type="button" className={`nav-btn ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => switchTab('settings')}>
            <span className="nav-icon">⚙️</span><span>הגדרות</span>
          </button>
        </div>
      </nav>
    </>
  );
}

function Workouts({ state, setState, showToast, cloud }) {
  const [mode, setMode] = useState('strength');
  const [location, setLocation] = useState('חדר כושר');
  const [unit, setUnit] = useState('weight');
  const [cardioType, setCardioType] = useState('ריצה');
  const [strength, setStrength] = useState({ name: '', value: '', sets: '3', reps: '', notes: '' });
  const [cardio, setCardio] = useState({ distance: '', duration: '', notes: '' });

  const addStrength = async () => {
    const name = strength.name.trim();
    if (!name) return showToast('נא להזין שם תרגיל', 'error');
    const entry = {
      id: Date.now().toString(),
      date: getTodayStr(),
      timestamp: new Date().toISOString(),
      type: 'כוח',
      location,
      name,
      unit: unit === 'weight' ? 'ק״ג' : 'שניות',
      value: numberOrZero(strength.value),
      sets: numberOrZero(strength.sets) || 1,
      reps: unit === 'time' ? '' : numberOrZero(strength.reps),
      distance: '',
      duration: '',
      notes: strength.notes.trim(),
    };
    setState((prev) => ({ ...prev, workouts: [entry, ...prev.workouts] }));
    setStrength({ name: '', value: '', sets: '3', reps: '', notes: '' });
    try {
      const saved = await insertWorkout(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        workouts: prev.workouts.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
      }));
    } catch (error) {
      console.error('Workout save failed:', error);
      showToast('האימון נשמר מקומית אך לא בענן', 'error');
      return;
    }
    showToast('התרגיל נשמר!', 'success');
  };

  const addCardio = async () => {
    const distance = numberOrZero(cardio.distance);
    const duration = numberOrZero(cardio.duration);
    if (distance <= 0 && duration <= 0) return showToast('נא להזין מרחק או זמן', 'error');
    const entry = {
      id: Date.now().toString(),
      date: getTodayStr(),
      timestamp: new Date().toISOString(),
      type: 'אירובי',
      location: cardioType,
      name: cardioType,
      unit: '',
      value: '',
      sets: '',
      reps: '',
      distance,
      duration,
      notes: cardio.notes.trim(),
    };
    setState((prev) => ({ ...prev, workouts: [entry, ...prev.workouts] }));
    setCardio({ distance: '', duration: '', notes: '' });
    try {
      const saved = await insertWorkout(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        workouts: prev.workouts.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
      }));
    } catch (error) {
      console.error('Cardio save failed:', error);
      showToast('האימון נשמר מקומית אך לא בענן', 'error');
      return;
    }
    showToast('אימון אירובי נשמר!', 'success');
  };

  const deleteWorkout = (id) => {
    setState((prev) => ({ ...prev, workouts: prev.workouts.filter((item) => item.id !== id) }));
    deleteRow('workouts', id, cloud.userId).catch((error) => {
      console.error('Workout delete failed:', error);
      showToast('מחיקה מהענן נכשלה', 'error');
    });
    showToast('האימון נמחק');
  };

  return (
    <section className="tab-panel active">
      <div className="card">
        <div className="card-header"><h2 className="card-title">תיעוד אימון חדש</h2></div>
        <div className="segmented">
          <button type="button" className={`seg-btn ${mode === 'strength' ? 'active' : ''}`} onClick={() => setMode('strength')}>💪 אימון כוח</button>
          <button type="button" className={`seg-btn ${mode === 'cardio' ? 'active' : ''}`} onClick={() => setMode('cardio')}>🏃 אירובי</button>
        </div>

        {mode === 'strength' && (
          <div>
            <label className="form-label">מיקום האימון</label>
            <div className="pill-row">
              {['חדר כושר', 'בית', 'בחוץ'].map((item) => (
                <button type="button" key={item} className={`pill-btn ${location === item ? 'active' : ''}`} onClick={() => setLocation(item)}>{item}</button>
              ))}
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="exName">שם התרגיל</label>
              <input id="exName" className="input" value={strength.name} onChange={(e) => setStrength({ ...strength, name: e.target.value })} placeholder="לדוגמה: סקוואט, מתח, פלאנק..." />
            </div>
            <label className="form-label">אופן מדידה</label>
            <div className="segmented" style={{ marginBottom: 12 }}>
              <button type="button" className={`seg-btn ${unit === 'weight' ? 'active' : ''}`} onClick={() => setUnit('weight')}>משקל (ק״ג)</button>
              <button type="button" className={`seg-btn ${unit === 'time' ? 'active' : ''}`} onClick={() => setUnit('time')}>זמן (שניות)</button>
            </div>
            <div className={`${unit === 'weight' ? 'grid-3' : 'grid-2'} form-group`}>
              <div>
                <label className="form-label" htmlFor="exValue">{unit === 'weight' ? 'משקל (ק״ג)' : 'זמן (שניות)'}</label>
                <input id="exValue" type="number" step="0.5" min="0" className="input input-center" value={strength.value} onChange={(e) => setStrength({ ...strength, value: e.target.value })} placeholder={unit === 'weight' ? '20' : '40'} />
              </div>
              <div>
                <label className="form-label" htmlFor="exSets">סטים</label>
                <input id="exSets" type="number" min="1" className="input input-center" value={strength.sets} onChange={(e) => setStrength({ ...strength, sets: e.target.value })} />
              </div>
              {unit === 'weight' && (
                <div>
                  <label className="form-label" htmlFor="exReps">חזרות</label>
                  <input id="exReps" type="number" min="0" className="input input-center" value={strength.reps} onChange={(e) => setStrength({ ...strength, reps: e.target.value })} placeholder="10" />
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="exNotes">הערה קצרה (אופציונלי)</label>
              <input id="exNotes" className="input" value={strength.notes} onChange={(e) => setStrength({ ...strength, notes: e.target.value })} placeholder="לדוגמה: מנוחה קצרה, הרגשתי חזק..." />
            </div>
            <button type="button" className="btn btn-primary btn-block" onClick={addStrength}>+ שמור תרגיל כוח</button>
          </div>
        )}

        {mode === 'cardio' && (
          <div>
            <label className="form-label">סוג פעילות</label>
            <div className="pill-row">
              {['ריצה', 'הליכה', 'אופניים', 'אחר'].map((item) => (
                <button type="button" key={item} className={`pill-btn ${cardioType === item ? 'active' : ''}`} onClick={() => setCardioType(item)}>{item}</button>
              ))}
            </div>
            <div className="grid-2 form-group">
              <div><label className="form-label" htmlFor="cardioDistance">מרחק (ק״מ)</label><input id="cardioDistance" type="number" step="0.1" min="0" className="input input-center" value={cardio.distance} onChange={(e) => setCardio({ ...cardio, distance: e.target.value })} /></div>
              <div><label className="form-label" htmlFor="cardioDuration">זמן (דקות)</label><input id="cardioDuration" type="number" min="0" className="input input-center" value={cardio.duration} onChange={(e) => setCardio({ ...cardio, duration: e.target.value })} /></div>
            </div>
            <div className="form-group"><label className="form-label" htmlFor="cardioNotes">הערות (אופציונלי)</label><input id="cardioNotes" className="input" value={cardio.notes} onChange={(e) => setCardio({ ...cardio, notes: e.target.value })} /></div>
            <button type="button" className="btn btn-primary btn-block" onClick={addCardio}>+ שמור אימון אירובי</button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">אימונים אחרונים</h3><span className="card-meta">{state.workouts.length} רשומות</span></div>
        <div className="item-list">
          {state.workouts.length === 0 ? (
            <div className="empty-state">עדיין לא תועדו אימונים. התחל להוסיף למעלה!</div>
          ) : state.workouts.slice(0, 25).map((workout) => (
            <div className="list-item" key={workout.id}>
              <div className="list-item-content">
                <div className="list-item-title">
                  <span className={`badge ${workout.type === 'כוח' ? 'badge-strength' : 'badge-cardio'}`}>{workout.type === 'כוח' ? workout.location : 'אירובי'}</span>
                  {workout.name}
                </div>
                <div className="list-item-sub">
                  {formatDateShort(workout.date)} • {workout.type === 'כוח'
                    ? (workout.unit === 'שניות' ? `${workout.value} שניות × ${workout.sets} סטים` : `${workout.value} ק״ג × ${workout.sets} סטים${workout.reps > 0 ? ` × ${workout.reps} חזרות` : ''}`)
                    : [workout.distance > 0 ? `${workout.distance} ק״מ` : '', workout.duration > 0 ? `${workout.duration} דקות` : ''].filter(Boolean).join(' • ')}
                  {workout.notes ? ` • ${workout.notes}` : ''}
                </div>
              </div>
              <button type="button" className="btn-icon-del" onClick={() => deleteWorkout(workout.id)} title="מחק">✕</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Nutrition({ state, setState, showToast, cloud }) {
  const [favoriteForm, setFavoriteForm] = useState(false);
  const [favorite, setFavorite] = useState({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
  const [quickMeal, setQuickMeal] = useState({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
  const today = getTodayStr();
  const todayMeals = state.nutrition.filter((meal) => meal.date === today);
  const sum = (key) => todayMeals.reduce((total, meal) => total + numberOrZero(meal[key]), 0);
  const totals = {
    calories: Math.round(sum('calories')),
    protein: sum('protein'),
    carbs: sum('carbs'),
    fat: sum('fat'),
    fiber: sum('fiber'),
  };
  const s = state.settings;

  const saveFavorite = () => {
    if (!favorite.name.trim()) return showToast('נא להזין שם למנה הקבועה', 'error');
    const entry = {
      id: Date.now().toString(),
      name: favorite.name.trim(),
      cal: numberOrZero(favorite.cal),
      prot: numberOrZero(favorite.prot),
      carbs: numberOrZero(favorite.carbs),
      fat: numberOrZero(favorite.fat),
      fiber: numberOrZero(favorite.fiber),
    };
    setState((prev) => ({ ...prev, favorites: [...prev.favorites, entry] }));
    insertFavoriteMeal(cloud.userId, entry)
      .then((saved) => {
        setState((prev) => ({
          ...prev,
          favorites: prev.favorites.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
        }));
      })
      .catch((error) => {
        console.error('Favorite meal save failed:', error);
        showToast('המנה נשמרה מקומית אך לא בענן', 'error');
      });
    setFavorite({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
    setFavoriteForm(false);
    showToast('המנה הקבועה נשמרה!', 'success');
  };

  const deleteFavorite = (id) => {
    setState((prev) => ({ ...prev, favorites: prev.favorites.filter((item) => item.id !== id) }));
    deleteRow('favorite_meals', id, cloud.userId).catch((error) => {
      console.error('Favorite delete failed:', error);
      showToast('מחיקה מהענן נכשלה', 'error');
    });
  };

  const logMeal = async (name, calories, protein, carbs = 0, fat = 0, fiber = 0) => {
    const entry = {
      id: Date.now().toString(),
      date: getTodayStr(),
      timestamp: new Date().toISOString(),
      name,
      calories,
      protein,
      carbs,
      fat,
      fiber,
    };
    setState((prev) => ({ ...prev, nutrition: [entry, ...prev.nutrition] }));
    try {
      const saved = await insertNutrition(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        nutrition: prev.nutrition.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
      }));
    } catch (error) {
      console.error('Nutrition save failed:', error);
      showToast('הארוחה נשמרה מקומית אך לא בענן', 'error');
      return;
    }
    showToast('הארוחה נוספה להיום', 'success');
  };

  const addQuickMeal = () => {
    if (!quickMeal.name.trim()) return showToast('נא להזין שם ארוחה', 'error');
    logMeal(
      quickMeal.name.trim(),
      numberOrZero(quickMeal.cal),
      numberOrZero(quickMeal.prot),
      numberOrZero(quickMeal.carbs),
      numberOrZero(quickMeal.fat),
      numberOrZero(quickMeal.fiber),
    );
    setQuickMeal({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
  };

  const deleteMeal = (id) => {
    setState((prev) => ({ ...prev, nutrition: prev.nutrition.filter((item) => item.id !== id) }));
    deleteRow('nutrition_entries', id, cloud.userId).catch((error) => {
      console.error('Meal delete failed:', error);
      showToast('מחיקה מהענן נכשלה', 'error');
    });
    showToast('הארוחה נמחקה');
  };

  const progress = (value, target) => target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;

  return (
    <section className="tab-panel active">
      <div className="card">
        <div className="card-header"><h2 className="card-title">סיכום יומי</h2><span className="card-meta">{formatDateShort(today)}</span></div>
        <div className="progress-block">
          <div className="progress-label-row"><span>קלוריות</span><span>{totals.calories} / {s.calTarget} קק״ל</span></div>
          <div className="progress-track"><div className="progress-fill fill-cal" style={{ width: `${progress(totals.calories, s.calTarget)}%` }} /></div>
        </div>
        <div className="progress-block" style={{ marginBottom: 6 }}>
          <div className="progress-label-row"><span>חלבון</span><span>{totals.protein} / {s.protTarget} גרם</span></div>
          <div className="progress-track"><div className="progress-fill fill-prot" style={{ width: `${progress(totals.protein, s.protTarget)}%` }} /></div>
        </div>
        <div className="mini-macros">
          {[
            ['פחמימות', totals.carbs, s.carbsTarget, 'fill-carbs'],
            ['שומנים', totals.fat, s.fatTarget, 'fill-fat'],
            ['סיבים', totals.fiber, s.fiberTarget, 'fill-fiber'],
          ].map(([label, value, target, fill]) => (
            <div className="mini-macro-card" key={label}>
              <div className="mini-macro-name">{label}</div>
              <div className="mini-macro-val">{value} / {target} ג׳</div>
              <div className="mini-track"><div className={`progress-fill ${fill}`} style={{ width: `${progress(value, target)}%` }} /></div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">מנות קבועות</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFavoriteForm((open) => !open)}>+ מנה קבועה חדשה</button>
        </div>
        {favoriteForm && (
          <div className="fav-form">
            <div className="form-group"><input className="input" value={favorite.name} onChange={(e) => setFavorite({ ...favorite, name: e.target.value })} placeholder="שם המנה הקבועה" /></div>
            <div className="grid-2 form-group">
              <div><label className="form-label">קלוריות</label><input type="number" min="0" className="input input-center" value={favorite.cal} onChange={(e) => setFavorite({ ...favorite, cal: e.target.value })} /></div>
              <div><label className="form-label">חלבון (ג׳)</label><input type="number" step="0.5" min="0" className="input input-center" value={favorite.prot} onChange={(e) => setFavorite({ ...favorite, prot: e.target.value })} /></div>
            </div>
            <div className="grid-3 form-group">
              {[
                ['carbs', 'פחמימות'],
                ['fat', 'שומנים'],
                ['fiber', 'סיבים'],
              ].map(([key, label]) => (
                <div key={key}><label className="form-label">{label} (ג׳)</label><input type="number" step="0.5" min="0" className="input input-center" value={favorite[key]} onChange={(e) => setFavorite({ ...favorite, [key]: e.target.value })} /></div>
              ))}
            </div>
            <div className="grid-2">
              <button type="button" className="btn btn-primary btn-sm" onClick={saveFavorite}>שמור מנה</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFavoriteForm(false)}>ביטול</button>
            </div>
          </div>
        )}
        <div className="item-list">
          {state.favorites.length === 0 ? (
            <div className="empty-state">עדיין אין מנות קבועות. לחץ על "+ מנה קבועה חדשה" כדי להוסיף.</div>
          ) : state.favorites.map((fav) => (
            <div className="list-item" key={fav.id}>
              <div className="list-item-content" style={{ cursor: 'pointer' }} onClick={() => logMeal(fav.name, fav.cal, fav.prot, fav.carbs, fav.fat, fav.fiber)}>
                <div className="list-item-title">{fav.name}</div>
                <div className="list-item-sub">{fav.cal} קק״ל • ח:{fav.prot}ג׳ • פ:{fav.carbs || 0}ג׳ • ש:{fav.fat || 0}ג׳ • ס:{fav.fiber || 0}ג׳</div>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => logMeal(fav.name, fav.cal, fav.prot, fav.carbs, fav.fat, fav.fiber)}>+ הוסף</button>
              <button type="button" className="btn-icon-del" onClick={() => deleteFavorite(fav.id)} title="מחק">✕</button>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">הזנה מהירה</h3></div>
        <div className="form-group"><input className="input" value={quickMeal.name} onChange={(e) => setQuickMeal({ ...quickMeal, name: e.target.value })} placeholder="שם הארוחה" /></div>
        <div className="grid-2 form-group">
          <div><label className="form-label">קלוריות</label><input type="number" min="0" className="input input-center" value={quickMeal.cal} onChange={(e) => setQuickMeal({ ...quickMeal, cal: e.target.value })} /></div>
          <div><label className="form-label">חלבון (ג׳)</label><input type="number" step="0.5" min="0" className="input input-center" value={quickMeal.prot} onChange={(e) => setQuickMeal({ ...quickMeal, prot: e.target.value })} /></div>
        </div>
        <div className="grid-3 form-group">
          {[
            ['carbs', 'פחמימות'],
            ['fat', 'שומנים'],
            ['fiber', 'סיבים'],
          ].map(([key, label]) => (
            <div key={key}><label className="form-label">{label} (ג׳)</label><input type="number" step="0.5" min="0" className="input input-center" value={quickMeal[key]} onChange={(e) => setQuickMeal({ ...quickMeal, [key]: e.target.value })} /></div>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={addQuickMeal}>+ הוסף ליומן של היום</button>
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">הארוחות של היום</h3><span className="card-meta">{todayMeals.length} ארוחות</span></div>
        <div className="item-list">
          {todayMeals.length === 0 ? <div className="empty-state">עדיין לא הוזנו ארוחות היום.</div> : todayMeals.map((meal) => (
            <div className="list-item" key={meal.id}>
              <div className="list-item-content"><div className="list-item-title">{meal.name}</div><div className="list-item-sub">{meal.calories} קק״ל • חלבון: {meal.protein || 0}ג׳ • פחמימות: {meal.carbs || 0}ג׳ • שומנים: {meal.fat || 0}ג׳ • סיבים: {meal.fiber || 0}ג׳</div></div>
              <button type="button" className="btn-icon-del" onClick={() => deleteMeal(meal.id)} title="מחק">✕</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Summary({ state, setState, showToast, cloud }) {
  const [weight, setWeight] = useState('');
  const [weightDate, setWeightDate] = useState(getTodayStr());
  const [summaryPreview, setSummaryPreview] = useState('');

  const addWeight = async () => {
    const value = numberOrZero(weight);
    if (value <= 0) return showToast('נא להזין משקל תקין', 'error');
    const entry = {
      id: Date.now().toString(),
      date: weightDate || getTodayStr(),
      timestamp: new Date().toISOString(),
      weight: value,
    };
    setState((prev) => ({
      ...prev,
      weights: [...prev.weights, entry].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    setWeight('');
    try {
      const saved = await insertWeight(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        weights: prev.weights.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
      }));
    } catch (error) {
      console.error('Weight save failed:', error);
      showToast('השקילה נשמרה מקומית אך לא בענן', 'error');
      return;
    }
    showToast('השקילה נשמרה', 'success');
  };

  const deleteWeight = (id) => {
    setState((prev) => ({ ...prev, weights: prev.weights.filter((item) => item.id !== id) }));
    deleteRow('weight_entries', id, cloud.userId).catch((error) => {
      console.error('Weight delete failed:', error);
      showToast('מחיקה מהענן נכשלה', 'error');
    });
  };

  const copySummary = async () => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 6);
    const minDate = weekAgo.toISOString().split('T')[0];
    const weekWorkouts = state.workouts.filter((workout) => workout.date >= minDate);
    const weekMeals = state.nutrition.filter((meal) => meal.date >= minDate);
    const daysCount = new Set(weekMeals.map((meal) => meal.date)).size;
    const average = (key) => daysCount
      ? Math.round(weekMeals.reduce((total, meal) => total + numberOrZero(meal[key]), 0) / daysCount)
      : 0;
    const weekWeights = state.weights.filter((item) => item.date >= minDate);
    let weightText = 'לא הוזנו שקילות השבוע';
    if (weekWeights.length === 1) {
      weightText = `${weekWeights[0].weight} ק״ג (${formatDateShort(weekWeights[0].date)})`;
    } else if (weekWeights.length > 1) {
      const diff = Math.round((weekWeights.at(-1).weight - weekWeights[0].weight) * 10) / 10;
      weightText = `${weekWeights.at(-1).weight} ק״ג (שינוי: ${diff > 0 ? '+' : ''}${diff} ק״ג)`;
    }

    const summary = [
      '📊 סיכום שבועי (7 ימים אחרונים)',
      `${state.settings.userName ? `משתמש: ${state.settings.userName}\n` : ''}יעד: ${state.settings.goal}`,
      `משקל: ${weightText}`,
      '',
      `🥗 תזונה (ממוצע מתוך ${daysCount} ימים מתועדים):`,
      `- קלוריות: ${average('calories')} קק״ל (יעד: ${state.settings.calTarget})`,
      `- חלבון: ${average('protein')} ג׳ (יעד: ${state.settings.protTarget})`,
      `- פחמימות: ${average('carbs')} ג׳ (יעד: ${state.settings.carbsTarget})`,
      `- שומנים: ${average('fat')} ג׳ (יעד: ${state.settings.fatTarget})`,
      `- סיבים: ${average('fiber')} ג׳ (יעד: ${state.settings.fiberTarget})`,
      '',
      '💪 אימונים:',
      `- תרגילי כוח: ${weekWorkouts.filter((item) => item.type === 'כוח').length}`,
      `- אימוני אירובי: ${weekWorkouts.filter((item) => item.type === 'אירובי').length}`,
      '',
      'מה ההמלצות שלך לשבוע הקרוב?',
    ].join('\n');

    setSummaryPreview(summary);
    try {
      await navigator.clipboard.writeText(summary);
      showToast('הסיכום הועתק ללוח!', 'success');
    } catch {
      showToast('ניתן להעתיק מהתיבה למטה', 'success');
    }
  };

  const chartData = state.weights.slice(-12);
  let chart = null;
  if (chartData.length > 0) {
    const width = 360;
    const height = 160;
    const padX = 32;
    const padY = 24;
    const weights = chartData.map((item) => item.weight);
    let minWeight = Math.min(...weights);
    let maxWeight = Math.max(...weights);
    if (minWeight === maxWeight) {
      minWeight -= 1;
      maxWeight += 1;
    } else {
      const margin = (maxWeight - minWeight) * 0.2;
      minWeight -= margin;
      maxWeight += margin;
    }
    const x = (index) => chartData.length === 1 ? width / 2 : padX + (index / (chartData.length - 1)) * (width - padX * 2);
    const y = (value) => padY + ((maxWeight - value) / (maxWeight - minWeight)) * (height - padY * 2);
    chart = (
      <>
        {[minWeight, (minWeight + maxWeight) / 2, maxWeight].map((value) => {
          const lineY = y(value);
          return (
            <g key={value}>
              <line x1={padX} y1={lineY} x2={width - padX} y2={lineY} stroke="#e2e8f0" strokeDasharray="3,3" />
              <text x="4" y={lineY + 4} fill="#64748b" fontSize="10">{value.toFixed(1)}</text>
            </g>
          );
        })}
        {chartData.length > 1 && (
          <polyline fill="none" stroke="#00a884" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
            points={chartData.map((item, index) => `${x(index).toFixed(1)},${y(item.weight).toFixed(1)}`).join(' ')} />
        )}
        {chartData.map((item, index) => (
          <g key={item.id}>
            <circle cx={x(index)} cy={y(item.weight)} r="4.5" fill="#fff" stroke="#00a884" strokeWidth="2.5" />
            <text x={x(index)} y={height - 6} textAnchor="middle" fill="#64748b" fontSize="9">{formatDateShort(item.date)}</text>
          </g>
        ))}
      </>
    );
  }

  return (
    <section className="tab-panel active">
      <div className="card">
        <div className="card-header"><h2 className="card-title">שקילת גוף</h2></div>
        <div className="grid-2 form-group">
          <div><label className="form-label" htmlFor="weightInput">משקל (ק״ג)</label><input id="weightInput" type="number" step="0.1" min="20" className="input input-center" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="72.5" /></div>
          <div><label className="form-label" htmlFor="weightDateInput">תאריך</label><input id="weightDateInput" type="date" className="input input-center" value={weightDate} onChange={(e) => setWeightDate(e.target.value)} /></div>
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={addWeight}>+ שמור שקילה</button>
        <div className="chart-box">
          <div className="card-meta" style={{ marginBottom: 4 }}>מגמת משקל</div>
          <svg className="chart-svg" viewBox="0 0 360 160">
            {chart || <text x="180" y="85" textAnchor="middle" fill="#94a3b8" fontSize="13">הזן שקילות כדי לראות גרף מגמה</text>}
          </svg>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">סיכום שבועי לשיחה</h3></div>
        <p className="card-meta" style={{ margin: '0 0 10px' }}>מייצר סיכום מסודר של 7 הימים האחרונים (אימונים, ממוצעי תזונה ושינוי משקל) להדבקה בשיחה.</p>
        <button type="button" className="btn btn-primary btn-block" onClick={copySummary}>📋 העתק סיכום שבועי</button>
        {summaryPreview && <textarea className="textarea summary-preview" value={summaryPreview} readOnly />}
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">שקילות אחרונות</h3></div>
        <div className="item-list">
          {state.weights.length === 0 ? <div className="empty-state">עדיין לא הוזנו שקילות.</div> : [...state.weights].reverse().slice(0, 15).map((item) => (
            <div className="list-item" key={item.id}>
              <div className="list-item-content"><div className="list-item-title">{item.weight} ק״ג</div><div className="list-item-sub">{formatDateShort(item.date)}</div></div>
              <button type="button" className="btn-icon-del" onClick={() => deleteWeight(item.id)} title="מחק">✕</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Settings({ state, setState, showToast, cloud }) {
  const [draft, setDraft] = useState(state.settings);

  useEffect(() => setDraft(state.settings), [state.settings]);

  const saveSettings = async () => {
    const settings = {
      ...draft,
      userName: draft.userName.trim(),
      calTarget: numberOrZero(draft.calTarget) || 2200,
      protTarget: numberOrZero(draft.protTarget) || 140,
      carbsTarget: numberOrZero(draft.carbsTarget),
      fatTarget: numberOrZero(draft.fatTarget),
      fiberTarget: numberOrZero(draft.fiberTarget),
    };
    setState((prev) => ({ ...prev, settings }));
    setDraft(settings);
    try {
      await saveProfile(cloud.userId, settings);
      showToast('ההגדרות נשמרו בענן!', 'success');
    } catch (error) {
      console.error('Profile save failed:', error);
      showToast('ההגדרות נשמרו מקומית אך לא בענן', 'error');
    }
  };

  return (
    <section className="tab-panel active">
      <div className="card">
        <div className="card-header"><h2 className="card-title">פרופיל ויעדים יומיים</h2></div>
        <div className="form-group"><label className="form-label" htmlFor="settingUserName">שם המשתמש</label><input id="settingUserName" className="input" value={draft.userName} onChange={(e) => setDraft({ ...draft, userName: e.target.value })} placeholder="לדוגמה: ניצן" /></div>
        <div className="form-group"><label className="form-label" htmlFor="settingGoal">יעד ראשי</label><select id="settingGoal" className="select" value={draft.goal} onChange={(e) => setDraft({ ...draft, goal: e.target.value })}><option value="עלייה במסת שריר">עלייה במסת שריר</option><option value="חיטוב וירידה במשקל">חיטוב וירידה במשקל</option></select></div>
        <div className="grid-2 form-group">
          <div><label className="form-label" htmlFor="settingCalTarget">קלוריות יומיות</label><input id="settingCalTarget" type="number" min="500" className="input input-center" value={draft.calTarget} onChange={(e) => setDraft({ ...draft, calTarget: e.target.value })} /></div>
          <div><label className="form-label" htmlFor="settingProtTarget">חלבון (גרם)</label><input id="settingProtTarget" type="number" min="0" className="input input-center" value={draft.protTarget} onChange={(e) => setDraft({ ...draft, protTarget: e.target.value })} /></div>
        </div>
        <div className="grid-3 form-group">
          <div><label className="form-label" htmlFor="settingCarbsTarget">פחמימות (ג׳)</label><input id="settingCarbsTarget" type="number" min="0" className="input input-center" value={draft.carbsTarget} onChange={(e) => setDraft({ ...draft, carbsTarget: e.target.value })} /></div>
          <div><label className="form-label" htmlFor="settingFatTarget">שומנים (ג׳)</label><input id="settingFatTarget" type="number" min="0" className="input input-center" value={draft.fatTarget} onChange={(e) => setDraft({ ...draft, fatTarget: e.target.value })} /></div>
          <div><label className="form-label" htmlFor="settingFiberTarget">סיבים (ג׳)</label><input id="settingFiberTarget" type="number" min="0" className="input input-center" value={draft.fiberTarget} onChange={(e) => setDraft({ ...draft, fiberTarget: e.target.value })} /></div>
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={saveSettings}>💾 שמור הגדרות</button>
      </div>
    </section>
  );
}

export default App;
