import { useState, useEffect, useRef } from 'react';
import { selectActRemarks, isActIssuer } from '../utils/inspectorUtils';
import { auth } from '../firebase';
import { objectActPrefix } from '../utils/objectActCodes';
import { initialFormObjectId } from '../utils/dashboardFilters';
import { addDaysToInput, dateToInput } from '../utils/dateUtils';
import { fetchActRegistry, generateRegisteredAct } from '../services/actRegistry';
import ModalFrame,{Field,ErrorText,inputStyle,rowStyle,formStyle,actionsStyle,primaryStyle,secondaryStyle} from './ModalFrame';

const displayObject = object => object ? object.actName || [object.name,object.address].filter(Boolean).join(', ') : '';
// Retain the previously agreed recipient name; don't label a ROT document
// with an unrelated contractor's company name.
const defaultRecipientPosition = object => object?.actContractorCode==='ИНЖ' ? 'начальник участка ООО «ИнжЭнерго»' : '';
export default function GenerateActModal({objects,owners,remarks,currentFilterObject,managerFio,onClose,disabled}) {
  const inspectors=owners.filter(owner=>isActIssuer(owner,auth.currentUser?.uid));
  const initialObject=objects.find(o=>o.id===initialFormObjectId(currentFilterObject,objects));
  const [form,setForm]=useState(()=>({objectId:initialObject?.id||'',expectedPrefix:objectActPrefix(initialObject),objectTitle:displayObject(initialObject),ownerKey:inspectors[0]?.key||'',deadline:addDaysToInput(dateToInput(),7),recipientFio:'О.В.Калинский',recipientPosition:defaultRecipientPosition(initialObject)}));
  const [registry,setRegistry]=useState([]),[registryError,setRegistryError]=useState(''),[registryLoading,setRegistryLoading]=useState(true),[showRegistry,setShowRegistry]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null);
  const lock=useRef(false);
  const selectedObject=objects.find(o=>o.id===form.objectId),prefix=objectActPrefix(selectedObject);
  const owner=inspectors.find(o=>o.key===form.ownerKey), preview=selectActRemarks(remarks,form.objectId,owner);
  const refreshRegistry=async()=>{setRegistryLoading(true);setRegistryError('');try{setRegistry(await fetchActRegistry());}catch(e){setRegistryError(e.message);}finally{setRegistryLoading(false);}};
  useEffect(()=>{refreshRegistry();},[]);
  const change=e=>{const {name,value}=e.target;setResult(null);setError('');setForm(prev=>{
    if(name!=='objectId')return {...prev,[name]:value};
    const nextObject=objects.find(o=>o.id===value);
    const prevObject=objects.find(o=>o.id===prev.objectId);
    return {...prev,objectId:value,expectedPrefix:objectActPrefix(nextObject),objectTitle:displayObject(nextObject),
      ...(nextObject?.actContractorCode!==prevObject?.actContractorCode?{recipientPosition:defaultRecipientPosition(nextObject)}:{})};
  });};
  const submit=async e=>{
    e.preventDefault();if(lock.current||disabled||prefix!==form.expectedPrefix)return;lock.current=true;setBusy(true);setError('');setResult(null);
    try{const issued=await generateRegisteredAct(form,managerFio);setResult({number:issued.number,count:issued.count,downloadError:issued.downloadError});await refreshRegistry();}
    catch(e){setError(e.message);}finally{setBusy(false);lock.current=false;}
  };
  return <ModalFrame title="Формирование акта" width={720}>
    <form style={formStyle} onSubmit={submit}>
      <div style={rowStyle}>
        <Field label="Объект *"><select name="objectId" value={form.objectId} onChange={change} required disabled={busy} style={inputStyle}><option value="" disabled>Выберите объект</option>{objects.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
        <Field label="Замечания выдал *"><select name="ownerKey" value={form.ownerKey} onChange={change} required disabled={busy} style={inputStyle}><option value="" disabled>Выберите инспектора</option>{inspectors.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></Field>
      </div>
      <div style={{fontSize:14}}>
        {!selectedObject?null:prefix?<span>Префикс номера акта: <strong>№{prefix}_…</strong></span>:<ErrorText error="Для этого объекта не настроены коды. Закройте окно и воспользуйтесь кнопкой «Обозначения для актов»."/>}
      </div>
      {selectedObject&&prefix!==form.expectedPrefix&&<ErrorText error="Коды выбранного объекта изменились. Закройте окно и откройте его заново перед формированием акта."/>}
      <Field label="Официальное наименование объекта (для бланка) *"><textarea name="objectTitle" value={form.objectTitle} onChange={change} required disabled={busy} style={{...inputStyle,minHeight:65,resize:'vertical'}}/></Field>
      <div style={rowStyle}>
        <Field label="Дата акта"><input type="date" value={dateToInput()} readOnly style={{...inputStyle,background:'#f5f5f5'}}/></Field>
        <Field label="Срок исполнения *"><input type="date" name="deadline" value={form.deadline} min={dateToInput()} onChange={change} required disabled={busy} style={inputStyle}/></Field>
      </div>
      <div style={rowStyle}>
        <Field label="Замечания получил (ФИО) *"><input name="recipientFio" value={form.recipientFio} onChange={change} required disabled={busy} style={inputStyle}/></Field>
        <Field label="Должность и организация получателя"><input name="recipientPosition" placeholder="Укажите должность и организацию" value={form.recipientPosition} onChange={change} disabled={busy} style={inputStyle}/></Field>
      </div>
      <div style={{background:'#f3f5f7',padding:12,borderRadius:4,fontSize:14}}>По загруженному списку в акт войдёт <b>{preview.length}</b> неустранённых замечаний выбранного инспектора. Перед формированием актуальный перечень будет получен из Firestore. Номер присваивается отдельно для каждой пары генподрядчик–объект. Данные замечаний не изменяются.</div>
      {result&&<div role="status" style={{padding:10,background:result.downloadError?'#fff3e0':'#e8f5e9',borderRadius:4,fontSize:14}}>Зарегистрирован акт <b>{result.number}</b>. Несоответствий: {result.count}. {result.downloadError?'Скачивание не удалось: '+result.downloadError+'. Номер уже зарегистрирован.':'Файл отправлен на скачивание.'}</div>}
      <ErrorText error={error}/>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,flexWrap:'wrap'}}>
        <button type="button" style={secondaryStyle} onClick={()=>setShowRegistry(v=>!v)}>{showRegistry?'Скрыть реестр':'Реестр актов'}</button>
        <div style={actionsStyle}><button type="button" disabled={busy} onClick={onClose} style={secondaryStyle}>Закрыть</button><button type="submit" disabled={disabled||busy||!form.objectId||!form.ownerKey||!prefix||prefix!==form.expectedPrefix} style={primaryStyle}>{busy?'Формирование…':'Сформировать Excel'}</button></div>
      </div>
    </form>
    {showRegistry&&<div style={{borderTop:'1px solid #ddd',marginTop:16,paddingTop:12}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong>Последние 25 актов</strong><button type="button" onClick={refreshRegistry} disabled={registryLoading} style={secondaryStyle}>Обновить</button></div>
      {registryLoading?<p>Загрузка…</p>:registryError?<ErrorText error={registryError}/>:registry.length===0?<p>Реестр пока пуст.</p>:<div style={{maxHeight:230,overflow:'auto'}}><table style={{borderCollapse:'collapse',width:'100%',fontSize:12}}><thead><tr><th style={{textAlign:'left'}}>Номер</th><th style={{textAlign:'left'}}>Объект</th><th style={{textAlign:'left'}}>Инспектор</th><th>Кол-во</th></tr></thead><tbody>{registry.map(r=><tr key={r.id} style={{borderTop:'1px solid #ddd'}}><td style={{padding:'6px 3px'}}>{r.number}</td><td>{r.objectTitle}</td><td>{r.inspectorFio}</td><td style={{textAlign:'center'}}>{r.count}</td></tr>)}</tbody></table></div>}
    </div>}
  </ModalFrame>;
}
