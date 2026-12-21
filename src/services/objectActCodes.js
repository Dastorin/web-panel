import { doc, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { requireActCodes } from '../utils/objectActCodes';

// Only touch the two new fields, atomically. Check against the values displayed
// to the manager so another session's edits cannot be overwritten silently.
export const saveObjectActCodes = async changes => {
  if (!changes.length) return 0;
  if (changes.length>400) throw new Error('Слишком много объектов для одной операции. Сохраните изменения частями.');
  const checked=changes.map(change=>({...change,...requireActCodes(change.actObjectCode,change.actContractorCode)}));
  return runTransaction(db,async tx=>{
    const refs=checked.map(change=>doc(db,'objects',change.id));
    const snapshots=await Promise.all(refs.map(ref=>tx.get(ref)));
    snapshots.forEach((snap,i)=>{
      const change=checked[i],current=snap.data();
      if(!snap.exists()||current.name!==change.name||(current.actObjectCode??'')!==change.beforeObject||(current.actContractorCode??'')!==change.beforeContractor) {
        throw new Error(`Объект «${change.name}» изменился. Закройте окно, обновите список и повторите.`);
      }
    });
    checked.forEach((change,i)=>tx.update(refs[i],{actObjectCode:change.actObjectCode,actContractorCode:change.actContractorCode}));
    return checked.length;
  });
};
