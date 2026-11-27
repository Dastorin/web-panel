export const formatDateForInput = (timestamp) => {
  if (!timestamp) return '';
  const date = timestamp.toDate();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatDateForDisplay = (timestamp) => {
  if (!timestamp) return '';
  return timestamp.toDate().toLocaleDateString('ru-RU');
};