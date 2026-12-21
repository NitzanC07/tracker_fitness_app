import { useEffect, useState } from 'react';
import {
  isCurrentUserAdmin,
  insertFood,
  loadFoods,
  saveProfile,
  setFoodActive,
  updateFood,
} from '../supabaseData';
import { formatNutritionValue, numberOrZero } from '../utils/format';
import MedicationSettings from '../components/common/MedicationSettings';

const EMPTY_FOOD = {
  id: null,
  name: '',
  category: 'אחר',
  caloriesPer100g: '',
  proteinPer100g: '',
  carbsPer100g: '',
  fatPer100g: '',
  fiberPer100g: '',
};

export default function SettingsScreen({ state, setState, showToast, cloud }) {
  const [draft, setDraft] = useState(state.settings);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminLoading, setAdminLoading] = useState(true);
  const [foods, setFoods] = useState([]);
  const [foodSearch, setFoodSearch] = useState('');
  const [foodDraft, setFoodDraft] = useState(EMPTY_FOOD);
  const [foodFormOpen, setFoodFormOpen] = useState(false);
  const [foodSaving, setFoodSaving] = useState(false);

  useEffect(() => setDraft(state.settings), [state.settings]);

  useEffect(() => {
    let cancelled = false;

    const loadAdminData = async () => {
      setAdminLoading(true);
      try {
        const admin = await isCurrentUserAdmin(cloud.userId);
        if (cancelled) return;
        setIsAdmin(admin);
        if (admin) setFoods(await loadFoods());
      } catch (error) {
        console.error('Admin data load failed:', error);
        if (!cancelled) showToast('טעינת ניהול המאכלים נכשלה', 'error');
      } finally {
        if (!cancelled) setAdminLoading(false);
      }
    };

    loadAdminData();
    return () => {
      cancelled = true;
    };
  }, [cloud.userId]);

  const saveSettings = async () => {
    const settings = {
      ...draft,
      userName: draft.userName.trim(),
      calTarget: numberOrZero(draft.calTarget) || 2200,
      protTarget: numberOrZero(draft.protTarget) || 140,
      carbsTarget: numberOrZero(draft.carbsTarget),
      fatTarget: numberOrZero(draft.fatTarget),
      fiberTarget: numberOrZero(draft.fiberTarget),
      waterTargetMl: numberOrZero(draft.waterTargetMl) || 2500,
    };
    setState((prev) => ({ ...prev, settings }));
    setDraft(settings);
    try {
      await saveProfile(cloud.userId, settings);
      showToast('ההגדרות נשמרו בענן!', 'success');
    } catch (error) {
      console.error('Profile save failed:', error);
      showToast('ההגדרות נשמרו מקומית אך לא בענן', 'error');
    }
  };

  const openNewFood = () => {
    setFoodDraft({ ...EMPTY_FOOD });
    setFoodFormOpen(true);
  };

  const editFood = (food) => {
    setFoodDraft({ ...food });
    setFoodFormOpen(true);
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };

  const saveFood = async () => {
    if (!foodDraft.name.trim()) return showToast('נא להזין שם מאכל', 'error');
    if (!foodDraft.category.trim()) return showToast('נא להזין קטגוריה', 'error');

    const nutrientValues = [
      'caloriesPer100g',
      'proteinPer100g',
      'carbsPer100g',
      'fatPer100g',
      'fiberPer100g',
    ];
    const hasNegative = nutrientValues.some((key) => numberOrZero(foodDraft[key]) < 0);
    if (hasNegative) return showToast('ערכי תזונה אינם יכולים להיות שליליים', 'error');

    const food = {
      ...foodDraft,
      name: foodDraft.name.trim(),
      category: foodDraft.category.trim(),
      caloriesPer100g: numberOrZero(foodDraft.caloriesPer100g),
      proteinPer100g: numberOrZero(foodDraft.proteinPer100g),
      carbsPer100g: numberOrZero(foodDraft.carbsPer100g),
      fatPer100g: numberOrZero(foodDraft.fatPer100g),
      fiberPer100g: numberOrZero(foodDraft.fiberPer100g),
    };

    setFoodSaving(true);
    try {
      if (food.id) {
        await updateFood(food);
        setFoods((prev) => prev.map((item) => item.id === food.id ? { ...item, ...food } : item));
        showToast('המאכל עודכן!', 'success');
      } else {
        const saved = await insertFood(food);
        setFoods((prev) => [
          ...prev,
          {
            id: saved.id,
            name: saved.name,
            category: saved.category,
            caloriesPer100g: saved.calories_per_100g ?? 0,
            proteinPer100g: saved.protein_per_100g ?? 0,
            carbsPer100g: saved.carbs_per_100g ?? 0,
            fatPer100g: saved.fat_per_100g ?? 0,
            fiberPer100g: saved.fiber_per_100g ?? 0,
            isActive: saved.is_active,
          },
        ].sort((a, b) => a.name.localeCompare(b.name, 'he')));
        showToast('המאכל נוסף למאגר!', 'success');
      }
      setFoodDraft({ ...EMPTY_FOOD });
      setFoodFormOpen(false);
    } catch (error) {
      console.error('Food save failed:', error);
      showToast('שמירת המאכל נכשלה', 'error');
    } finally {
      setFoodSaving(false);
    }
  };

  const toggleFoodActive = async (food) => {
    try {
      await setFoodActive(food.id, !food.isActive);
      setFoods((prev) => prev.map((item) =>
        item.id === food.id ? { ...item, isActive: !item.isActive } : item,
      ));
      showToast(food.isActive ? 'המאכל הושבת' : 'המאכל הופעל', 'success');
    } catch (error) {
      console.error('Food status update failed:', error);
      showToast('עדכון מצב המאכל נכשל', 'error');
    }
  };

  const filteredFoods = foods.filter((food) => {
    const query = foodSearch.trim().toLowerCase();
    if (!query) return true;
    return food.name.toLowerCase().includes(query) ||
      food.category.toLowerCase().includes(query);
  });

  return (
    <section className="tab-panel active">
      <div className="card">
        <div className="card-header"><h2 className="card-title">פרופיל ויעדים יומיים</h2></div>
        <div className="form-group">
          <label className="form-label" htmlFor="settingUserName">שם המשתמש</label>
          <input id="settingUserName" className="input" value={draft.userName} onChange={(e) => setDraft({ ...draft, userName: e.target.value })} placeholder="לדוגמה: ניצן" />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="settingGoal">יעד ראשי</label>
          <select id="settingGoal" className="select" value={draft.goal} onChange={(e) => setDraft({ ...draft, goal: e.target.value })}>
            <option value="עלייה במסת שריר">עלייה במסת שריר</option>
            <option value="חיטוב וירידה במשקל">חיטוב וירידה במשקל</option>
          </select>
        </div>
        <div className="grid-2 form-group">
          <div><label className="form-label" htmlFor="settingCalTarget">קלוריות יומיות</label><input id="settingCalTarget" type="number" min="500" className="input input-center" value={draft.calTarget} onChange={(e) => setDraft({ ...draft, calTarget: e.target.value })} /></div>
          <div><label className="form-label" htmlFor="settingProtTarget">חלבון (גרם)</label><input id="settingProtTarget" type="number" min="0" className="input input-center" value={draft.protTarget} onChange={(e) => setDraft({ ...draft, protTarget: e.target.value })} /></div>
        </div>
        <div className="grid-3 form-group">
          <div><label className="form-label" htmlFor="settingCarbsTarget">פחמימות (ג׳)</label><input id="settingCarbsTarget" type="number" min="0" className="input input-center" value={draft.carbsTarget} onChange={(e) => setDraft({ ...draft, carbsTarget: e.target.value })} /></div>
          <div><label className="form-label" htmlFor="settingFatTarget">שומנים (ג׳)</label><input id="settingFatTarget" type="number" min="0" className="input input-center" value={draft.fatTarget} onChange={(e) => setDraft({ ...draft, fatTarget: e.target.value })} /></div>
          <div><label className="form-label" htmlFor="settingFiberTarget">סיבים (ג׳)</label><input id="settingFiberTarget" type="number" min="0" className="input input-center" value={draft.fiberTarget} onChange={(e) => setDraft({ ...draft, fiberTarget: e.target.value })} /></div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="settingWaterTarget">יעד מים יומי (מיליליטר)</label>
          <input
            id="settingWaterTarget"
            type="number"
            min="1"
            step="100"
            className="input input-center"
            value={draft.waterTargetMl}
            onChange={(e) => setDraft({ ...draft, waterTargetMl: e.target.value })}
          />
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={saveSettings}>💾 שמור הגדרות</button>
      </div>

      <MedicationSettings
        state={state}
        setState={setState}
        showToast={showToast}
        cloud={cloud}
      />

      {isAdmin && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">ניהול מאגר מאכלים</h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={openNewFood}>
              + מאכל חדש
            </button>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="foodSearch">חיפוש מאכל</label>
            <input
              id="foodSearch"
              className="input"
              value={foodSearch}
              onChange={(event) => setFoodSearch(event.target.value)}
              placeholder="שם מאכל או קטגוריה"
            />
          </div>

          {foodFormOpen && (
            <div className="fav-form">
              <div className="grid-2 form-group">
                <div>
                  <label className="form-label" htmlFor="foodName">שם המאכל</label>
                  <input
                    id="foodName"
                    className="input"
                    value={foodDraft.name}
                    onChange={(event) => setFoodDraft({ ...foodDraft, name: event.target.value })}
                    placeholder="לדוגמה: חזה עוף"
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="foodCategory">קטגוריה</label>
                  <input
                    id="foodCategory"
                    className="input"
                    value={foodDraft.category}
                    onChange={(event) => setFoodDraft({ ...foodDraft, category: event.target.value })}
                    placeholder="בשר, חלב, ירקות..."
                  />
                </div>
              </div>

              <div className="grid-3 form-group">
                {[
                  ['caloriesPer100g', 'קלוריות'],
                  ['proteinPer100g', 'חלבון'],
                  ['carbsPer100g', 'פחמימות'],
                  ['fatPer100g', 'שומנים'],
                  ['fiberPer100g', 'סיבים'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="form-label" htmlFor={`food-${key}`}>{label} ל־100 גרם</label>
                    <input
                      id={`food-${key}`}
                      type="number"
                      min="0"
                      step="0.1"
                      className="input input-center"
                      value={foodDraft[key]}
                      onChange={(event) => setFoodDraft({ ...foodDraft, [key]: event.target.value })}
                    />
                  </div>
                ))}
              </div>

              <div className="grid-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={saveFood} disabled={foodSaving}>
                  {foodSaving ? 'שומר...' : foodDraft.id ? 'עדכן מאכל' : 'הוסף מאכל'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setFoodDraft({ ...EMPTY_FOOD });
                    setFoodFormOpen(false);
                  }}
                >
                  ביטול
                </button>
              </div>
            </div>
          )}

          <div className="item-list">
            {filteredFoods.length === 0 ? (
              <div className="empty-state">
                {foodSearch.trim() ? 'לא נמצאו מאכלים תואמים.' : 'מאגר המאכלים ריק.'}
              </div>
            ) : filteredFoods.map((food) => (
              <div className="list-item" key={food.id}>
                <div className="list-item-content">
                  <div className="list-item-title">
                    {food.name}
                    {!food.isActive && <span className="card-meta"> · מושבת</span>}
                  </div>
                  <div className="list-item-sub">
                    {food.category} • {formatNutritionValue(food.caloriesPer100g)} קק״ל •
                    ח:{formatNutritionValue(food.proteinPer100g)}ג׳ •
                    פ:{formatNutritionValue(food.carbsPer100g)}ג׳ •
                    ש:{formatNutritionValue(food.fatPer100g)}ג׳ •
                    ס:{formatNutritionValue(food.fiberPer100g)}ג׳ ל־100 גרם
                  </div>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => editFood(food)}>
                  ערוך
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleFoodActive(food)}>
                  {food.isActive ? 'השבת' : 'הפעל'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

    </section>
  );
}
