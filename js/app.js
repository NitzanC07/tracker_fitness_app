const STORAGE_KEY = 'fit_nutrition_tracker_v2';

    const DEFAULT_STATE = {
      settings: {
        userName: '',
        goal: 'עלייה במסת שריר',
        calTarget: 2200,
        protTarget: 140,
        carbsTarget: 220,
        fatTarget: 70,
        fiberTarget: 30,
        sheetUrl: '',
        syncToken: '',
        autoSync: true
      },
      workouts: [],
      nutrition: [],
      favorites: [], // Starts completely empty
      weights: []
    };

    let state = loadState();
    let workoutMode = 'strength';
    let currentLocation = 'חדר כושר';
    let currentUnit = 'weight';
    let currentCardioType = 'ריצה';

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(DEFAULT_STATE);
        const parsed = JSON.parse(raw);
        return {
          settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
          workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
          nutrition: Array.isArray(parsed.nutrition) ? parsed.nutrition : [],
          favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
          weights: Array.isArray(parsed.weights) ? parsed.weights : []
        };
      } catch (e) {
        return structuredClone(DEFAULT_STATE);
      }
    }

    function persistState() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
        showToast('שגיאה בשמירה מקומית', 'error');
      }
    }

    function getTodayStr() {
      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    function formatDateShort(dateStr) {
      if (!dateStr) return '';
      const parts = dateStr.split('-');
      if (parts.length !== 3) return dateStr;
      return `${parts[2]}/${parts[1]}`;
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function showToast(msg, type = '') {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.className = 'toast show' + (type ? ' ' + type : '');
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => {
        el.classList.remove('show');
      }, 2400);
    }

    // Navigation
    function switchTab(tab) {
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('tab-' + tab).classList.add('active');
      document.querySelector(`.nav-btn[data-tab="${tab}"]`).classList.add('active');
      if (tab === 'summary') {
        renderWeightChart();
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Sync to Google Sheets (Apps Script Web App)
    async function syncToSheet(sheetName, dataObj) {
      const url = (state.settings.sheetUrl || '').trim();
      const token = (state.settings.syncToken || '').trim();
      if (!url || !state.settings.autoSync) return false;

      if (!token) {
        updateSyncIndicator('', 'חסר טוקן סודי — נא להזין אותו בהגדרות כדי לסנכרן');
        showToast('חסר טוקן סודי בהגדרות (נשמר מקומית)', 'error');
        return false;
      }

      updateSyncIndicator('syncing', 'מסנכרן ל-Google Sheets...');
      try {
        await fetch(url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ sheet: sheetName, token: token, data: dataObj })
        });
        updateSyncIndicator('online', 'מחובר ומסונכרן ל-Google Sheets');
        return true;
      } catch (err) {
        updateSyncIndicator('', 'שגיאת רשת בסנכרון (נשמר מקומית)');
        return false;
      }
    }

    function updateSyncIndicator(status, text) {
      const dot = document.getElementById('syncDot');
      const txt = document.getElementById('syncStatusText');
      if (!dot || !txt) return;
      dot.className = 'status-dot' + (status ? ' ' + status : '');
      txt.textContent = text;
    }

    // ==================== WORKOUTS ====================
    function setWorkoutMode(mode) {
      workoutMode = mode;
      document.getElementById('btnTypeStrength').classList.toggle('active', mode === 'strength');
      document.getElementById('btnTypeCardio').classList.toggle('active', mode === 'cardio');
      document.getElementById('strengthForm').classList.toggle('hidden', mode !== 'strength');
      document.getElementById('cardioForm').classList.toggle('hidden', mode !== 'cardio');
    }

    function setLocation(loc) {
      currentLocation = loc;
      document.querySelectorAll('[data-loc]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.loc === loc);
      });
    }

    function setCardioType(type) {
      currentCardioType = type;
      document.querySelectorAll('[data-cardio]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.cardio === type);
      });
    }

    function setExerciseUnit(unit) {
      currentUnit = unit;
      const btnW = document.getElementById('btnUnitWeight');
      const btnT = document.getElementById('btnUnitTime');
      const lbl = document.getElementById('exValueLabel');
      const valInput = document.getElementById('exValue');
      const repsWrapper = document.getElementById('exRepsWrapper');
      const grid = document.getElementById('exMetricsGrid');

      if (unit === 'weight') {
        btnW.classList.add('active');
        btnT.classList.remove('active');
        lbl.textContent = 'משקל (ק״ג)';
        valInput.placeholder = '20';
        repsWrapper.classList.remove('hidden');
        grid.className = 'grid-3 form-group';
      } else {
        btnT.classList.add('active');
        btnW.classList.remove('active');
        lbl.textContent = 'זמן (שניות)';
        valInput.placeholder = '40';
        repsWrapper.classList.add('hidden');
        grid.className = 'grid-2 form-group';
      }
    }

    async function addStrengthWorkout() {
      const name = document.getElementById('exName').value.trim();
      const value = parseFloat(document.getElementById('exValue').value);
      const sets = parseInt(document.getElementById('exSets').value, 10) || 1;
      const repsRaw = document.getElementById('exReps').value.trim();
      const reps = currentUnit === 'time' ? '' : (parseInt(repsRaw, 10) || 0);
      const notes = document.getElementById('exNotes').value.trim();

      if (!name) {
        showToast('נא להזין שם תרגיל', 'error');
        return;
      }

      const entry = {
        id: Date.now().toString(),
        date: getTodayStr(),
        timestamp: new Date().toISOString(),
        type: 'כוח',
        location: currentLocation,
        name,
        unit: currentUnit === 'weight' ? 'ק״ג' : 'שניות',
        value: isNaN(value) ? 0 : value,
        sets,
        reps,
        distance: '',
        duration: '',
        notes
      };

      state.workouts.unshift(entry);
      persistState();
      renderWorkouts();

      document.getElementById('exName').value = '';
      document.getElementById('exValue').value = '';
      document.getElementById('exReps').value = '';
      document.getElementById('exNotes').value = '';

      const synced = await syncToSheet('Workouts', entry);
      showToast(synced ? 'התרגיל נשמר וסונכרן!' : 'התרגיל נשמר', 'success');
    }

    async function addCardioWorkout() {
      const distance = parseFloat(document.getElementById('cardioDistance').value) || 0;
      const duration = parseFloat(document.getElementById('cardioDuration').value) || 0;
      const notes = document.getElementById('cardioNotes').value.trim();

      if (distance <= 0 && duration <= 0) {
        showToast('נא להזין מרחק או זמן', 'error');
        return;
      }

      const entry = {
        id: Date.now().toString(),
        date: getTodayStr(),
        timestamp: new Date().toISOString(),
        type: 'אירובי',
        location: currentCardioType,
        name: currentCardioType,
        unit: '',
        value: '',
        sets: '',
        reps: '',
        distance,
        duration,
        notes
      };

      state.workouts.unshift(entry);
      persistState();
      renderWorkouts();

      document.getElementById('cardioDistance').value = '';
      document.getElementById('cardioDuration').value = '';
      document.getElementById('cardioNotes').value = '';

      const synced = await syncToSheet('Workouts', entry);
      showToast(synced ? 'אימון אירובי נשמר וסונכרן!' : 'אימון אירובי נשמר', 'success');
    }

    function deleteWorkout(id) {
      state.workouts = state.workouts.filter(w => w.id !== id);
      persistState();
      renderWorkouts();
      showToast('האימון נמחק');
    }

    function renderWorkouts() {
      const list = document.getElementById('workoutsList');
      const countLbl = document.getElementById('workoutsCountLabel');
      countLbl.textContent = `${state.workouts.length} רשומות`;

      if (state.workouts.length === 0) {
        list.innerHTML = `<div class="empty-state">עדיין לא תועדו אימונים. התחל להוסיף למעלה!</div>`;
        return;
      }

      list.innerHTML = state.workouts.slice(0, 25).map(w => {
        if (w.type === 'כוח') {
          const detail = w.unit === 'שניות'
            ? `${w.value} שניות × ${w.sets} סטים`
            : `${w.value} ק״ג × ${w.sets} סטים${w.reps > 0 ? ` × ${w.reps} חזרות` : ''}`;
          return `
            <div class="list-item">
              <div class="list-item-content">
                <div class="list-item-title">
                  <span class="badge badge-strength">${escapeHtml(w.location)}</span>
                  ${escapeHtml(w.name)}
                </div>
                <div class="list-item-sub">${formatDateShort(w.date)} • ${detail}${w.notes ? ` • ${escapeHtml(w.notes)}` : ''}</div>
              </div>
              <button type="button" class="btn-icon-del" onclick="deleteWorkout('${w.id}')" title="מחק">✕</button>
            </div>
          `;
        } else {
          const parts = [];
          if (w.distance > 0) parts.push(`${w.distance} ק״מ`);
          if (w.duration > 0) parts.push(`${w.duration} דקות`);
          return `
            <div class="list-item">
              <div class="list-item-content">
                <div class="list-item-title">
                  <span class="badge badge-cardio">אירובי</span>
                  ${escapeHtml(w.name)}
                </div>
                <div class="list-item-sub">${formatDateShort(w.date)} • ${parts.join(' • ')}${w.notes ? ` • ${escapeHtml(w.notes)}` : ''}</div>
              </div>
              <button type="button" class="btn-icon-del" onclick="deleteWorkout('${w.id}')" title="מחק">✕</button>
            </div>
          `;
        }
      }).join('');
    }

    // ==================== NUTRITION ====================
    function toggleFavForm() {
      document.getElementById('favMealForm').classList.toggle('hidden');
    }

    function saveFavoriteMeal() {
      const name = document.getElementById('favMealName').value.trim();
      const cal = parseInt(document.getElementById('favMealCal').value, 10) || 0;
      const prot = parseFloat(document.getElementById('favMealProt').value) || 0;
      const carbs = parseFloat(document.getElementById('favMealCarbs').value) || 0;
      const fat = parseFloat(document.getElementById('favMealFat').value) || 0;
      const fiber = parseFloat(document.getElementById('favMealFiber').value) || 0;

      if (!name) {
        showToast('נא להזין שם למנה הקבועה', 'error');
        return;
      }

      state.favorites.push({
        id: Date.now().toString(),
        name, cal, prot, carbs, fat, fiber
      });
      persistState();
      renderFavorites();

      ['favMealName', 'favMealCal', 'favMealProt', 'favMealCarbs', 'favMealFat', 'favMealFiber'].forEach(id => {
        document.getElementById(id).value = '';
      });
      toggleFavForm();
      showToast('המנה הקבועה נשמרה!', 'success');
    }

    function deleteFavoriteMeal(id) {
      state.favorites = state.favorites.filter(f => f.id !== id);
      persistState();
      renderFavorites();
    }

    function addFavoriteById(id) {
      const fav = state.favorites.find(f => f.id === id);
      if (!fav) return;
      logMeal(fav.name, fav.cal, fav.prot, fav.carbs || 0, fav.fat || 0, fav.fiber || 0);
    }

    function renderFavorites() {
      const container = document.getElementById('favoritesList');
      if (state.favorites.length === 0) {
        container.innerHTML = `<div class="empty-state">עדיין אין מנות קבועות. לחץ על "+ מנה קבועה חדשה" כדי להוסיף.</div>`;
        return;
      }
      container.innerHTML = state.favorites.map(f => `
        <div class="list-item">
          <div class="list-item-content" style="cursor:pointer;" onclick="addFavoriteById('${f.id}')">
            <div class="list-item-title">${escapeHtml(f.name)}</div>
            <div class="list-item-sub">${f.cal} קק״ל • ח:${f.prot}ג׳ • פ:${f.carbs || 0}ג׳ • ש:${f.fat || 0}ג׳ • ס:${f.fiber || 0}ג׳</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="addFavoriteById('${f.id}')">+ הוסף</button>
          <button type="button" class="btn-icon-del" onclick="deleteFavoriteMeal('${f.id}')" title="מחק">✕</button>
        </div>
      `).join('');
    }

    async function logMeal(name, calories, protein, carbs = 0, fat = 0, fiber = 0) {
      const entry = {
        id: Date.now().toString(),
        date: getTodayStr(),
        timestamp: new Date().toISOString(),
        name, calories, protein, carbs, fat, fiber
      };
      state.nutrition.unshift(entry);
      persistState();
      renderNutrition();

      const synced = await syncToSheet('Nutrition', entry);
      showToast(synced ? 'הארוחה נוספה וסונכרנה!' : 'הארוחה נוספה להיום', 'success');
    }

    function addQuickMeal() {
      const name = document.getElementById('quickMealName').value.trim();
      const cal = parseInt(document.getElementById('quickMealCal').value, 10) || 0;
      const prot = parseFloat(document.getElementById('quickMealProt').value) || 0;
      const carbs = parseFloat(document.getElementById('quickMealCarbs').value) || 0;
      const fat = parseFloat(document.getElementById('quickMealFat').value) || 0;
      const fiber = parseFloat(document.getElementById('quickMealFiber').value) || 0;

      if (!name) {
        showToast('נא להזין שם ארוחה', 'error');
        return;
      }

      logMeal(name, cal, prot, carbs, fat, fiber);
      ['quickMealName', 'quickMealCal', 'quickMealProt', 'quickMealCarbs', 'quickMealFat', 'quickMealFiber'].forEach(id => {
        document.getElementById(id).value = '';
      });
    }

    function deleteMealEntry(id) {
      state.nutrition = state.nutrition.filter(n => n.id !== id);
      persistState();
      renderNutrition();
      showToast('הארוחה נמחקה');
    }

    function renderNutrition() {
      const today = getTodayStr();
      document.getElementById('todayDateLabel').textContent = formatDateShort(today);

      const todayMeals = state.nutrition.filter(n => n.date === today);
      const sum = key => Math.round(todayMeals.reduce((acc, m) => acc + (Number(m[key]) || 0), 0) * 10) / 10;

      const totalCal = Math.round(sum('calories'));
      const totalProt = sum('protein');
      const totalCarbs = sum('carbs');
      const totalFat = sum('fat');
      const totalFiber = sum('fiber');

      const s = state.settings;
      const setBar = (id, val, target) => {
        const pct = target > 0 ? Math.min(100, Math.round((val / target) * 100)) : 0;
        document.getElementById(id).style.width = pct + '%';
      };

      document.getElementById('calCurrent').textContent = totalCal;
      document.getElementById('calTargetDisplay').textContent = s.calTarget;
      setBar('calProgressBar', totalCal, s.calTarget);

      document.getElementById('protCurrent').textContent = totalProt;
      document.getElementById('protTargetDisplay').textContent = s.protTarget;
      setBar('protProgressBar', totalProt, s.protTarget);

      document.getElementById('carbsCurrent').textContent = totalCarbs;
      document.getElementById('carbsTargetDisplay').textContent = s.carbsTarget;
      setBar('carbsProgressBar', totalCarbs, s.carbsTarget);

      document.getElementById('fatCurrent').textContent = totalFat;
      document.getElementById('fatTargetDisplay').textContent = s.fatTarget;
      setBar('fatProgressBar', totalFat, s.fatTarget);

      document.getElementById('fiberCurrent').textContent = totalFiber;
      document.getElementById('fiberTargetDisplay').textContent = s.fiberTarget;
      setBar('fiberProgressBar', totalFiber, s.fiberTarget);

      document.getElementById('todayMealsCount').textContent = `${todayMeals.length} ארוחות`;

      const listEl = document.getElementById('todayMealsList');
      if (todayMeals.length === 0) {
        listEl.innerHTML = `<div class="empty-state">עדיין לא הוזנו ארוחות היום.</div>`;
        return;
      }

      listEl.innerHTML = todayMeals.map(m => `
        <div class="list-item">
          <div class="list-item-content">
            <div class="list-item-title">${escapeHtml(m.name)}</div>
            <div class="list-item-sub">${m.calories} קק״ל • חלבון: ${m.protein || 0}ג׳ • פחמימות: ${m.carbs || 0}ג׳ • שומנים: ${m.fat || 0}ג׳ • סיבים: ${m.fiber || 0}ג׳</div>
          </div>
          <button type="button" class="btn-icon-del" onclick="deleteMealEntry('${m.id}')" title="מחק">✕</button>
        </div>
      `).join('');
    }

    // ==================== WEIGHT & SUMMARY ====================
    async function addWeightEntry() {
      const weight = parseFloat(document.getElementById('weightInput').value);
      const date = document.getElementById('weightDateInput').value || getTodayStr();

      if (isNaN(weight) || weight <= 0) {
        showToast('נא להזין משקל תקין', 'error');
        return;
      }

      const entry = {
        id: Date.now().toString(),
        date,
        timestamp: new Date().toISOString(),
        weight
      };

      state.weights.push(entry);
      state.weights.sort((a, b) => a.date.localeCompare(b.date));
      persistState();
      renderWeights();
      renderWeightChart();

      document.getElementById('weightInput').value = '';
      const synced = await syncToSheet('Weight', entry);
      showToast(synced ? 'השקילה נשמרה וסונכרנה!' : 'השקילה נשמרה', 'success');
    }

    function deleteWeightEntry(id) {
      state.weights = state.weights.filter(w => w.id !== id);
      persistState();
      renderWeights();
      renderWeightChart();
    }

    function renderWeights() {
      const listEl = document.getElementById('weightsList');
      if (state.weights.length === 0) {
        listEl.innerHTML = `<div class="empty-state">עדיין לא הוזנו שקילות.</div>`;
        return;
      }
      const reversed = [...state.weights].reverse().slice(0, 15);
      listEl.innerHTML = reversed.map(w => `
        <div class="list-item">
          <div class="list-item-content">
            <div class="list-item-title">${w.weight} ק״ג</div>
            <div class="list-item-sub">${formatDateShort(w.date)}</div>
          </div>
          <button type="button" class="btn-icon-del" onclick="deleteWeightEntry('${w.id}')" title="מחק">✕</button>
        </div>
      `).join('');
    }

    function renderWeightChart() {
      const svg = document.getElementById('weightChart');
      const data = state.weights.slice(-12);

      if (data.length === 0) {
        svg.innerHTML = `<text x="180" y="85" text-anchor="middle" fill="#94a3b8" font-size="13">הזן שקילות כדי לראות גרף מגמה</text>`;
        return;
      }

      const W = 360, H = 160;
      const padX = 32, padY = 24;
      const weights = data.map(d => d.weight);
      let minW = Math.min(...weights);
      let maxW = Math.max(...weights);
      if (minW === maxW) {
        minW -= 1;
        maxW += 1;
      } else {
        const margin = (maxW - minW) * 0.2;
        minW -= margin;
        maxW += margin;
      }

      const getX = i => data.length === 1 ? W / 2 : padX + (i / (data.length - 1)) * (W - padX * 2);
      const getY = val => padY + ((maxW - val) / (maxW - minW)) * (H - padY * 2);

      const points = data.map((d, i) => `${getX(i).toFixed(1)},${getY(d.weight).toFixed(1)}`).join(' ');

      let gridHtml = '';
      [minW, (minW + maxW) / 2, maxW].forEach(val => {
        const y = getY(val).toFixed(1);
        gridHtml += `<line x1="${padX}" y1="${y}" x2="${W - padX}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3" />`;
        gridHtml += `<text x="4" y="${Number(y) + 4}" fill="#64748b" font-size="10">${val.toFixed(1)}</text>`;
      });

      const lineHtml = data.length > 1
        ? `<polyline fill="none" stroke="#00a884" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${points}" />`
        : '';

      const dotsHtml = data.map((d, i) => {
        const x = getX(i).toFixed(1);
        const y = getY(d.weight).toFixed(1);
        return `
          <circle cx="${x}" cy="${y}" r="4.5" fill="#ffffff" stroke="#00a884" stroke-width="2.5" />
          <text x="${x}" y="${H - 6}" text-anchor="middle" fill="#64748b" font-size="9">${formatDateShort(d.date)}</text>
        `;
      }).join('');

      svg.innerHTML = gridHtml + lineHtml + dotsHtml;
    }

    function copyWeeklySummary() {
      const now = new Date();
      const weekAgo = new Date(now);
      weekAgo.setDate(now.getDate() - 6);
      const minDateStr = weekAgo.toISOString().split('T')[0];

      const weekWorkouts = state.workouts.filter(w => w.date >= minDateStr);
      const strengthCount = weekWorkouts.filter(w => w.type === 'כוח').length;
      const cardioCount = weekWorkouts.filter(w => w.type === 'אירובי').length;

      const weekMeals = state.nutrition.filter(n => n.date >= minDateStr);
      const daysCount = new Set(weekMeals.map(m => m.date)).size;
      const avg = key => {
        if (!daysCount) return 0;
        const total = weekMeals.reduce((s, m) => s + (Number(m[key]) || 0), 0);
        return Math.round(total / daysCount);
      };

      const weekWeights = state.weights.filter(w => w.date >= minDateStr);
      let weightText = 'לא הוזנו שקילות השבוע';
      if (weekWeights.length === 1) {
        weightText = `${weekWeights[0].weight} ק״ג (${formatDateShort(weekWeights[0].date)})`;
      } else if (weekWeights.length > 1) {
        const first = weekWeights[0].weight;
        const last = weekWeights[weekWeights.length - 1].weight;
        const diff = Math.round((last - first) * 10) / 10;
        const sign = diff > 0 ? '+' : '';
        weightText = `${last} ק״ג (שינוי: ${sign}${diff} ק״ג)`;
      }

      const nameLine = state.settings.userName ? `משתמש: ${state.settings.userName}\n` : '';
      const summary = [
        `📊 סיכום שבועי (7 ימים אחרונים)`,
        `${nameLine}יעד: ${state.settings.goal}`,
        `משקל: ${weightText}`,
        ``,
        `🥗 תזונה (ממוצע מתוך ${daysCount} ימים מתועדים):`,
        `- קלוריות: ${avg('calories')} קק״ל (יעד: ${state.settings.calTarget})`,
        `- חלבון: ${avg('protein')} ג׳ (יעד: ${state.settings.protTarget})`,
        `- פחמימות: ${avg('carbs')} ג׳ (יעד: ${state.settings.carbsTarget})`,
        `- שומנים: ${avg('fat')} ג׳ (יעד: ${state.settings.fatTarget})`,
        `- סיבים: ${avg('fiber')} ג׳ (יעד: ${state.settings.fiberTarget})`,
        ``,
        `💪 אימונים:`,
        `- תרגילי כוח: ${strengthCount}`,
        `- אימוני אירובי: ${cardioCount}`,
        ``,
        `מה ההמלצות שלך לשבוע הקרוב?`
      ].join('\n');

      const preview = document.getElementById('summaryPreview');
      preview.value = summary;
      preview.classList.remove('hidden');

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summary)
          .then(() => showToast('הסיכום הועתק ללוח!', 'success'))
          .catch(() => fallbackCopy(preview));
      } else {
        fallbackCopy(preview);
      }
    }

    function fallbackCopy(textarea) {
      textarea.select();
      try {
        document.execCommand('copy');
        showToast('הסיכום הועתק ללוח!', 'success');
      } catch (e) {
        showToast('ניתן להעתיק מהתיבה למטה', 'success');
      }
    }

    // ==================== SETTINGS ====================
    function saveSettings() {
      const s = state.settings;
      s.userName = document.getElementById('settingUserName').value.trim();
      s.goal = document.getElementById('settingGoal').value;
      s.calTarget = parseInt(document.getElementById('settingCalTarget').value, 10) || 2200;
      s.protTarget = parseInt(document.getElementById('settingProtTarget').value, 10) || 140;
      s.carbsTarget = parseInt(document.getElementById('settingCarbsTarget').value, 10) || 0;
      s.fatTarget = parseInt(document.getElementById('settingFatTarget').value, 10) || 0;
      s.fiberTarget = parseInt(document.getElementById('settingFiberTarget').value, 10) || 0;
      s.sheetUrl = document.getElementById('sheetUrlInput').value.trim();
      s.syncToken = document.getElementById('syncTokenInput').value.trim();
      s.autoSync = document.getElementById('autoSyncToggle').checked;

      persistState();
      applySettingsToUI();
      renderNutrition();
      showToast('ההגדרות נשמרו בהצלחה!', 'success');
    }

    function applySettingsToUI() {
      const s = state.settings;
      document.getElementById('headerTitle').textContent = s.userName ? `המעקב של ${s.userName}` : 'מעקב כושר ותזונה';
      document.getElementById('headerGoalBadge').textContent = s.goal;

      document.getElementById('settingUserName').value = s.userName;
      document.getElementById('settingGoal').value = s.goal;
      document.getElementById('settingCalTarget').value = s.calTarget;
      document.getElementById('settingProtTarget').value = s.protTarget;
      document.getElementById('settingCarbsTarget').value = s.carbsTarget;
      document.getElementById('settingFatTarget').value = s.fatTarget;
      document.getElementById('settingFiberTarget').value = s.fiberTarget;
      document.getElementById('sheetUrlInput').value = s.sheetUrl;
      document.getElementById('syncTokenInput').value = s.syncToken || '';
      document.getElementById('autoSyncToggle').checked = s.autoSync;

      if (s.sheetUrl) {
        if (!s.syncToken) {
          updateSyncIndicator('', 'הוגדר קישור, אך חסר טוקן סודי לסנכרון');
        } else {
          updateSyncIndicator('online', s.autoSync ? 'מחובר — סנכרון אוטומטי פעיל' : 'מחובר — סנכרון אוטומטי כבוי');
        }
      } else {
        updateSyncIndicator('', 'לא מוגדר קישור לסנכרון (נשמר מקומית בטלפון)');
      }
    }

    // Init
    (function init() {
      const today = getTodayStr();
      document.getElementById('headerDate').textContent = `היום: ${formatDateShort(today)}`;
      document.getElementById('weightDateInput').value = today;
      applySettingsToUI();
      renderWorkouts();
      renderFavorites();
      renderNutrition();
      renderWeights();
      renderWeightChart();
    })();
