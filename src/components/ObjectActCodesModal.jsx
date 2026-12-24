import { useState, useRef } from 'react';
import { suggestObjectActCodes, normalizeActCode, objectActPrefix, collectObjectCodeChanges } from '../utils/objectActCodes';
import { saveObjectActCodes } from '../services/objectActCodes';
import ModalFrame,{ErrorText,inputStyle,actionsStyle,primaryStyle,secondaryStyle} from './ModalFrame';

export default function ObjectActCodesModal({objects,onClose,disabled}) {
  const [baseline]=useState(()=>objects);
  const [drafts,setDrafts]=useState(()=>Object.fromEntries(baseline.map(o=>[o.id,suggestObjectActCodes(o)])));
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const lock=useRef(false);
  const change=(id,key,value)=>{setError('');setDrafts(prev=>({...prev,[id]:{...prev[id],[key]:normalizeActCode(value)}}));};
  const submit=async e=>{
    e.preventDefault();if(lock.current||disabled)return;setError('');
    try {
      const changes=collectObjectCodeChanges(baseline,drafts);
      if(!changes.length){onClose();return;}
      if(!window.confirm(`Сохранить обозначения для ${changes.length} объектов? Номера ранее выданных актов не изменятся.`))return;
      lock.current=true;setSaving(true);
      await saveObjectActCodes(changes);
      
      onClose();
    } catch(e){setError(e.message);}
    finally {lock.current=false;setSaving(false);}
  };
  const cell={padding:'8px 6px',borderBottom:'1px solid #ddd',textAlign:'left'};
  return <ModalFrame title="Обозначения объектов и генподрядчиков" width={760}>
    <form onSubmit={submit}>
      <p style={{fontSize:13,color:'#555',margin:'0 0 12px'}}>Для известных объектов предложены согласованные коды. Проверьте и сохраните их в базе. Каждый код состоит из 3 букв или цифр. Настройки применяются к будущим актам.</p>
      <div style={{overflowX:'auto'}}>
        <table style={{borderCollapse:'collapse',width:'100%',fontSize:14}}>
          <thead><tr><th style={cell}>Объект</th><th style={cell}>Код объекта</th><th style={cell}>Код генподрядчика</th><th style={cell}>Префикс акта</th></tr></thead>
          <tbody>{baseline.map(o=>{
            const draft=drafts[o.id]||suggestObjectActCodes(o),saved=objectActPrefix(o),prefix=objectActPrefix(draft);
            return <tr key={o.id}><td style={cell}>{o.name}{!saved&&<div style={{fontSize:11,color:'#925600'}}>Коды ещё не сохранены</div>}</td>
              <td style={cell}><input aria-label={`Код объекта ${o.name}`} value={draft.actObjectCode} onChange={e=>change(o.id,'actObjectCode',e.target.value)} maxLength={3} disabled={saving} style={{...inputStyle,width:100}}/></td>
              <td style={cell}><input aria-label={`Код генподрядчика ${o.name}`} value={draft.actContractorCode} onChange={e=>change(o.id,'actContractorCode',e.target.value)} maxLength={3} disabled={saving} style={{...inputStyle,width:100}}/></td>
              <td style={cell}>{prefix||'—'}</td></tr>;
          })}</tbody>
        </table>
      </div>
      {!objects.length&&<p>Объекты отсутствуют.</p>}
      <ErrorText error={error}/>
      <div style={actionsStyle}><button type="button" disabled={saving} onClick={onClose} style={secondaryStyle}>Закрыть</button><button type="submit" disabled={disabled||saving||!baseline.length} style={primaryStyle}>{saving?'Сохранение…':'Сохранить обозначения'}</button></div>
    </form>
  </ModalFrame>;
}
