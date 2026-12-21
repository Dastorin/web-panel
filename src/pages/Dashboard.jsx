import AddObjectModal from '../components/AddObjectModal';
import { useState, useEffect, useRef } from 'react';
import { signOut } from 'firebase/auth';
import { collection, getDocs, getDocsFromServer, doc, updateDoc, addDoc, deleteDoc, Timestamp, query, where, runTransaction } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useAuth } from '../AuthContext';
import { generateExcel } from '../utils/excelExport';
import { canRepeatRemark, getParentRemarkIds } from '../utils/remarkUtils';

// Импорт наших новых компонентов
import ObjectFilter from '../components/ObjectFilter';
import AddRemarkModal from '../components/AddRemarkModal';
import RemarksTable from '../components/RemarksTable';

export default function Dashboard() {
  const { userData } = useAuth();
  const [remarks, setRemarks] = useState([]);
  const [objects, setObjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const repeatInProgress = useRef(new Set());
  const parentIds = getParentRemarkIds(remarks);
  
  // Фильтры
  const [filterObject, setFilterObject] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Модалка
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddObjectModal, setShowAddObjectModal] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const objSnap = await getDocs(collection(db, 'objects'));
      const objs = objSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.sortOrder - b.sortOrder);
      setObjects(objs);

      const remSnap = await getDocs(collection(db, 'remarks'));
      const rems = remSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      rems.sort((a, b) => b.issueDate.toMillis() - a.issueDate.toMillis());
      setRemarks(rems);
    } catch (error) {
      console.error("Ошибка загрузки:", error);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleUpdateField = async (remarkId, field, value) => {
    try {
      const remarkRef = doc(db, 'remarks', remarkId);
      let updateData = { [field]: value, updatedAt: Timestamp.now(), updatedBy: userData.fio };

      if (field === 'status') {
        if (value === 'resolved') {
          const remark = remarks.find(r => r.id === remarkId);
          if (!remark.resolvedAt) updateData.resolvedAt = Timestamp.now();
        } else {
          updateData.resolvedAt = null;
        }
      }

      await updateDoc(remarkRef, updateData);
      setRemarks(prev => prev.map(r => r.id === remarkId ? { ...r, ...updateData } : r));
    } catch (error) {
      alert("Ошибка при сохранении: " + error.message);
    }
  };

  const handleDelete = async (remarkId) => {
    if (!window.confirm("Вы уверены, что хотите удалить это замечание?")) return;
    try {
      await deleteDoc(doc(db, 'remarks', remarkId));
      setRemarks(prev => prev.filter(r => r.id !== remarkId));
    } catch (error) {
      alert("Ошибка при удалении: " + error.message);
    }
  };

  const handleDeleteObject = async (objectId) => {
    // Ищем, есть ли замечания у этого объекта
    const objRemarks = remarks.filter(r => r.objectId === objectId);
    
    let confirmText = "Вы уверены, что хотите удалить этот объект?";
    if (objRemarks.length > 0) {
      confirmText = `ВНИМАНИЕ! У этого объекта есть ${objRemarks.length} замечаний. Они тоже будут безвозвратно удалены! Продолжить?`;
    }

    if (!window.confirm(confirmText)) return;

    try {
      // 1. Удаляем все замечания этого объекта
      for (const r of objRemarks) {
        await deleteDoc(doc(db, 'remarks', r.id));
      }
      
      // 2. Удаляем сам объект
      await deleteDoc(doc(db, 'objects', objectId));
      
      // Обновляем интерфейс
      setRemarks(prev => prev.filter(r => r.objectId !== objectId));
      setObjects(prev => prev.filter(o => o.id !== objectId));
      
      // Если удалили объект, который был выбран в фильтре, сбрасываем фильтр на "Все"
      if (filterObject === objectId) setFilterObject('all');
      
    } catch (error) {
      alert("Ошибка при удалении объекта: " + error.message);
    }
  };

  const handleRepeat = async (remark) => {
    if (repeatInProgress.current.has(remark.id)) return;
    if (!canRepeatRemark(remark, parentIds)) {
      alert('Повторно можно выдать только последнее просроченное неустранённое замечание.');
      return;
    }
    if (!window.confirm('Выдать повторно замечание?')) return;
    repeatInProgress.current.add(remark.id);

    try {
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
          inspectorFio: userData.fio,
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
          updatedBy: userData.fio
        });
      });
      await fetchData();
    } catch (error) {
      alert('Ошибка: ' + error.message);
      await fetchData();
    } finally {
      repeatInProgress.current.delete(remark.id);
    }
  };

  const handleAddSubmit = async (formData) => {
    try {
      const obj = objects.find(o => o.id === formData.objectId);
      
      const newRemarkData = {
        ...formData,
        objectName: obj ? obj.name : '',
        inspectorUid: null,
        issueDate: Timestamp.fromDate(new Date(formData.issueDate)),
        deadline: Timestamp.fromDate(new Date(formData.deadline)),
        resolvedAt: formData.status === 'resolved' ? Timestamp.now() : null,
        isRepeated: false,
        parentRemarkId: null,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        updatedBy: userData.fio
      };

      await addDoc(collection(db, 'remarks'), newRemarkData);
      setShowAddModal(false);
      fetchData();
    } catch (error) {
      alert("Ошибка при создании: " + error.message);
    }
  };

  const handleAddObject = async (name) => {
    try {
      // Вычисляем максимальный sortOrder и прибавляем 10
      const maxOrder = objects.length > 0 ? Math.max(...objects.map(o => o.sortOrder || 0)) : 0;
      
      await addDoc(collection(db, 'objects'), {
        name: name,
        sortOrder: maxOrder + 10,
        active: true
      });
      setShowAddObjectModal(false);
      fetchData();
    } catch (error) {
      alert("Ошибка при создании объекта: " + error.message);
    }
  };

  const filteredRemarks = remarks.filter(r => {
    const matchObj = filterObject === 'all' || r.objectId === filterObject;
    const matchStat = filterStatus === 'all' || r.status === filterStatus;
    return matchObj && matchStat;
  });

  if (loading) return <div style={{ padding: 20 }}>Загрузка данных...</div>;

    const handleExport = () => {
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
        <h2>Панель руководителя: {userData?.fio}</h2>
        <button onClick={() => signOut(auth)} style={{ padding: '8px 16px' }}>Выйти</button>
      </div>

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
            style={{ marginTop: 8, padding: '6px 12px', background: '#e0e0e0', border: '1px solid #ccc', borderRadius: 4, cursor: 'pointer', fontSize: 13 }}
          >
            + Добавить объект в список
          </button>
        </div>
        
        {/* Правая часть: Экспорт и Добавление замечания */}
        <div style={{ display: 'flex', gap: 10 }}>
          <button 
            onClick={handleExport}
            style={{ padding: '10px 20px', background: '#217346', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 16, fontWeight: 'bold' }}
          >
            Экспорт в Excel
          </button>
          <button 
            onClick={() => setShowAddModal(true)}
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

      <RemarksTable 
        remarks={filteredRemarks}
        parentIds={parentIds}
        onUpdate={handleUpdateField} 
        onDelete={handleDelete} 
        onRepeat={handleRepeat} 
      />

      <AddRemarkModal 
        isOpen={showAddModal} 
        onClose={() => setShowAddModal(false)} 
        objects={objects} 
        currentFilterObject={filterObject} 
        userData={userData} 
        onAdd={handleAddSubmit} 
      />

      {/* Модалка добавления объекта */}
      <AddObjectModal 
        isOpen={showAddObjectModal} 
        onClose={() => setShowAddObjectModal(false)} 
        onAdd={handleAddObject}
      />

    </div>
  );
}