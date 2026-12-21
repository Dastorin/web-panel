import { collection, doc, getDocsFromServer, query, orderBy, limit, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { buildOwnerOptions, isActIssuer, selectActRemarks } from '../utils/inspectorUtils';
import { actNumber, buildActWorkbook, downloadAct, dateParts } from '../utils/actWorkbook';
import { dateToInput } from '../utils/dateUtils';
import logoUrl from '../assets/act-logo.jpeg?url';

export const FIRST_ACT_NUMBER = 12;
const COUNTER_ID = 'INZH-MSK';
const mapDocs = snap=>snap.docs.map(d=>({...d.data(),id:d.id}));

export const fetchActRegistry = async () => mapDocs(await getDocsFromServer(query(collection(db,'actRecords'),orderBy('sequence','desc'),limit(25))));

export const generateRegisteredAct = async (form, managerFio) => {
  const date=dateToInput();
  if(!form.objectId || !form.ownerKey || !form.objectTitle.trim() || !form.recipientFio.trim() || !form.deadline) throw new Error('Заполните все обязательные поля.');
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
  if (!isActIssuer(owner, auth.currentUser?.uid)) throw new Error('Инспектор больше недоступен.');
  const remarks=selectActRemarks(allRemarks,form.objectId,owner);
  if(!remarks.length) throw new Error('У выбранного инспектора нет неустранённых замечаний по этому объекту. Номер не присвоен.');
  const counterRef=doc(db,'actCounters',COUNTER_ID);
  // Read the latest counter and create its registry entry together. Build XLSX before
  // committing so an export-generation error cannot consume a number. No remark is edited.
  const result=await runTransaction(db,async tx=>{
    const counter=await tx.get(counterRef);
    const last=counter.exists()?counter.data().lastNumber:FIRST_ACT_NUMBER-1;
    if(!Number.isSafeInteger(last)||last<FIRST_ACT_NUMBER-1) throw new Error('Повреждён счётчик актов. Проверьте actCounters/INZH-MSK.');
    const sequence=last+1,recordId=`${COUNTER_ID}_${sequence}`,recordRef=doc(db,'actRecords',recordId);
    const existing=await tx.get(recordRef);
    if(existing.exists()) throw new Error('Номер уже существует в реестре. Нужна проверка счётчика администратором.');
    const number=actNumber(sequence,date);
    const bytes=buildActWorkbook({sequence,date,deadline:form.deadline,objectTitle:form.objectTitle.trim(),issuerFio:owner.fio,recipientFio:form.recipientFio.trim(),recipientPosition:form.recipientPosition.trim(),remarks},logo);
    tx.set(counterRef,{lastNumber:sequence,lastRecordId:recordId,updatedAt:serverTimestamp()});
    tx.set(recordRef,{sequence,number,date,deadline:form.deadline,objectId:form.objectId,objectTitle:form.objectTitle.trim(),inspectorUid:owner.uid,inspectorFio:owner.fio,recipientFio:form.recipientFio.trim(),recipientPosition:form.recipientPosition.trim(),count:remarks.length,createdAt:serverTimestamp(),createdBy:managerFio});
    return {number,count:remarks.length,bytes};
  });
  try { downloadAct(result.bytes,`Замечания ${result.number}.xlsx`); }
  catch(error) { return {...result,downloadError:error.message}; }
  return result;
};
