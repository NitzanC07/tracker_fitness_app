import { useState } from 'react';
import { formatDateShort, getTodayStr } from '../storage';
import { deleteRow, insertExercise, insertWorkout, insertExerciseConfiguration } from '../supabaseData';
import { numberOrZero } from '../utils/format';
import ExerciseNameField from '../components/workout/ExerciseNameField';
import ExerciseBuilder from '../components/workout/ExerciseBuilder';
import WorkoutBuilder from '../components/workout/WorkoutBuilder';
import WorkoutPlayer from '../components/workout/WorkoutPlayer';
import { BUILT_IN_EXERCISES } from '../data/exercises';

export default function WorkoutsScreen({ state, setState, showToast, cloud }) {
  const [mode, setMode] = useState('strength');
  const [location, setLocation] = useState('חדר כושר');
  const [unit, setUnit] = useState('weight');
  const [cardioType, setCardioType] = useState('ריצה');
  const [strength, setStrength] = useState({
    name: '',
    value: '',
    sets: '3',
    reps: '',
    notes: '',
    baseExerciseId: null,
    configurationId: null,
    configurationSnapshot: null,
  });
  const [cardio, setCardio] = useState({ distance: '', duration: '', notes: '' });

  const addStrength = async () => {
    const name = strength.name.trim();
    if (!name) return showToast('נא להזין שם תרגיל', 'error');
    let configurationId = strength.configurationId;
    let configurationSnapshot = strength.configurationSnapshot;

    if (strength.baseExerciseId && !configurationId) {
      try {
        const savedConfiguration = await insertExerciseConfiguration(cloud.userId, {
          baseExerciseId: strength.baseExerciseId,
          equipment: configurationSnapshot?.equipment || '',
          base: configurationSnapshot?.base || '',
          grip: configurationSnapshot?.grip || '',
          position: configurationSnapshot?.position || '',
          execution: configurationSnapshot?.execution || '',
          customName: configurationSnapshot?.customName || '',
          isFavorite: false,
        });
        configurationId = savedConfiguration.id;
      } catch (error) {
        console.error('Exercise configuration save before workout failed:', error);
      }
    }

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
      baseExerciseId: strength.baseExerciseId,
      configurationId,
      configurationSnapshot,
      isLegacy: false,
    };
    setState((prev) => ({ ...prev, workouts: [entry, ...prev.workouts] }));
    setStrength({
      name: '',
      value: '',
      sets: '3',
      reps: '',
      notes: '',
      baseExerciseId: null,
      configurationId: null,
      configurationSnapshot: null,
    });

    const isBuiltIn = BUILT_IN_EXERCISES.some(
      (exercise) => exercise.name.trim().toLowerCase() === name.toLowerCase(),
    );
    const isCustom = (state.exercises || []).some(
      (exercise) => exercise.name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (!isBuiltIn && !isCustom) {
      try {
        const exercise = await insertExercise(cloud.userId, name);
        if (exercise) {
          setState((prev) => ({
            ...prev,
            exercises: [
              ...prev.exercises,
              { id: exercise.id, name: exercise.name, category: exercise.category },
            ],
          }));
        }
      } catch (error) {
        console.error('Custom exercise save failed:', error);
      }
    }

    try {
      const saved = await insertWorkout(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        workouts: prev.workouts.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
      }));
      showToast('התרגיל נשמר!', 'success');
    } catch (error) {
      console.error('Workout save failed:', error);
      showToast('האימון נשמר מקומית אך לא בענן', 'error');
    }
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
              <ExerciseNameField
                value={strength.name}
                customExercises={state.exercises}
                onChange={(name) => setStrength({
                  ...strength,
                  name,
                  baseExerciseId: null,
                  configurationId: null,
                  configurationSnapshot: null,
                })}
              />
            </div>
            <ExerciseBuilder
              state={state}
              setState={setState}
              showToast={showToast}
              cloud={cloud}
              onAddConfiguration={(configuration) => {
                setStrength((previous) => ({
                  ...previous,
                  name: configuration.displayName,
                  baseExerciseId: configuration.baseExerciseId,
                  configurationId: configuration.id,
                  configurationSnapshot: {
                    baseExerciseName: configuration.baseExerciseName,
                    equipment: configuration.equipment,
                    base: configuration.base,
                    grip: configuration.grip,
                    position: configuration.position,
                    execution: configuration.execution,
                    customName: configuration.customName,
                  },
                }));
              }}
            />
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

      <WorkoutBuilder
        state={state}
        setState={setState}
        showToast={showToast}
        cloud={cloud}
      />

      <WorkoutPlayer
        state={state}
        setState={setState}
        showToast={showToast}
        cloud={cloud}
      />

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
