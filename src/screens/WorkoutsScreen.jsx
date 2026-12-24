import { useState } from 'react';
import { getTodayStr } from '../storage';
import { deleteRow, insertWorkout } from '../supabaseData';
import { numberOrZero } from '../utils/format';
import WorkoutBuilder from '../components/workout/WorkoutBuilder';
import { confirmDelete } from '../utils/confirmDelete';

export default function WorkoutsScreen({ state, setState, showToast, cloud, onStartTemplate }) {
  const [mode, setMode] = useState('strength');
  const [cardioType, setCardioType] = useState('ריצה');
  const [cardio, setCardio] = useState({ distance: '', duration: '', notes: '' });
  const [expandedWorkouts, setExpandedWorkouts] = useState([]);

  const formatRecentWorkoutDate = (dateStr) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : dateStr;
  };

  const getRecentWorkoutDifficulty = (notes) => {
    if (!notes) return null;
    const ratings = [...notes.matchAll(/רמת קושי ([1-5])\/5/g)]
      .map((match) => Number(match[1]));
    if (!ratings.length) return null;
    const average = ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
    return average.toFixed(2);
  };

  const toggleWorkoutDetails = (workoutId) => {
    setExpandedWorkouts((previous) =>
      previous.includes(workoutId)
        ? previous.filter((id) => id !== workoutId)
        : [...previous, workoutId],
    );
  };

  const copyWorkoutText = async (workout) => {
    const text = [
      'סיכום אימון',
      `שם האימון: ${workout.name}`,
      `תאריך: ${formatRecentWorkoutDate(workout.date)}`,
      workout.notes,
    ].filter(Boolean).join('\n');

    try {
      await navigator.clipboard.writeText(text);
      showToast('טקסט האימון הועתק!', 'success');
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textArea);
      showToast(copied ? 'טקסט האימון הועתק!' : 'ההעתקה נכשלה', copied ? 'success' : 'error');
    }
  };

  const addCardio = async () => {
    const distance = numberOrZero(cardio.distance);
    const duration = numberOrZero(cardio.duration);
    if (distance <= 0 && duration <= 0) {
      return showToast('נא להזין מרחק או זמן', 'error');
    }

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
        workouts: prev.workouts.map((item) =>
          item.id === entry.id ? { ...item, id: saved.id } : item,
        ),
      }));
      showToast('אימון אירובי נשמר!', 'success');
    } catch (error) {
      console.error('Cardio save failed:', error);
      showToast('האימון נשמר מקומית אך לא בענן', 'error');
    }
  };

  const deleteWorkout = async (workout) => {
    if (!(await confirmDelete(workout.name || 'האימון'))) return;
    const id = workout.id;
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
        <div className="segmented">
          <button
            type="button"
            className={`seg-btn ${mode === 'strength' ? 'active' : ''}`}
            onClick={() => setMode('strength')}
          >
            💪 אימון כוח
          </button>
          <button
            type="button"
            className={`seg-btn ${mode === 'cardio' ? 'active' : ''}`}
            onClick={() => setMode('cardio')}
          >
            🏃 אירובי
          </button>
        </div>
      </div>

      {mode === 'strength' && (
        <>
          <WorkoutBuilder
            state={state}
            setState={setState}
            showToast={showToast}
            cloud={cloud}
            onStartTemplate={onStartTemplate}
          />
        </>
      )}

      {mode === 'cardio' && (
        <div className="card">
          <div className="card-header"><h2 className="card-title">תיעוד אימון אירובי</h2></div>
            <label className="form-label">סוג פעילות</label>
            <div className="pill-row">
              {['ריצה', 'הליכה', 'אופניים', 'אחר'].map((item) => (
                <button
                  type="button"
                  key={item}
                  className={`pill-btn ${cardioType === item ? 'active' : ''}`}
                  onClick={() => setCardioType(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="grid-2 form-group">
              <div>
                <label className="form-label" htmlFor="cardioDistance">מרחק (ק״מ)</label>
                <input
                  id="cardioDistance"
                  type="number"
                  step="0.1"
                  min="0"
                  className="input input-center"
                  value={cardio.distance}
                  onChange={(event) => setCardio({ ...cardio, distance: event.target.value })}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="cardioDuration">זמן (דקות)</label>
                <input
                  id="cardioDuration"
                  type="number"
                  min="0"
                  className="input input-center"
                  value={cardio.duration}
                  onChange={(event) => setCardio({ ...cardio, duration: event.target.value })}
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="cardioNotes">הערות (אופציונלי)</label>
              <input
                id="cardioNotes"
                className="input"
                value={cardio.notes}
                onChange={(event) => setCardio({ ...cardio, notes: event.target.value })}
              />
            </div>
            <button type="button" className="btn btn-primary btn-block" onClick={addCardio}>
              + שמור אימון אירובי
            </button>
        </div>
      )}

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
                <div className="list-item-sub recent-workout-details">
                  <div className="recent-workout-date">תאריך: {formatRecentWorkoutDate(workout.date)}</div>
                  {expandedWorkouts.includes(workout.id) && workout.type === 'כוח' ? (
                    <>
                      <div className="recent-workout-metrics">
                        {workout.unit === 'שניות'
                          ? `${workout.value} שניות × ${workout.sets} סטים`
                          : workout.value > 0
                            ? `${workout.value} ק״ג × ${workout.sets} סטים${workout.reps > 0 ? ` × ${workout.reps} חזרות` : ''}`
                            : `${workout.sets} סטים${workout.reps > 0 ? ` × ${workout.reps} חזרות` : ''}`}
                      </div>
                      {getRecentWorkoutDifficulty(workout.notes) && (
                        <div className="recent-workout-metrics">
                          רמת קושי משוקללת של האימון: {getRecentWorkoutDifficulty(workout.notes)}
                        </div>
                      )}
                      {workout.notes && (
                        <div className="recent-workout-summary">
                          {workout.notes.split('\n').filter(Boolean).map((line, index) => (
                            <div key={`${workout.id}-${index}`}>{line}</div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : expandedWorkouts.includes(workout.id) ? (
                    <div className="recent-workout-metrics">
                      {[workout.distance > 0 ? `${workout.distance} ק״מ` : '', workout.duration > 0 ? `${workout.duration} דקות` : ''].filter(Boolean).join(' • ')}
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="recent-workout-actions">
                <button
                  type="button"
                  className="recent-workout-toggle"
                  onClick={() => toggleWorkoutDetails(workout.id)}
                  aria-expanded={expandedWorkouts.includes(workout.id)}
                  title={expandedWorkouts.includes(workout.id) ? 'הסתר פירוט' : 'הרחב פירוט'}
                >
                  {expandedWorkouts.includes(workout.id) ? '▲' : '▼'}
                </button>
                <button
                  type="button"
                  className="recent-workout-copy"
                  onClick={() => copyWorkoutText(workout)}
                  title="העתק טקסט האימון"
                  aria-label="העתק טקסט האימון"
                >
                  ⧉
                </button>
                <button type="button" className="btn-icon-del" onClick={() => deleteWorkout(workout)} title="מחק">✕</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
