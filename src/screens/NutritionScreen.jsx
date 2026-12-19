import { useEffect, useState } from 'react';
import { formatDateShort, getTodayStr } from '../storage';
import {
  deleteRow,
  insertCompositeNutrition,
  insertNutrition,
  loadFoods,
  insertMealTemplate,
  deleteMealTemplate,
} from '../supabaseData';
import {
  formatNutritionValue,
  numberOrZero,
  roundNutritionValue,
} from '../utils/format';

export default function NutritionScreen({ state, setState, showToast, cloud }) {
  const [quickMeal, setQuickMeal] = useState({ name: '', cal: '', prot: '', carbs: '', fat: '', fiber: '' });
  const [foods, setFoods] = useState([]);
  const [foodsLoading, setFoodsLoading] = useState(true);
  const [foodSearch, setFoodSearch] = useState('');
  const [selectedFoodId, setSelectedFoodId] = useState('');
  const [foodGrams, setFoodGrams] = useState('');
  const [compositeName, setCompositeName] = useState('');
  const [compositeItems, setCompositeItems] = useState([]);
  const today = getTodayStr();
  const todayMeals = state.nutrition.filter((meal) => meal.date === today);
  const sum = (key) => todayMeals.reduce((total, meal) => total + numberOrZero(meal[key]), 0);
  const totals = {
    calories: Math.round(sum('calories')),
    protein: roundNutritionValue(sum('protein')),
    carbs: roundNutritionValue(sum('carbs')),
    fat: roundNutritionValue(sum('fat')),
    fiber: roundNutritionValue(sum('fiber')),
  };
  const s = state.settings;

  useEffect(() => {
    let cancelled = false;

    const loadFoodCatalog = async () => {
      setFoodsLoading(true);
      try {
        const catalog = await loadFoods();
        if (!cancelled) setFoods(catalog.filter((food) => food.isActive));
      } catch (error) {
        console.error('Food catalog load failed:', error);
        if (!cancelled) showToast('טעינת מאגר המאכלים נכשלה', 'error');
      } finally {
        if (!cancelled) setFoodsLoading(false);
      }
    };

    loadFoodCatalog();
    return () => {
      cancelled = true;
    };
  }, [cloud.userId]);

  const logMeal = async (
    name,
    calories,
    protein,
    carbs = 0,
    fat = 0,
    fiber = 0,
    foodMetadata = null,
  ) => {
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
      foodId: foodMetadata?.foodId || null,
      grams: foodMetadata?.grams ?? null,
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

  const selectedFood = foods.find((food) => food.id === selectedFoodId) || null;
  const grams = numberOrZero(foodGrams);
  const ratio = grams / 100;
  const foodPreview = selectedFood && grams > 0 ? {
    calories: Math.round(numberOrZero(selectedFood.caloriesPer100g) * ratio),
    protein: roundNutritionValue(numberOrZero(selectedFood.proteinPer100g) * ratio),
    carbs: roundNutritionValue(numberOrZero(selectedFood.carbsPer100g) * ratio),
    fat: roundNutritionValue(numberOrZero(selectedFood.fatPer100g) * ratio),
    fiber: roundNutritionValue(numberOrZero(selectedFood.fiberPer100g) * ratio),
  } : null;

  const filteredFoods = foods.filter((food) => {
    const query = foodSearch.trim().toLowerCase();
    if (!query) return true;
    return food.name.toLowerCase().includes(query) ||
      food.category.toLowerCase().includes(query);
  });

  const addFoodMeal = () => {
    if (!selectedFood) return showToast('נא לבחור מאכל', 'error');
    if (grams <= 0) return showToast('נא להזין כמות בגרמים', 'error');
    logMeal(
      `${selectedFood.name} (${grams} ג׳)`,
      foodPreview.calories,
      foodPreview.protein,
      foodPreview.carbs,
      foodPreview.fat,
      foodPreview.fiber,
      { foodId: selectedFood.id, grams },
    );
    setSelectedFoodId('');
    setFoodGrams('');
  };

  const addCompositeItem = () => {
    if (!selectedFood) return showToast('נא לבחור מאכל לארוחה', 'error');
    if (grams <= 0) return showToast('נא להזין כמות בגרמים', 'error');

    setCompositeItems((prev) => [
      ...prev,
      {
        id: `${selectedFood.id}-${Date.now()}`,
        foodId: selectedFood.id,
        name: selectedFood.name,
        grams,
        calories: foodPreview.calories,
        protein: foodPreview.protein,
        carbs: foodPreview.carbs,
        fat: foodPreview.fat,
        fiber: foodPreview.fiber,
      },
    ]);
    setSelectedFoodId('');
    setFoodGrams('');
  };

  const compositeTotals = compositeItems.reduce((totals, item) => ({
    calories: totals.calories + numberOrZero(item.calories),
    protein: totals.protein + numberOrZero(item.protein),
    carbs: totals.carbs + numberOrZero(item.carbs),
    fat: totals.fat + numberOrZero(item.fat),
    fiber: totals.fiber + numberOrZero(item.fiber),
  }), {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
  });

  const removeCompositeItem = (id) => {
    setCompositeItems((prev) => prev.filter((item) => item.id !== id));
  };

  const saveCompositeMeal = async () => {
    if (!compositeName.trim()) return showToast('נא להזין שם לארוחה', 'error');
    if (compositeItems.length === 0) return showToast('נא להוסיף לפחות מאכל אחד לארוחה', 'error');

    const entry = {
      id: Date.now().toString(),
      date: getTodayStr(),
      timestamp: new Date().toISOString(),
      name: compositeName.trim(),
      calories: Math.round(compositeTotals.calories),
      protein: roundNutritionValue(compositeTotals.protein),
      carbs: roundNutritionValue(compositeTotals.carbs),
      fat: roundNutritionValue(compositeTotals.fat),
      fiber: roundNutritionValue(compositeTotals.fiber),
      items: compositeItems,
    };

    setState((prev) => ({ ...prev, nutrition: [entry, ...prev.nutrition] }));
    setCompositeName('');
    setCompositeItems([]);

    try {
      const saved = await insertCompositeNutrition(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        nutrition: prev.nutrition.map((item) =>
          item.id === entry.id
            ? { ...item, id: saved.id, items: compositeItems }
            : item,
        ),
      }));
      showToast('הארוחה המורכבת נוספה!', 'success');
    } catch (error) {
      console.error('Composite meal save failed:', error);
      showToast('הארוחה נשמרה מקומית אך לא בענן', 'error');
    }
  };

  const saveCompositeTemplate = async () => {
    if (!compositeName.trim()) return showToast('נא להזין שם לארוחה הקבועה', 'error');
    if (compositeItems.length === 0) return showToast('נא להוסיף לפחות מאכל אחד לארוחה הקבועה', 'error');

    const template = {
      id: Date.now().toString(),
      name: compositeName.trim(),
      items: compositeItems,
    };
    setState((prev) => ({
      ...prev,
      mealTemplates: [...(prev.mealTemplates || []), template],
    }));

    try {
      const saved = await insertMealTemplate(cloud.userId, template);
      setState((prev) => ({
        ...prev,
        mealTemplates: (prev.mealTemplates || []).map((item) =>
          item.id === template.id
            ? { ...item, id: saved.id }
            : item,
        ),
      }));
      setCompositeName('');
      setCompositeItems([]);
      showToast('הארוחה הקבועה נשמרה!', 'success');
    } catch (error) {
      console.error('Meal template save failed:', error);
      showToast('הארוחה נשמרה מקומית אך לא בענן', 'error');
    }
  };

  const addTemplateToDay = async (template) => {
    if (!template.items?.length) return showToast('לארוחה הקבועה אין מאכלים', 'error');

    const totals = template.items.reduce((sum, item) => ({
      calories: sum.calories + numberOrZero(item.calories),
      protein: sum.protein + numberOrZero(item.protein),
      carbs: sum.carbs + numberOrZero(item.carbs),
      fat: sum.fat + numberOrZero(item.fat),
      fiber: sum.fiber + numberOrZero(item.fiber),
    }), { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });

    const entry = {
      id: Date.now().toString(),
      date: getTodayStr(),
      timestamp: new Date().toISOString(),
      name: template.name,
      calories: Math.round(totals.calories),
      protein: roundNutritionValue(totals.protein),
      carbs: roundNutritionValue(totals.carbs),
      fat: roundNutritionValue(totals.fat),
      fiber: roundNutritionValue(totals.fiber),
      items: template.items,
    };
    setState((prev) => ({ ...prev, nutrition: [entry, ...prev.nutrition] }));

    try {
      const saved = await insertCompositeNutrition(cloud.userId, entry);
      setState((prev) => ({
        ...prev,
        nutrition: prev.nutrition.map((item) =>
          item.id === entry.id
            ? { ...item, id: saved.id }
            : item,
        ),
      }));
      showToast('הארוחה הקבועה נוספה להיום', 'success');
    } catch (error) {
      console.error('Template meal save failed:', error);
      showToast('הארוחה נשמרה מקומית אך לא בענן', 'error');
    }
  };

  const deleteTemplate = async (templateId) => {
    setState((prev) => ({
      ...prev,
      mealTemplates: (prev.mealTemplates || []).filter((item) => item.id !== templateId),
    }));
    try {
      await deleteMealTemplate(templateId, cloud.userId);
      showToast('הארוחה הקבועה נמחקה', 'success');
    } catch (error) {
      console.error('Meal template delete failed:', error);
      showToast('מחיקת הארוחה הקבועה נכשלה', 'error');
    }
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
          <div className="progress-label-row"><span>חלבון</span><span>{formatNutritionValue(totals.protein)} / {formatNutritionValue(s.protTarget)} גרם</span></div>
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
              <div className="mini-macro-val">{formatNutritionValue(value)} / {formatNutritionValue(target)} ג׳</div>
              <div className="mini-track"><div className={`progress-fill ${fill}`} style={{ width: `${progress(value, target)}%` }} /></div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">ארוחות קבועות</h3>
          <span className="card-meta">{(state.mealTemplates || []).length} ארוחות</span>
        </div>
        <div className="item-list">
          {(state.mealTemplates || []).length === 0 ? (
            <div className="empty-state">עדיין אין ארוחות קבועות. הרכיבו ארוחה ממספר מאכלים ושמרו אותה למטה.</div>
          ) : (state.mealTemplates || []).map((template) => {
            const totals = (template.items || []).reduce((sum, item) => ({
              calories: sum.calories + numberOrZero(item.calories),
              protein: sum.protein + numberOrZero(item.protein),
              carbs: sum.carbs + numberOrZero(item.carbs),
              fat: sum.fat + numberOrZero(item.fat),
              fiber: sum.fiber + numberOrZero(item.fiber),
            }), { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 });
            return (
              <div className="list-item" key={template.id}>
                <div className="list-item-content">
                  <div className="list-item-title">{template.name}</div>
                  <div className="list-item-sub">
                    {Math.round(totals.calories)} קק״ל •
                    ח:{formatNutritionValue(totals.protein)}ג׳ •
                    פ:{formatNutritionValue(totals.carbs)}ג׳ •
                    ש:{formatNutritionValue(totals.fat)}ג׳ •
                    ס:{formatNutritionValue(totals.fiber)}ג׳
                  </div>
                  <div className="meal-item-details">
                    {(template.items || []).map((item) => (
                      <span key={item.id}>{item.name} — {formatNutritionValue(item.grams)} ג׳</span>
                    ))}
                  </div>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => addTemplateToDay(template)}>+ הוסף</button>
                <button type="button" className="btn-icon-del" onClick={() => deleteTemplate(template.id)} title="מחק">✕</button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">מבחר מהמאגר</h3>
          <span className="card-meta">{foods.length} מאכלים</span>
        </div>

        {foodsLoading ? (
          <div className="empty-state">טוען מאכלים...</div>
        ) : (
          <>
            <div className="form-group">
              <label className="form-label" htmlFor="foodCatalogSearch">חיפוש מאכל</label>
              <input
                id="foodCatalogSearch"
                className="input"
                value={foodSearch}
                onChange={(event) => setFoodSearch(event.target.value)}
                placeholder="שם מאכל או קטגוריה"
              />
            </div>

            <div className="food-catalog-list">
              {filteredFoods.length === 0 ? (
                <div className="empty-state">
                  {foods.length === 0
                    ? 'מאגר המאכלים ריק.'
                    : 'לא נמצאו מאכלים תואמים.'}
                </div>
              ) : filteredFoods.map((food) => (
                <button
                  type="button"
                  key={food.id}
                  className={`food-catalog-option ${selectedFoodId === food.id ? 'active' : ''}`}
                  onClick={() => setSelectedFoodId(food.id)}
                >
                  <span className="food-catalog-name">{food.name}</span>
                  <span className="food-catalog-meta">
                    {food.category} • {formatNutritionValue(food.caloriesPer100g)} קק״ל ל־100 גרם
                  </span>
                </button>
              ))}
            </div>

            {selectedFood && (
              <div className="food-preview">
                <div className="form-group">
                  <label className="form-label" htmlFor="foodGrams">כמות בגרמים</label>
                  <input
                    id="foodGrams"
                    type="number"
                    min="1"
                    step="1"
                    className="input input-center"
                    value={foodGrams}
                    onChange={(event) => setFoodGrams(event.target.value)}
                    placeholder="לדוגמה: 150"
                  />
                </div>
                {foodPreview && (
                  <div className="food-preview-values">
                    <div><strong>{foodPreview.calories}</strong><span>קק״ל</span></div>
                    <div><strong>{formatNutritionValue(foodPreview.protein)}</strong><span>חלבון</span></div>
                    <div><strong>{formatNutritionValue(foodPreview.carbs)}</strong><span>פחמימות</span></div>
                    <div><strong>{formatNutritionValue(foodPreview.fat)}</strong><span>שומנים</span></div>
                    <div><strong>{formatNutritionValue(foodPreview.fiber)}</strong><span>סיבים</span></div>
                  </div>
                )}
                <div className="grid-2">
                  <button type="button" className="btn btn-primary" onClick={addFoodMeal}>
                    הוסף ליומן
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={addCompositeItem}>
                    הוסף לארוחה
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">ארוחה מורכבת</h3>
          <span className="card-meta">{compositeItems.length} מאכלים</span>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="compositeMealName">שם הארוחה</label>
          <input
            id="compositeMealName"
            className="input"
            value={compositeName}
            onChange={(event) => setCompositeName(event.target.value)}
            placeholder="לדוגמה: ארוחת בוקר"
          />
        </div>

        <div className="item-list">
          {compositeItems.length === 0 ? (
            <div className="empty-state">בחרו מאכל מהמאגר והוסיפו אותו לארוחה.</div>
          ) : compositeItems.map((item) => (
            <div className="list-item" key={item.id}>
              <div className="list-item-content">
                <div className="list-item-title">{item.name}</div>
                <div className="list-item-sub">
                  {formatNutritionValue(item.grams)} ג׳ • {item.calories} קק״ל •
                  ח:{formatNutritionValue(item.protein)}ג׳ •
                  פ:{formatNutritionValue(item.carbs)}ג׳ •
                  ש:{formatNutritionValue(item.fat)}ג׳ •
                  ס:{formatNutritionValue(item.fiber)}ג׳
                </div>
              </div>
              <button
                type="button"
                className="btn-icon-del"
                onClick={() => removeCompositeItem(item.id)}
                title="הסר מהארוחה"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        {compositeItems.length > 0 && (
          <div className="composite-totals">
            <strong>סה״כ:</strong>
            <span>{Math.round(compositeTotals.calories)} קק״ל</span>
            <span>ח:{formatNutritionValue(compositeTotals.protein)}ג׳</span>
            <span>פ:{formatNutritionValue(compositeTotals.carbs)}ג׳</span>
            <span>ש:{formatNutritionValue(compositeTotals.fat)}ג׳</span>
            <span>ס:{formatNutritionValue(compositeTotals.fiber)}ג׳</span>
          </div>
        )}

        <div className="grid-2">
          <button type="button" className="btn btn-primary" onClick={saveCompositeMeal}>
            שמור ליומן
          </button>
          <button type="button" className="btn btn-secondary" onClick={saveCompositeTemplate}>
            שמור כארוחה קבועה
          </button>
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
              <div className="list-item-content">
                <div className="list-item-title">{meal.name}</div>
                <div className="list-item-sub">
                  {meal.calories} קק״ל • חלבון: {formatNutritionValue(meal.protein)}ג׳ •
                  פחמימות: {formatNutritionValue(meal.carbs)}ג׳ •
                  שומנים: {formatNutritionValue(meal.fat)}ג׳ •
                  סיבים: {formatNutritionValue(meal.fiber)}ג׳
                </div>
                {meal.items?.length > 0 && (
                  <div className="meal-item-details">
                    {meal.items.map((item) => (
                      <span key={item.id}>
                        {item.name} — {formatNutritionValue(item.grams)} ג׳
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" className="btn-icon-del" onClick={() => deleteMeal(meal.id)} title="מחק">✕</button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
