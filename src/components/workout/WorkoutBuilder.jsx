import { useMemo, useState } from 'react';
import { BUILT_IN_EXERCISES } from '../../data/exercises';
import { deleteWorkoutTemplate, insertWorkoutTemplate } from '../../supabaseData';
import { confirmDelete } from '../../utils/confirmDelete';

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
        configuration.customName ||
          exercise?.name ||
          'תרגיל',
        ...attributes,
      ].join(' · '),
    };
  }), [configurations]);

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

  const removeBlock = (blockId) => {
    if (!confirmDelete('הבלוק')) return;
    setBlocks((previous) => previous
      .filter((block) => block.id !== blockId)
      .map((block, position) => ({ ...block, position })),
    );
  };

  const addExercise = (blockId) => {
    if (!configurationOptions.length) {
      showToast('שמור תחילה הרכבת תרגיל לשימוש חוזר', 'error');
      return;
    }
    const configuration = configurationOptions[0];
    const baseExercise = BUILT_IN_EXERCISES.find(
      (item) => item.id === configuration?.baseExerciseId,
    );
    const isTimeBased = baseExercise?.measurementType === 'time';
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

  const removeExercise = (blockId, exerciseId) => {
    if (!confirmDelete('התרגיל')) return;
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

    const template = {
      id: `workout-template-${Date.now()}`,
      name: templateName.trim(),
      description: templateDescription.trim(),
      blocks,
    };

    setSaving(true);
    try {
      const saved = await insertWorkoutTemplate(cloud.userId, template);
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
      showToast('תבנית האימון נשמרה!', 'success');
    } catch (error) {
      console.error('Workout template save failed:', error);
      showToast('שמירת תבנית האימון נכשלה', 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeTemplate = async (templateId) => {
    const template = templates.find((item) => item.id === templateId);
    if (!confirmDelete(template?.name || 'תבנית האימון')) return;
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
        <h3 className="card-title">בונה תבניות אימון</h3>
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
                        const isTimeBased = baseExercise?.measurementType === 'time';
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

                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => addExercise(block.id)}>
                    + הוסף תרגיל לבלוק
                  </button>
                </div>
              ))}
            </div>
            </>
          )}

          <button type="button" className="btn btn-primary btn-block" onClick={saveTemplate} disabled={saving}>
            {saving ? 'שומר...' : 'שמור תבנית אימון'}
          </button>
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
                <button type="button" className="btn-icon-del" onClick={() => removeTemplate(template.id)} title="מחק תבנית">✕</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
