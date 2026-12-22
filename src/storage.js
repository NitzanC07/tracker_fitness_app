export const STORAGE_KEY = 'fit_nutrition_tracker_v2';

export const DEFAULT_STATE = {
  settings: {
    userName: '',
    goal: 'עלייה במסת שריר',
    calTarget: 2200,
    protTarget: 140,
    carbsTarget: 220,
    fatTarget: 70,
    fiberTarget: 30,
    waterTargetMl: 2500,
    sheetUrl: '',
    syncToken: '',
    autoSync: true,
  },
  workouts: [],
  nutrition: [],
  favorites: [],
  mealTemplates: [],
  weights: [],
  exercises: [],
  waterEntries: [],
  medicationItems: [],
  medicationIntakes: [],
  exerciseConfigurations: [],
  workoutTemplates: [],
  workoutSessions: [],
  performedSets: [],
};

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
      workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
      nutrition: Array.isArray(parsed.nutrition) ? parsed.nutrition : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      mealTemplates: Array.isArray(parsed.mealTemplates) ? parsed.mealTemplates : [],
      weights: Array.isArray(parsed.weights) ? parsed.weights : [],
      exercises: Array.isArray(parsed.exercises) ? parsed.exercises : [],
      waterEntries: Array.isArray(parsed.waterEntries) ? parsed.waterEntries : [],
      medicationItems: Array.isArray(parsed.medicationItems) ? parsed.medicationItems : [],
      medicationIntakes: Array.isArray(parsed.medicationIntakes) ? parsed.medicationIntakes : [],
      exerciseConfigurations: Array.isArray(parsed.exerciseConfigurations) ? parsed.exerciseConfigurations : [],
      workoutTemplates: Array.isArray(parsed.workoutTemplates) ? parsed.workoutTemplates : [],
      workoutSessions: Array.isArray(parsed.workoutSessions) ? parsed.workoutSessions : [],
      performedSets: Array.isArray(parsed.performedSets) ? parsed.performedSets : [],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function persistState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateShort(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : dateStr;
}

export function formatDateHeader(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  return parts.length === 3 ? `${parts[2]}.${parts[1]}.${parts[0]}` : dateStr;
}
