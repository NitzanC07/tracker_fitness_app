import { useEffect, useRef, useState } from 'react';
import LoginScreen from './components/auth/LoginScreen';
import ConfirmDeleteDialog from './components/common/ConfirmDeleteDialog';
import Toast from './components/common/Toast';
import AppHeader from './components/layout/AppHeader';
import BottomNavigation from './components/layout/BottomNavigation';
import WorkoutsScreen from './screens/WorkoutsScreen';
import NutritionScreen from './screens/NutritionScreen';
import SummaryScreen from './screens/SummaryScreen';
import SettingsScreen from './screens/SettingsScreen';
import WorkoutPlayer from './components/workout/WorkoutPlayer';
import { loadState, persistState } from './storage';
import { isSupabaseConfigured, supabase } from './supabase';
import { loadCloudState, migrateLocalState } from './supabaseData';

function LoadingScreen({ message }) {
  return (
    <main className="login-page">
      <div className="card login-card">
        <div className="empty-state">{message}</div>
      </div>
    </main>
  );
}

export default function App() {
  const [state, setState] = useState(loadState);
  const [activeTab, setActiveTab] = useState('workouts');
  const [toast, setToast] = useState(null);
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(true);
  const [activeWorkoutTemplateId, setActiveWorkoutTemplateId] = useState(null);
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
    document.body.classList.toggle('workout-active', Boolean(activeWorkoutTemplateId));
    document.documentElement.classList.toggle('workout-active', Boolean(activeWorkoutTemplateId));
    return () => {
      document.body.classList.remove('workout-active');
      document.documentElement.classList.remove('workout-active');
    };
  }, [activeWorkoutTemplateId]);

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
          cloudState.mealTemplates.length ||
          cloudState.weights.length ||
          cloudState.medicationItems?.length ||
          cloudState.medicationIntakes?.length ||
          cloudState.exerciseConfigurations?.length ||
          cloudState.workoutTemplates?.length ||
          cloudState.workoutSessions?.length ||
          cloudState.performedSets?.length;

        if (!hasCloudData && !localStorage.getItem(migrationKey)) {
          await migrateLocalState(session.user.id, loadState());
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

  if (authLoading) return <LoadingScreen message="טוען חשבון..." />;
  if (!session) return <LoginScreen />;
  if (dataLoading) return <LoadingScreen message="טוען נתונים מהענן..." />;

  const cloud = { userId: session.user.id };

  return (
    <>
      {!activeWorkoutTemplateId && <AppHeader settings={state.settings} onLogout={logout} />}
      <Toast toast={toast} />
      <ConfirmDeleteDialog />

      <main className={activeWorkoutTemplateId ? 'container workout-container' : 'container'}>
        {activeWorkoutTemplateId ? (
          <WorkoutPlayer
            state={state}
            setState={setState}
            showToast={showToast}
            cloud={cloud}
            templateId={activeWorkoutTemplateId}
            onExit={() => setActiveWorkoutTemplateId(null)}
          />
        ) : (
          <>
        {state.settings.userName && (
          <div className="connected-user">שלום {state.settings.userName}</div>
        )}
        {activeTab === 'workouts' && (
          <WorkoutsScreen
            state={state}
            setState={setState}
            showToast={showToast}
            cloud={cloud}
            onStartTemplate={setActiveWorkoutTemplateId}
          />
        )}
        {activeTab === 'nutrition' && (
          <NutritionScreen state={state} setState={setState} showToast={showToast} cloud={cloud} />
        )}
        {activeTab === 'summary' && (
          <SummaryScreen state={state} setState={setState} showToast={showToast} cloud={cloud} />
        )}
        {activeTab === 'settings' && (
          <SettingsScreen state={state} setState={setState} showToast={showToast} cloud={cloud} />
        )}
          </>
        )}
      </main>

      {!activeWorkoutTemplateId && <BottomNavigation activeTab={activeTab} onChange={switchTab} />}
    </>
  );
}
