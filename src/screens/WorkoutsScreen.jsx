import { useState } from 'react';
import { formatDateShort, getTodayStr } from '../storage';
import { deleteRow, insertWorkout } from '../supabaseData';
import { numberOrZero } from '../utils/format';
import ExerciseBuilder from '../components/workout/ExerciseBuilder';
import WorkoutBuilder from '../components/workout/WorkoutBuilder';

export default function WorkoutsScreen({ state, setState, showToast, cloud, onStartTemplate }) {
  const [mode, setMode] = useState('strength');
  const [cardioType, setCardioType] = useState('ריצה');
  const [cardio, setCardio] = useState({ distance: '', duration: '', notes: '' });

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
          <div className="card">
            <ExerciseBuilder
              state={state}
              setState={setState}
              showToast={showToast}
              cloud={cloud}
            />
          </div>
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
