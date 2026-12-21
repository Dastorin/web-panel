import { collection, doc, getDocsFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { buildOwnerOptions, isAssignableInspector, matchesOwner, ownerFields } from '../utils/inspectorUtils';

const fromSnapshots = snapshot => snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
const validateTarget = snapshot => {
  const data = snapshot.data();
  if (!snapshot.exists() || data.role !== 'inspector' || data.active === false || !data.fio?.trim()) throw new Error('Выбранный инспектор недоступен. Обновите список.');
  return { uid: snapshot.id, fio: data.fio.trim() };
};

export const assignInspector = async (remarkId, targetUid, managerFio) => {
  return runTransaction(db, async tx => {
    const userRef = doc(db,'users',targetUid), remarkRef = doc(db,'remarks',remarkId);
    const [user, remark] = await Promise.all([tx.get(userRef), tx.get(remarkRef)]);
    if (!remark.exists()) throw new Error('Замечание удалено.');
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
