import { useEffect, useState } from 'react';
import {
  deleteMedicationItem,
  insertMedicationItem,
  setMedicationItemActive,
  updateMedicationItem,
} from '../../supabaseData';
import { confirmDelete } from '../../utils/confirmDelete';
import { normalizeMedicationItem } from '../../utils/medications';

const EMPTY_ITEM = {
  id: null,
  name: '',
  itemType: 'supplement',
  dosage: '',
  frequency: 'daily',
  intervalDays: 2,
  weekdays: [],
  dosesPerDay: 1,
  doseTimes: [''],
  startDate: '',
  endDate: '',
  isActive: true,
};

const WEEKDAYS = [
  ['א', 0], ['ב', 1], ['ג', 2], ['ד', 3], ['ה', 4], ['ו', 5], ['ש', 6],
];

export default function MedicationSettings({ state, setState, showToast, cloud }) {
  const [draft, setDraft] = useState(EMPTY_ITEM);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (draft.doseTimes.length !== Number(draft.dosesPerDay)) {
      const count = Math.max(1, Number(draft.dosesPerDay));
      setDraft((prev) => ({
        ...prev,
        dosesPerDay: count,
        doseTimes: Array.from({ length: count }, (_, index) => prev.doseTimes[index] || ''),
      }));
    }
  }, [draft.dosesPerDay]);

  const openNew = () => {
    setDraft({ ...EMPTY_ITEM, weekdays: [], doseTimes: [''] });
    setFormOpen(true);
  };

  const openEdit = (item) => {
    const normalized = normalizeMedicationItem(item);
    setDraft({
      ...normalized,
      doseTimes: Array.from(
        { length: normalized.dosesPerDay },
        (_, index) => normalized.doseTimes[index] || '',
      ),
    });
    setFormOpen(true);
  };

  const toggleWeekday = (day) => {
    setDraft((prev) => ({
      ...prev,
      weekdays: prev.weekdays.includes(day)
        ? prev.weekdays.filter((value) => value !== day)
        : [...prev.weekdays, day].sort((a, b) => a - b),
    }));
  };

  const saveItem = async () => {
    if (!draft.name.trim()) return showToast('נא להזין שם תרופה או תוסף', 'error');
    if (!draft.dosage.trim()) return showToast('נא להזין מינון', 'error');
    if (draft.frequency === 'weekly' && draft.weekdays.length === 0) {
      return showToast('נא לבחור לפחות יום אחד בשבוע', 'error');
    }
    if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) {
      return showToast('תאריך הסיום לפני תאריך ההתחלה', 'error');
    }

    const item = normalizeMedicationItem({
      ...draft,
      name: draft.name.trim(),
      dosage: draft.dosage.trim(),
      intervalDays: draft.frequency === 'interval' ? draft.intervalDays : 1,
      weekdays: draft.frequency === 'weekly' ? draft.weekdays : [],
      doseTimes: draft.doseTimes.map((time) => time || ''),
    });

    setSaving(true);
    try {
      if (item.id) {
        await updateMedicationItem(cloud.userId, item);
        setState((prev) => ({
          ...prev,
          medicationItems: prev.medicationItems.map((existing) =>
            existing.id === item.id ? item : existing,
          ),
        }));
        showToast('הפריט עודכן!', 'success');
      } else {
        const saved = await insertMedicationItem(cloud.userId, item);
        setState((prev) => ({
          ...prev,
          medicationItems: [...prev.medicationItems, { ...item, id: saved.id }],
        }));
        showToast('הפריט נוסף!', 'success');
      }
      setDraft({ ...EMPTY_ITEM, weekdays: [], doseTimes: [''] });
      setFormOpen(false);
    } catch (error) {
      console.error('Medication item save failed:', error);
      showToast('שמירת הפריט נכשלה', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (item) => {
    try {
      await setMedicationItemActive(cloud.userId, item.id, !item.isActive);
      setState((prev) => ({
        ...prev,
        medicationItems: prev.medicationItems.map((existing) =>
          existing.id === item.id ? { ...existing, isActive: !item.isActive } : existing,
        ),
      }));
      showToast(item.isActive ? 'הפריט הושבת' : 'הפריט הופעל', 'success');
    } catch (error) {
      console.error('Medication item status update failed:', error);
      showToast('עדכון מצב הפריט נכשל', 'error');
    }
  };

  const removeItem = async (item) => {
    if (!(await confirmDelete(item.name || 'הפריט'))) return;
    try {
      await deleteMedicationItem(cloud.userId, item.id);
      setState((prev) => ({
        ...prev,
        medicationItems: prev.medicationItems.filter((existing) => existing.id !== item.id),
      }));
      showToast('הפריט הוסר', 'success');
    } catch (error) {
      console.error('Medication item removal failed:', error);
      showToast('הסרת הפריט נכשלה', 'error');
    }
  };

  const items = state.medicationItems || [];

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">תוספי תזונה ותרופות</h2>
        <button type="button" className="btn btn-secondary btn-sm" onClick={openNew}>
          + פריט חדש
        </button>
      </div>

      {formOpen && (
        <div className="fav-form">
          <div className="grid-2 form-group">
            <div>
              <label className="form-label" htmlFor="medName">שם</label>
              <input
                id="medName"
                className="input"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="לדוגמה: ויטמין D"
              />
            </div>
            <div>
              <label className="form-label" htmlFor="medType">סוג</label>
              <select
                id="medType"
                className="select"
                value={draft.itemType}
                onChange={(event) => setDraft({ ...draft, itemType: event.target.value })}
              >
                <option value="supplement">תוסף תזונה</option>
                <option value="medicine">תרופה</option>
              </select>
            </div>
          </div>

          <div className="grid-2 form-group">
            <div>
              <label className="form-label" htmlFor="medDosage">מינון</label>
              <input
                id="medDosage"
                className="input"
                value={draft.dosage}
                onChange={(event) => setDraft({ ...draft, dosage: event.target.value })}
                placeholder="לדוגמה: 500 מ״ג"
              />
            </div>
            <div>
              <label className="form-label" htmlFor="medDoses">מספר נטילות ביום</label>
              <input
                id="medDoses"
                type="number"
                min="1"
                max="12"
                className="input input-center"
                value={draft.dosesPerDay}
                onChange={(event) => setDraft({ ...draft, dosesPerDay: Math.max(1, Number(event.target.value || 1)) })}
              />
            </div>
          </div>

          <div className="grid-2 form-group">
            <div>
              <label className="form-label" htmlFor="medFrequency">תדירות</label>
              <select
                id="medFrequency"
                className="select"
                value={draft.frequency}
                onChange={(event) => setDraft({ ...draft, frequency: event.target.value })}
              >
                <option value="daily">יומית</option>
                <option value="interval">כל מספר ימים</option>
                <option value="weekly">ימים מסוימים בשבוע</option>
              </select>
            </div>
            {draft.frequency === 'interval' && (
              <div>
                <label className="form-label" htmlFor="medInterval">כל כמה ימים</label>
                <input
                  id="medInterval"
                  type="number"
                  min="1"
                  className="input input-center"
                  value={draft.intervalDays}
                  onChange={(event) => setDraft({ ...draft, intervalDays: Math.max(1, Number(event.target.value || 1)) })}
                />
              </div>
            )}
          </div>

          {draft.frequency === 'weekly' && (
            <div className="form-group">
              <span className="form-label">ימי נטילה</span>
              <div className="weekday-row">
                {WEEKDAYS.map(([label, day]) => (
                  <button
                    type="button"
                    key={day}
                    className={`weekday-btn ${draft.weekdays.includes(day) ? 'active' : ''}`}
                    onClick={() => toggleWeekday(day)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid-2 form-group">
            <div>
              <label className="form-label" htmlFor="medStart">תאריך התחלה</label>
              <input
                id="medStart"
                type="date"
                className="input"
                value={draft.startDate}
                onChange={(event) => setDraft({ ...draft, startDate: event.target.value })}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="medEnd">תאריך סיום</label>
              <input
                id="medEnd"
                type="date"
                className="input"
                value={draft.endDate}
                onChange={(event) => setDraft({ ...draft, endDate: event.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <span className="form-label">שעות נטילה אופציונליות</span>
            <div className="dose-time-grid">
              {draft.doseTimes.map((time, index) => (
                <input
                  key={index}
                  type="time"
                  className="input input-center"
                  value={time}
                  aria-label={`שעת נטילה ${index + 1}`}
                  onChange={(event) => setDraft((prev) => ({
                    ...prev,
                    doseTimes: prev.doseTimes.map((value, timeIndex) =>
                      timeIndex === index ? event.target.value : value,
                    ),
                  }))}
                />
              ))}
            </div>
          </div>

          <div className="grid-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={saveItem} disabled={saving}>
              {saving ? 'שומר...' : draft.id ? 'עדכן פריט' : 'הוסף פריט'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFormOpen(false)}>
              ביטול
            </button>
          </div>
        </div>
      )}

      <div className="item-list">
        {items.length === 0 ? (
          <div className="empty-state">עוד לא הוגדרו תרופות או תוספי תזונה.</div>
        ) : items.map((item) => (
          <div className="list-item" key={item.id}>
            <div className="list-item-content">
              <div className="list-item-title">
                {item.name}
                <span className="card-meta"> · {item.itemType === 'medicine' ? 'תרופה' : 'תוסף תזונה'}</span>
                {!item.isActive && <span className="badge badge-muted">מושבת</span>}
              </div>
              <div className="list-item-sub">{item.dosage} · {item.dosesPerDay} נטילות ביום</div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(item)}>
              ערוך
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleActive(item)}>
              {item.isActive ? 'השבת' : 'הפעל'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeItem(item)}>
              הסר
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
