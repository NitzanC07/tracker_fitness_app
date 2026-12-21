export const MOVEMENT_PATTERNS = [
  'דחיפה בפלג גוף עליון',
  'משיכה בפלג גוף עליון',
  'דחיפה בפלג גוף תחתון',
  'משיכה / ציר ירך בפלג גוף תחתון',
  'ליבה וייצוב',
  'אחר / משולב',
];

export const EXERCISE_ATTRIBUTE_OPTIONS = {
  equipment: ['מוט', 'משקולות יד', 'מכונה', 'כבלים', 'גומייה', 'קטלבל', 'משקל גוף'],
  base: ['רצפה יציבה', 'בוסו', 'ספסל שטוח', 'ספסל בשיפוע חיובי', 'ספסל בשיפוע שלילי', 'ידיים מוגבהות'],
  grip: ['רגילה', 'צרה', 'רחבה', 'ניטרלית', 'הפוכה'],
  position: ['עמידה', 'ישיבה', 'שכיבה'],
  execution: ['דו-צדדי', 'חד-צדדי', 'לסירוגין'],
};

const ATTRIBUTES = {
  equipment: (values) => ({ equipment: values }),
  base: (values) => ({ base: values }),
  grip: (values) => ({ grip: values }),
  position: (values) => ({ position: values }),
  execution: (values) => ({ execution: values }),
};

