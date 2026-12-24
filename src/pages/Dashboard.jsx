import AddObjectModal from '../components/AddObjectModal';
import ObjectActCodesModal from '../components/ObjectActCodesModal';
import { requireActCodes, objectActPrefix } from '../utils/objectActCodes';
import { useState, useEffect, useRef } from 'react';
import { signOut } from 'firebase/auth';
import { collection, getDocsFromServer, doc, addDoc, deleteDoc, Timestamp, query, where, runTransaction } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useAuth } from '../AuthContext';
import { generateExcel } from '../utils/excelExport';
import { canRepeatRemark, getParentRemarkIds } from '../utils/remarkUtils';
import { formatDateForInput, parseDateInput } from '../utils/dateUtils';
import { buildOwnerOptions, isAssignableInspector } from '../utils/inspectorUtils';
import { assignInspector } from '../services/remarkAdmin';
import useDashboardLive from '../hooks/useDashboardLive';
import { makeRemarkUpdate } from '../utils/remarkLiveEdits';
import TransferRemarksModal from '../components/TransferRemarksModal';
import AccountReplacementModal from '../components/AccountReplacementModal';
import GenerateActModal from '../components/GenerateActModal';
import { dashboardFilterStorageKey, normalizeDashboardFilters, readDashboardFilters, writeDashboardFilters, reconcileDashboardFilters } from '../utils/dashboardFilters';

// Импорт наших новых компонентов
import ObjectFilter from '../components/ObjectFilter';
import AddRemarkModal from '../components/AddRemarkModal';
import RemarksTable from '../components/RemarksTable';

export default function Dashboard() {
  const { user, userData } = useAuth();
  const uid = user?.uid || auth.currentUser?.uid;
  // A different account must get its own initial filter state.
  const storageKey = dashboardFilterStorageKey(auth.app.options.projectId, uid);
  return <DashboardContent key={storageKey || 'no-account'} userData={userData} uid={uid} storageKey={storageKey}/>;
}

