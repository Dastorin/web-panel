import { useState, useEffect } from 'react';

export default function AddRemarkModal({ isOpen, onClose, objects, currentFilterObject, userData, onAdd }) {
  const [formData, setFormData] = useState({});

  useEffect(() => {
    if (isOpen) {
      setFormData({
        objectId: currentFilterObject !== 'all' ? currentFilterObject : (objects[0]?.id || ''),
        inspectorFio: userData?.fio || '',
        category: 'blocking',
        status: 'unresolved',
        issueDate: new Date().toISOString().split('T')[0],
        deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        description: '',
        letterNumberDate: ''
      });
    }
  }, [isOpen, currentFilterObject, objects, userData]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    let updatedData = { ...formData, [name]: value };

    if (name === 'issueDate') {
      const issueDate = new Date(value);
      if (!isNaN(issueDate.getTime())) {
        issueDate.setDate(issueDate.getDate() + 7);
        updatedData.deadline = issueDate.toISOString().split('T')[0];
      }
    }
    setFormData(updatedData);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.objectId || !formData.description.trim()) {
      alert("Заполните обязательные поля: Объект и Описание");
      return;
    }
    onAdd(formData);
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 100 }}>
      <div style={{ background: 'white', padding: 25, borderRadius: 8, width: 600, maxWidth: '95%', maxHeight: '90vh', overflowY: 'auto' }}>
        <h3 style={{ marginTop: 0 }}>Добавление замечания</h3>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Объект *</label>
              <select name="objectId" value={formData.objectId} onChange={handleChange} required style={{ width: '100%', padding: 8 }}>
                <option value="" disabled>Выберите объект</option>
                {objects.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Инспектор (ФИО)</label>
              <input type="text" name="inspectorFio" value={formData.inspectorFio} onChange={handleChange} style={{ width: '100%', padding: 8, boxSizing: 'border-box' }} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Влияние</label>
              <select name="category" value={formData.category} onChange={handleChange} style={{ width: '100%', padding: 8 }}>
                <option value="blocking">Препятствует</option>
                <option value="non_blocking">Не препятствует</option>
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Статус</label>
              <select name="status" value={formData.status} onChange={handleChange} style={{ width: '100%', padding: 8 }}>
                <option value="unresolved">Не устранено</option>
                <option value="resolved">Устранено</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Дата выдачи *</label>
              <input type="date" name="issueDate" value={formData.issueDate} onChange={handleChange} required style={{ width: '100%', padding: 8, boxSizing: 'border-box' }} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Дедлайн</label>
              <input type="date" name="deadline" value={formData.deadline} onChange={handleChange} style={{ width: '100%', padding: 8, boxSizing: 'border-box' }} />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Описание *</label>
            <textarea name="description" value={formData.description} onChange={handleChange} required style={{ width: '100%', minHeight: 100, padding: 8, boxSizing: 'border-box', resize: 'vertical' }} />
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Номер и дата письма</label>
            <input type="text" name="letterNumberDate" value={formData.letterNumberDate} onChange={handleChange} placeholder="Например: 2025.12.30_№909_..." style={{ width: '100%', padding: 8, boxSizing: 'border-box' }} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} style={{ padding: '10px 20px', border: '1px solid #ccc', background: 'white', borderRadius: 4, cursor: 'pointer' }}>Отмена</button>
            <button type="submit" style={{ padding: '10px 20px', background: '#4CAF50', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}>Создать</button>
          </div>

        </form>
      </div>
    </div>
  );
}