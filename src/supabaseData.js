import { supabase } from './supabase';
import { DEFAULT_STATE } from './storage';

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
}

export async function loadCloudState(userId) {
  const client = requireSupabase();
  const [profileResult, workoutsResult, favoritesResult, nutritionResult, weightsResult, exercisesResult] =
    await Promise.all([
      client.from('profiles').select('*').eq('id', userId).maybeSingle(),
      client.from('workouts').select('*').eq('user_id', userId).order('timestamp', { ascending: false }),
      client.from('favorite_meals').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      client.from('nutrition_entries').select('*').eq('user_id', userId).order('timestamp', { ascending: false }),
      client.from('weight_entries').select('*').eq('user_id', userId).order('date', { ascending: true }),
      client.from('exercises').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
    ]);

  const errors = [
    profileResult.error,
    workoutsResult.error,
    favoritesResult.error,
    nutritionResult.error,
    weightsResult.error,
    exercisesResult.error,
  ].filter(Boolean);
  if (errors.length) throw errors[0];

  const profile = profileResult.data;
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
  const { data, error } = await client.from('nutrition_entries').insert({
    user_id: userId,
    date: meal.date,
    timestamp: meal.timestamp,
    name: meal.name,
    calories: meal.calories,
    protein: meal.protein,
    carbs: meal.carbs,
    fat: meal.fat,
    fiber: meal.fiber,
  }).select('*').single();
  if (error) throw error;
  return data;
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
}
