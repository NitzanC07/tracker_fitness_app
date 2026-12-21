import { useEffect, useMemo, useState } from 'react';
import { BUILT_IN_EXERCISES } from '../../data/exercises';
import {
  insertPerformedSet,
  insertWorkoutSession,
  updateWorkoutSession,
} from '../../supabaseData';

export default function WorkoutPlayer({ state, setState, showToast, cloud }) {
  const [open, setOpen] = useState(false);
  const [templateId, setTemplateId] = useState('');
  const [session, setSession] = useState(null);
  const [position, setPosition] = useState({
    blockIndex: 0,
    exerciseIndex: 0,
    roundNumber: 1,
    setNumber: 1,
  });
  const [actual, setActual] = useState({ weight: '', reps: '', time: '', notes: '' });
  const [restSeconds, setRestSeconds] = useState(0);
  const [restTotal, setRestTotal] = useState(0);

  const templates = state.workoutTemplates || [];
  const template = templates.find((item) => item.id === templateId) || null;
  const configurations = state.exerciseConfigurations || [];

  const current = useMemo(() => {
    if (!template) return null;
    const block = template.blocks?.[position.blockIndex];
    if (!block) return null;
    const exercise = block.exercises?.[position.exerciseIndex];
    if (!exercise) return null;
    const configuration = configurations.find((item) => item.id === exercise.configurationId);
    const baseExercise = BUILT_IN_EXERCISES.find(
      (item) => item.id === configuration?.baseExerciseId,
    );
    return { block, exercise, configuration, baseExercise };
  }, [template, position, configurations]);

  useEffect(() => {
    if (restSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setRestSeconds((previous) => Math.max(0, previous - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restSeconds > 0]);

  const getConfigurationName = (configuration, baseExercise) => {
    if (!configuration) return baseExercise?.name || 'תרגיל';
    const details = [
      configuration.equipment,
      configuration.base,
      configuration.grip,
      configuration.position,
      configuration.execution,
    ].filter(Boolean);
    return `${configuration.customName || baseExercise?.name || 'תרגיל'}${details.length ? ` · ${details.join(' · ')}` : ''}`;
  };

  const startWorkout = async () => {
    if (!template) return showToast('נא לבחור תבנית אימון', 'error');
    if (!template.blocks?.length) return showToast('לתבנית אין בלוקים', 'error');
    if (template.blocks.some((block) => !block.exercises?.length)) {
      return showToast('יש בלוק ללא תרגילים', 'error');
    }

    const startedAt = new Date().toISOString();
    const structureSnapshot = structuredClone(template);
    try {
      const saved = await insertWorkoutSession(cloud.userId, {
        templateId: template.id,
        nameSnapshot: template.name,
        structureSnapshot,
        startedAt,
        status: 'in_progress',
      });
      setSession({
        id: saved.id,
        templateId: template.id,
        nameSnapshot: template.name,
        structureSnapshot,
        startedAt,
        endedAt: null,
        status: 'in_progress',
      });
      setState((previous) => ({
        ...previous,
        workoutSessions: [saved, ...(previous.workoutSessions || [])].map((item) => ({
          id: item.id,
          templateId: item.template_id || item.templateId,
          nameSnapshot: item.name_snapshot || item.nameSnapshot,
          structureSnapshot: item.structure_snapshot || item.structureSnapshot || {},
          startedAt: item.started_at || item.startedAt,
          endedAt: item.ended_at || item.endedAt,
          status: item.status,
        })),
      }));
      setPosition({ blockIndex: 0, exerciseIndex: 0, roundNumber: 1, setNumber: 1 });
      setActual({ weight: '', reps: '', time: '', notes: '' });
      setRestSeconds(0);
      showToast('האימון הופעל!', 'success');
    } catch (error) {
      console.error('Workout session start failed:', error);
      showToast('הפעלת האימון נכשלה', 'error');
    }
  };

  const advancePosition = () => {
    if (!template || !current) return true;

    const { block } = current;
    const blockIndex = position.blockIndex;
    const exerciseIndex = position.exerciseIndex;
    const exerciseCount = block.exercises.length;

    if (block.blockType === 'straight') {
      const targetSets = Math.max(1, Number(current.exercise.targetSets || 1));
      if (position.setNumber < targetSets) {
        setRestSeconds(current.exercise.restBetweenSetsSeconds || 0);
        setRestTotal(current.exercise.restBetweenSetsSeconds || 0);
        setPosition((previous) => ({ ...previous, setNumber: previous.setNumber + 1 }));
        return false;
      }
      if (exerciseIndex + 1 < exerciseCount) {
        setRestSeconds(block.restBetweenExercisesSeconds || 0);
        setRestTotal(block.restBetweenExercisesSeconds || 0);
        setPosition({
          blockIndex,
          exerciseIndex: exerciseIndex + 1,
          roundNumber: 1,
          setNumber: 1,
        });
        return false;
      }
    } else {
      if (exerciseIndex + 1 < exerciseCount) {
        setRestSeconds(block.restBetweenExercisesSeconds || 0);
        setRestTotal(block.restBetweenExercisesSeconds || 0);
        setPosition((previous) => ({
          ...previous,
          exerciseIndex: exerciseIndex + 1,
          setNumber: 1,
        }));
        return false;
      }
      if (position.roundNumber < block.rounds) {
        setRestSeconds(block.restBetweenRoundsSeconds || 0);
        setRestTotal(block.restBetweenRoundsSeconds || 0);
        setPosition({
          blockIndex,
          exerciseIndex: 0,
          roundNumber: position.roundNumber + 1,
          setNumber: 1,
        });
        return false;
      }
    }

    if (blockIndex + 1 < template.blocks.length) {
      setRestSeconds(block.restBetweenBlocksSeconds || 0);
      setRestTotal(block.restBetweenBlocksSeconds || 0);
      setPosition({
        blockIndex: blockIndex + 1,
        exerciseIndex: 0,
        roundNumber: 1,
        setNumber: 1,
      });
      return false;
    }

    return true;
  };

  const completeSet = async () => {
    if (!session || !current) return showToast('האימון טרם הופעל', 'error');

    const completedAt = new Date().toISOString();
    const performedSet = {
      sessionId: session.id,
      blockId: current.block.id,
      blockExerciseId: current.exercise.id,
      configurationId: current.exercise.configurationId,
      roundNumber: current.block.blockType === 'straight' ? null : position.roundNumber,
      setNumber: current.block.blockType === 'straight' ? position.setNumber : position.roundNumber,
      actualReps: actual.reps === '' ? null : Number(actual.reps),
      actualTimeSeconds: actual.time === '' ? null : Number(actual.time),
      actualWeight: actual.weight === '' ? null : Number(actual.weight),
      status: 'completed',
      notes: actual.notes.trim(),
      completedAt,
    };

    try {
      const saved = await insertPerformedSet(cloud.userId, performedSet);
      setState((previous) => ({
        ...previous,
        performedSets: [
          ...(previous.performedSets || []).filter((item) => item.id !== saved.id),
          {
            id: saved.id,
            sessionId: saved.session_id,
            blockId: saved.block_id,
            blockExerciseId: saved.block_exercise_id,
            configurationId: saved.configuration_id,
            roundNumber: saved.round_number,
            setNumber: saved.set_number,
            actualReps: saved.actual_reps,
            actualTimeSeconds: saved.actual_time_seconds,
            actualWeight: saved.actual_weight,
            status: saved.status,
            notes: saved.notes,
            completedAt: saved.completed_at,
          },
        ],
      }));
    } catch (error) {
      console.error('Performed set save failed:', error);
      showToast('שמירת התוצאה נכשלה', 'error');
      return;
    }

    setActual({ weight: '', reps: '', time: '', notes: '' });
    const finished = advancePosition();
    if (finished) {
      const endedAt = new Date().toISOString();
      try {
        await updateWorkoutSession(cloud.userId, session.id, {
          ended_at: endedAt,
          status: 'completed',
        });
      } catch (error) {
        console.error('Workout session completion failed:', error);
      }
      setSession((previous) => ({ ...previous, endedAt, status: 'completed' }));
      showToast('האימון הושלם!', 'success');
    }
  };

  const cancelWorkout = async () => {
    if (!session) return;
    const endedAt = new Date().toISOString();
    try {
      await updateWorkoutSession(cloud.userId, session.id, {
        ended_at: endedAt,
        status: 'cancelled',
      });
    } catch (error) {
      console.error('Workout session cancel failed:', error);
    }
    setSession(null);
    setRestSeconds(0);
    setRestTotal(0);
    showToast('האימון בוטל');
  };

  const skipRest = () => {
    setRestSeconds(0);
  };

  return (
    <div className="card workout-player-card">
      <div className="card-header">
        <h3 className="card-title">ביצוע אימון</h3>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen((previous) => !previous)}>
          {open ? 'סגור' : 'הפעל אימון'}
        </button>
      </div>

      {open && (
        <>
          {!session && (
            <div className="workout-player-start">
              <label className="form-label" htmlFor="workoutTemplateToRun">בחר תבנית</label>
              <select
                id="workoutTemplateToRun"
                className="select"
                value={templateId}
                onChange={(event) => setTemplateId(event.target.value)}
              >
                <option value="">בחר תבנית</option>
                {templates.map((item) => (
                  <option value={item.id} key={item.id}>{item.name}</option>
                ))}
              </select>
              <button type="button" className="btn btn-primary btn-block" onClick={startWorkout}>
                התחל אימון
              </button>
            </div>
          )}

          {session?.status === 'completed' && (
            <div className="workout-player-complete">
              <strong>האימון הושלם</strong>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSession(null)}>
                אימון חדש
              </button>
            </div>
          )}

          {session?.status === 'in_progress' && current && (
            <div className="workout-player-active">
              <div className="workout-player-status">
                <span>בלוק {position.blockIndex + 1} / {template.blocks.length}</span>
                {current.block.blockType !== 'straight' && (
                  <span>סבב {position.roundNumber} / {current.block.rounds}</span>
                )}
                {current.block.blockType === 'straight' && (
                  <span>סט {position.setNumber} / {Math.max(1, current.exercise.targetSets || 1)}</span>
                )}
              </div>

              <div className="workout-player-current">
                <span className="exercise-builder-preview-label">תרגיל נוכחי</span>
                <strong>
                  {getConfigurationName(current.configuration, current.baseExercise)}
                </strong>
              </div>

              {restSeconds > 0 && (
                <div className="rest-timer">
                  <div className="rest-timer-value">{restSeconds}</div>
                  <div className="rest-timer-label">שניות מנוחה</div>
                  <div className="progress-track">
                    <div
                      className="progress-fill medication-progress-fill"
                      style={{ width: `${restTotal > 0 ? Math.min(100, (restSeconds / restTotal) * 100) : 0}%` }}
                    />
                  </div>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={skipRest}>דלג על מנוחה</button>
                </div>
              )}

              <div className="grid-3 form-group">
                <div>
                  <label className="form-label" htmlFor="actualWeight">משקל (ק״ג)</label>
                  <input id="actualWeight" type="number" min="0" step="0.5" className="input input-center" value={actual.weight} onChange={(event) => setActual((previous) => ({ ...previous, weight: event.target.value }))} />
                </div>
                <div>
                  <label className="form-label" htmlFor="actualReps">חזרות</label>
                  <input id="actualReps" type="number" min="0" className="input input-center" value={actual.reps} onChange={(event) => setActual((previous) => ({ ...previous, reps: event.target.value }))} />
                </div>
                <div>
                  <label className="form-label" htmlFor="actualTime">זמן (שניות)</label>
                  <input id="actualTime" type="number" min="0" className="input input-center" value={actual.time} onChange={(event) => setActual((previous) => ({ ...previous, time: event.target.value }))} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="actualNotes">הערות</label>
                <input id="actualNotes" className="input" value={actual.notes} onChange={(event) => setActual((previous) => ({ ...previous, notes: event.target.value }))} />
              </div>

              <div className="grid-2">
                <button type="button" className="btn btn-primary" onClick={completeSet}>✓ סיים תרגיל/סט</button>
                <button type="button" className="btn btn-ghost" onClick={cancelWorkout}>בטל אימון</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
