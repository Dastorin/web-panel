import { formatDateForInput } from '../utils/dateUtils';
import { resolveOwnerKey } from '../utils/inspectorUtils';
import LiveFieldEditor from './LiveFieldEditor';

export default function RemarkRow({ remark, canRepeat, owners, inspectors, onAssignInspector, onUpdate, onDelete, onRepeat, disabled, deleted, outsideFilter, onDraftActivity }) {
  const r = remark;
  const ownerKey=resolveOwnerKey(r,owners);
  const currentOwner=owners.find(o=>o.key===ownerKey);
  const locked=disabled||deleted;
  const editor=(field,label,options={})=>{
    const value=options.type==='date'?formatDateForInput(r[field]):String(r[field]??'');
    return <LiveFieldEditor label={label} value={value} rawValue={r[field]} disabled={locked}
      onSave={(draft,expected)=>onUpdate(r.id,field,draft,expected)}
      onActivity={active=>onDraftActivity(r,field,active)} {...options}/>;
  };

  return (
    <tr style={{ borderBottom: '1px solid #eee' }}>
      <td style={{ padding: 10, border: '1px solid #ccc' }}>{r.objectName}
        {deleted?<div style={{color:'#b71c1c',fontSize:12}}>Замечание удалено. Скопируйте или сбросьте черновик.</div>
          :outsideFilter?<div style={{color:'#946200',fontSize:12}}>Вне фильтра — завершите правку.</div>:null}
      </td>
      
      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <select 
          value={r.category} 
          disabled={locked}
          onChange={(e) => onUpdate(r.id, 'category', e.target.value,r.category)}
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
        {editor('description','Описание',{multiline:true,style:{width:'100%',minHeight:60,resize:'vertical'}})}
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc', whiteSpace: 'nowrap' }}>
        {editor('issueDate','Дата выдачи',{type:'date',required:true,style:{width:'100%',minWidth:116}})}
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <select aria-label="Инспектор" value={ownerKey} disabled={locked} onChange={e=>onAssignInspector(r.id,e.target.value,{inspectorUid:r.inspectorUid,inspectorFio:r.inspectorFio})} style={{width:'100%',minWidth:140}}>
          {!inspectors.some(o=>o.key===ownerKey)&&<option value={ownerKey} disabled>{currentOwner?.label||r.inspectorFio||'Не назначен'}</option>}
          {inspectors.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        <select 
          value={r.status} 
          disabled={locked}
          onChange={(e) => onUpdate(r.id, 'status', e.target.value,r.status)}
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
        {editor('deadline','Дедлайн',{type:'date',required:true,style:{width:'100%',minWidth:116}})}
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        {editor('resolvedAt','Дата устранения',{type:'date',style:{width:'100%'}})}
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc' }}>
        {editor('letterNumberDate','Номер письма',{placeholder:'Введите номер...',style:{width:'100%'}})}
      </td>

      <td style={{ padding: 10, border: '1px solid #ccc', textAlign: 'center', whiteSpace: 'nowrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {canRepeat && (
            <button 
              disabled={locked}
              onClick={() => onRepeat(r)}
              style={{ padding: '5px 10px', background: '#ff9800', color: 'white', border: 'none', borderRadius: 4, cursor: 'pointer' }}
            >
              Выдать повторно
            </button>
          )}
          <button 
            disabled={locked}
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