// A concrete UID is authoritative. FIO is used only for historical records without UID.
const cleanFio = value => String(value || '').trim();
export const buildOwnerOptions = (users, remarks = []) => {
  const profiles = users.filter(u => u.id && cleanFio(u.fio));
  const byKey = new Map(profiles.map(user => [`uid:${user.id}`, {
    key: `uid:${user.id}`, uid: user.id, fio: cleanFio(user.fio), type: 'user',
    role: user.role, active: user.active !== false, email:user.email||'',
  }]));
  // Retain dismissed/deleted users when an old remark still has their UID.
  for (const remark of remarks) {
    if (!remark.inspectorUid) continue;
    const key=`uid:${remark.inspectorUid}`, fio=cleanFio(remark.inspectorFio);
    if (!byKey.has(key)) byKey.set(key,{key,uid:remark.inspectorUid,fio,type:'orphan',active:false});
    else if(byKey.get(key).type==='orphan'&&!byKey.get(key).fio&&fio)byKey.get(key).fio=fio;
  }
  const nameCount=new Map();
  for(const owner of byKey.values()) if(owner.fio)nameCount.set(owner.fio,(nameCount.get(owner.fio)||0)+1);
  for(const owner of byKey.values()) {
    owner.matchByFio=!!owner.fio&&nameCount.get(owner.fio)===1;
    const suffix=owner.type==='orphan'?` (профиль удалён, ${owner.uid.slice(-6)})`:
      `${nameCount.get(owner.fio)>1?` [${owner.email||owner.uid.slice(-6)}]`:''}${!owner.active?' (неактивен)':''}${owner.role==='manager'?' (руководитель)':''}`;
    owner.label=`${owner.fio||'Неизвестный инспектор'}${suffix}`;
  }
  for(const remark of remarks) {
    const fio=cleanFio(remark.inspectorFio);
    if(!remark.inspectorUid&&fio&&nameCount.get(fio)!==1) {
      const key=`legacy:${fio}`;
      if(!byKey.has(key))byKey.set(key,{key,uid:null,fio,type:'legacy',active:false,matchByFio:true,label:`${fio} (исторические записи без UID)`});
    }
  }
  return [...byKey.values()].sort((a,b)=>a.label.localeCompare(b.label,'ru'));
};

export const matchesOwner = (remark, owner) => !!owner && (
  remark.inspectorUid ? !!owner.uid && remark.inspectorUid === owner.uid
    : owner.matchByFio && !!owner.fio && cleanFio(remark.inspectorFio) === owner.fio
);

export const resolveOwnerKey = (remark, owners) => {
  if (remark.inspectorUid) return `uid:${remark.inspectorUid}`;
  return owners.find(owner => matchesOwner(remark, owner))?.key || '';
};

export const isAssignableInspector = owner => owner?.type === 'user' && owner.role === 'inspector' && owner.active;
export const ownerFields = owner => ({ inspectorUid: owner.uid, inspectorFio: owner.fio });

export const selectActRemarks = (remarks, objectId, owner) => remarks
  .filter(r => r.objectId === objectId && r.status === 'unresolved' && matchesOwner(r, owner))
  .sort((a,b) => (a.issueDate?.toMillis?.() || 0) - (b.issueDate?.toMillis?.() || 0) || a.id.localeCompare(b.id));

// A manager can issue their own acts without becoming an assignment target.
export const isActIssuer = (owner, managerUid) =>
  isAssignableInspector(owner) ||
  (owner?.type === 'user' && owner.role === 'manager' && owner.active && owner.uid === managerUid);
