import { useState, useEffect } from 'react';

export default function AddObjectModal({ isOpen, onClose, onAdd }) {
  const [name, setName] = useState('');

  useEffect(() => {
    if (isOpen) setName('');
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      alert("Введите название объекта");
      return;
    }
    onAdd(name.trim());
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 100 }}>
      <div style={{ background: 'white', padding: 25, borderRadius: 8, width: 400, maxWidth: '95%' }}>
        <h3 style={{ marginTop: 0 }}>Добавление объекта</h3>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>Название объекта *</label>
            <input 
              type="text" 
              value={name} 
              onChange={(e) => setName(e.target.value)} 
              placeholder="Например: Корпус 200"
              required 
              style={{ width: '100%', padding: 8, boxSizing: 'border-box' }} 
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} style={{ padding: '10px 20px', border: '1px solid #ccc', background: 'white', borderRadius: 4, cursor: 'pointer' }}>Отмена</button>
            <button type="submit" style={{ padding: '10px 20px', background: '#2196F3', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}>Создать</button>
          </div>

        </form>
      </div>
    </div>
  );
}