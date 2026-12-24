import { useMemo, useState } from 'react';
import {
  BUILT_IN_EXERCISES,
  EXERCISE_CATEGORIES,
} from '../../data/exercises';
import {
  buildAutomaticName,
} from '../../utils/exerciseConfiguration';
import {
  deleteWorkoutTemplate,
  findOrCreateExerciseConfiguration,
  insertWorkoutTemplate,
  updateWorkoutTemplate,
} from '../../supabaseData';
import { confirmDelete } from '../../utils/confirmDelete';

function getTemplateSaveErrorMessage(error) {
  const code = error?.code;
  const message = String(error?.message || '').trim();
  const detail = String(error?.details || '').trim();

  if (code === '23503') {
    if (message.includes('configuration_id') || detail.includes('configuration_id')) {
      return 'שמירת תבנית האימון נכשלה: אחד מהתרגילים כבר אינו קיים במאגר. הסר אותו מהבלוק והוסף אותו מחדש.';
    }
    return 'שמירת תבנית האימון נכשלה: קיימת הפניה לתרגיל או לנתון שכבר אינו קיים.';
  }
  if (code === '23505') {
    return 'שמירת תבנית האימון נכשלה: תבנית עם אותה מיקום או שם כבר קיימת.';
  }
  if (code === '23514') {
    return 'שמירת תבנית האימון נכשלה: אחד מהנתונים אינו תקין (לדוגמה: מספר סבבים או מנוחה שלילית).';
  }
  if (code === '42501' || code === 'PGRST301') {
    return 'שמירת תבנית האימון נכשלה: אין הרשאה לשמור למשתמש הנוכחי. רענן את ההתחברות ונסה שוב.';
  }
  if (code === 'PGRST204' || code === '42703') {
    return 'שמירת תבנית האימון נכשלה: מבנה הנתונים בענן אינו תואם לגרסת האפליקציה.';
  }
  if (message) {
    return `שמירת תבנית האימון נכשלה: ${message}`;
  }
  return 'שמירת תבנית האימון נכשלה: אירעה שגיאה בלתי מזוהה.';
}

const BLOCK_LABELS = {
  straight: 'סטים רגילים',
  circuit: 'סבבים',
  superset: 'סופר סט',
};

