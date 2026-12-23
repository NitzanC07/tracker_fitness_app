export function buildAutomaticName(exercise, selection) {
  if (!exercise) return '';
  const parts = [exercise.name];

  if (selection.base && selection.base !== 'רצפה יציבה') {
    if (selection.base === 'ידיים מוגבהות') parts.push('עם ידיים מוגבהות');
    else if (selection.base.startsWith('ספסל')) {
      parts.push(`בספסל בשיפוע${selection.base.includes('שלילי') ? ' שלילי' : selection.base.includes('חיובי') ? ' חיובי' : ' שטוח'}`);
    } else if (selection.base === 'בוסו') {
      parts.push('על בוסו');
    }
  }
  if (selection.equipment && selection.equipment !== 'משקל גוף') {
    parts.push(`עם ${selection.equipment}`);
  }
  if (selection.grip) parts.push(`באחיזה ${selection.grip}`);
  if (selection.execution && selection.execution !== 'דו-צדדי') parts.push(selection.execution);

  return parts.join(' ');
}

export function isSameExerciseVariant(first, second) {
  if (!first || !second) return false;
  const variantKeys = ['baseExerciseId', 'equipment', 'base', 'grip', 'position', 'execution'];
  return variantKeys.every((key) =>
    String(first[key] || '').trim() === String(second[key] || '').trim(),
  );
}
