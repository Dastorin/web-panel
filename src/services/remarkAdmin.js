import { collection, doc, getDocsFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { buildOwnerOptions, isAssignableInspector, matchesOwner, ownerFields, isReplacementTarget, canIncludeReplacementLegacy, replacementCandidates } from '../utils/inspectorUtils';

const fromSnapshots = snapshot => snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
const validateTarget = snapshot => {
  const data = snapshot.data();
  if (!snapshot.exists() || !['inspector','manager'].includes(data.role) || data.active === false || !data.fio?.trim()) throw new Error('Выбранный инспектор недоступен. Обновите список.');
  return { uid: snapshot.id, fio: data.fio.trim() };
};

export const assignInspector = async (remarkId, targetUid, managerFio, expected) => {
  return runTransaction(db, async tx => {
    const userRef = doc(db,'users',targetUid), remarkRef = doc(db,'remarks',remarkId);
    const [user, remark] = await Promise.all([tx.get(userRef), tx.get(remarkRef)]);
    if (!remark.exists()) throw new Error('Замечание удалено.');
    const current=remark.data();
    if(expected&&((current.inspectorUid??null)!==(expected.inspectorUid??null)||(current.inspectorFio??'')!==(expected.inspectorFio??''))) {
      throw new Error('Инспектор уже изменён другим пользователем. Проверьте нового владельца.');
    }
    const owner=validateTarget(user);
    tx.update(remarkRef,{...ownerFields(owner),updatedAt:serverTimestamp(),updatedBy:managerFio});
    return owner;
  });
};

// Read fresh outstanding records across every object. Keep historical records without UID
// distinct if the FIO is ambiguous. A second check in every transaction prevents moving
// a record that was already resolved or reassigned while the operation was running.
export const prepareTransfer = async (sourceKey,targetKey) => {
  const [userSnap,remarkSnap] = await Promise.all([
    getDocsFromServer(collection(db,'users')),
    getDocsFromServer(collection(db,'remarks')),
  ]);
  const remarks=fromSnapshots(remarkSnap);
  const options=buildOwnerOptions(fromSnapshots(userSnap),remarks);
  const source=options.find(o=>o.key===sourceKey), target=options.find(o=>o.key===targetKey);
  if(!source || !isAssignableInspector(target) || source.key===target.key) throw new Error('Выберите разных инспекторов; получатель должен быть действующим.');
  return {source,target,ids:remarks.filter(r=>r.status==='unresolved'&&matchesOwner(r,source)).map(r=>r.id)};
};

export const executeTransfer = async ({source,target,ids},managerFio,onProgress=()=>{}) => {
  let moved=0, skipped=0;
  const remaining=ids.length;
  for(let offset=0;offset<ids.length;offset+=50) {
    const chunk=ids.slice(offset,offset+50);
    try {
      const result=await runTransaction(db,async tx=>{
        const refs=chunk.map(id=>doc(db,'remarks',id));
        const [targetSnap,...snapshots]=await Promise.all([tx.get(doc(db,'users',target.uid)),...refs.map(ref=>tx.get(ref))]);
        const newOwner=validateTarget(targetSnap); let updated=0;
        snapshots.forEach((snap,i)=>{
          if(snap.exists() && snap.data().status==='unresolved' && matchesOwner(snap.data(),source)) {
            tx.update(refs[i],{...ownerFields(newOwner),updatedAt:serverTimestamp(),updatedBy:managerFio});updated++;
          }
        });
        return updated;
      });
      moved+=result;skipped+=chunk.length-result;onProgress({moved,skipped,processed:offset+chunk.length,total:remaining});
    } catch(error) {
      return {moved,skipped,remaining:remaining-offset,error:error.message};
    }
  }
  return {moved,skipped,remaining:0,error:null};
};

// The same human has a new Auth UID. No deletions: rebind the original remark
// documents, including resolved records. Historical act records are untouched.
export const prepareAccountReplacement = async (sourceKey,targetKey,includeLegacy=false) => {
  const [userSnap,remarkSnap] = await Promise.all([
    getDocsFromServer(collection(db,'users')),
    getDocsFromServer(collection(db,'remarks')),
  ]);
  const remarks=fromSnapshots(remarkSnap);
  const owners=buildOwnerOptions(fromSnapshots(userSnap),remarks);
  const source=owners.find(o=>o.key===sourceKey),target=owners.find(o=>o.key===targetKey);
  if(!isReplacementTarget(source,target)) throw new Error('Для замены выберите удалённый профиль и действующую запись того же сотрудника (совпадающее ФИО).');
  if(includeLegacy && !canIncludeReplacementLegacy(source,target,owners)) throw new Error('Есть другие записи с таким ФИО. Отключите перенос замечаний без UID и проверьте их отдельно.');
  // Process explicitly confirmed UID-less rows first, keeping the old UID
  // discoverable for retry until the rest of the history has been rebound.
  const candidates=replacementCandidates(remarks,source,includeLegacy).sort((a,b)=>Number(!!a.inspectorUid)-Number(!!b.inspectorUid));
  return {source,target,items:candidates.map(r=>({id:r.id,legacy:!r.inspectorUid})),unresolved:candidates.filter(r=>r.status==='unresolved').length,resolved:candidates.filter(r=>r.status==='resolved').length,legacy:candidates.filter(r=>!r.inspectorUid).length};
};

export const executeAccountReplacement = async ({source,target,items},managerFio,onProgress=()=>{}) => {
  let moved=0,skipped=0;
  if(!isReplacementTarget(source,target)) throw new Error('Некорректная пара учётных записей.');
  const total=items.length;
  for(let offset=0;offset<total;offset+=50) {
    const chunk=items.slice(offset,offset+50);
    try {
      const updated=await runTransaction(db,async tx=>{
        const refs=chunk.map(item=>doc(db,'remarks',item.id));
        const [oldProfile,newProfile,...snapshots]=await Promise.all([
          tx.get(doc(db,'users',source.uid)),tx.get(doc(db,'users',target.uid)),...refs.map(ref=>tx.get(ref))
        ]);
        if(oldProfile.exists()) throw new Error('Старый профиль снова существует. Замена остановлена.');
        const newOwner=validateTarget(newProfile);
        if(newOwner.fio!==source.fio) throw new Error('ФИО получателя изменилось. Замена остановлена.');
        let count=0;
        snapshots.forEach((snap,i)=>{
          if(!snap.exists())return;
          const remark=snap.data(),item=chunk[i];
          // Never broaden a previewed candidate's identity if another session
          // has reassigned it. FIO-only rows require explicit confirmation.
          const sameIdentity=item.legacy
            ? !remark.inspectorUid && String(remark.inspectorFio||'').trim()===source.fio
            : remark.inspectorUid===source.uid;
          if(!sameIdentity)return;
          tx.update(refs[i],{...ownerFields(newOwner),updatedAt:serverTimestamp(),updatedBy:managerFio});
          count++;
        });
        return count;
      });
      moved+=updated;skipped+=chunk.length-updated;onProgress({moved,skipped,processed:offset+chunk.length,total});
    } catch(error) {
      return {moved,skipped,remaining:total-offset,error:error.message};
    }
  }
  return {moved,skipped,remaining:0,error:null};
};
