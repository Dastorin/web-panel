import { useState, useEffect, useRef } from 'react';
import { formatDateForInput, parseDateInput } from '../utils/dateUtils';
import { resolveOwnerKey } from '../utils/inspectorUtils';
import { Timestamp } from 'firebase/firestore';

// Save date changes on blur or Enter; the user can correct month/year before a write.
function DateEditor({label,value,onSave}) {
  const [draft,setDraft]=useState(value), [busy,setBusy]=useState(false);
  const lock=useRef(false), cancelled=useRef(false);
  useEffect(()=>{setDraft(value);},[value]);
  const commit=async()=>{
    if(cancelled.current){cancelled.current=false;return;}
    if(lock.current)return;
    if(!draft){setDraft(value);return;}
    if(draft===value)return;
    lock.current=true;setBusy(true);
    try{if(await onSave(draft)===false)setDraft(value);}finally{lock.current=false;setBusy(false);}
  };
  return <input aria-label={label} title="Дата сохраняется при выходе из поля или нажатии Enter" type="date" value={draft} disabled={busy} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}else if(e.key==='Escape'){cancelled.current=true;setDraft(value);e.currentTarget.blur();}}} style={{width:'100%',minWidth:116}}/>;
}

export default function RemarkRow({ remark, canRepeat, owners, inspectors, onAssignInspector, onUpdate, onDelete, onRepeat }) {
  const r = remark;
  const ownerKey=resolveOwnerKey(r,owners);
  const currentOwner=owners.find(o=>o.key===ownerKey);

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
        <DateEditor label="Дата выдачи" value={formatDateForInput(r.issueDate)} onSave={value=>onUpdate(r.id,'issueDate',value)}/>
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <select aria-label="Инспектор" value={ownerKey} onChange={e=>onAssignInspector(r.id,e.target.value)} style={{width:'100%',minWidth:140}}>
          {!inspectors.some(o=>o.key===ownerKey)&&<option value={ownerKey} disabled>{currentOwner?.label||r.inspectorFio||'Не назначен'}</option>}
          {inspectors.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </td>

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
        <DateEditor label="Дедлайн" value={formatDateForInput(r.deadline)} onSave={value=>onUpdate(r.id,'deadline',value)}/>
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <input 
          type="date"
          value={formatDateForInput(r.resolvedAt)}
          onChange={(e) => {
            const dateVal = e.target.value ? Timestamp.fromDate(parseDateInput(e.target.value)) : null;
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
          {canRepeat && (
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