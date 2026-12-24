import { useState, useEffect, useRef } from 'react';
import { collection, getDocsFromServer, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { addDaysToInput, dateToInput } from '../utils/dateUtils';
import { initialFormObjectId } from '../utils/dashboardFilters';
import ModalFrame, { Field, ErrorText, inputStyle, rowStyle, formStyle, actionsStyle, primaryStyle, secondaryStyle } from './ModalFrame';

// Mounted only while open, so a change in the background table cannot reset the user's form.
export default function AddRemarkModal({ onClose, objects, currentFilterObject, assignables, defaultOwnerKey, disabled, onAdd }) {
  const [form,setForm]=useState(()=>({objectId:initialFormObjectId(currentFilterObject,objects),ownerKey:assignables.some(o=>o.key===defaultOwnerKey)?defaultOwnerKey:assignables[0]?.key||'',category:'blocking',status:'unresolved',issueDate:dateToInput(),deadline:addDaysToInput(dateToInput(),7),description:'',letterNumberDate:''}));
  const [floors,setFloors]=useState([]),[floor,setFloor]=useState('general'),[roomIndex,setRoomIndex]=useState('');
  const [expLoading,setExpLoading]=useState(false),[expError,setExpError]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false),[retry,setRetry]=useState(0);
  const lock=useRef(false);
  useEffect(()=>{
    let cancelled=false;
    setFloors([]);setFloor('general');setRoomIndex('');setExpError('');
    if(!form.objectId){setExpLoading(false);return undefined;}
    setExpLoading(true);
    getDocsFromServer(query(collection(db,'explications'),where('objectId','==',form.objectId))).then(snapshot=>{
      if(!cancelled)setFloors(snapshot.docs.map(d=>d.data()).filter(f=>Array.isArray(f.rooms)).sort((a,b)=>a.floor-b.floor));
    }).catch(e=>{if(!cancelled)setExpError(`Не удалось загрузить экспликацию: ${e.message}`);}).finally(()=>{if(!cancelled)setExpLoading(false);});
    return ()=>{cancelled=true;};
  },[form.objectId,retry]);
  const floorData=floors.find(f=>String(f.floor)===floor), rooms=floorData?.rooms||[];
  const change=e=>{const {name,value}=e.target; if(name==='objectId'){setFloors([]);setFloor('general');setRoomIndex('');setExpLoading(true);} setForm(prev=>({...prev,[name]:value,...(name==='issueDate'&&value?{deadline:addDaysToInput(value,7)}:{})}));};
  const submit=async e=>{
    e.preventDefault();if(lock.current||disabled)return;setError('');
    if(!form.objectId||!form.ownerKey||!form.description.trim()||!form.issueDate||!form.deadline){setError('Заполните объект, инспектора, даты и описание.');return;}
    if(form.deadline<form.issueDate){setError('Срок устранения не может быть раньше даты выдачи.');return;}
    const room=rooms[Number(roomIndex)];
    if(floor!=='general'&&(!floorData||roomIndex===''||!room)){setError('Выберите помещение или «Общее».');return;}
    const locationPrefix=floor==='general'?'Общее':`Этаж ${floorData.floor}, помещение ${room.number} "${room.name}"`;
    lock.current=true;setSaving(true);
    try{await onAdd({...form,description:form.description.trim(),locationPrefix});}catch(e){setError(e.message);}finally{lock.current=false;setSaving(false);}
  };
  return <ModalFrame title="Добавление замечания">
    <form onSubmit={submit} style={formStyle}>
      <div style={rowStyle}>
        <Field label="Объект *"><select name="objectId" value={form.objectId} onChange={change} required style={inputStyle}><option value="" disabled>Выберите объект</option>{objects.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
        <Field label="Инспектор (ФИО) *"><select name="ownerKey" value={form.ownerKey} onChange={change} required style={inputStyle}><option value="" disabled>Выберите инспектора</option>{assignables.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></Field>
      </div>
      <div style={rowStyle}>
        <Field label="Этаж"><select value={floor} disabled={expLoading||!form.objectId} onChange={e=>{setFloor(e.target.value);setRoomIndex('');}} style={inputStyle}><option value="general">{expLoading?'Загрузка этажей…':'Общее'}</option>{floors.map(f=><option key={String(f.floor)} value={String(f.floor)}>Этаж {f.floor}</option>)}</select></Field>
        {floor!=='general'&&<Field label="Помещение *"><select value={roomIndex} onChange={e=>setRoomIndex(e.target.value)} required style={inputStyle}><option value="" disabled>Выберите помещение</option>{rooms.map((r,i)=><option key={`${r.number}-${i}`} value={String(i)}>{r.number} — {r.name}</option>)}</select></Field>}
      </div>
      {expError&&<div><ErrorText error={expError}/><button type="button" onClick={()=>setRetry(x=>x+1)} style={{...secondaryStyle,marginTop:5}}>Повторить загрузку</button></div>}
      {form.objectId&&!expLoading&&!expError&&!floors.length&&<div style={{fontSize:12,color:'#666'}}>Для объекта нет экспликации. Можно создать общее замечание.</div>}
      <div style={rowStyle}>
        <Field label="Влияние"><select name="category" value={form.category} onChange={change} style={inputStyle}><option value="blocking">Препятствует</option><option value="non_blocking">Не препятствует</option></select></Field>
        <Field label="Статус"><select name="status" value={form.status} onChange={change} style={inputStyle}><option value="unresolved">Не устранено</option><option value="resolved">Устранено</option></select></Field>
      </div>
      <div style={rowStyle}>
        <Field label="Дата выдачи *"><input type="date" name="issueDate" value={form.issueDate} onChange={change} required style={inputStyle}/></Field>
        <Field label="Дедлайн *"><input type="date" name="deadline" value={form.deadline} min={form.issueDate||undefined} onChange={change} required style={inputStyle}/></Field>
      </div>
      <Field label="Описание *"><textarea name="description" value={form.description} onChange={change} required style={{...inputStyle,minHeight:100,resize:'vertical'}}/></Field>
      <Field label="Номер и дата письма"><input name="letterNumberDate" value={form.letterNumberDate} onChange={change} style={inputStyle}/></Field>
      <ErrorText error={error}/>
      <div style={actionsStyle}><button type="button" disabled={saving} onClick={onClose} style={secondaryStyle}>Отмена</button><button type="submit" disabled={disabled||saving||expLoading||!form.objectId} style={primaryStyle}>{saving?'Сохранение…':'Создать'}</button></div>
    </form>
  </ModalFrame>;
}
