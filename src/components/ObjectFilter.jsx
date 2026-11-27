export default function ObjectFilter({ objects, selectedObject, onSelect, onDelete }) {
  return (
    <div>
      <div style={{ marginBottom: 8, fontWeight: 'bold' }}>Выберите объект:</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button 
          onClick={() => onSelect('all')}
          style={{ padding: '8px 16px', background: selectedObject === 'all' ? '#2196F3' : '#f0f0f0', color: selectedObject === 'all' ? 'white' : 'black', border: '1px solid #ccc', borderRadius: 4, cursor: 'pointer' }}
        >
          Все объекты
        </button>
        
        {objects.map(o => (
          <button 
            key={o.id} 
            onClick={() => onSelect(o.id)}
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: 8,
              padding: '8px 12px', 
              background: selectedObject === o.id ? '#2196F3' : '#f0f0f0', 
              color: selectedObject === o.id ? 'white' : 'black', 
              border: '1px solid #ccc', 
              borderRadius: 4, 
              cursor: 'pointer' 
            }}
          >
            {o.name}
            <span 
              onClick={(e) => {
                e.stopPropagation(); // Чтобы не срабатывал фильтр при клике на крестик
                onDelete(o.id);
              }}
              style={{ 
                color: selectedObject === o.id ? '#ffcccc' : '#999', 
                fontWeight: 'bold',
                fontSize: '16px',
                lineHeight: '1',
                padding: '0 4px',
                borderRadius: '50%'
              }}
              title="Удалить объект"
            >
              ×
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}