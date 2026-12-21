export function isMedicationScheduled(item, dateStr) {
  if (!item?.isActive) return false;
  if (item.startDate && dateStr < item.startDate) return false;
  if (item.endDate && dateStr > item.endDate) return false;

  if (item.frequency === 'interval') {
    const start = item.startDate || dateStr;
    const startDate = new Date(`${start}T00:00:00`);
    const targetDate = new Date(`${dateStr}T00:00:00`);
    const dayDifference = Math.floor(
      (targetDate.getTime() - startDate.getTime()) / 86400000,
    );
    const interval = Math.max(1, Number(item.intervalDays || 1));
    return dayDifference >= 0 && dayDifference % interval === 0;
  }

  if (item.frequency === 'weekly') {
    const targetDate = new Date(`${dateStr}T00:00:00`);
    return (item.weekdays || []).includes(targetDate.getDay());
  }

  return true;
}

export function normalizeMedicationItem(item) {
  const dosesPerDay = Math.max(1, Number(item.dosesPerDay || 1));
  return {
    id: item.id,
    name: String(item.name || '').trim(),
    itemType: item.itemType || 'supplement',
    dosage: String(item.dosage || '').trim(),
    frequency: item.frequency || 'daily',
    intervalDays: Math.max(1, Number(item.intervalDays || 1)),
    weekdays: Array.isArray(item.weekdays) ? item.weekdays : [],
    dosesPerDay,
    doseTimes: Array.isArray(item.doseTimes)
      ? item.doseTimes.slice(0, dosesPerDay)
      : [],
    startDate: item.startDate || '',
    endDate: item.endDate || '',
    isActive: item.isActive !== false,
  };
}
