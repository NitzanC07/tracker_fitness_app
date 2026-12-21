import { supabase } from './supabase';
import { DEFAULT_STATE, getTodayStr } from './storage';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

export async function loadCloudState(userId) {
  const client = requireSupabase();
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 6);
  const weekStartStr = `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}-${String(weekStart.getDate()).padStart(2, '0')}`;
  const [profileResult, workoutsResult, favoritesResult, nutritionResult, weightsResult, exercisesResult, nutritionItemsResult, templatesResult, templateItemsResult, waterResult, medicationItemsResult, medicationIntakesResult] =
    await Promise.all([
      client.from('profiles').select('*').eq('id', userId).maybeSingle(),
      client.from('workouts').select('*').eq('user_id', userId).order('timestamp', { ascending: false }),
      client.from('favorite_meals').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      client.from('nutrition_entries').select('*').eq('user_id', userId).order('timestamp', { ascending: false }),
      client.from('weight_entries').select('*').eq('user_id', userId).order('date', { ascending: true }),
      client.from('exercises').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      client
        .from('nutrition_entry_items')
        .select('*, nutrition_entries!inner(user_id)')
        .eq('nutrition_entries.user_id', userId)
        .order('created_at', { ascending: true }),
      client
        .from('meal_templates')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      client
        .from('meal_template_items')
        .select('*, meal_templates!inner(user_id)')
        .eq('meal_templates.user_id', userId)
        .order('created_at', { ascending: true }),
      client
        .from('water_entries')
        .select('*')
        .eq('user_id', userId)
        .gte('date', weekStartStr)
        .order('timestamp', { ascending: false }),
      client
        .from('medication_items')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      client
        .from('medication_intakes')
        .select('*')
        .eq('user_id', userId)
        .order('timestamp', { ascending: false }),
    ]);

  const errors = [
    profileResult.error,
    workoutsResult.error,
    favoritesResult.error,
    nutritionResult.error,
    weightsResult.error,
    exercisesResult.error,
    nutritionItemsResult.error,
    templatesResult.error,
    templateItemsResult.error,
    waterResult.error,
    medicationItemsResult.error,
    medicationIntakesResult.error,
  ].filter(Boolean);
  if (errors.length) throw errors[0];

  const profile = profileResult.data;
  const nutritionItemsByEntry = new Map();
  for (const item of nutritionItemsResult.data || []) {
    const entryItems = nutritionItemsByEntry.get(item.nutrition_entry_id) || [];
    entryItems.push({
      id: item.id,
      foodId: item.food_id || null,
      name: item.name,
      grams: item.grams,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      fiber: item.fiber,
    });
    nutritionItemsByEntry.set(item.nutrition_entry_id, entryItems);
  }

  const templateItemsByTemplate = new Map();
  for (const item of templateItemsResult.data || []) {
    const items = templateItemsByTemplate.get(item.template_id) || [];
    items.push({
      id: item.id,
      foodId: item.food_id || null,
      name: item.name,
      grams: item.grams,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      fiber: item.fiber,
    });
    templateItemsByTemplate.set(item.template_id, items);
  }

  const settings = profile
    ? {
        ...DEFAULT_STATE.settings,
        userName: profile.user_name || '',
        goal: profile.goal || DEFAULT_STATE.settings.goal,
        calTarget: profile.cal_target ?? DEFAULT_STATE.settings.calTarget,
        protTarget: profile.prot_target ?? DEFAULT_STATE.settings.protTarget,
        carbsTarget: profile.carbs_target ?? DEFAULT_STATE.settings.carbsTarget,
        fatTarget: profile.fat_target ?? DEFAULT_STATE.settings.fatTarget,
        fiberTarget: profile.fiber_target ?? DEFAULT_STATE.settings.fiberTarget,
        waterTargetMl: profile.water_target_ml ?? DEFAULT_STATE.settings.waterTargetMl,
        sheetUrl: profile.sheet_url || '',
        syncToken: profile.sync_token || '',
        autoSync: profile.auto_sync ?? true,
      }
    : { ...DEFAULT_STATE.settings };

  return {
    settings,
    workouts: (workoutsResult.data || []).map((item) => ({
      id: item.id,
      date: item.date,
      timestamp: item.timestamp,
      type: item.type,
      location: item.location || '',
      name: item.name,
      unit: item.unit || '',
      value: item.value ?? '',
      sets: item.sets ?? '',
      reps: item.reps ?? '',
      distance: item.distance ?? '',
      duration: item.duration ?? '',
      notes: item.notes || '',
    })),
    favorites: (favoritesResult.data || []).map((item) => ({
      id: item.id,
      name: item.name,
      cal: item.calories,
      prot: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      fiber: item.fiber,
    })),
    mealTemplates: (templatesResult.data || []).map((item) => ({
      id: item.id,
      name: item.name,
      items: templateItemsByTemplate.get(item.id) || [],
    })),
    nutrition: (nutritionResult.data || []).map((item) => ({
      id: item.id,
      date: item.date,
      timestamp: item.timestamp,
      name: item.name,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      fiber: item.fiber,
      foodId: item.food_id || null,
      grams: item.grams ?? null,
      items: nutritionItemsByEntry.get(item.id) || [],
    })),
    weights: (weightsResult.data || []).map((item) => ({
      id: item.id,
      date: item.date,
      timestamp: item.timestamp,
      weight: item.weight,
    })),
    exercises: (exercisesResult.data || []).map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category || 'מותאם אישית',
    })),
    waterEntries: (waterResult.data || []).map((item) => ({
      id: item.id,
      date: item.date,
      timestamp: item.timestamp,
      amountMl: item.amount_ml,
    })),
    medicationItems: (medicationItemsResult.data || []).map((item) => ({
      id: item.id,
      name: item.name,
      itemType: item.item_type,
      dosage: item.dosage,
      frequency: item.frequency,
      intervalDays: item.interval_days,
      weekdays: item.weekdays || [],
      dosesPerDay: item.doses_per_day,
      doseTimes: item.dose_times || [],
      startDate: item.start_date || '',
      endDate: item.end_date || '',
      isActive: item.is_active,
    })),
    medicationIntakes: (medicationIntakesResult.data || []).map((item) => ({
      id: item.id,
      itemId: item.item_id,
      nameSnapshot: item.name_snapshot,
      itemTypeSnapshot: item.item_type_snapshot,
      dosageSnapshot: item.dosage_snapshot,
      date: item.date,
      doseIndex: item.dose_index,
      timestamp: item.timestamp,
    })),
  };
}

