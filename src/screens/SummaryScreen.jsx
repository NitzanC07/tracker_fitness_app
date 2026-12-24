import { useState } from 'react';
import { formatDateShort, getTodayStr } from '../storage';
import { deleteRow, insertWeight } from '../supabaseData';
import { formatNutritionValue, numberOrZero, roundNutritionValue } from '../utils/format';
import { confirmDelete } from '../utils/confirmDelete';

export default function SummaryScreen({ state, setState, showToast, cloud }) {
  const [weight, setWeight] = useState('');
  const [weightDate, setWeightDate] = useState(getTodayStr());
  const [summaryPreview, setSummaryPreview] = useState('');

  const addWeight = async () => {
    const value = numberOrZero(weight);
    if (value <= 0) return showToast('נא להזין משקל תקין', 'error');
    const entry = {
      id: Date.now().toString(),
      date: weightDate || getTodayStr(),
      timestamp: new Date().toISOString(),
      weight: value,
    };
    setState((prev) => ({
      ...prev,
      weights: [...prev.weights, entry].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    setWeight('');
    try {
      const saved = await insertWeight(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        weights: prev.weights.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
      }));
      showToast('השקילה נשמרה', 'success');
    } catch (error) {
      console.error('Weight save failed:', error);
      showToast('השקילה נשמרה מקומית אך לא בענן', 'error');
    }
  };

  const deleteWeight = async (item) => {
    if (!(await confirmDelete(`שקילה של ${item.weight} ק״ג`))) return;
    const id = item.id;
    setState((prev) => ({ ...prev, weights: prev.weights.filter((item) => item.id !== id) }));
    deleteRow('weight_entries', id, cloud.userId).catch((error) => {
      console.error('Weight delete failed:', error);
      showToast('מחיקה מהענן נכשלה', 'error');
    });
  };

  const copySummary = async () => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 6);
    const minDate = weekAgo.toISOString().split('T')[0];
    const weekWorkouts = state.workouts.filter((workout) => workout.date >= minDate);
    const weekMeals = state.nutrition.filter((meal) => meal.date >= minDate);
    const daysCount = new Set(weekMeals.map((meal) => meal.date)).size;
    const average = (key) => {
      if (!daysCount) return 0;
      const total = weekMeals.reduce((sum, meal) => sum + numberOrZero(meal[key]), 0) / daysCount;
      return key === 'calories' ? Math.round(total) : roundNutritionValue(total);
    };
    const weekWaterEntries = (state.waterEntries || []).filter((entry) => entry.date >= minDate);
    const waterDays = new Set(weekWaterEntries.map((entry) => entry.date));
    const waterTotalMl = weekWaterEntries.reduce((total, entry) => total + numberOrZero(entry.amountMl), 0);
    const waterAverageLiters = waterDays.size
      ? waterTotalMl / waterDays.size / 1000
      : 0;
    const waterTargetLiters = numberOrZero(state.settings.waterTargetMl) / 1000 || 2.5;
    const weekWeights = state.weights.filter((item) => item.date >= minDate);
    let weightText = 'לא הוזנו שקילות השבוע';
    if (weekWeights.length === 1) {
      weightText = `${weekWeights[0].weight} ק״ג (${formatDateShort(weekWeights[0].date)})`;
    } else if (weekWeights.length > 1) {
      const diff = Math.round((weekWeights.at(-1).weight - weekWeights[0].weight) * 10) / 10;
      weightText = `${weekWeights.at(-1).weight} ק״ג (שינוי: ${diff > 0 ? '+' : ''}${diff} ק״ג)`;
    }

    const summary = [
      '📊 סיכום שבועי (7 ימים אחרונים)',
      `${state.settings.userName ? `משתמש: ${state.settings.userName}\n` : ''}יעד: ${state.settings.goal}`,
      `משקל: ${weightText}`,
      '',
      `🥗 תזונה (ממוצע מתוך ${daysCount} ימים מתועדים):`,
      `- קלוריות: ${average('calories')} קק״ל (יעד: ${state.settings.calTarget})`,
      `- חלבון: ${formatNutritionValue(average('protein'))} ג׳ (יעד: ${formatNutritionValue(state.settings.protTarget)})`,
      `- פחמימות: ${formatNutritionValue(average('carbs'))} ג׳ (יעד: ${formatNutritionValue(state.settings.carbsTarget)})`,
      `- שומנים: ${formatNutritionValue(average('fat'))} ג׳ (יעד: ${formatNutritionValue(state.settings.fatTarget)})`,
      `- סיבים: ${formatNutritionValue(average('fiber'))} ג׳ (יעד: ${formatNutritionValue(state.settings.fiberTarget)})`,
      '',
      `💧 מים (ממוצע מתוך ${waterDays.size} ימים מתועדים):`,
      `- שתייה: ${waterAverageLiters.toFixed(2)} ליטר (יעד: ${waterTargetLiters.toFixed(2)} ליטר)`,
      '',
      '💪 אימונים:',
      `- תרגילי כוח: ${weekWorkouts.filter((item) => item.type === 'כוח').length}`,
      `- אימוני אירובי: ${weekWorkouts.filter((item) => item.type === 'אירובי').length}`,
      '',
      'מה ההמלצות שלך לשבוע הקרוב?',
    ].join('\n');

    setSummaryPreview(summary);
    try {
      await navigator.clipboard.writeText(summary);
      showToast('הסיכום הועתק ללוח!', 'success');
    } catch {
      showToast('ניתן להעתיק מהתיבה למטה', 'success');
    }
  };

  const chartData = state.weights.slice(-12);
  let chart = null;
  if (chartData.length > 0) {
    const width = 360;
    const height = 160;
    const padX = 32;
    const padY = 24;
    const weights = chartData.map((item) => item.weight);
    let minWeight = Math.min(...weights);
    let maxWeight = Math.max(...weights);
    if (minWeight === maxWeight) {
      minWeight -= 1;
      maxWeight += 1;
    } else {
      const margin = (maxWeight - minWeight) * 0.2;
      minWeight -= margin;
      maxWeight += margin;
    }
    const x = (index) => chartData.length === 1 ? width / 2 : padX + (index / (chartData.length - 1)) * (width - padX * 2);
    const y = (value) => padY + ((maxWeight - value) / (maxWeight - minWeight)) * (height - padY * 2);
    chart = (
      <>
        {[minWeight, (minWeight + maxWeight) / 2, maxWeight].map((value) => {
          const lineY = y(value);
          return (
            <g key={value}>
              <line x1={padX} y1={lineY} x2={width - padX} y2={lineY} stroke="#e2e8f0" strokeDasharray="3,3" />
              <text x="4" y={lineY + 4} fill="#64748b" fontSize="10">{value.toFixed(1)}</text>
            </g>
          );
        })}
        {chartData.length > 1 && (
          <polyline fill="none" stroke="#4a2f66" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
            points={chartData.map((item, index) => `${x(index).toFixed(1)},${y(item.weight).toFixed(1)}`).join(' ')} />
        )}
        {chartData.map((item, index) => (
          <g key={item.id}>
            <circle cx={x(index)} cy={y(item.weight)} r="4.5" fill="#fff" stroke="#4a2f66" strokeWidth="2.5" />
            <text x={x(index)} y={height - 6} textAnchor="middle" fill="#64748b" fontSize="9">{formatDateShort(item.date)}</text>
          </g>
        ))}
      </>
    );
  }

  return (
    <section className="tab-panel active">
      <div className="card">
        <div className="card-header"><h2 className="card-title">שקילת גוף</h2></div>
        <div className="grid-2 form-group">
          <div><label className="form-label" htmlFor="weightInput">משקל (ק״ג)</label><input id="weightInput" type="number" step="0.1" min="20" className="input input-center" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="72.5" /></div>
          <div><label className="form-label" htmlFor="weightDateInput">תאריך</label><input id="weightDateInput" type="date" className="input input-center" value={weightDate} onChange={(e) => setWeightDate(e.target.value)} /></div>
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={addWeight}>+ שמור שקילה</button>
        <div className="chart-box">
          <div className="card-meta" style={{ marginBottom: 4 }}>מגמת משקל</div>
          <svg className="chart-svg" viewBox="0 0 360 160">
            {chart || <text x="180" y="85" textAnchor="middle" fill="#94a3b8" fontSize="13">הזן שקילות כדי לראות גרף מגמה</text>}
          </svg>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">סיכום שבועי לשיחה</h3></div>
        <p className="card-meta" style={{ margin: '0 0 10px' }}>מייצר סיכום מסודר של 7 הימים האחרונים (אימונים, ממוצעי תזונה ושינוי משקל) להדבקה בשיחה.</p>
        <button type="button" className="btn btn-primary btn-block" onClick={copySummary}>📋 העתק סיכום שבועי</button>
        {summaryPreview && <textarea className="textarea summary-preview" value={summaryPreview} readOnly />}
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">שקילות אחרונות</h3></div>
        <div className="item-list">
          {state.weights.length === 0 ? <div className="empty-state">עדיין לא הוזנו שקילות.</div> : [...state.weights].reverse().slice(0, 15).map((item) => (
            <div className="list-item" key={item.id}>
              <div className="list-item-content"><div className="list-item-title">{item.weight} ק״ג</div><div className="list-item-sub">{formatDateShort(item.date)}</div></div>
              <button type="button" className="btn-icon-del" onClick={() => deleteWeight(item)} title="מחק">✕</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
