import { useEffect, useMemo, useState } from 'react';
import {
  BUILT_IN_EXERCISES,
  EXERCISE_CATEGORIES,
} from '../../data/exercises';
import {
  deleteExerciseConfiguration,
  insertExerciseConfiguration,
} from '../../supabaseData';
import { confirmDelete } from '../../utils/confirmDelete';

const EMPTY_SELECTION = {
  baseExerciseId: '',
  equipment: '',
  base: '',
  grip: '',
  position: '',
  execution: '',
  customName: '',
  isFavorite: false,
};

export function buildAutomaticName(exercise, selection) {
  if (!exercise) return '';
  const parts = [exercise.name];

  if (selection.base && selection.base !== 'רצפה יציבה') {
    if (selection.base === 'ידיים מוגבהות') parts.push(`עם ידיים מוגבהות`);
    else if (selection.base.startsWith('ספסל')) parts.push(`בספסל בשיפוע${selection.base.includes('שלילי') ? ' שלילי' : selection.base.includes('חיובי') ? ' חיובי' : ' שטוח'}`);
    else if (selection.base === 'בוסו') parts.push('על בוסו');
  }
  if (selection.equipment && selection.equipment !== 'משקל גוף') {
    parts.push(`עם ${selection.equipment}`);
  }
  if (selection.grip) parts.push(`באחיזה ${selection.grip}`);
  if (selection.execution && selection.execution !== 'דו-צדדי') parts.push(selection.execution);

  return parts.join(' ');
}

export function getConfigurationDisplayName(exercise, configuration) {
  const customName = typeof configuration?.customName === 'string'
    ? configuration.customName.trim()
    : '';
  return customName || buildAutomaticName(exercise, configuration) || 'תרגיל';
}

export function isSameExerciseVariant(first, second) {
  if (!first || !second) return false;
  const variantKeys = ['baseExerciseId', 'equipment', 'base', 'grip', 'position', 'execution'];
  return variantKeys.every((key) =>
    String(first[key] || '').trim() === String(second[key] || '').trim(),
  );
}

