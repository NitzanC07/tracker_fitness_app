import { useState } from 'react';
import { formatDateShort, getTodayStr } from '../storage';
import { deleteRow, insertFavoriteMeal, insertNutrition } from '../supabaseData';
import { numberOrZero } from '../utils/format';

export default function NutritionScreen({ state, setState, showToast, cloud }) {
  const [favoriteForm, setFavoriteForm] = useState(false);
  const [favorite, setFavorite] = useState({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
  const [quickMeal, setQuickMeal] = useState({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
  const today = getTodayStr();
  const todayMeals = state.nutrition.filter((meal) => meal.date === today);
  const sum = (key) => todayMeals.reduce((total, meal) => total + numberOrZero(meal[key]), 0);
  const totals = {
    calories: Math.round(sum('calories')),
    protein: sum('protein'),
    carbs: sum('carbs'),
    fat: sum('fat'),
    fiber: sum('fiber'),
  };
  const s = state.settings;

  const saveFavorite = () => {
    if (!favorite.name.trim()) return showToast('נא להזין שם למנה הקבועה', 'error');
    const entry = {
      id: Date.now().toString(),
      name: favorite.name.trim(),
      cal: numberOrZero(favorite.cal),
      prot: numberOrZero(favorite.prot),
      carbs: numberOrZero(favorite.carbs),
      fat: numberOrZero(favorite.fat),
      fiber: numberOrZero(favorite.fiber),
    };
    setState((prev) => ({ ...prev, favorites: [...prev.favorites, entry] }));
    insertFavoriteMeal(cloud.userId, entry)
      .then((saved) => {
        setState((prev) => ({
          ...prev,
          favorites: prev.favorites.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
        }));
      })
      .catch((error) => {
        console.error('Favorite meal save failed:', error);
        showToast('המנה נשמרה מקומית אך לא בענן', 'error');
      });
    setFavorite({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
    setFavoriteForm(false);
    showToast('המנה הקבועה נשמרה!', 'success');
  };

  const deleteFavorite = (id) => {
    setState((prev) => ({ ...prev, favorites: prev.favorites.filter((item) => item.id !== id) }));
    deleteRow('favorite_meals', id, cloud.userId).catch((error) => {
      console.error('Favorite delete failed:', error);
      showToast('מחיקה מהענן נכשלה', 'error');
    });
  };

  const logMeal = async (name, calories, protein, carbs = 0, fat = 0, fiber = 0) => {
    const entry = {
      id: Date.now().toString(),
      date: getTodayStr(),
      timestamp: new Date().toISOString(),
      name,
      calories,
      protein,
      carbs,
      fat,
      fiber,
    };
    setState((prev) => ({ ...prev, nutrition: [entry, ...prev.nutrition] }));
    try {
      const saved = await insertNutrition(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        nutrition: prev.nutrition.map((item) => item.id === entry.id ? { ...item, id: saved.id } : item),
      }));
      showToast('הארוחה נוספה להיום', 'success');
    } catch (error) {
      console.error('Nutrition save failed:', error);
      showToast('הארוחה נשמרה מקומית אך לא בענן', 'error');
    }
  };

  const addQuickMeal = () => {
    if (!quickMeal.name.trim()) return showToast('נא להזין שם ארוחה', 'error');
    logMeal(
      quickMeal.name.trim(),
      numberOrZero(quickMeal.cal),
      numberOrZero(quickMeal.prot),
      numberOrZero(quickMeal.carbs),
      numberOrZero(quickMeal.fat),
      numberOrZero(quickMeal.fiber),
    );
    setQuickMeal({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
  };

  const deleteMeal = (id) => {
    setState((prev) => ({ ...prev, nutrition: prev.nutrition.filter((item) => item.id !== id) }));
    deleteRow('nutrition_entries', id, cloud.userId).catch((error) => {
      console.error('Meal delete failed:', error);
      showToast('מחיקה מהענן נכשלה', 'error');
    });
    showToast('הארוחה נמחקה');
  };

  const progress = (value, target) => target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;

  return (
    <section className="tab-panel active">
      <div className="card">
        <div className="card-header"><h2 className="card-title">סיכום יומי</h2><span className="card-meta">{formatDateShort(today)}</span></div>
        <div className="progress-block">
          <div className="progress-label-row"><span>קלוריות</span><span>{totals.calories} / {s.calTarget} קק״ל</span></div>
          <div className="progress-track"><div className="progress-fill fill-cal" style={{ width: `${progress(totals.calories, s.calTarget)}%` }} /></div>
        </div>
        <div className="progress-block" style={{ marginBottom: 6 }}>
          <div className="progress-label-row"><span>חלבון</span><span>{totals.protein} / {s.protTarget} גרם</span></div>
          <div className="progress-track"><div className="progress-fill fill-prot" style={{ width: `${progress(totals.protein, s.protTarget)}%` }} /></div>
        </div>
        <div className="mini-macros">
          {[
            ['פחמימות', totals.carbs, s.carbsTarget, 'fill-carbs'],
            ['שומנים', totals.fat, s.fatTarget, 'fill-fat'],
            ['סיבים', totals.fiber, s.fiberTarget, 'fill-fiber'],
          ].map(([label, value, target, fill]) => (
            <div className="mini-macro-card" key={label}>
              <div className="mini-macro-name">{label}</div>
              <div className="mini-macro-val">{value} / {target} ג׳</div>
              <div className="mini-track"><div className={`progress-fill ${fill}`} style={{ width: `${progress(value, target)}%` }} /></div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">מנות קבועות</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFavoriteForm((open) => !open)}>+ מנה קבועה חדשה</button>
        </div>
        {favoriteForm && (
          <div className="fav-form">
            <div className="form-group"><input className="input" value={favorite.name} onChange={(e) => setFavorite({ ...favorite, name: e.target.value })} placeholder="שם המנה הקבועה" /></div>
            <div className="grid-2 form-group">
              <div><label className="form-label">קלוריות</label><input type="number" min="0" className="input input-center" value={favorite.cal} onChange={(e) => setFavorite({ ...favorite, cal: e.target.value })} /></div>
              <div><label className="form-label">חלבון (ג׳)</label><input type="number" step="0.5" min="0" className="input input-center" value={favorite.prot} onChange={(e) => setFavorite({ ...favorite, prot: e.target.value })} /></div>
            </div>
            <div className="grid-3 form-group">
              {[['carbs', 'פחמימות'], ['fat', 'שומנים'], ['fiber', 'סיבים']].map(([key, label]) => (
                <div key={key}><label className="form-label">{label} (ג׳)</label><input type="number" step="0.5" min="0" className="input input-center" value={favorite[key]} onChange={(e) => setFavorite({ ...favorite, [key]: e.target.value })} /></div>
              ))}
            </div>
            <div className="grid-2">
              <button type="button" className="btn btn-primary btn-sm" onClick={saveFavorite}>שמור מנה</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFavoriteForm(false)}>ביטול</button>
            </div>
          </div>
        )}
        <div className="item-list">
          {state.favorites.length === 0 ? (
            <div className="empty-state">עדיין אין מנות קבועות. לחץ על "+ מנה קבועה חדשה" כדי להוסיף.</div>
          ) : state.favorites.map((fav) => (
            <div className="list-item" key={fav.id}>
              <div className="list-item-content" style={{ cursor: 'pointer' }} onClick={() => logMeal(fav.name, fav.cal, fav.prot, fav.carbs, fav.fat, fav.fiber)}>
                <div className="list-item-title">{fav.name}</div>
                <div className="list-item-sub">{fav.cal} קק״ל • ח:{fav.prot}ג׳ • פ:{fav.carbs || 0}ג׳ • ש:{fav.fat || 0}ג׳ • ס:{fav.fiber || 0}ג׳</div>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => logMeal(fav.name, fav.cal, fav.prot, fav.carbs, fav.fat, fav.fiber)}>+ הוסף</button>
              <button type="button" className="btn-icon-del" onClick={() => deleteFavorite(fav.id)} title="מחק">✕</button>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">הזנה מהירה</h3></div>
        <div className="form-group"><input className="input" value={quickMeal.name} onChange={(e) => setQuickMeal({ ...quickMeal, name: e.target.value })} placeholder="שם הארוחה" /></div>
        <div className="grid-2 form-group">
          <div><label className="form-label">קלוריות</label><input type="number" min="0" className="input input-center" value={quickMeal.cal} onChange={(e) => setQuickMeal({ ...quickMeal, cal: e.target.value })} /></div>
          <div><label className="form-label">חלבון (ג׳)</label><input type="number" step="0.5" min="0" className="input input-center" value={quickMeal.prot} onChange={(e) => setQuickMeal({ ...quickMeal, prot: e.target.value })} /></div>
        </div>
        <div className="grid-3 form-group">
          {[['carbs', 'פחמימות'], ['fat', 'שומנים'], ['fiber', 'סיבים']].map(([key, label]) => (
            <div key={key}><label className="form-label">{label} (ג׳)</label><input type="number" step="0.5" min="0" className="input input-center" value={quickMeal[key]} onChange={(e) => setQuickMeal({ ...quickMeal, [key]: e.target.value })} /></div>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={addQuickMeal}>+ הוסף ליומן של היום</button>
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">הארוחות של היום</h3><span className="card-meta">{todayMeals.length} ארוחות</span></div>
        <div className="item-list">
          {todayMeals.length === 0 ? <div className="empty-state">עדיין לא הוזנו ארוחות היום.</div> : todayMeals.map((meal) => (
            <div className="list-item" key={meal.id}>
              <div className="list-item-content"><div className="list-item-title">{meal.name}</div><div className="list-item-sub">{meal.calories} קק״ל • חלבון: {meal.protein || 0}ג׳ • פחמימות: {meal.carbs || 0}ג׳ • שומנים: {meal.fat || 0}ג׳ • סיבים: {meal.fiber || 0}ג׳</div></div>
              <button type="button" className="btn-icon-del" onClick={() => deleteMeal(meal.id)} title="מחק">✕</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