function DashboardContent({ userData, uid, storageKey }) {
  const live = useDashboardLive();
  const remarks=live.state.remarks.rows, objects=live.state.objects.rows, users=live.state.users.rows;
  const ownProfile=users.find(u=>u.id===uid);
  const managerAllowed=live.state.users.confirmed && ownProfile?.role==='manager' && ownProfile.active!==false;
  const canWrite=live.current && managerAllowed;
  const assertCurrent=()=>{
    if(!live.isCurrent(uid)||!managerAllowed) throw new Error('Нет подтверждённого соединения с базой или доступа руководителя. Дождитесь восстановления связи.');
  };
  const repeatInProgress = useRef(new Set());
  const parentIds = getParentRemarkIds(remarks);
  const owners = buildOwnerOptions(users, remarks);
  const inspectors = owners.filter(isAssignableInspector);
  const managerOwnerKey = `uid:${auth.currentUser?.uid || ''}`;
  const assignables = inspectors;
  
  // Фильтры восстанавливаются до загрузки объектов. Сохраняем при выборе,
  // а не при размонтировании, чтобы F5 сразу после клика тоже работал.
  const [filters, setFilters] = useState(() => readDashboardFilters(storageKey));
  const filtersRef = useRef(filters);
  const [filterNotice, setFilterNotice] = useState('');
  const [storageNotice, setStorageNotice] = useState('');
  const { objectId: filterObject, status: filterStatus } = filters;
  const updateFilters = patch => {
    const next = normalizeDashboardFilters({ ...filtersRef.current, ...patch });
    filtersRef.current = next;
    setFilters(next);
    if (!writeDashboardFilters(storageKey, next)) {
      setStorageNotice('Браузер не разрешил сохранить фильтры: после обновления они могут сброситься.');
    } else {
      setStorageNotice('');
    }
  };
  const setFilterObject = objectId => {
    setFilterNotice('');
    updateFilters({ objectId });
  };
  const setFilterStatus = status => updateFilters({ status });

  // Модалка
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddObjectModal, setShowAddObjectModal] = useState(false);
  const [showObjectCodesModal, setShowObjectCodesModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showAccountReplacementModal, setShowAccountReplacementModal] = useState(false);
  const [showActModal, setShowActModal] = useState(false);

  // A cache-only or pending snapshot must never reset a persisted object filter.
  useEffect(()=>{
    if(live.state.objects.status!=='live') return;
    const restored=reconcileDashboardFilters(filtersRef.current,objects);
    if(restored.objectMissing){
      updateFilters({objectId:restored.filters.objectId});
      setFilterNotice('Ранее выбранный объект больше не существует. Выберите нужный объект.');
    }
  },[objects,live.state.objects.status]);

  const handleUpdateField = async (remarkId, field, value, expected) => {
    try {
      assertCurrent();
      const remarkRef=doc(db,'remarks',remarkId);
      await runTransaction(db,async tx=>{
        const snap=await tx.get(remarkRef);
        if(!snap.exists())throw new Error('Замечание удалено.');
        const update=makeRemarkUpdate(snap.data(),field,value,expected,{
          formatDate:formatDateForInput,parseDate:parseDateInput,toTimestamp:Timestamp.fromDate,
          now:()=>Timestamp.now(),fio:ownProfile.fio||userData.fio
        });
        tx.update(remarkRef,update);
      });
      return true;
    } catch(error) {
      alert('Ошибка при сохранении: '+error.message);
      return false;
    }
  };

  const handleAssignInspector = async (remarkId, ownerKey, expected) => {
    if(!canWrite)return;
    const target=inspectors.find(o=>o.key===ownerKey);
    if(!target) return;
    if(!window.confirm(`Передать замечание инспектору ${target.fio}?`))return;
    try {
      assertCurrent();
      await assignInspector(remarkId,target.uid,ownProfile.fio||userData.fio,expected);
    } catch(error) {alert('Ошибка при назначении инспектора: '+error.message);}
  };

  const handleDelete = async (remarkId) => {
    if(!canWrite)return;
    if (!window.confirm("Вы уверены, что хотите удалить это замечание?")) return;
    try {
      assertCurrent();
      await deleteDoc(doc(db, 'remarks', remarkId));
    } catch (error) {
      alert("Ошибка при удалении: " + error.message);
    }
  };

  const handleDeleteObject = async (objectId) => {
    if(!canWrite)return;
    // Ищем, есть ли замечания у этого объекта
    const objRemarks = remarks.filter(r => r.objectId === objectId);
    
    let confirmText = "Вы уверены, что хотите удалить этот объект?";
    if (objRemarks.length > 0) {
      confirmText = `ВНИМАНИЕ! У этого объекта есть ${objRemarks.length} замечаний. Они тоже будут безвозвратно удалены! Продолжить?`;
    }

    if (!window.confirm(confirmText)) return;

    try {
      assertCurrent();
      // 1. Удаляем все замечания этого объекта
      for (const r of objRemarks) {
        await deleteDoc(doc(db, 'remarks', r.id));
      }
      
      // 2. Удаляем сам объект
      await deleteDoc(doc(db, 'objects', objectId));
      
      // Список и фильтр обновятся по подтверждённому снимку.
    } catch (error) {
      alert("Ошибка при удалении объекта: " + error.message);
    }
  };

  const handleRepeat = async (remark) => {
    if (!canWrite || repeatInProgress.current.has(remark.id)) return;
    if (!canRepeatRemark(remark, parentIds)) {
      alert('Повторно можно выдать только последнее просроченное неустранённое замечание.');
      return;
    }
    if (!window.confirm('Выдать повторно замечание?')) return;
    repeatInProgress.current.add(remark.id);

    try {
      assertCurrent();
      const remarkRef = doc(db, 'remarks', remark.id);
      const newRemarkRef = doc(collection(db, 'remarks'));
      const childrenQuery = query(collection(db, 'remarks'), where('parentRemarkId', '==', remark.id));

      await runTransaction(db, async transaction => {
        // Повторно проверяем актуальное состояние исходного замечания на сервере.
        const source = await transaction.get(remarkRef);
        if (!source.exists()) throw new Error('Исходное замечание удалено.');
        const original = { ...source.data(), id: source.id };
        if (!canRepeatRemark(original, new Set())) {
          throw new Error('Замечание больше не является просроченным неустранённым.');
        }
        // Дочернее замечание могло появиться после загрузки таблицы.
        const children = await getDocsFromServer(childrenQuery);
        if (!children.empty) throw new Error('Замечание уже было выдано повторно.');

        let cleanText = original.description || '';
        if (cleanText.startsWith('ПОВТОРНО! ')) cleanText = cleanText.substring(10);
        const today = new Date();
        const nextWeek = new Date(today);
        nextWeek.setDate(today.getDate() + 7);

        // Исходное замечание остаётся без изменений, включая его статус.
        transaction.set(newRemarkRef, {
          objectId: original.objectId,
          objectName: original.objectName,
          inspectorUid: null,
          inspectorFio: ownProfile.fio||userData.fio,
          category: original.category,
          locationPrefix: original.locationPrefix || '',
          description: `ПОВТОРНО! ${cleanText}`,
          issueDate: Timestamp.fromDate(today),
          status: 'unresolved',
          deadline: Timestamp.fromDate(nextWeek),
          resolvedAt: null,
          letterNumberDate: '',
          isRepeated: true,
          parentRemarkId: original.id,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
          updatedBy: ownProfile.fio||userData.fio
        });
      });
    } catch (error) {
      alert('Ошибка: ' + error.message);
    } finally {
      repeatInProgress.current.delete(remark.id);
    }
  };

  const handleAddSubmit = async (formData) => {
    assertCurrent();
    const obj=objects.find(o=>o.id===formData.objectId);
    const owner=assignables.find(o=>o.key===formData.ownerKey);
    if(!obj||!owner)throw new Error('Выберите существующий объект и инспектора.');

    const issueDate=parseDateInput(formData.issueDate),deadline=parseDateInput(formData.deadline);
    if(deadline<issueDate)throw new Error('Дедлайн не может быть раньше даты выдачи.');
    const data=formData;
    const newRef=doc(collection(db,'remarks'));
    await runTransaction(db,async tx=>{
      const [profile,objectSnap]=await Promise.all([tx.get(doc(db,'users',owner.uid)),tx.get(doc(db,'objects',obj.id))]);
      if(!objectSnap.exists())throw new Error('Объект удалён. Выберите другой.');
      if(!profile.exists()||profile.data().active===false||!profile.data().fio?.trim()||!['inspector','manager'].includes(profile.data().role)) throw new Error('Пользователь недоступен. Выберите другого.');
      // Persist only the actual Firestore model fields, not the UI select key.
      const newRemarkData = {
      objectId:data.objectId,objectName:objectSnap.data().name,
      inspectorUid:owner.uid,inspectorFio:profile.data().fio.trim(),
      category:data.category,status:data.status,description:data.description.trim(),locationPrefix:data.locationPrefix,
      letterNumberDate:data.letterNumberDate||'',
      issueDate:Timestamp.fromDate(issueDate),deadline:Timestamp.fromDate(deadline),
      resolvedAt:data.status==='resolved'?Timestamp.now():null,
      isRepeated:false,parentRemarkId:null,createdAt:Timestamp.now(),updatedAt:Timestamp.now(),updatedBy:ownProfile.fio||userData.fio
    };
      tx.set(newRef,newRemarkData);
    });
    setShowAddModal(false);
  };

  const handleAddObject = async (form) => {
    assertCurrent();
    const codes=requireActCodes(form.actObjectCode,form.actContractorCode);
    const maxOrder = objects.length > 0 ? Math.max(...objects.map(o => o.sortOrder || 0)) : 0;
    await addDoc(collection(db, 'objects'), {
      name: form.name,
      ...codes,
      sortOrder: maxOrder + 10,
      active: true
    });
    setShowAddObjectModal(false);
  };

  const missingActCodes=objects.filter(o=>!objectActPrefix(o)).length;
  const filteredRemarks = remarks.filter(r => {
    const matchObj = filterObject === 'all' || r.objectId === filterObject;
    const matchStat = filterStatus === 'all' || r.status === filterStatus;
    return matchObj && matchStat;
  });

  const connectionText = live.errors.length ? 'Ошибка синхронизации'
    : live.stale ? 'Нет подтверждения связи — показаны последние полученные данные'
    : !live.ready ? 'Подключение к базе…'
    : live.pending ? 'Ожидание подтверждения изменений…'
    : !live.current ? 'Подключение к базе…'
    : !managerAllowed ? 'Доступ руководителя недоступен'
    : 'Синхронизация активна';
  const currentFio=ownProfile?.fio||userData?.fio;

    const handleExport = () => {
    if(!canWrite)return;
    const defaultName = `ВДН_ЛОМО_${new Date().toISOString().split('T')[0]}`;
    const fileName = window.prompt('Введите имя файла для экспорта:', defaultName);
    
    if (!fileName) return; // Если нажали отмену

    try {
      generateExcel(objects, remarks, fileName); // передаем все замечания, а не только отфильтрованные
    } catch (error) {
      alert("Ошибка при экспорте: " + error.message);
    }
  };

  return (
    <div style={{ padding: 20, fontFamily: 'sans-serif' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h2>Панель руководителя: {currentFio}</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span role="status" style={{alignSelf:'center',color:canWrite?'#217346':'#946200',fontSize:13,fontWeight:600}}>
            {connectionText}
          </span>
          {live.errors.length>0&&<button onClick={live.retry} style={{padding:'8px 16px'}}>Переподключиться</button>}
          <button onClick={() => signOut(auth)} style={{ padding: '8px 16px' }}>Выйти</button>
        </div>
      </div>

      {live.errors.length>0&&<div role="alert" style={{padding:12,background:'#ffebee',color:'#b71c1c',marginBottom:12}}>Не удалось синхронизировать данные: {live.errors.join('; ')}. Запись недоступна до восстановления связи.</div>}
      {live.state.users.confirmed&&!managerAllowed&&<div role="alert" style={{padding:12,background:'#ffebee',color:'#b71c1c',marginBottom:12}}>Профиль руководителя недоступен. Выйдите и проверьте учётную запись.</div>}
      {live.ready&&!canWrite&&!live.errors.length&&managerAllowed&&<div style={{padding:8,background:'#fff3e0',marginBottom:12}}>Изменение данных временно недоступно до подтверждения связи с сервером.</div>}
      {filterNotice && <div role="status" style={{padding:12,background:'#fff3e0',marginBottom:12}}>{filterNotice}</div>}
      {storageNotice && <div role="status" style={{padding:12,background:'#fff3e0',marginBottom:12}}>{storageNotice}</div>}
      {/* Фильтры и кнопки */}
      <div style={{ marginBottom: 15, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
        
        {/* Левая часть: фильтр по объектам и кнопка добавления объекта */}
        <div>
          <ObjectFilter 
            objects={objects} 
            selectedObject={filterObject} 
            onSelect={setFilterObject} 
            onDelete={handleDeleteObject} 
          />
          <button 
            onClick={() => setShowAddObjectModal(true)}
            disabled={!canWrite}
            style={{ marginTop: 8, padding: '6px 12px', background: '#e0e0e0', border: '1px solid #ccc', borderRadius: 4, cursor: 'pointer', fontSize: 13 }}
          >
            + Добавить объект в список
          </button>
          <button onClick={()=>setShowObjectCodesModal(true)} disabled={!canWrite} style={{marginTop:8,marginLeft:8,padding:'6px 12px',background:'#e0e0e0',border:'1px solid #ccc',borderRadius:4,cursor:'pointer',fontSize:13}}>Обозначения для актов{missingActCodes? ` (${missingActCodes} не заполнено)`:''}</button>
        </div>
        
        {/* Правая часть: Экспорт и Добавление замечания */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button onClick={()=>setShowTransferModal(true)} disabled={!canWrite} style={{padding:'10px 16px',background:'#1976D2',color:'#fff',border:0,borderRadius:4,cursor:'pointer',fontSize:14}}>Передать замечания</button>
          <button onClick={()=>setShowAccountReplacementModal(true)} disabled={!canWrite} style={{padding:'10px 16px',background:'#546E7A',color:'#fff',border:0,borderRadius:4,cursor:'pointer',fontSize:14}}>Заменить учётную запись</button>
          <button onClick={()=>setShowActModal(true)} disabled={!canWrite} style={{padding:'10px 16px',background:'#6A1B9A',color:'#fff',border:0,borderRadius:4,cursor:'pointer',fontSize:14}}>Сформировать АКТ</button>
          <button 
            onClick={handleExport}
            disabled={!canWrite}
            style={{ padding: '10px 20px', background: '#217346', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 16, fontWeight: 'bold' }}
          >
            Экспорт в Excel
          </button>
          <button 
            onClick={() => setShowAddModal(true)}
            disabled={!canWrite || !objects.length}
            style={{ padding: '10px 20px', background: '#4CAF50', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 16, fontWeight: 'bold' }}
          >
            + Добавить замечание
          </button>
        </div>
      </div>

      <div style={{ marginBottom: 20, background: '#f5f5f5', padding: 15, borderRadius: 8, display: 'inline-block' }}>
        <label style={{ marginRight: 10 }}>Статус:</label>
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ padding: 5 }}>
          <option value="all">Все</option>
          <option value="unresolved">Не устранено</option>
          <option value="resolved">Устранено</option>
        </select>
      </div>

      {live.ready&&managerAllowed&&<RemarksTable 
        remarks={filteredRemarks}
        allRemarks={remarks}
        disabled={!canWrite}
        parentIds={parentIds}
        owners={owners}
        inspectors={inspectors}
        onAssignInspector={handleAssignInspector}
        onUpdate={handleUpdateField} 
        onDelete={handleDelete} 
        onRepeat={handleRepeat} 
      />}

      {managerAllowed&&showAddModal && <AddRemarkModal
        onClose={()=>setShowAddModal(false)}
        objects={objects}
        currentFilterObject={filterObject}
        assignables={assignables}
        defaultOwnerKey={managerOwnerKey}
        disabled={!canWrite}
        onAdd={handleAddSubmit}
      />}
      {managerAllowed&&showTransferModal && <TransferRemarksModal owners={owners} remarks={remarks} managerFio={currentFio} disabled={!canWrite} onClose={()=>setShowTransferModal(false)}/>}
      {managerAllowed&&showAccountReplacementModal && <AccountReplacementModal owners={owners} remarks={remarks} managerFio={currentFio} disabled={!canWrite} onClose={()=>setShowAccountReplacementModal(false)}/>}
      {managerAllowed&&showActModal && <GenerateActModal objects={objects} owners={owners} remarks={remarks} currentFilterObject={filterObject} managerFio={currentFio} disabled={!canWrite} onClose={()=>setShowActModal(false)}/>}

      {/* Модалка добавления объекта */}
      {managerAllowed&&showAddObjectModal && <AddObjectModal onClose={()=>setShowAddObjectModal(false)} onAdd={handleAddObject} disabled={!canWrite}/>}
      {managerAllowed&&showObjectCodesModal && <ObjectActCodesModal objects={objects} onClose={()=>setShowObjectCodesModal(false)} disabled={!canWrite}/>}

    </div>
  );
}