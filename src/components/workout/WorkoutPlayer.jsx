import { useEffect, useMemo, useState } from 'react';
import { BUILT_IN_EXERCISES } from '../../data/exercises';
import { getTodayStr } from '../../storage';
import { buildAutomaticName } from '../../utils/exerciseConfiguration';
import {
  insertPerformedSet,
  insertWorkout,
  insertWorkoutSession,
  updateWorkoutSession,
} from '../../supabaseData';

export default function WorkoutPlayer({
  state,
  setState,
  showToast,
  cloud,
  templateId,
  onExit,
}) {
  const [session, setSession] = useState(null);
  const [position, setPosition] = useState({
    blockIndex: 0,
    exerciseIndex: 0,
    roundNumber: 1,
    setNumber: 1,
  });
  const [actual, setActual] = useState({ weight: '', reps: '', time: '', notes: '', difficulty: null });
  const [restSeconds, setRestSeconds] = useState(0);
  const [restTotal, setRestTotal] = useState(0);
  const [executionTimerSeconds, setExecutionTimerSeconds] = useState(0);
  const [executionTimerRunning, setExecutionTimerRunning] = useState(false);
  const [performedThisSession, setPerformedThisSession] = useState([]);
  const [feedbackMode, setFeedbackMode] = useState(false);
  const [finalFeedback, setFinalFeedback] = useState('');
  const [summaryMode, setSummaryMode] = useState(false);
  const [savedToRecent, setSavedToRecent] = useState(false);
  const [saving, setSaving] = useState(false);

  const template = (state.workoutTemplates || []).find((item) => item.id === templateId) || null;
  const configurations = state.exerciseConfigurations || [];

  useEffect(() => {
    if (!('wakeLock' in navigator)) return undefined;

    let wakeLock = null;
    const requestWakeLock = async () => {
      try {
        wakeLock = await navigator.wakeLock.request('screen');
      } catch (error) {
        console.warn('Screen wake lock could not be enabled:', error);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') requestWakeLock();
    };

    requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      wakeLock?.release();
    };
  }, []);

  const current = useMemo(() => {
    if (!template) return null;
    const block = template.blocks?.[position.blockIndex];
    const exercise = block?.exercises?.[position.exerciseIndex];
    if (!block || !exercise) return null;
    const configuration = configurations.find((item) => item.id === exercise.configurationId);
    const baseExercise = BUILT_IN_EXERCISES.find(
      (item) => item.id === configuration?.baseExerciseId,
    );
    return { block, exercise, configuration, baseExercise };
  }, [template, position, configurations]);

  useEffect(() => {
    if (!current) return;
    const isTimeBased = isTimeBasedExercise(current.configuration, current.baseExercise);
    const targetSeconds = current.exercise.targetTimeSeconds || 60;
    setExecutionTimerSeconds(isTimeBased ? targetSeconds : 0);
    setExecutionTimerRunning(false);
    setActual({
      weight: current.exercise.targetWeight ? String(current.exercise.targetWeight) : '',
      reps: isTimeBased ? '' : (current.exercise.targetReps ? String(current.exercise.targetReps) : ''),
      time: isTimeBased
        ? '0'
        : (current.exercise.targetTimeSeconds ? String(current.exercise.targetTimeSeconds) : ''),
      notes: '',
      difficulty: null,
    });
  }, [
    current?.exercise?.id,
    current?.exercise?.targetWeight,
    current?.exercise?.targetReps,
    current?.exercise?.targetTimeSeconds,
    position.setNumber,
    position.roundNumber,
  ]);

  useEffect(() => {
    if (restSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setRestSeconds((previous) => Math.max(0, previous - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restSeconds]);

  useEffect(() => {
    if (!executionTimerRunning) return undefined;
    const timer = window.setInterval(() => {
      setExecutionTimerSeconds((previous) => {
        if (previous <= 1) {
          setExecutionTimerRunning(false);
          if (current) {
            const targetSeconds = isTimeBasedExercise(current.configuration, current.baseExercise)
              ? (current.exercise.targetTimeSeconds || 60)
              : 0;
            setActual((actualPrevious) => ({
              ...actualPrevious,
              time: targetSeconds ? String(targetSeconds) : '',
            }));
          }
          return 0;
        }
        if (current) {
          const targetSeconds = isTimeBasedExercise(current.configuration, current.baseExercise)
            ? (current.exercise.targetTimeSeconds || 60)
            : 0;
          setActual((actualPrevious) => ({
            ...actualPrevious,
            time: String(Math.max(0, targetSeconds - (previous - 1))),
          }));
        }
        return previous - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [executionTimerRunning, current?.exercise?.id]);

  useEffect(() => {
    if (!template || session) return;
    const start = async () => {
      if (!template.blocks?.length) {
        showToast('לתבנית אין בלוקים', 'error');
        onExit();
        return;
      }
      if (template.blocks.some((block) => !block.exercises?.length)) {
        showToast('יש בלוק ללא תרגילים', 'error');
        onExit();
        return;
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
          workoutSessions: [
            {
              id: saved.id,
              templateId: saved.template_id,
              nameSnapshot: saved.name_snapshot,
              structureSnapshot: saved.structure_snapshot || {},
              startedAt: saved.started_at,
              endedAt: saved.ended_at,
              status: saved.status,
            },
            ...(previous.workoutSessions || []),
          ],
        }));
      } catch (error) {
        console.error('Workout session start failed:', error);
        showToast('הפעלת האימון נכשלה', 'error');
        onExit();
      }
    };
    start();
  }, [template?.id]);

  const getConfigurationName = (configuration, baseExercise) => {
    if (!configuration) return baseExercise?.name || 'תרגיל';
    if (configuration.isCustom) return configuration.customName?.trim() || 'תרגיל מותאם';
    return configuration.customName?.trim() ||
      buildAutomaticName(baseExercise, configuration) ||
      'תרגיל';
  };

  const isTimeBasedExercise = (configuration, baseExercise) =>
    configuration?.isCustom
      ? configuration.measurementType === 'time'
      : baseExercise?.measurementType === 'time';

  const advancePosition = () => {
    if (!template || !current) return true;
    const { block } = current;
    const blockIndex = position.blockIndex;
    const exerciseIndex = position.exerciseIndex;

    if (block.blockType === 'straight') {
      const targetSets = Math.max(1, Number(current.exercise.targetSets || 1));
      if (position.setNumber < targetSets) {
        const rest = current.exercise.restBetweenSetsSeconds || 0;
        setRestSeconds(rest);
        setRestTotal(rest);
        setPosition((previous) => ({ ...previous, setNumber: previous.setNumber + 1 }));
        return false;
      }
      if (exerciseIndex + 1 < block.exercises.length) {
        const rest = block.restBetweenExercisesSeconds || 0;
        setRestSeconds(rest);
        setRestTotal(rest);
        setPosition({ blockIndex, exerciseIndex: exerciseIndex + 1, roundNumber: 1, setNumber: 1 });
        return false;
      }
    } else {
      if (exerciseIndex + 1 < block.exercises.length) {
        const rest = block.restBetweenExercisesSeconds || 0;
        setRestSeconds(rest);
        setRestTotal(rest);
        setPosition((previous) => ({ ...previous, exerciseIndex: previous.exerciseIndex + 1, setNumber: 1 }));
        return false;
      }
      if (position.roundNumber < block.rounds) {
        const rest = block.restBetweenRoundsSeconds || 0;
        setRestSeconds(rest);
        setRestTotal(rest);
        setPosition({ blockIndex, exerciseIndex: 0, roundNumber: position.roundNumber + 1, setNumber: 1 });
        return false;
      }
    }

    if (blockIndex + 1 < template.blocks.length) {
      const rest = block.restBetweenBlocksSeconds || 0;
      setRestSeconds(rest);
      setRestTotal(rest);
      setPosition({ blockIndex: blockIndex + 1, exerciseIndex: 0, roundNumber: 1, setNumber: 1 });
      return false;
    }
    return true;
  };

  const completeSet = async () => {
    if (!session || !current) return;
    const isTimeBased = isTimeBasedExercise(current.configuration, current.baseExercise);
    const exerciseName = getConfigurationName(current.configuration, current.baseExercise);
    const completedAt = new Date().toISOString();
    const category = current.configuration?.isCustom
      ? current.configuration.customCategory
      : current.baseExercise?.category;
    const result = {
      exerciseName,
      category: category || null,
      weight: actual.weight === '' ? null : Number(actual.weight),
      reps: isTimeBased || actual.reps === '' ? null : Number(actual.reps),
      time: actual.time === '' ? null : Number(actual.time),
      notes: actual.notes.trim(),
      difficulty: actual.difficulty,
      setNumber: current.block.blockType === 'straight'
        ? position.setNumber
        : position.roundNumber,
      roundNumber: current.block.blockType === 'straight' ? null : position.roundNumber,
      completedAt,
    };

    const performedSet = {
      sessionId: session.id,
      blockId: current.block.id,
      blockExerciseId: current.exercise.id,
      configurationId: current.exercise.configurationId,
      roundNumber: result.roundNumber,
      setNumber: result.setNumber,
      actualReps: result.reps,
      actualTimeSeconds: result.time,
      actualWeight: result.weight,
      status: 'completed',
      notes: result.notes,
      difficulty: result.difficulty,
      completedAt,
    };

    try {
      const saved = await insertPerformedSet(cloud.userId, performedSet);
      setPerformedThisSession((previous) => [...previous, result]);
      setState((previous) => ({
        ...previous,
        performedSets: [
          ...(previous.performedSets || []),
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
            difficulty: saved.difficulty,
            completedAt: saved.completed_at,
          },
        ],
      }));
    } catch (error) {
      console.error('Performed set save failed:', error);
      showToast('שמירת התוצאה נכשלה', 'error');
      return;
    }

    setActual({ weight: '', reps: '', time: '', notes: '', difficulty: null });
    if (advancePosition()) {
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
      setFeedbackMode(true);
      showToast('האימון הושלם!', 'success');
    }
  };

  const cancelWorkout = async () => {
    if (session) {
      try {
        await updateWorkoutSession(cloud.userId, session.id, {
          ended_at: new Date().toISOString(),
          status: 'cancelled',
        });
      } catch (error) {
        console.error('Workout session cancel failed:', error);
      }
    }
    showToast('האימון בוטל');
    onExit();
  };

  const saveWorkoutToRecent = async () => {
    if (savedToRecent || saving) return;
    setSaving(true);
    const totalWeight = performedThisSession.reduce((sum, item) => sum + (item.weight || 0), 0);
    const totalReps = performedThisSession.reduce((sum, item) => sum + (item.reps || 0), 0);
    const summaryDetails = performedThisSession.map((item) => {
      const details = [item.exerciseName];
      if (item.weight != null) details.push(`${item.weight} ק"ג`);
      if (item.reps != null) details.push(`${item.reps} חזרות`);
      if (item.time != null) details.push(`${item.time} שניות`);
      if (item.notes) details.push(item.notes);
      if (item.difficulty != null) details.push(`רמת קושי ${item.difficulty}/5`);
      return details.join(' · ');
    }).join('\n');
    const recentNotes = [
      'פירוט האימון:',
      summaryDetails,
      ...(finalFeedback.trim()
        ? ['', 'משוב האימון:', finalFeedback.trim()]
        : []),
    ].join('\n');

    const entry = {
      id: Date.now().toString(),
      date: getTodayStr(),
      timestamp: new Date().toISOString(),
      type: 'כוח',
      location: 'תבנית אימון',
      name: template?.name || session?.nameSnapshot || 'אימון',
      unit: 'ק"ג',
      value: totalWeight,
      sets: performedThisSession.length,
      reps: totalReps,
      distance: '',
      duration: '',
      notes: recentNotes,
      baseExerciseId: null,
      configurationId: null,
      configurationSnapshot: null,
      isLegacy: false,
    };

    try {
      const saved = await insertWorkout(cloud.userId, entry);
      setState((previous) => ({
        ...previous,
        workouts: [{ ...entry, id: saved.id }, ...previous.workouts],
      }));
      setSavedToRecent(true);
      showToast('האימון נשמר באימונים האחרונים!', 'success');
    } catch (error) {
      console.error('Workout summary save failed:', error);
      showToast('שמירת האימון נכשלה', 'error');
    } finally {
      setSaving(false);
    }
  };

  const buildWorkoutSummaryText = () => {
    const formatWorkoutDate = (isoString) => {
      if (!isoString) return '';
      const date = new Date(isoString);
      if (Number.isNaN(date.getTime())) return '';
      const day = String(date.getDate()).padStart(2, '0');
      const month = String(date.getMonth() + 1).padStart(2, '0');
      return `${day}.${month}.${date.getFullYear()}`;
    };

    const formatWorkoutTime = (isoString) => {
      if (!isoString) return '';
      const date = new Date(isoString);
      if (Number.isNaN(date.getTime())) return '';
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      return `${hours}:${minutes}`;
    };

    const formatWorkoutDuration = (startedAt, endedAt) => {
      if (!startedAt || !endedAt) return '';
      const durationSeconds = Math.max(0, Math.floor((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000));
      if (!Number.isFinite(durationSeconds)) return '';
      const hours = Math.floor(durationSeconds / 3600);
      const minutes = Math.floor((durationSeconds % 3600) / 60);
      const seconds = durationSeconds % 60;
      if (hours > 0) return `${hours} שעות ${minutes} דקות ${seconds} שניות`;
      if (minutes > 0) return `${minutes} דקות ${seconds} שניות`;
      return `${seconds} שניות`;
    };

    const startedAt = session?.startedAt;
    const endedAt = session?.endedAt;
    const difficultyRatings = performedThisSession
      .map((item) => item.difficulty)
      .filter((difficulty) => Number.isInteger(difficulty));
    const averageDifficulty = difficultyRatings.length
      ? (difficultyRatings.reduce((sum, difficulty) => sum + difficulty, 0) / difficultyRatings.length).toFixed(2)
      : null;
    const exerciseCount = new Set(
      performedThisSession.map((item) => item.exerciseName),
    ).size;
    const muscleGroups = Array.from(new Set(
      performedThisSession
        .map((item) => item.category)
        .filter(Boolean),
    ));
    const setCount = performedThisSession.length;
    const repCount = performedThisSession.reduce(
      (sum, item) => sum + (item.reps || 0),
      0,
    );
    const todayParts = getTodayStr().split('-');
    const fallbackDate = todayParts.length === 3
      ? `${todayParts[2]}.${todayParts[1]}.${todayParts[0]}`
      : getTodayStr();

    const lines = [
      'סיכום אימון',
      `תבנית: ${template?.name || session?.nameSnapshot || 'אימון'}`,
      `תאריך: ${formatWorkoutDate(startedAt) || fallbackDate}`,
      `שעת התחלה: ${formatWorkoutTime(startedAt)}`,
      `שעת סיום: ${formatWorkoutTime(endedAt)}`,
      `משך זמן האימון: ${formatWorkoutDuration(startedAt, endedAt)}`,
      `תרגילים שבוצעו: ${exerciseCount}`,
      `קבוצות שרירים: ${muscleGroups.length ? muscleGroups.join(', ') : 'לא צוינו'}`,
      `סטים שבוצעו: ${setCount}`,
      `חזרות: ${repCount}`,
      `רמת קושי משוקללת של האימון: ${averageDifficulty ?? 'לא דורג'}`,
      '',
      'משוב:',
      finalFeedback.trim() || 'לא נכתב משוב',
    ];

    return lines.join('\n').trim();
  };

  const copyWorkoutSummary = async () => {
    const summaryText = buildWorkoutSummaryText();
    try {
      await navigator.clipboard.writeText(summaryText);
      showToast('סיכום האימון הועתק ללוח!', 'success');
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = summaryText;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textArea);
      showToast(copied ? 'סיכום האימון הועתק ללוח!' : 'ההעתקה נכשלה', copied ? 'success' : 'error');
    }
  };

  if (feedbackMode) {
    return (
      <section className="tab-panel active workout-execution-screen">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">משוב על האימון</h2>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="finalWorkoutFeedback">
              תאר במשפט אחד את האימון שלך היום. מה היה ההישג המשמעותי ביותר עבורך?
            </label>
            <textarea
              id="finalWorkoutFeedback"
              className="textarea"
              value={finalFeedback}
              onChange={(event) => setFinalFeedback(event.target.value)}
              placeholder="כתוב את המשוב שלך כאן"
            />
          </div>
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => {
              setFeedbackMode(false);
              setSummaryMode(true);
            }}
          >
            הצג סיכום
          </button>
        </div>
      </section>
    );
  }

  if (summaryMode) {
    const summaryText = buildWorkoutSummaryText();
    return (
      <section className="tab-panel active workout-execution-screen">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">סיכום אימון</h2>
            <span className="card-meta">{template?.name}</span>
          </div>
          <textarea
            className="input workout-summary-text"
            value={summaryText}
            readOnly
            aria-label="סיכום האימון"
          />
          <div className="grid-2" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-secondary" onClick={copyWorkoutSummary}>
              📋 העתק סיכום
            </button>
            <button type="button" className="btn btn-primary" onClick={saveWorkoutToRecent} disabled={saving || savedToRecent}>
              {savedToRecent ? 'נשמר באימונים האחרונים' : saving ? 'שומר...' : 'שמור אימון'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onExit}>חזרה לתבניות</button>
          </div>
        </div>
      </section>
    );
  }

  if (!template || !session || !current) {
    return (
      <section className="tab-panel active">
        <div className="card"><div className="empty-state">מפעיל את האימון...</div></div>
      </section>
    );
  }

  const isTimeBased = isTimeBasedExercise(current.configuration, current.baseExercise);
  const effectiveTargetTime = isTimeBased
    ? (current.exercise.targetTimeSeconds || 60)
    : current.exercise.targetTimeSeconds;

  return (
    <section className="tab-panel active workout-execution-screen">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">{template.name}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={cancelWorkout}>יציאה</button>
        </div>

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
            <span className="exercise-builder-preview-label">
              {restSeconds > 0 ? 'תרגיל הבא' : 'תרגיל נוכחי'}
            </span>
            <strong>{getConfigurationName(current.configuration, current.baseExercise)}</strong>
          </div>

          <div className="workout-target-summary">
            <span className="exercise-builder-preview-label">יעד בתוכנית</span>
            <div className="workout-target-values">
              {current.exercise.targetSets != null && (
                <span>{current.exercise.targetSets} סטים</span>
              )}
              {!isTimeBasedExercise(current.configuration, current.baseExercise) && current.exercise.targetReps != null && current.exercise.targetReps > 0 && (
                <span>{current.exercise.targetReps} חזרות</span>
              )}
              {effectiveTargetTime != null && effectiveTargetTime > 0 && (
                <span>{effectiveTargetTime} שניות</span>
              )}
              {current.exercise.targetWeight != null && current.exercise.targetWeight > 0 && (
                <span>{current.exercise.targetWeight} ק״ג</span>
              )}
              {!isTimeBased && !current.exercise.targetReps && !current.exercise.targetTimeSeconds && !current.exercise.targetWeight && (
                <span>לפי ביצוע חופשי</span>
              )}
              {isTimeBased && !effectiveTargetTime && (
                <span>לפי ביצוע חופשי</span>
              )}
            </div>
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
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRestSeconds(0)}>דלג על מנוחה</button>
            </div>
          )}

          {restSeconds <= 0 && (
            <>
              {isTimeBased && (
                <div className="execution-timer">
                  <div className="execution-timer-value">{executionTimerSeconds}</div>
                  <div className="execution-timer-label">שניות נותרו</div>
                  <div className="execution-timer-controls">
                    <button
                      type="button"
                      className="execution-timer-start-button"
                      onClick={() => {
                        if (executionTimerSeconds === 0) {
                          setExecutionTimerSeconds(effectiveTargetTime || 60);
                          setActual((previous) => ({ ...previous, time: '0' }));
                        }
                        setExecutionTimerRunning((previous) => executionTimerSeconds === 0 ? true : !previous);
                      }}
                    >
                      {executionTimerRunning ? 'עצור' : executionTimerSeconds === 0 ? 'התחל מחדש' : 'התחל'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm execution-timer-reset"
                      onClick={() => {
                        setExecutionTimerRunning(false);
                        setExecutionTimerSeconds(effectiveTargetTime || 60);
                        setActual((previous) => ({
                          ...previous,
                          time: '0',
                        }));
                      }}
                    >
                      אפס
                    </button>
                  </div>
                </div>
              )}
              <div className="workout-actual-grid form-group">
                {!isTimeBasedExercise(current.configuration, current.baseExercise) && ((!current.exercise.targetReps && !current.exercise.targetTimeSeconds) || current.exercise.targetWeight != null) ? (
                  <div>
                    <label className="form-label" htmlFor="actualWeight">משקל בפועל (ק״ג)</label>
                    <input id="actualWeight" type="number" min="0" step="0.5" className="input input-center" value={actual.weight} onChange={(event) => setActual((previous) => ({ ...previous, weight: event.target.value }))} />
                  </div>
                ) : null}
                {!isTimeBased && current.exercise.targetReps != null && current.exercise.targetReps > 0 ? (
                  <div>
                    <label className="form-label" htmlFor="actualReps">חזרות בפועל</label>
                    <input id="actualReps" type="number" min="0" className="input input-center" value={actual.reps} onChange={(event) => setActual((previous) => ({ ...previous, reps: event.target.value }))} />
                  </div>
                ) : null}
                {isTimeBased ? (
                  <div>
                    <label className="form-label" htmlFor="actualTime">זמן בפועל (שניות)</label>
                    <input id="actualTime" type="number" min="0" className="input input-center" value={actual.time} onChange={(event) => setActual((previous) => ({ ...previous, time: event.target.value }))} />
                  </div>
                ) : current.exercise.targetTimeSeconds != null && current.exercise.targetTimeSeconds > 0 ? (
                  <div>
                    <label className="form-label" htmlFor="actualTime">זמן בפועל (שניות)</label>
                    <input id="actualTime" type="number" min="0" className="input input-center" value={actual.time} onChange={(event) => setActual((previous) => ({ ...previous, time: event.target.value }))} />
                  </div>
                ) : null}
                {!isTimeBased && !current.exercise.targetReps && !current.exercise.targetTimeSeconds && current.exercise.targetWeight == null ? (
                  <>
                    <div>
                      <label className="form-label" htmlFor="actualReps">חזרות בפועל</label>
                      <input id="actualReps" type="number" min="0" className="input input-center" value={actual.reps} onChange={(event) => setActual((previous) => ({ ...previous, reps: event.target.value }))} />
                    </div>
                    <div>
                      <label className="form-label" htmlFor="actualTime">זמן בפועל (שניות)</label>
                      <input id="actualTime" type="number" min="0" className="input input-center" value={actual.time} onChange={(event) => setActual((previous) => ({ ...previous, time: event.target.value }))} />
                    </div>
                  </>
                ) : null}
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="actualNotes">הערות</label>
                <input id="actualNotes" className="input" value={actual.notes} onChange={(event) => setActual((previous) => ({ ...previous, notes: event.target.value }))} />
              </div>
              <div className="form-group workout-difficulty">
                <span className="form-label">רמת קושי</span>
                <div className="workout-difficulty-options" role="radiogroup" aria-label="רמת קושי">
                  {[1, 2, 3, 4, 5].map((level) => (
                    <button
                      key={level}
                      type="button"
                      role="radio"
                      aria-checked={actual.difficulty === level}
                      className={`workout-difficulty-option ${actual.difficulty === level ? 'active' : ''}`}
                      onClick={() => setActual((previous) => ({ ...previous, difficulty: level }))}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              <div className="workout-complete-action">
                <button type="button" className="workout-complete-button" onClick={completeSet}>סיימתי</button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
