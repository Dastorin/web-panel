// Compare raw Firestore timestamps rather than their displayed day alone.
export function sameFieldValue(a,b) {
  if (a == null && b == null) return true;
  if (a === b) return true;
  if (a && b && typeof a.isEqual === 'function' && typeof b.toMillis === 'function') return a.isEqual(b);
  if (a && b && typeof a.toMillis === 'function' && typeof b.toMillis === 'function') return a.toMillis() === b.toMillis();
  return false;
}
export function ensureUnchangedField(server, field, expected) {
  if (!sameFieldValue(server[field],expected)) {
    throw new Error('Это поле уже изменено другим пользователем. Ваши правки не записаны. Проверьте новое значение.');
  }
}
export function makeRemarkUpdate(server,field,value,expected,{formatDate,parseDate,toTimestamp,now,fio}) {
  const fields=['category','description','issueDate','deadline','status','resolvedAt','letterNumberDate'];
  if (!fields.includes(field)) throw new Error('Недопустимое поле.');
  ensureUnchangedField(server,field,expected);
  const update={[field]:value,updatedAt:now(),updatedBy:fio};
  if (field==='issueDate'||field==='deadline') {
    const date=parseDate(value);
    const other=formatDate(server[field==='issueDate'?'deadline':'issueDate']);
    if(other&&((field==='issueDate'&&value>other)||(field==='deadline'&&value<other))) {
      throw new Error('Дата выдачи не может быть позже дедлайна. Сначала исправьте вторую дату.');
    }
    update[field]=toTimestamp(date);
  } else if(field==='resolvedAt') {
    update[field]=value?toTimestamp(parseDate(value)):null;
  } else if(field==='status') {
    if(!['resolved','unresolved'].includes(value))throw new Error('Недопустимый статус.');
    update.resolvedAt=value==='resolved'?(server.resolvedAt||now()):null;
  }
  return update;
}
export const draftChanged = (draft, base) => draft !== base;

// Keep only rows with a live local draft when they cease to match the filter.
// A remotely removed row uses its last displayed record for draft recovery.
export function updateDraftRows(previous,row,field,active) {
  const next=new Map(previous), entry=previous.get(row.id);
  const fields=new Set(entry?.fields||[]);
  if(active)fields.add(field);else fields.delete(field);
  if(fields.size)next.set(row.id,{row,fields});else next.delete(row.id);
  return next;
}
export function selectVisibleDraftRows(all,filtered,pinned) {
  const matching=new Set(filtered.map(r=>r.id));
  const existing=new Set(all.map(r=>r.id));
  const visible=all.filter(r=>matching.has(r.id)||pinned.has(r.id));
  for(const [id,entry] of pinned)if(!existing.has(id))visible.push(entry.row);
  return {visible,matching,existing};
}
