import { useEffect, useState } from 'react';
import { saveProfile } from '../supabaseData';
import { numberOrZero } from '../utils/format';

export default function SettingsScreen({ state, setState, showToast, cloud }) {
  const [draft, setDraft] = useState(state.settings);

  useEffect(() => setDraft(state.settings), [state.settings]);

  const saveSettings = async () => {
    const settings = {
      ...draft,
      userName: draft.userName.trim(),
      calTarget: numberOrZero(draft.calTarget) || 2200,
      protTarget: numberOrZero(draft.protTarget) || 140,
      carbsTarget: numberOrZero(draft.carbsTarget),
      fatTarget: numberOrZero(draft.fatTarget),
      fiberTarget: numberOrZero(draft.fiberTarget),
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
        <button type="button" className="btn btn-primary btn-block" onClick={saveSettings}>💾 שמור הגדרות</button>
      </div>
    </section>
  );
}