export const BUILT_IN_EXERCISES = [
  {
    id: 'builtin-squat',
    name: 'סקוואט',
    category: 'רגליים',
    secondaryMuscles: ['ישבן', 'מותניים'],
    movementPattern: 'דחיפה בפלג גוף תחתון',
    attributes: {
      ...ATTRIBUTES.equipment(['משקל גוף', 'מוט', 'משקולות יד', 'קטלבל', 'גומייה', 'מכונה']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'בוסו']),
      ...ATTRIBUTES.position(['עמידה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי']),
    },
  },
  {
    id: 'builtin-bench-press',
    name: 'לחיצת חזה',
    category: 'חזה',
    secondaryMuscles: ['יד אחורית', 'כתפיים'],
    movementPattern: 'דחיפה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['מוט', 'משקולות יד', 'מכונה', 'כבלים']),
      ...ATTRIBUTES.base(['ספסל שטוח', 'ספסל בשיפוע חיובי', 'ספסל בשיפוע שלילי']),
      ...ATTRIBUTES.grip(['רגילה', 'צרה', 'רחבה', 'ניטרלית']),
      ...ATTRIBUTES.position(['שכיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי']),
    },
  },
  {
    id: 'builtin-deadlift',
    name: 'דדליפט',
    category: 'גב ורגליים',
    secondaryMuscles: ['ישבן', 'מותניים'],
    movementPattern: 'משיכה / ציר ירך בפלג גוף תחתון',
    attributes: {
      ...ATTRIBUTES.equipment(['מוט', 'משקולות יד', 'קטלבל', 'מכונה']),
      ...ATTRIBUTES.base(['רצפה יציבה']),
      ...ATTRIBUTES.grip(['רגילה', 'הפוכה', 'ניטרלית']),
      ...ATTRIBUTES.position(['עמידה']),
      ...ATTRIBUTES.execution(['דו-צדדי']),
    },
  },
  {
    id: 'builtin-pull-up',
    name: 'מתח',
    category: 'גב',
    secondaryMuscles: ['יד קדמית'],
    movementPattern: 'משיכה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['משקל גוף', 'משקולות יד']),
      ...ATTRIBUTES.base(['רצפה יציבה']),
      ...ATTRIBUTES.grip(['רגילה', 'רחבה', 'ניטרלית', 'הפוכה']),
      ...ATTRIBUTES.position(['עמידה']),
      ...ATTRIBUTES.execution(['דו-צדדי']),
    },
  },
  {
    id: 'builtin-row',
    name: 'חתירה',
    category: 'גב',
    secondaryMuscles: ['יד קדמית', 'ישבן'],
    movementPattern: 'משיכה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['מוט', 'משקולות יד', 'מכונה', 'כבלים', 'גומייה']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'ספסל שטוח']),
      ...ATTRIBUTES.grip(['רגילה', 'צרה', 'רחבה', 'ניטרלית']),
      ...ATTRIBUTES.position(['עמידה', 'ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי']),
    },
  },
  {
    id: 'builtin-shoulder-press',
    name: 'לחיצת כתפיים',
    category: 'כתפיים',
    secondaryMuscles: ['יד אחורית'],
    movementPattern: 'דחיפה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['מוט', 'משקולות יד', 'מכונה', 'כבלים']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'ספסל שטוח']),
      ...ATTRIBUTES.grip(['רגילה', 'ניטרלית']),
      ...ATTRIBUTES.position(['עמידה', 'ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי']),
    },
  },
  {
    id: 'builtin-lunge',
    name: 'מכרעים',
    category: 'רגליים',
    secondaryMuscles: ['ישבן'],
    movementPattern: 'דחיפה בפלג גוף תחתון',
    attributes: {
      ...ATTRIBUTES.equipment(['משקל גוף', 'משקולות יד', 'מוט', 'קטלבל']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'בוסו']),
      ...ATTRIBUTES.position(['עמידה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי', 'לסירוגין']),
    },
  },
  {
    id: 'builtin-leg-press',
    name: 'לחיצת רגליים',
    category: 'רגליים',
    secondaryMuscles: ['ישבן'],
    movementPattern: 'דחיפה בפלג גוף תחתון',
    attributes: {
      ...ATTRIBUTES.equipment(['מכונה']),
      ...ATTRIBUTES.base(['רצפה יציבה']),
      ...ATTRIBUTES.position(['ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי']),
    },
  },
  {
    id: 'builtin-leg-curl',
    name: 'כיפוף רגליים',
    category: 'רגליים אחוריות',
    secondaryMuscles: [],
    movementPattern: 'משיכה / ציר ירך בפלג גוף תחתון',
    attributes: {
      ...ATTRIBUTES.equipment(['מכונה']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'ספסל שטוח']),
      ...ATTRIBUTES.position(['שכיבה', 'ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי']),
    },
  },
  {
    id: 'builtin-leg-extension',
    name: 'פישוק רגליים',
    category: 'רגליים קדמיות',
    secondaryMuscles: [],
    movementPattern: 'דחיפה בפלג גוף תחתון',
    attributes: {
      ...ATTRIBUTES.equipment(['מכונה']),
      ...ATTRIBUTES.base(['רצפה יציבה']),
      ...ATTRIBUTES.position(['ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי']),
    },
  },
  {
    id: 'builtin-bicep-curl',
    name: 'כפיפת יד קדמית',
    category: 'זרועות',
    secondaryMuscles: ['כתפיים'],
    movementPattern: 'משיכה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['מוט', 'משקולות יד', 'מכונה', 'כבלים', 'גומייה']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'ספסל שטוח']),
      ...ATTRIBUTES.grip(['רגילה', 'רחבה', 'צרה', 'ניטרלית']),
      ...ATTRIBUTES.position(['עמידה', 'ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי', 'לסירוגין']),
    },
  },
  {
    id: 'builtin-tricep-extension',
    name: 'פשיטת יד אחורית',
    category: 'זרועות',
    secondaryMuscles: ['כתפיים'],
    movementPattern: 'דחיפה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['מוט', 'משקולות יד', 'מכונה', 'כבלים', 'גומייה']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'ספסל שטוח']),
      ...ATTRIBUTES.grip(['רגילה', 'ניטרלית']),
      ...ATTRIBUTES.position(['עמידה', 'ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי']),
    },
  },
  {
    id: 'builtin-lateral-raise',
    name: 'הרמת צד',
    category: 'כתפיים',
    secondaryMuscles: [],
    movementPattern: 'דחיפה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['משקולות יד', 'כבלים', 'גומייה']),
      ...ATTRIBUTES.base(['רצפה יציבה']),
      ...ATTRIBUTES.position(['עמידה', 'ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'חד-צדדי', 'לסירוגין']),
    },
  },
  {
    id: 'builtin-plank',
    name: 'פלאנק',
    category: 'ליבה',
    secondaryMuscles: ['כתפיים'],
    movementPattern: 'ליבה וייצוב',
    attributes: {
      ...ATTRIBUTES.equipment(['משקל גוף']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'בוסו']),
      ...ATTRIBUTES.position(['שכיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי']),
    },
  },
  {
    id: 'builtin-crunch',
    name: 'כפיפות בטן',
    category: 'ליבה',
    secondaryMuscles: [],
    movementPattern: 'ליבה וייצוב',
    attributes: {
      ...ATTRIBUTES.equipment(['משקל גוף', 'משקולות יד']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'בוסו']),
      ...ATTRIBUTES.position(['שכיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי']),
    },
  },
  {
    id: 'builtin-russian-twist',
    name: 'טוויסט רוסי',
    category: 'ליבה',
    secondaryMuscles: [],
    movementPattern: 'ליבה וייצוב',
    attributes: {
      ...ATTRIBUTES.equipment(['משקל גוף', 'משקולות יד', 'קטלבל']),
      ...ATTRIBUTES.base(['רצפה יציבה']),
      ...ATTRIBUTES.position(['ישיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי', 'לסירוגין']),
    },
  },
  {
    id: 'builtin-push-up',
    name: 'שכיבות שמיכה',
    category: 'חזה',
    secondaryMuscles: ['יד אחורית', 'כתפיים', 'ליבה'],
    movementPattern: 'דחיפה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['משקל גוף']),
      ...ATTRIBUTES.base(['רצפה יציבה', 'ידיים מוגבהות', 'בוסו']),
      ...ATTRIBUTES.grip(['רגילה', 'רחבה', 'צרה']),
      ...ATTRIBUTES.position(['שכיבה']),
      ...ATTRIBUTES.execution(['דו-צדדי']),
    },
  },
  {
    id: 'builtin-dip',
    name: 'מקבילים',
    category: 'חזה וזרועות',
    secondaryMuscles: ['יד אחורית', 'כתפיים'],
    movementPattern: 'דחיפה בפלג גוף עליון',
    attributes: {
      ...ATTRIBUTES.equipment(['משקל גוף']),
      ...ATTRIBUTES.base(['רצפה יציבה']),
      ...ATTRIBUTES.grip(['רגילה', 'ניטרלית']),
      ...ATTRIBUTES.position(['עמידה']),
      ...ATTRIBUTES.execution(['דו-צדדי']),
    },
  },
];

export function getExerciseById(exerciseId) {
  return BUILT_IN_EXERCISES.find((exercise) => exercise.id === exerciseId) ||
    null;
}

export function getExerciseAttributeValues(exercise, attributeName) {
  return exercise?.attributes?.[attributeName] || [];
}
