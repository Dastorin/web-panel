import { useState, useRef } from 'react';
import { matchesOwner, isAssignableInspector } from '../utils/inspectorUtils';
import { prepareTransfer, executeTransfer } from '../services/remarkAdmin';
import ModalFrame,{Field,ErrorText,inputStyle,formStyle,actionsStyle,primaryStyle,secondaryStyle,rowStyle} from './ModalFrame';

export default function TransferRemarksModal({owners,remarks,managerFio,disabled,onClose}) {
  const [fromKey,setFromKey]=useState(''),[toKey,setToKey]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null),[progress,setProgress]=useState(null);
  const lock=useRef(false);
  const source=owners.find(o=>o.key===fromKey),targets=owners.filter(isAssignableInspector).filter(o=>o.key!==fromKey);
  const preview=source?remarks.filter(r=>r.status==='unresolved'&&matchesOwner(r,source)).length:0;
  const submit=async e=>{
    e.preventDefault();if(lock.current||disabled)return;setError('');setResult(null);setProgress(null);lock.current=true;setBusy(true);
    try{
      const transfer=await prepareTransfer(fromKey,toKey);
      if(!transfer.ids.length){setResult({moved:0,skipped:0,remaining:0});return;}
      if(!window.confirm(`Передать ${transfer.ids.length} неустранённых замечаний со всех объектов от «${transfer.source.label}» к «${transfer.target.label}»? Устранённые записи не изменятся.`))return;
      const outcome=await executeTransfer(transfer,managerFio,setProgress);setResult(outcome);
      if(outcome.error)setError(`Передача остановлена: ${outcome.error}. Уже переданные записи сохранены. Повторный запуск обработает оставшиеся.`);
      
    }catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
  };
  return <ModalFrame title="Передача замечаний другому инспектору"><form onSubmit={submit} style={formStyle}>
    <div style={rowStyle}>
      <Field label="От кого"><select value={fromKey} onChange={e=>{setFromKey(e.target.value);if(e.target.value===toKey)setToKey('');setResult(null);}} required disabled={busy} style={inputStyle}><option value="" disabled>Выберите инспектора</option>{owners.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></Field>
      <Field label="Кому"><select value={toKey} onChange={e=>{setToKey(e.target.value);setResult(null);}} required disabled={busy} style={inputStyle}><option value="" disabled>Выберите инспектора</option>{targets.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></Field>
    </div>
    <div style={{padding:12,background:'#f3f5f7',borderRadius:4,fontSize:14}}>Неустранённых замечаний по всем объектам: <strong>{source?preview:'—'}</strong>. Статус, описание и даты не изменяются. Устранённые замечания остаются у исходного инспектора. Для переноса всей истории при смене аккаунта того же сотрудника используйте «Заменить учётную запись».</div>
    {busy&&progress&&<div aria-live="polite">Обработано {progress.processed} из {progress.total}</div>}
    {result&&<div role="status" style={{padding:10,background:result.error?'#fff3e0':'#e8f5e9',borderRadius:4,fontSize:14}}>Передано: <b>{result.moved}</b>. Пропущено (статус или владелец изменились): {result.skipped}.{result.remaining?` Осталось обработать: ${result.remaining}.`:''}</div>}
    <ErrorText error={error}/>
    <div style={actionsStyle}><button type="button" disabled={busy} onClick={onClose} style={secondaryStyle}>Закрыть</button><button type="submit" disabled={disabled||busy||!fromKey||!toKey||fromKey===toKey} style={{...primaryStyle,background:'#1976D2'}}>{busy?'Передача…':'Передать неустранённые'}</button></div>
  </form></ModalFrame>;
}
