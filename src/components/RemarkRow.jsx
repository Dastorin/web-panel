import { formatDateForInput, formatDateForDisplay } from '../utils/dateUtils';
import { Timestamp } from 'firebase/firestore';

export default function RemarkRow({ remark, onUpdate, onDelete, onRepeat }) {
  const r = remark;

  return (
    <tr style={{ borderBottom: '1px solid #eee' }}>
      <td style={{ padding: 10, border: '1px solid #ccc' }}>{r.objectName}</td>
      
      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <select 
          value={r.category} 
          onChange={(e) => onUpdate(r.id, 'category', e.target.value)}
          style={{ width: '100%', minWidth: '110px' }}
        >
          <option value="blocking">Препятствует</option>
          <option value="non_blocking">Не препятствует</option>
        </select>
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
          {r.locationPrefix && (
            <div style={{ fontSize: 12, color: '#999', marginBottom: 4 }}>
              {r.locationPrefix}
            </div>
          )}
        <textarea 
          defaultValue={r.description}
          onBlur={(e) => {
            if (e.target.value !== r.description) {
              onUpdate(r.id, 'description', e.target.value);
            }
          }}
          style={{ width: '100%', minHeight: 60, resize: 'vertical' }}
        />
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc', whiteSpace: 'nowrap' }}>
        {formatDateForDisplay(r.issueDate)}
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>{r.inspectorFio}</td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <select 
          value={r.status} 
          onChange={(e) => onUpdate(r.id, 'status', e.target.value)}
          style={{ 
            width: '100%', 
            minWidth: '120px',
            fontWeight: 'bold',
            color: r.status === 'resolved' ? 'green' : 'red'
          }}
        >
          <option value="unresolved">Не устранено</option>
          <option value="resolved">Устранено</option>
        </select>
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc', whiteSpace: 'nowrap' }}>
        {formatDateForDisplay(r.deadline)}
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <input 
          type="date"
          value={formatDateForInput(r.resolvedAt)}
          onChange={(e) => {
            const dateVal = e.target.value ? Timestamp.fromDate(new Date(e.target.value)) : null;
            onUpdate(r.id, 'resolvedAt', dateVal);
          }}
          style={{ width: '100%' }}
        />
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <input 
          type="text" 
          defaultValue={r.letterNumberDate}
          placeholder="Введите номер..."
          onBlur={(e) => {
            if (e.target.value !== r.letterNumberDate) {
              onUpdate(r.id, 'letterNumberDate', e.target.value);
            }
          }}
          style={{ width: '100%' }}
        />
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc', textAlign: 'center', whiteSpace: 'nowrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {r.status === 'resolved' && (
            <button 
              onClick={() => onRepeat(r)}
              style={{ padding: '5px 10px', background: '#ff9800', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}
            >
              Выдать повторно
            </button>
          )}
          <button 
            onClick={() => onDelete(r.id)}
            style={{ padding: '5px 10px', background: '#f44336', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}
          >
            Удалить
          </button>
        </div>
      </td>
    </tr>
  );
}