export async function saveProfile(userId, settings) {
  const client = requireSupabase();
  const { error } = await client.from('profiles').upsert({
    id: userId,
    user_name: settings.userName,
    goal: settings.goal,
    cal_target: settings.calTarget,
    prot_target: settings.protTarget,
    carbs_target: settings.carbsTarget,
    fat_target: settings.fatTarget,
    fiber_target: settings.fiberTarget,
    water_target_ml: settings.waterTargetMl,
    sheet_url: settings.sheetUrl,
    sync_token: settings.syncToken,
    auto_sync: settings.autoSync,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function insertWorkout(userId, workout) {
  const client = requireSupabase();
  const { data, error } = await client.from('workouts').insert({
    user_id: userId,
    date: workout.date,
    timestamp: workout.timestamp,
    type: workout.type,
    location: workout.location || null,
    name: workout.name,
    unit: workout.unit || null,
    value: workout.value === '' ? null : workout.value,
    sets: workout.sets === '' ? null : workout.sets,
    reps: workout.reps === '' ? null : workout.reps,
    distance: workout.distance === '' ? null : workout.distance,
    duration: workout.duration === '' ? null : workout.duration,
    notes: workout.notes || null,
  }).select('*').single();
  if (error) throw error;
  return data;
}

export async function insertFavoriteMeal(userId, favorite) {
  const client = requireSupabase();
  const { data, error } = await client.from('favorite_meals').insert({
    user_id: userId,
    name: favorite.name,
    calories: favorite.cal,
    protein: favorite.prot,
    carbs: favorite.carbs,
    fat: favorite.fat,
    fiber: favorite.fiber,
  }).select('*').single();
  if (error) throw error;
  return data;
}

export async function insertNutrition(userId, meal) {
  const client = requireSupabase();
  const roundTwo = (value) =>
    Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
  const { data, error } = await client.from('nutrition_entries').insert({
    user_id: userId,
    date: meal.date,
    timestamp: meal.timestamp,
    name: meal.name,
    calories: Math.round(Number(meal.calories || 0)),
    protein: roundTwo(meal.protein),
    carbs: roundTwo(meal.carbs),
    fat: roundTwo(meal.fat),
    fiber: roundTwo(meal.fiber),
    food_id: meal.foodId || null,
    grams: meal.grams ?? null,
  }).select('*').single();
  if (error) throw error;
  return data;
}

export async function insertCompositeNutrition(userId, meal) {
  const client = requireSupabase();
  const roundTwo = (value) =>
    Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

  const totals = (meal.items || []).reduce((sum, item) => ({
    calories: sum.calories + Number(item.calories || 0),
    protein: sum.protein + Number(item.protein || 0),
    carbs: sum.carbs + Number(item.carbs || 0),
    fat: sum.fat + Number(item.fat || 0),
    fiber: sum.fiber + Number(item.fiber || 0),
  }), {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
  });

  const { data: entry, error: entryError } = await client
    .from('nutrition_entries')
    .insert({
      user_id: userId,
      date: meal.date,
      timestamp: meal.timestamp,
      name: meal.name,
      calories: Math.round(totals.calories),
      protein: roundTwo(totals.protein),
      carbs: roundTwo(totals.carbs),
      fat: roundTwo(totals.fat),
      fiber: roundTwo(totals.fiber),
      food_id: null,
      grams: null,
    })
    .select('*')
    .single();

  if (entryError) throw entryError;

  const itemRows = meal.items.map((item) => ({
    nutrition_entry_id: entry.id,
    food_id: item.foodId,
    name: item.name,
    grams: roundTwo(item.grams),
    calories: roundTwo(item.calories),
    protein: roundTwo(item.protein),
    carbs: roundTwo(item.carbs),
    fat: roundTwo(item.fat),
    fiber: roundTwo(item.fiber),
  }));

  const { error: itemsError } = await client
    .from('nutrition_entry_items')
    .insert(itemRows);

  if (itemsError) {
    await client.from('nutrition_entries').delete().eq('id', entry.id).eq('user_id', userId);
    throw itemsError;
  }

  return entry;
}

export async function insertMealTemplate(userId, template) {
  const client = requireSupabase();
  const roundTwo = (value) =>
    Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

  const { data: savedTemplate, error: templateError } = await client
    .from('meal_templates')
    .insert({
      user_id: userId,
      name: template.name.trim(),
    })
    .select('*')
    .single();

  if (templateError) throw templateError;

  const itemRows = template.items.map((item) => ({
    template_id: savedTemplate.id,
    food_id: item.foodId,
    name: item.name,
    grams: roundTwo(item.grams),
    calories: roundTwo(item.calories),
    protein: roundTwo(item.protein),
    carbs: roundTwo(item.carbs),
    fat: roundTwo(item.fat),
    fiber: roundTwo(item.fiber),
  }));

  const { error: itemsError } = await client
    .from('meal_template_items')
    .insert(itemRows);

  if (itemsError) {
    await client
      .from('meal_templates')
      .delete()
      .eq('id', savedTemplate.id)
      .eq('user_id', userId);
    throw itemsError;
  }

  return savedTemplate;
}

export async function deleteMealTemplate(templateId, userId) {
  const client = requireSupabase();
  const { error } = await client
    .from('meal_templates')
    .delete()
    .eq('id', templateId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function insertWaterEntry(userId, amountMl) {
  const client = requireSupabase();
  const entry = {
    user_id: userId,
    date: getTodayStr(),
    timestamp: new Date().toISOString(),
    amount_ml: amountMl,
  };
  const { data, error } = await client
    .from('water_entries')
    .insert(entry)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteWaterEntry(entryId, userId) {
  const client = requireSupabase();
  const { error } = await client
    .from('water_entries')
    .delete()
    .eq('id', entryId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function updateMealTemplate(templateId, userId, template) {
  const client = requireSupabase();
  const roundTwo = (value) =>
    Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

  const { error: templateError } = await client
    .from('meal_templates')
    .update({
      name: template.name.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', templateId)
    .eq('user_id', userId);
  if (templateError) throw templateError;

  const { error: deleteError } = await client
    .from('meal_template_items')
    .delete()
    .eq('template_id', templateId);
  if (deleteError) throw deleteError;

  if (template.items.length > 0) {
    const itemRows = template.items.map((item) => ({
      template_id: templateId,
      food_id: item.foodId,
      name: item.name,
      grams: roundTwo(item.grams),
      calories: roundTwo(item.calories),
      protein: roundTwo(item.protein),
      carbs: roundTwo(item.carbs),
      fat: roundTwo(item.fat),
      fiber: roundTwo(item.fiber),
    }));

    const { error: itemsError } = await client
      .from('meal_template_items')
      .insert(itemRows);
    if (itemsError) throw itemsError;
  }
}

export async function insertWeight(userId, entry) {
  const client = requireSupabase();
  const { data, error } = await client.from('weight_entries').insert({
    user_id: userId,
    date: entry.date,
    timestamp: entry.timestamp,
    weight: entry.weight,
  }).select('*').single();
  if (error) throw error;
  return data;
}

export async function insertExercise(userId, name, category = 'מותאם אישית') {
  const client = requireSupabase();
  const { data, error } = await client
    .from('exercises')
    .upsert(
      { user_id: userId, name: name.trim(), category },
      { onConflict: 'user_id,name', ignoreDuplicates: true },
    )
    .select('*')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function isCurrentUserAdmin(userId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('admin_users')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function loadFoods() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('foods')
    .select('*')
    .order('name', { ascending: true });
  if (error) throw error;
  return (data || []).map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    caloriesPer100g: item.calories_per_100g ?? 0,
    proteinPer100g: item.protein_per_100g ?? 0,
    carbsPer100g: item.carbs_per_100g ?? 0,
    fatPer100g: item.fat_per_100g ?? 0,
    fiberPer100g: item.fiber_per_100g ?? 0,
    isActive: item.is_active,
  }));
}

export async function insertFood(food) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('foods')
    .insert({
      name: food.name.trim(),
      category: food.category.trim(),
      calories_per_100g: food.caloriesPer100g,
      protein_per_100g: food.proteinPer100g,
      carbs_per_100g: food.carbsPer100g,
      fat_per_100g: food.fatPer100g,
      fiber_per_100g: food.fiberPer100g,
      is_active: true,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function updateFood(food) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('foods')
    .update({
      name: food.name.trim(),
      category: food.category.trim(),
      calories_per_100g: food.caloriesPer100g,
      protein_per_100g: food.proteinPer100g,
      carbs_per_100g: food.carbsPer100g,
      fat_per_100g: food.fatPer100g,
      fiber_per_100g: food.fiberPer100g,
      updated_at: new Date().toISOString(),
    })
    .eq('id', food.id)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function setFoodActive(foodId, isActive) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('foods')
    .update({
      is_active: isActive,
      updated_at: new Date().toISOString(),
    })
    .eq('id', foodId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteRow(table, id, userId) {
  const client = requireSupabase();
  const { error } = await client
    .from(table)
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function migrateLocalState(userId, localState) {
  await Promise.all([
    saveProfile(userId, localState.settings),
    ...localState.workouts.map((item) => insertWorkout(userId, item)),
    ...localState.favorites.map((item) => insertFavoriteMeal(userId, item)),
    ...localState.nutrition.map((item) => insertNutrition(userId, item)),
    ...localState.weights.map((item) => insertWeight(userId, item)),
  ]);

  const itemIdMap = new Map();
  for (const item of localState.medicationItems || []) {
    const saved = await insertMedicationItem(userId, item);
    itemIdMap.set(item.id, saved.id);
  }

  for (const intake of localState.medicationIntakes || []) {
    const itemId = itemIdMap.get(intake.itemId);
    if (!itemId) continue;
    const client = requireSupabase();
    await client
      .from('medication_intakes')
      .upsert({
        user_id: userId,
        item_id: itemId,
        name_snapshot: intake.nameSnapshot,
        item_type_snapshot: intake.itemTypeSnapshot,
        dosage_snapshot: intake.dosageSnapshot,
        date: intake.date,
        dose_index: intake.doseIndex,
        timestamp: intake.timestamp,
      }, {
        onConflict: 'user_id,item_id,date,dose_index',
      });
  }
}

export async function insertMedicationItem(userId, item) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('medication_items')
    .insert({
      user_id: userId,
      name: item.name,
      item_type: item.itemType,
      dosage: item.dosage,
      frequency: item.frequency,
      interval_days: item.intervalDays,
      weekdays: item.weekdays,
      doses_per_day: item.dosesPerDay,
      dose_times: item.doseTimes,
      start_date: item.startDate || null,
      end_date: item.endDate || null,
      is_active: item.isActive,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function updateMedicationItem(userId, item) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('medication_items')
    .update({
      name: item.name,
      item_type: item.itemType,
      dosage: item.dosage,
      frequency: item.frequency,
      interval_days: item.intervalDays,
      weekdays: item.weekdays,
      doses_per_day: item.dosesPerDay,
      dose_times: item.doseTimes,
      start_date: item.startDate || null,
      end_date: item.endDate || null,
      is_active: item.isActive,
      updated_at: new Date().toISOString(),
    })
    .eq('id', item.id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function setMedicationItemActive(userId, itemId, isActive) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('medication_items')
    .update({
      is_active: isActive,
      updated_at: new Date().toISOString(),
    })
    .eq('id', itemId)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteMedicationItem(userId, itemId) {
  const client = requireSupabase();
  const { error } = await client
    .from('medication_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function recordMedicationIntake(userId, item, date, doseIndex) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('medication_intakes')
    .upsert({
      user_id: userId,
      item_id: item.id,
      name_snapshot: item.name,
      item_type_snapshot: item.itemType,
      dosage_snapshot: item.dosage,
      date,
      dose_index: doseIndex,
      timestamp: new Date().toISOString(),
    }, {
      onConflict: 'user_id,item_id,date,dose_index',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function removeMedicationIntake(userId, itemId, date, doseIndex) {
  const client = requireSupabase();
  const { error } = await client
    .from('medication_intakes')
    .delete()
    .eq('user_id', userId)
    .eq('item_id', itemId)
    .eq('date', date)
    .eq('dose_index', doseIndex);
  if (error) throw error;
}
