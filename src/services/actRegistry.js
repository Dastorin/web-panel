import { collection, doc, getDocsFromServer, query, orderBy, limit, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { buildOwnerOptions, isActIssuer, selectActRemarks } from '../utils/inspectorUtils';
import { objectActPrefix, isActPrefix, counterIdForPrefix, firstActNumber } from '../utils/objectActCodes';
import { actNumber, buildActWorkbook, downloadAct, dateParts } from '../utils/actWorkbook';
import { dateToInput } from '../utils/dateUtils';
import logoUrl from '../assets/act-logo.jpeg?url';

const mapDocs = snap=>snap.docs.map(d=>({...d.data(),id:d.id}));

// Sequence numbers are now local to a prefix. Order the shared registry by
// creation time, not sequence, so new low-numbered series appear first.
export const fetchActRegistry = async () => mapDocs(await getDocsFromServer(query(collection(db,'actRecords'),orderBy('createdAt','desc'),limit(25))));

export const generateRegisteredAct = async (form, managerFio) => {
  const date=dateToInput();
  if(!form.objectId || !form.ownerKey || !form.objectTitle.trim() || !form.recipientFio.trim() || !form.deadline) throw new Error('Заполните все обязательные поля.');
  if(!isActPrefix(form.expectedPrefix)) throw new Error('Заполните обозначения объекта и генподрядчика в настройках.');
  dateParts(form.deadline);
  if(form.deadline<date) throw new Error('Срок исполнения не может быть раньше даты акта.');
  const [usersSnap,remarksSnap,response]=await Promise.all([
    getDocsFromServer(collection(db,'users')),
    getDocsFromServer(collection(db,'remarks')),
    fetch(logoUrl),
  ]);
  if(!response.ok) throw new Error('Не удалось загрузить логотип бланка.');
  const logo=new Uint8Array(await response.arrayBuffer());
  const allRemarks=mapDocs(remarksSnap), owners=buildOwnerOptions(mapDocs(usersSnap),allRemarks);
  const owner=owners.find(o=>o.key===form.ownerKey);
  if(!isActIssuer(owner,auth.currentUser?.uid)) throw new Error('Инспектор больше недоступен.');
  const remarks=selectActRemarks(allRemarks,form.objectId,owner);
  if(!remarks.length) throw new Error('У выбранного инспектора нет неустранённых замечаний по этому объекту. Номер не присвоен.');
  const objectRef=doc(db,'objects',form.objectId);
  // All reads precede writes; a concurrent edit of the object or counter
  // causes the transaction to repeat. The existing legacy series is preserved.
  const result=await runTransaction(db,async tx=>{
    const objectSnap=await tx.get(objectRef);
    if(!objectSnap.exists()) throw new Error('Выбранный объект удалён.');
    const object=objectSnap.data(),prefix=objectActPrefix(object);
    if(!prefix) throw new Error('Обозначения объекта и генподрядчика не заполнены. Номер не присвоен.');
    if(prefix!==form.expectedPrefix) throw new Error('Префикс объекта изменился. Закройте окно, обновите данные и повторите.');
    const counterId=counterIdForPrefix(prefix),firstNumber=firstActNumber(prefix);
    const counterRef=doc(db,'actCounters',counterId);
    const counter=await tx.get(counterRef);
    const last=counter.exists()?counter.data().lastNumber:firstNumber-1;
    if(!Number.isSafeInteger(last)||last<firstNumber-1||last>=Number.MAX_SAFE_INTEGER) throw new Error('Повреждён счётчик актов. Проверьте actCounters/'+counterId+'.');
    const sequence=last+1,recordId=`${counterId}_${sequence}`,recordRef=doc(db,'actRecords',recordId);
    const existing=await tx.get(recordRef);
    if(existing.exists()) throw new Error('Номер уже существует в реестре. Нужна проверка счётчика администратором.');
    const number=actNumber(sequence,date,prefix);
    const bytes=buildActWorkbook({sequence,date,prefix,deadline:form.deadline,objectTitle:form.objectTitle.trim(),issuerFio:owner.fio,recipientFio:form.recipientFio.trim(),recipientPosition:form.recipientPosition.trim(),remarks},logo);
    tx.set(counterRef,{lastNumber:sequence,lastRecordId:recordId,updatedAt:serverTimestamp()});
    tx.set(recordRef,{
      sequence,number,prefix,counterId,
      actObjectCode:object.actObjectCode,actContractorCode:object.actContractorCode,
      date,deadline:form.deadline,objectId:form.objectId,objectTitle:form.objectTitle.trim(),
      inspectorUid:owner.uid,inspectorFio:owner.fio,recipientFio:form.recipientFio.trim(),recipientPosition:form.recipientPosition.trim(),
      count:remarks.length,createdAt:serverTimestamp(),createdBy:managerFio
    });
    return {number,count:remarks.length,bytes};
  });
  try { downloadAct(result.bytes,`Замечания ${result.number}.xlsx`); }
  catch(error) { return {...result,downloadError:error.message}; }
  return result;
};
