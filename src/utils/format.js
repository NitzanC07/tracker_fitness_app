export const numberOrZero = (value) => Number(value) || 0;

export const roundNutritionValue = (value) =>
  Math.round((numberOrZero(value) + Number.EPSILON) * 100) / 100;

export const formatNutritionValue = (value) => {
  const rounded = roundNutritionValue(value);
  return rounded.toLocaleString('he-IL', {
    maximumFractionDigits: 2,
  });
};
