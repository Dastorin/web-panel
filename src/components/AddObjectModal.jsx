import { useState, useRef } from 'react';
import { normalizeActCode, requireActCodes, objectActPrefix } from '../utils/objectActCodes';
import ModalFrame,{Field,ErrorText,inputStyle,rowStyle,formStyle,actionsStyle,primaryStyle,secondaryStyle} from './ModalFrame';

export default function AddObjectModal({onClose,onAdd,disabled}) {
  const [name,setName]=useState(''),[objectCode,setObjectCode]=useState(''),[contractorCode,setContractorCode]=useState('');
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const lock=useRef(false);
  const prefix=objectActPrefix({actObjectCode:objectCode,actContractorCode:contractorCode});
  const handleSubmit=async e=>{
    e.preventDefault();if(lock.current||disabled)return;setError('');
    try {
      if(!name.trim()) throw new Error('Введите название объекта.');
      const codes=requireActCodes(objectCode,contractorCode);
      lock.current=true;setSaving(true);
      await onAdd({name:name.trim(),...codes});
    } catch(e) {setError(e.message);}
    finally {lock.current=false;setSaving(false);}
  };
  return <ModalFrame title="Добавление объекта" width={500}>
    <form onSubmit={handleSubmit} style={formStyle}>
      <Field label="Название объекта *"><input value={name} onChange={e=>setName(e.target.value)} placeholder="Например: Корпус 200" required disabled={saving} style={inputStyle}/></Field>
      <div style={rowStyle}>
        <Field label="Обозначение объекта для акта *"><input value={objectCode} onChange={e=>setObjectCode(normalizeActCode(e.target.value))} placeholder="200 или МСК" maxLength={3} minLength={3} required disabled={saving} style={inputStyle}/></Field>
        <Field label="Обозначение генподрядчика *"><input value={contractorCode} onChange={e=>setContractorCode(normalizeActCode(e.target.value))} placeholder="ИНЖ или РОТ" maxLength={3} minLength={3} required disabled={saving} style={inputStyle}/></Field>
      </div>
      <div style={{fontSize:13,color:'#555'}}>По три буквы или цифры. Префикс акта: <strong>{prefix||'—'}</strong></div>
      <ErrorText error={error}/>
      <div style={actionsStyle}><button type="button" onClick={onClose} disabled={saving} style={secondaryStyle}>Отмена</button><button type="submit" disabled={disabled||saving||!prefix} style={primaryStyle}>{saving?'Сохранение…':'Создать'}</button></div>
    </form>
  </ModalFrame>;
}
