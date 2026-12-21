export const dateToInput = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Interpret HTML date inputs as dates in the current user's local timezone.
export const parseDateInput = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) throw new Error('Укажите корректную дату.');
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (dateToInput(date) !== value) throw new Error('Укажите корректную дату.');
  return date;
};

export const addDaysToInput = (value, days) => {
  const date = parseDateInput(value);
  date.setDate(date.getDate() + days);
  return dateToInput(date);
};

export const formatDateForInput = timestamp => {
  if (!timestamp) return '';
  const date = timestamp.toDate?.() || new Date(timestamp);
  return Number.isNaN(date.getTime()) ? '' : dateToInput(date);
};

export const formatDateForDisplay = timestamp => {
  if (!timestamp) return '';
  const date = timestamp.toDate?.() || new Date(timestamp);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('ru-RU');
};
