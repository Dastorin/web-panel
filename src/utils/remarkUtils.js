// Проверяем историю по полному набору замечаний, а не по текущему фильтру.
export const getParentRemarkIds = (remarks) => new Set(
  remarks.map(remark => remark.parentRemarkId).filter(Boolean)
);

export const canRepeatRemark = (remark, parentIds, now = Date.now()) => {
  if (!remark?.id || remark.status !== 'unresolved' || parentIds.has(remark.id)) return false;
  const deadline = remark.deadline?.toMillis?.();
  return Number.isFinite(deadline) && deadline < now;
};