export default function ExerciseBuilder({ state, setState, showToast, cloud }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('הכל');
  const [selection, setSelection] = useState(EMPTY_SELECTION);
  const [saving, setSaving] = useState(false);

  const sortedSavedConfigurations = useMemo(() =>
    [...(state.exerciseConfigurations || [])].sort((first, second) => {
      const firstExercise = BUILT_IN_EXERCISES.find(
        (exercise) => exercise.id === first.baseExerciseId,
      );
      const secondExercise = BUILT_IN_EXERCISES.find(
        (exercise) => exercise.id === second.baseExerciseId,
      );
      const firstName = getConfigurationDisplayName(firstExercise, first);
      const secondName = getConfigurationDisplayName(secondExercise, second);
      return firstName.localeCompare(secondName, 'he', { sensitivity: 'base' });
    }),
  [state.exerciseConfigurations]);

  const filteredExercises = useMemo(() => {
    const query = search.trim().toLowerCase();
    return BUILT_IN_EXERCISES.filter((exercise) => {
      const matchesCategory = categoryFilter === 'הכל' ||
        exercise.category === categoryFilter;
      if (!matchesCategory) return false;
      if (!query) return true;
      return exercise.name.toLowerCase().includes(query) ||
        exercise.category.toLowerCase().includes(query) ||
        exercise.movementPattern.toLowerCase().includes(query);
    });
  }, [search, categoryFilter]);

  const categoryOptions = useMemo(() =>
    ['הכל', ...EXERCISE_CATEGORIES],
  []);

  const selectedExercise = BUILT_IN_EXERCISES.find(
    (exercise) => exercise.id === selection.baseExerciseId,
  ) || null;
  const automaticName = buildAutomaticName(selectedExercise, selection);
  const displayName = selection.customName.trim() || automaticName;

  useEffect(() => {
    if (!selectedExercise) return;
    setSelection((previous) => {
      const next = { ...previous };
      for (const attributeName of ['equipment', 'base', 'grip', 'position', 'execution']) {
        const allowed = selectedExercise.attributes?.[attributeName] || [];
        if (allowed.length && !allowed.includes(next[attributeName])) {
          next[attributeName] = '';
        }
      }
      return next;
    });
  }, [selection.baseExerciseId]);

  const chooseExercise = (exercise) => {
    setSelection({
      ...EMPTY_SELECTION,
      baseExerciseId: exercise.id,
    });
  };

  const updateSelection = (key, value) => {
    setSelection((previous) => ({ ...previous, [key]: value }));
  };

  const configuration = selectedExercise ? {
    id: null,
    baseExerciseId: selectedExercise.id,
    baseExerciseName: selectedExercise.name,
    equipment: selection.equipment,
    base: selection.base,
    grip: selection.grip,
    position: selection.position,
    execution: selection.execution,
    customName: selection.customName.trim(),
    isFavorite: selection.isFavorite,
  } : null;

  const duplicateConfiguration = useMemo(() =>
    configuration
      ? (state.exerciseConfigurations || []).find((item) =>
        isSameExerciseVariant(item, configuration),
      ) || null
      : null,
  [configuration, state.exerciseConfigurations]);

  const saveConfiguration = async () => {
    if (!configuration) return showToast('נא לבחור תרגיל בסיס', 'error');
    if (duplicateConfiguration) {
      const duplicateExercise = BUILT_IN_EXERCISES.find(
        (exercise) => exercise.id === duplicateConfiguration.baseExerciseId,
      );
      const duplicateName = getConfigurationDisplayName(duplicateExercise, duplicateConfiguration);
      showToast(`הרכבה זו כבר קיימת: ${duplicateName}`, 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await insertExerciseConfiguration(cloud.userId, configuration);
      const savedConfiguration = {
        ...configuration,
        id: saved.id,
        isFavorite: true,
      };
      setState((previous) => ({
        ...previous,
        exerciseConfigurations: [
          ...(previous.exerciseConfigurations || []).filter((item) =>
            item.id !== savedConfiguration.id,
          ),
          savedConfiguration,
        ],
      }));
      setSelection((previous) => ({ ...previous, isFavorite: true }));
      showToast('ההרכבה נשמרה לשימוש חוזר!', 'success');
    } catch (error) {
      console.error('Exercise configuration save failed:', error);
      showToast('שמירת ההרכבה נכשלה', 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeConfiguration = async (configurationId) => {
    const configuration = (state.exerciseConfigurations || []).find((item) => item.id === configurationId);
    const baseExercise = BUILT_IN_EXERCISES.find(
      (exercise) => exercise.id === configuration?.baseExerciseId,
    );
    const name = configuration
      ? getConfigurationDisplayName(baseExercise, configuration)
      : 'ההרכבה';
    if (!confirmDelete(name)) return;
    setSaving(true);
    try {
      await deleteExerciseConfiguration(cloud.userId, configurationId);
      setState((previous) => ({
        ...previous,
        exerciseConfigurations: (previous.exerciseConfigurations || []).filter((item) =>
          item.id !== configurationId,
        ),
        workoutTemplates: (previous.workoutTemplates || []).map((template) => ({
          ...template,
          blocks: (template.blocks || []).map((block) => ({
            ...block,
            exercises: (block.exercises || []).filter((exercise) =>
              exercise.configurationId !== configurationId,
            ),
          })),
        })),
      }));
      showToast('ההרכבה שנשמרה נמחקה', 'success');
    } catch (error) {
      console.error('Exercise configuration delete failed:', error);
      showToast('מחיקת ההרכבה נכשלה', 'error');
    } finally {
      setSaving(false);
    }
  };

  const renderAttribute = (key, label) => {
    if (!selectedExercise) return null;
    const values = selectedExercise.attributes?.[key] || [];
    if (!values.length) return null;
    return (
      <div key={key} className="form-group">
        <label className="form-label" htmlFor={`exercise-${key}`}>{label}</label>
        <select
          id={`exercise-${key}`}
          className="select"
          value={selection[key]}
          onChange={(event) => updateSelection(key, event.target.value)}
        >
          <option value="">לא נבחר</option>
          {values.map((value) => (
            <option value={value} key={value}>{value}</option>
          ))}
        </select>
      </div>
    );
  };

  return (
    <div className="exercise-builder">
      <button
        type="button"
        className="btn btn-secondary btn-block"
        onClick={() => setOpen((previous) => !previous)}
      >
        {open ? 'סגור בונה תרגילים' : '+ הרכב תרגיל מודולרי'}
      </button>

      {open && (
        <div className="exercise-builder-panel">
          {(state.exerciseConfigurations || []).length > 0 && (
            <div className="exercise-builder-saved">
              <span className="exercise-builder-preview-label">תרגילים שנשמרו</span>
              <div className="item-list">
                {sortedSavedConfigurations.map((item) => {
                  const baseExercise = BUILT_IN_EXERCISES.find(
                    (exercise) => exercise.id === item.baseExerciseId,
                  );
                  const name = getConfigurationDisplayName(baseExercise, item);
                  return (
                    <div className="list-item" key={item.id}>
                      <div className="list-item-content">
                        <div className="list-item-title">{name}</div>
                      </div>
                      <button
                        type="button"
                        className="btn-icon-del"
                        onClick={() => removeConfiguration(item.id)}
                        title="מחק הרכבה"
                        disabled={saving}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="exerciseBuilderSearch">בחר תרגיל בסיס או חפש</label>
            <input
              id="exerciseBuilderSearch"
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="שם, קבוצת שרירים או דפוס תנועה"
            />
          </div>

          <div className="pill-row" aria-label="סינון לפי קבוצת שרירים">
            {categoryOptions.map((category) => (
              <button
                type="button"
                key={category}
                className={`pill-btn ${categoryFilter === category ? 'active' : ''}`}
                onClick={() => setCategoryFilter(category)}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="exercise-builder-catalog">
            {filteredExercises.map((exercise) => (
              <button
                type="button"
                key={exercise.id}
                className={`exercise-builder-option ${selection.baseExerciseId === exercise.id ? 'active' : ''}`}
                onClick={() => chooseExercise(exercise)}
              >
                <span className="exercise-builder-option-name">{exercise.name}</span>
                <span className="exercise-builder-option-meta">
                  {exercise.category} · {exercise.movementPattern}
                </span>
              </button>
            ))}
          </div>

          {selectedExercise && (
            <>
              <div className="exercise-builder-attributes">
                {renderAttribute('equipment', 'ציוד')}
                {renderAttribute('base', 'בסיס הביצוע')}
                {renderAttribute('grip', 'אחיזה')}
                {renderAttribute('position', 'תנוחת ביצוע')}
                {renderAttribute('execution', 'אופן ביצוע')}
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="exerciseCustomName">שם חופשי להרכבה (אופציונלי)</label>
                <input
                  id="exerciseCustomName"
                  className="input"
                  value={selection.customName}
                  onChange={(event) => updateSelection('customName', event.target.value)}
                  placeholder={automaticName}
                />
              </div>

              <div className="exercise-builder-preview">
                <span className="exercise-builder-preview-label">שם התרגיל המורכב</span>
                <strong>{displayName}</strong>
              </div>

              {duplicateConfiguration && (
                <div className="exercise-builder-duplicate" role="alert">
                  הרכבה זו כבר קיימת בשם <strong>
                    {getConfigurationDisplayName(
                      selectedExercise,
                      duplicateConfiguration,
                    )}
                  </strong>
                </div>
              )}

              <button type="button" className="btn btn-primary btn-block" onClick={saveConfiguration} disabled={saving || Boolean(duplicateConfiguration)}>
                {saving
                  ? 'שומר...'
                  : duplicateConfiguration
                    ? 'ההרכבה כבר שמורה'
                    : 'שמור לשימוש חוזר'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