export default function WorkoutBuilder({ state, setState, showToast, cloud, onStartTemplate }) {
  const [open, setOpen] = useState(false);
  const [movementFilter, setMovementFilter] = useState('הכל');
  const [templateName, setTemplateName] = useState('');
  const [templateDescription, setTemplateDescription] = useState('');
  const [blocks, setBlocks] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState(null);
  const [exerciseDraftBlockId, setExerciseDraftBlockId] = useState(null);
  const [exerciseDraftSearch, setExerciseDraftSearch] = useState('');
  const [exerciseDraftCategory, setExerciseDraftCategory] = useState('הכל');
  const [exerciseDraft, setExerciseDraft] = useState({
    exerciseMode: 'base',
    baseExerciseId: '',
    customName: '',
    customCategory: '',
    measurementType: 'reps',
    equipment: '',
    base: '',
    grip: '',
    position: '',
    execution: '',
  });

  const configurations = state.exerciseConfigurations || [];
  const configurationOptions = useMemo(() => configurations.map((configuration) => {
    const exercise = BUILT_IN_EXERCISES.find((item) => item.id === configuration.baseExerciseId);
    const attributes = [
      configuration.equipment,
      configuration.base,
      configuration.grip,
      configuration.position,
      configuration.execution,
    ].filter(Boolean);
    return {
      ...configuration,
      label: [
        configuration.isCustom
          ? configuration.customName
          : configuration.customName ||
          exercise?.name ||
          'תרגיל',
        ...attributes,
      ].join(' · '),
    };
  }), [configurations]);

  const filteredDraftExercises = useMemo(() => {
    const query = exerciseDraftSearch.trim().toLowerCase();
    return BUILT_IN_EXERCISES.filter((exercise) => {
      const matchesCategory =
        exerciseDraftCategory === 'הכל' ||
        exercise.category === exerciseDraftCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      return exercise.name.toLowerCase().includes(query) ||
        exercise.category.toLowerCase().includes(query) ||
        exercise.movementPattern.toLowerCase().includes(query);
    });
  }, [exerciseDraftSearch, exerciseDraftCategory]);

  const addBlock = (blockType) => {
    setBlocks((previous) => [
      ...previous,
      {
        id: `block-${Date.now()}`,
        blockType,
        position: previous.length,
        rounds: blockType === 'straight' ? 1 : 3,
        restBetweenExercisesSeconds: blockType === 'superset' ? 0 : 20,
        restBetweenRoundsSeconds: 90,
        restBetweenBlocksSeconds: 0,
        exercises: [],
      },
    ]);
  };

  const updateBlock = (blockId, updates) => {
    setBlocks((previous) => previous.map((block) =>
      block.id === blockId ? { ...block, ...updates } : block,
    ));
  };

  const moveBlock = (blockId, direction) => {
    setBlocks((previous) => {
      const next = [...previous];
      const index = next.findIndex((block) => block.id === blockId);
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= next.length) return previous;
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return next.map((block, position) => ({ ...block, position }));
    });
  };

  const removeBlock = async (blockId) => {
    if (!(await confirmDelete('הבלוק'))) return;
    setBlocks((previous) => previous
      .filter((block) => block.id !== blockId)
      .map((block, position) => ({ ...block, position })),
    );
  };

  const addSavedExercise = (blockId, configurationOrId) => {
    const configuration = typeof configurationOrId === 'object'
      ? configurationOrId
      : configurations.find((item) => item.id === configurationOrId);
    if (!configuration) return;
    const baseExercise = BUILT_IN_EXERCISES.find(
      (item) => item.id === configuration?.baseExerciseId,
    );
    const isTimeBased = configuration?.isCustom
      ? configuration.measurementType === 'time'
      : baseExercise?.measurementType === 'time';
    setBlocks((previous) => previous.map((block) => {
      if (block.id !== blockId) return block;
      return {
        ...block,
        exercises: [
          ...block.exercises,
          {
            id: `block-exercise-${Date.now()}`,
            configurationId: configuration.id,
            position: block.exercises.length,
            targetSets: block.blockType === 'straight' ? 3 : null,
            targetReps: isTimeBased ? null : 10,
            targetTimeSeconds: isTimeBased ? 60 : null,
            targetWeight: null,
            restBetweenSetsSeconds: block.blockType === 'straight' ? 90 : 0,
            notes: '',
          },
        ],
      };
    }));
  };

  const openExerciseDraft = (blockId) => {
    setExerciseDraftBlockId((current) => current === blockId ? null : blockId);
    setExerciseDraftSearch('');
    setExerciseDraftCategory('הכל');
    setExerciseDraft({
      exerciseMode: 'base',
      baseExerciseId: '',
      customName: '',
      customCategory: '',
      measurementType: 'reps',
      equipment: '',
      base: '',
      grip: '',
      position: '',
      execution: '',
    });
  };

  const updateExerciseDraft = (key, value) => {
    setExerciseDraft((previous) => {
      const next = { ...previous, [key]: value };
      if (key === 'baseExerciseId') {
        const exercise = BUILT_IN_EXERCISES.find((item) => item.id === value);
        for (const attributeName of ['equipment', 'base', 'grip', 'position', 'execution']) {
          const allowed = exercise?.attributes?.[attributeName] || [];
          if (allowed.length && !allowed.includes(next[attributeName])) {
            next[attributeName] = '';
          }
        }
      }
      return next;
    });
  };

  const addNewExercise = async (blockId) => {
    if (exerciseDraft.exerciseMode === 'base' && !exerciseDraft.baseExerciseId) {
      showToast('נא לבחור תרגיל בסיס', 'error');
      return;
    }
    if (exerciseDraft.exerciseMode === 'custom') {
      if (!exerciseDraft.customName.trim()) {
        showToast('נא להזין שם לתרגיל המותאם', 'error');
        return;
      }
      if (!exerciseDraft.customCategory) {
        showToast('נא לבחור קטגוריה לתרגיל המותאם', 'error');
        return;
      }
    }

    if (exerciseDraft.exerciseMode === 'custom') {
      const configuration = {
        id: null,
        baseExerciseId: null,
        baseExerciseName: exerciseDraft.customName.trim(),
        customName: exerciseDraft.customName.trim(),
        isCustom: true,
        customCategory: exerciseDraft.customCategory,
        measurementType: exerciseDraft.measurementType,
      };
      setSaving(true);
      try {
        const saved = await findOrCreateExerciseConfiguration(cloud.userId, configuration);
        const savedConfiguration = { ...configuration, id: saved.id };
        setState((previous) => ({
          ...previous,
          exerciseConfigurations: [
            ...(previous.exerciseConfigurations || []).filter((item) =>
              item.id !== savedConfiguration.id,
            ),
            savedConfiguration,
          ],
        }));
        addSavedExercise(blockId, savedConfiguration);
        setExerciseDraftBlockId(null);
        showToast('התרגיל המותאם נוסף לאימון', 'success');
      } catch (error) {
        console.error('Custom exercise creation failed:', error);
        showToast(
          error?.message
            ? `הוספת התרגיל המותאם נכשלה: ${error.message}`
            : 'הוספת התרגיל המותאם נכשלה',
          'error',
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    const baseExercise = BUILT_IN_EXERCISES.find(
      (item) => item.id === exerciseDraft.baseExerciseId,
    );
    const configuration = {
      id: null,
      baseExerciseId: exerciseDraft.baseExerciseId,
      baseExerciseName: baseExercise?.name || '',
      equipment: exerciseDraft.equipment,
      base: exerciseDraft.base,
      grip: exerciseDraft.grip,
      position: exerciseDraft.position,
      execution: exerciseDraft.execution,
      customName: exerciseDraft.customName.trim(),
      isCustom: false,
      customCategory: '',
      measurementType: 'reps',
    };

    setSaving(true);
    try {
      const saved = await findOrCreateExerciseConfiguration(cloud.userId, configuration);
      const savedConfiguration = {
        ...configuration,
        id: saved.id,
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
      addSavedExercise(blockId, savedConfiguration);
      setExerciseDraftBlockId(null);
      showToast('התרגיל נוסף לאימון', 'success');
    } catch (error) {
      console.error('Exercise creation while building workout failed:', error);
      const message = String(error?.message || '').trim();
      showToast(
        message
          ? `הוספת התרגיל לאימון נכשלה: ${message}`
          : 'הוספת התרגיל לאימון נכשלה',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const updateExercise = (blockId, exerciseId, updates) => {
    setBlocks((previous) => previous.map((block) => {
      if (block.id !== blockId) return block;
      return {
        ...block,
        exercises: block.exercises.map((exercise) =>
          exercise.id === exerciseId ? { ...exercise, ...updates } : exercise,
        ),
      };
    }));
  };

  const moveExercise = (blockId, exerciseId, direction) => {
    setBlocks((previous) => previous.map((block) => {
      if (block.id !== blockId) return block;
      const next = [...block.exercises];
      const index = next.findIndex((exercise) => exercise.id === exerciseId);
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= next.length) return block;
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return {
        ...block,
        exercises: next.map((exercise, position) => ({ ...exercise, position })),
      };
    }));
  };

  const removeExercise = async (blockId, exerciseId) => {
    if (!(await confirmDelete('התרגיל'))) return;
    setBlocks((previous) => previous.map((block) => {
      if (block.id !== blockId) return block;
      return {
        ...block,
        exercises: block.exercises
          .filter((exercise) => exercise.id !== exerciseId)
          .map((exercise, position) => ({ ...exercise, position })),
      };
    }));
  };

  const saveTemplate = async () => {
    if (!templateName.trim()) return showToast('נא להזין שם לתבנית האימון', 'error');
    if (!blocks.length) return showToast('נא להוסיף לפחות בלוק אחד', 'error');
    if (blocks.some((block) => block.exercises.length === 0)) {
      return showToast('כל בלוק חייב להכיל לפחות תרגיל אחד', 'error');
    }
    if (blocks.some((block) =>
      block.blockType === 'superset' && block.exercises.length > 3,
    )) {
      return showToast('סופר סט יכול להכיל עד שלושה תרגילים', 'error');
    }
    setSaving(true);
    try {
      const normalizedBlocks = [];
      for (const block of blocks) {
        const normalizedExercises = [];
        for (const exercise of block.exercises || []) {
          const configuration = configurations.find((item) =>
            item.id === exercise.configurationId,
          );
          if (!configuration) {
            throw new Error('אחד מהתרגילים אינו קיים בהגדרות האימון. הסר אותו מהבלוק והוסף אותו מחדש.');
          }
          const savedConfiguration = await findOrCreateExerciseConfiguration(
            cloud.userId,
            configuration,
          );
          normalizedExercises.push({
            ...exercise,
            configurationId: savedConfiguration.id,
          });
        }
        normalizedBlocks.push({
          ...block,
          exercises: normalizedExercises,
        });
      }

      const template = {
        id: `workout-template-${Date.now()}`,
        name: templateName.trim(),
        description: templateDescription.trim(),
        blocks: normalizedBlocks,
      };

      const saved = editingTemplateId
        ? await updateWorkoutTemplate(cloud.userId, { ...template, id: editingTemplateId })
        : await insertWorkoutTemplate(cloud.userId, template);
      setState((previous) => ({
        ...previous,
        workoutTemplates: [
          ...(previous.workoutTemplates || []).filter((item) => item.id !== saved.id),
          saved,
        ],
      }));
      setTemplateName('');
      setTemplateDescription('');
      setBlocks([]);
      setEditingTemplateId(null);
      showToast(editingTemplateId ? 'תבנית האימון עודכנה!' : 'תבנית האימון נשמרה!', 'success');
    } catch (error) {
      console.error('Workout template save failed:', error);
      showToast(getTemplateSaveErrorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const editTemplate = (template) => {
    setEditingTemplateId(template.id);
    setTemplateName(template.name);
    setTemplateDescription(template.description || '');
    setBlocks(JSON.parse(JSON.stringify(template.blocks || [])));
    setExerciseDraftBlockId(null);
    setOpen(true);
  };

  const removeTemplate = async (templateId) => {
    const template = templates.find((item) => item.id === templateId);
    if (!(await confirmDelete(template?.name || 'תבנית האימון'))) return;
    try {
      await deleteWorkoutTemplate(cloud.userId, templateId);
      setState((previous) => ({
        ...previous,
        workoutTemplates: (previous.workoutTemplates || []).filter((template) =>
          template.id !== templateId,
        ),
      }));
      showToast('תבנית האימון נמחקה', 'success');
    } catch (error) {
      console.error('Workout template delete failed:', error);
      showToast('מחיקת תבנית האימון נכשלה', 'error');
    }
  };

  const templates = state.workoutTemplates || [];
  const movementPatternSummary = useMemo(() => {
    const summary = {};
    for (const block of blocks) {
      for (const exercise of block.exercises || []) {
        const configuration = configurations.find((item) => item.id === exercise.configurationId);
        const baseExercise = BUILT_IN_EXERCISES.find(
          (item) => item.id === configuration?.baseExerciseId,
        );
        if (!baseExercise) continue;
        const pattern = baseExercise.movementPattern;
        summary[pattern] = (summary[pattern] || 0) + 1;
      }
    }
    return Object.entries(summary);
  }, [blocks, configurations]);

  const exerciseMatchesMovementFilter = (exercise) => {
    if (movementFilter === 'הכל') return true;
    const configuration = configurations.find((item) => item.id === exercise.configurationId);
    const baseExercise = BUILT_IN_EXERCISES.find(
      (item) => item.id === configuration?.baseExerciseId,
    );
    return baseExercise?.movementPattern === movementFilter;
  };

  return (
    <div className="card workout-builder-card">
      <div className="card-header">
        <h3 className="card-title">תבניות אימון</h3>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen((previous) => !previous)}>
          {open ? 'סגור' : 'בנה אימון'}
        </button>
      </div>

      {open && (
        <div className="workout-builder">
          <div className="grid-2 form-group">
            <div>
              <label className="form-label" htmlFor="workoutTemplateName">שם התבנית</label>
              <input
                id="workoutTemplateName"
                className="input"
                value={templateName}
                onChange={(event) => setTemplateName(event.target.value)}
                placeholder="לדוגמה: פלג גוף עליון"
              />
            </div>
            <div>
              <label className="form-label" htmlFor="workoutTemplateDescription">תיאור אופציונלי</label>
              <input
                id="workoutTemplateDescription"
                className="input"
                value={templateDescription}
                onChange={(event) => setTemplateDescription(event.target.value)}
                placeholder="הערה קצרה"
              />
            </div>
          </div>

          <div className="block-actions">
            {Object.entries(BLOCK_LABELS).map(([blockType, label]) => (
              <button
                type="button"
                key={blockType}
                className="btn btn-ghost btn-sm"
                onClick={() => addBlock(blockType)}
              >
                + {label}
              </button>
            ))}
          </div>

          {blocks.length === 0 ? (
            <div className="empty-state">הוסף בלוק כדי להתחיל לבנות את האימון.</div>
          ) : (
            <>
              <div className="movement-summary">
                <div className="movement-summary-title">תמהיל דפוסי תנועה בתבנית</div>
                {movementPatternSummary.length === 0 ? (
                  <div className="card-meta">עדיין לא נוספו תרגילים.</div>
                ) : movementPatternSummary.map(([pattern, count]) => (
                  <span className="movement-summary-chip" key={pattern}>
                    {pattern} · {count}
                  </span>
                ))}
                <div className="movement-summary-note">
                  כלי תכנון בלבד — לא מדד איזון אוטומטי.
                </div>
              </div>
              <div className="movement-filter-row">
                {['הכל', ...Array.from(new Set(BUILT_IN_EXERCISES.map((exercise) => exercise.movementPattern)))].map((pattern) => (
                  <button
                    type="button"
                    key={pattern}
                    className={`pill-btn ${movementFilter === pattern ? 'active' : ''}`}
                    onClick={() => setMovementFilter(pattern)}
                  >
                    {pattern}
                  </button>
                ))}
              </div>
            <div className="workout-block-list">
              {blocks.map((block, blockIndex) => (
                <div className="workout-block" key={block.id}>
                  <div className="workout-block-header">
                    <div>
                      <div className="workout-block-title">
                        בלוק {blockIndex + 1}: {BLOCK_LABELS[block.blockType]}
                      </div>
                    </div>
                    <div className="workout-block-controls">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveBlock(block.id, -1)} disabled={blockIndex === 0}>↑</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveBlock(block.id, 1)} disabled={blockIndex === blocks.length - 1}>↓</button>
                      <button type="button" className="btn-icon-del" onClick={() => removeBlock(block.id)} title="מחק בלוק">✕</button>
                    </div>
                  </div>

                  <div className="grid-2 form-group">
                    {block.blockType !== 'straight' && (
                      <div>
                        <label className="form-label" htmlFor={`rounds-${block.id}`}>מספר סבבים</label>
                        <input
                          id={`rounds-${block.id}`}
                          type="number"
                          min="1"
                          className="input input-center"
                          value={block.rounds}
                          onChange={(event) => updateBlock(block.id, { rounds: Math.max(1, Number(event.target.value || 1)) })}
                        />
                      </div>
                    )}
                    <div>
                      <label className="form-label" htmlFor={`restExercise-${block.id}`}>מנוחה בין תרגילים (שניות)</label>
                      <input
                        id={`restExercise-${block.id}`}
                        type="number"
                        min="0"
                        className="input input-center"
                        value={block.restBetweenExercisesSeconds}
                        onChange={(event) => updateBlock(block.id, { restBetweenExercisesSeconds: Math.max(0, Number(event.target.value || 0)) })}
                      />
                    </div>
                    {block.blockType !== 'straight' && (
                      <div>
                        <label className="form-label" htmlFor={`restRounds-${block.id}`}>מנוחה בין סבבים (שניות)</label>
                        <input
                          id={`restRounds-${block.id}`}
                          type="number"
                          min="0"
                          className="input input-center"
                          value={block.restBetweenRoundsSeconds}
                          onChange={(event) => updateBlock(block.id, { restBetweenRoundsSeconds: Math.max(0, Number(event.target.value || 0)) })}
                        />
                      </div>
                    )}
                  </div>

                  <div className="block-exercise-list">
                    {block.exercises
                      .filter(exerciseMatchesMovementFilter)
                      .map((exercise) => {
                        const exerciseIndex = block.exercises.findIndex((item) => item.id === exercise.id);
                        const configuration = configurationOptions.find(
                          (item) => item.id === exercise.configurationId,
                        );
                        const baseExercise = BUILT_IN_EXERCISES.find(
                          (item) => item.id === configuration?.baseExerciseId,
                        );
                        const isTimeBased = configuration?.isCustom
                          ? configuration.measurementType === 'time'
                          : baseExercise?.measurementType === 'time';
                        return (
                      <div className="block-exercise" key={exercise.id}>
                        <div className="block-exercise-header">
                          <select
                            className="select"
                            value={exercise.configurationId}
                            aria-label={`תרגיל ${exerciseIndex + 1}`}
                            onChange={(event) => updateExercise(block.id, exercise.id, { configurationId: event.target.value })}
                          >
                            {configurationOptions.map((configuration) => (
                              <option value={configuration.id} key={configuration.id}>{configuration.label}</option>
                            ))}
                          </select>
                          <div className="workout-block-controls">
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveExercise(block.id, exercise.id, -1)} disabled={exerciseIndex === 0}>↑</button>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => moveExercise(block.id, exercise.id, 1)} disabled={exerciseIndex === block.exercises.length - 1}>↓</button>
                            <button type="button" className="btn-icon-del" onClick={() => removeExercise(block.id, exercise.id)} title="הסר תרגיל">✕</button>
                          </div>
                        </div>
                        <div className="grid-3 form-group">
                          {block.blockType === 'straight' && (
                            <div>
                              <label className="form-label">סטים</label>
                              <input type="number" min="1" className="input input-center" value={exercise.targetSets || ''} onChange={(event) => updateExercise(block.id, exercise.id, { targetSets: Math.max(1, Number(event.target.value || 1)) })} />
                            </div>
                          )}
                          {!isTimeBased && (
                            <div>
                              <label className="form-label">חזרות</label>
                              <input type="number" min="0" className="input input-center" value={exercise.targetReps || ''} onChange={(event) => updateExercise(block.id, exercise.id, { targetReps: Math.max(0, Number(event.target.value || 0)) })} />
                            </div>
                          )}
                          <div>
                            <label className="form-label">מנוחה בין סטים</label>
                            <input type="number" min="0" className="input input-center" value={exercise.restBetweenSetsSeconds} onChange={(event) => updateExercise(block.id, exercise.id, { restBetweenSetsSeconds: Math.max(0, Number(event.target.value || 0)) })} />
                          </div>
                        </div>
                        <div className="grid-2 form-group">
                          <div>
                            <label className="form-label">זמן מתוכנן (שניות)</label>
                            <input type="number" min="0" className="input input-center" value={exercise.targetTimeSeconds || ''} onChange={(event) => updateExercise(block.id, exercise.id, { targetTimeSeconds: Math.max(0, Number(event.target.value || 0)) })} />
                          </div>
                          <div>
                            <label className="form-label">משקל מתוכנן (ק״ג)</label>
                            <input type="number" min="0" step="0.5" className="input input-center" value={exercise.targetWeight || ''} onChange={(event) => updateExercise(block.id, exercise.id, { targetWeight: Math.max(0, Number(event.target.value || 0)) })} />
                          </div>
                        </div>
                      </div>
                        );
                      })}
                  </div>

                  {exerciseDraftBlockId === block.id ? (
                    <div className="workout-exercise-draft">
                      <div className="segmented" aria-label="סוג תרגיל">
                        <button
                          type="button"
                          className={`seg-btn ${exerciseDraft.exerciseMode === 'base' ? 'active' : ''}`}
                          onClick={() => updateExerciseDraft('exerciseMode', 'base')}
                        >
                          תרגיל בסיס
                        </button>
                        <button
                          type="button"
                          className={`seg-btn ${exerciseDraft.exerciseMode === 'custom' ? 'active' : ''}`}
                          onClick={() => updateExerciseDraft('exerciseMode', 'custom')}
                        >
                          תרגיל מותאם אישית
                        </button>
                      </div>

                      {exerciseDraft.exerciseMode === 'custom' ? (
                        <>
                          <div className="form-group">
                            <label className="form-label" htmlFor={`draft-custom-name-${block.id}`}>שם התרגיל</label>
                            <input
                              id={`draft-custom-name-${block.id}`}
                              className="input"
                              value={exerciseDraft.customName}
                              onChange={(event) => updateExerciseDraft('customName', event.target.value)}
                              placeholder="לדוגמה: יציבה על שרוך"
                            />
                          </div>
                          <div className="workout-exercise-draft-grid">
                            <div className="form-group">
                              <span className="form-label">קטגוריה</span>
                              <div className="workout-category-options" aria-label="קטגוריית תרגיל מותאם">
                                {EXERCISE_CATEGORIES.map((category) => (
                                  <button
                                    type="button"
                                    key={category}
                                    className={`pill-btn ${exerciseDraft.customCategory === category ? 'active' : ''}`}
                                    onClick={() => updateExerciseDraft('customCategory', category)}
                                  >
                                    {category}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="form-group">
                              <span className="form-label">סוג מדידה</span>
                              <div className="segmented" aria-label="סוג מדידה">
                                <button
                                  type="button"
                                  className={`seg-btn ${exerciseDraft.measurementType === 'reps' ? 'active' : ''}`}
                                  onClick={() => updateExerciseDraft('measurementType', 'reps')}
                                >
                                  חזרות
                                </button>
                                <button
                                  type="button"
                                  className={`seg-btn ${exerciseDraft.measurementType === 'time' ? 'active' : ''}`}
                                  onClick={() => updateExerciseDraft('measurementType', 'time')}
                                >
                                  זמן
                                </button>
                              </div>
                            </div>
                          </div>
                          <div className="workout-draft-actions">
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => addNewExercise(block.id)} disabled={saving}>
                              הוסף לאימון
                            </button>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExerciseDraftBlockId(null)}>
                              ביטול
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="form-group">
                            <label className="form-label" htmlFor={`draft-exercise-search-${block.id}`}>חיפוש תרגיל בסיס</label>
                            <input
                              id={`draft-exercise-search-${block.id}`}
                              className="input"
                              value={exerciseDraftSearch}
                              onChange={(event) => setExerciseDraftSearch(event.target.value)}
                              placeholder="שם תרגיל או קטגוריה"
                            />
                          </div>
                          <div className="pill-row" aria-label="סינון קטגוריית תרגיל בסיס">
                            {['הכל', ...EXERCISE_CATEGORIES].map((category) => (
                              <button
                                type="button"
                                key={category}
                                className={`pill-btn ${exerciseDraftCategory === category ? 'active' : ''}`}
                                onClick={() => setExerciseDraftCategory(category)}
                              >
                                {category}
                              </button>
                            ))}
                          </div>
                          <div className="workout-exercise-catalog" role="listbox">
                            {filteredDraftExercises.map((exercise) => (
                              <button
                                type="button"
                                key={exercise.id}
                                className={`workout-exercise-option ${exerciseDraft.baseExerciseId === exercise.id ? 'active' : ''}`}
                                onClick={() => updateExerciseDraft('baseExerciseId', exercise.id)}
                              >
                                <span className="workout-exercise-option-name">{exercise.name}</span>
                                <span className="workout-exercise-option-meta">
                                  {exercise.category} · {exercise.movementPattern}
                                </span>
                              </button>
                            ))}
                            {filteredDraftExercises.length === 0 && (
                              <div className="empty-state">לא נמצאו תרגילים תואמים.</div>
                            )}
                          </div>
                        </>
                      )}

                      {exerciseDraft.exerciseMode === 'base' && exerciseDraft.baseExerciseId && (
                        <>
                          <div className="workout-exercise-draft-grid">
                            {[
                              ['equipment', 'ציוד'],
                              ['base', 'בסיס הביצוע'],
                              ['grip', 'אחיזה'],
                              ['position', 'תנוחה'],
                              ['execution', 'אופן ביצוע'],
                            ].map(([key, label]) => {
                              const exercise = BUILT_IN_EXERCISES.find(
                                (item) => item.id === exerciseDraft.baseExerciseId,
                              );
                              const values = exercise?.attributes?.[key] || [];
                              if (!values.length) return null;
                              return (
                                <div className="form-group" key={key}>
                                  <label className="form-label" htmlFor={`draft-${key}-${block.id}`}>{label}</label>
                                  <select
                                    id={`draft-${key}-${block.id}`}
                                    className="select"
                                    value={exerciseDraft[key]}
                                    onChange={(event) => updateExerciseDraft(key, event.target.value)}
                                  >
                                    <option value="">לא נבחר</option>
                                    {values.map((value) => (
                                      <option value={value} key={value}>{value}</option>
                                    ))}
                                  </select>
                                </div>
                              );
                            })}
                          </div>

                          <div className="form-group">
                            <label className="form-label" htmlFor={`draft-name-${block.id}`}>שם חופשי (אופציונלי)</label>
                            <input
                              id={`draft-name-${block.id}`}
                              className="input"
                              value={exerciseDraft.customName}
                              onChange={(event) => updateExerciseDraft('customName', event.target.value)}
                              placeholder={
                                buildAutomaticName(
                                  BUILT_IN_EXERCISES.find((item) => item.id === exerciseDraft.baseExerciseId),
                                  exerciseDraft,
                                )
                              }
                            />
                          </div>

                          <div className="workout-draft-actions">
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => addNewExercise(block.id)} disabled={saving}>
                              הוסף לאימון
                            </button>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExerciseDraftBlockId(null)}>
                              ביטול
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openExerciseDraft(block.id)}>
                      + הוסף תרגיל לבלוק
                    </button>
                  )}
                </div>
              ))}
            </div>
            </>
          )}

          <button type="button" className="btn btn-primary btn-block" onClick={saveTemplate} disabled={saving}>
            {saving ? 'שומר...' : editingTemplateId ? 'עדכן תבנית אימון' : 'שמור תבנית אימון'}
          </button>
          {editingTemplateId && (
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => {
                setEditingTemplateId(null);
                setTemplateName('');
                setTemplateDescription('');
                setBlocks([]);
                setExerciseDraftBlockId(null);
              }}
            >
              בטל עריכה
            </button>
          )}
        </div>
      )}

      {templates.length > 0 && (
        <div className="item-list workout-template-list">
          {templates.map((template) => (
            <div className="list-item" key={template.id}>
              <div className="list-item-content">
                <div className="list-item-title">{template.name}</div>
                <div className="list-item-sub">
                  {template.blocks?.length || 0} בלוקים
                  {template.description ? ` · ${template.description}` : ''}
                </div>
              </div>
              <div className="workout-block-controls">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onStartTemplate?.(template.id)}>
                  הפעל
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => editTemplate(template)}>
                  ערוך
                </button>
                <button type="button" className="btn-icon-del" onClick={() => removeTemplate(template.id)} title="מחק תבנית">✕</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
