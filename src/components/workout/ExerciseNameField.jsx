import { useMemo, useState } from 'react';
import { BUILT_IN_EXERCISES } from '../../data/exercises';

export default function ExerciseNameField({ value, customExercises, onChange }) {
  const [open, setOpen] = useState(false);

  const exercises = useMemo(() => [
    ...BUILT_IN_EXERCISES,
    ...(customExercises || []).map((exercise) => ({
      id: exercise.id,
      name: exercise.name,
      category: exercise.category || 'מותאם אישית',
    })),
  ], [customExercises]);

  const filtered = useMemo(() => {
    const query = value.trim().toLowerCase();
    if (!query) return exercises;
    return exercises.filter((exercise) =>
      exercise.name.toLowerCase().includes(query) ||
      exercise.category.toLowerCase().includes(query),
    );
  }, [exercises, value]);

  const exactMatch = exercises.some(
    (exercise) => exercise.name.trim().toLowerCase() === value.trim().toLowerCase(),
  );

  const chooseExercise = (name) => {
    onChange(name);
    setOpen(false);
  };

  return (
    <div className="exercise-picker">
      <input
        id="exName"
        type="text"
        className="input"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        placeholder="חפש תרגיל או הקלד שם חדש..."
        autoComplete="off"
      />

      {open && (
        <div className="exercise-picker-menu" role="listbox">
          {filtered.length > 0 ? filtered.slice(0, 12).map((exercise) => (
            <button
              type="button"
              key={exercise.id}
              className="exercise-picker-option"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseExercise(exercise.name)}
            >
              <span className="exercise-picker-name">{exercise.name}</span>
              <span className="exercise-picker-category">{exercise.category}</span>
            </button>
          )) : (
            <div className="exercise-picker-empty">לא נמצא תרגיל ברשימה</div>
          )}

          {value.trim() && !exactMatch && (
            <button
              type="button"
              className="exercise-picker-custom"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseExercise(value.trim())}
            >
              + השתמש ב־"{value.trim()}" כרשומה חדשה
            </button>
          )}
        </div>
      )}
    </div>
  );
}
