import { useState, useRef } from 'react';
import { isReplacementSource, isReplacementTarget, canIncludeReplacementLegacy, replacementCandidates, isLegacyRemarkFor } from '../utils/inspectorUtils';
import { prepareAccountReplacement, executeAccountReplacement } from '../services/remarkAdmin';
import ModalFrame,{Field,ErrorText,inputStyle,formStyle,actionsStyle,primaryStyle,secondaryStyle,rowStyle} from './ModalFrame';

export default function AccountReplacementModal({owners,remarks,managerFio,onRefresh,onClose}) {
  const [fromKey,setFromKey]=useState(''),[toKey,setToKey]=useState(''),[includeLegacy,setIncludeLegacy]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null),[progress,setProgress]=useState(null);
  const lock=useRef(false);
  const sources=owners.filter(isReplacementSource);
  const source=sources.find(o=>o.key===fromKey);
  const targets=owners.filter(o=>isReplacementTarget(source,o));
  const target=targets.find(o=>o.key===toKey);
  const legacyCount=source?remarks.filter(r=>isLegacyRemarkFor(r,source)).length:0;
  const legacyAllowed=canIncludeReplacementLegacy(source,target,owners);
  const candidates=replacementCandidates(remarks,source,includeLegacy&&legacyAllowed);
  const unresolved=candidates.filter(r=>r.status==='unresolved').length;
  const resolved=candidates.filter(r=>r.status==='resolved').length;
  const clearResult=()=>{setResult(null);setError('');setProgress(null);};
  const chooseSource=key=>{
    setFromKey(key);setIncludeLegacy(false);clearResult();
    const old=sources.find(o=>o.key===key),choices=owners.filter(o=>isReplacementTarget(old,o));
    setToKey(choices.length===1?choices[0].key:'');
  };
  const submit=async e=>{
    e.preventDefault();if(lock.current)return;clearResult();lock.current=true;setBusy(true);
    try {
      const plan=await prepareAccountReplacement(fromKey,toKey,includeLegacy&&legacyAllowed);
      if(!plan.items.length){setResult({moved:0,skipped:0,remaining:0});await onRefresh();return;}
      if(!window.confirm(`Привязать ${plan.items.length} замечаний (${plan.unresolved} неустранённых, ${plan.resolved} устранённых${plan.legacy?', из них без UID: '+plan.legacy:''}) сотрудника «${plan.source.fio}» к рабочей записи?\nСтарый UID: ${plan.source.uid}\nНовый UID: ${plan.target.uid}\nПродолжать только если это один и тот же человек. Замечания и акты не будут удалены.`))return;
      const outcome=await executeAccountReplacement(plan,managerFio,setProgress);
      setResult(outcome);
      if(outcome.error)setError(`Замена остановлена: ${outcome.error}. Уже перенесённые замечания сохранены. Повторный запуск обработает оставшиеся.`);
      await onRefresh();
      if(!outcome.error){setFromKey('');setToKey('');setIncludeLegacy(false);}
    }catch(e){setError(e.message);}finally{lock.current=false;setBusy(false);}
  };
  return <ModalFrame title="Замена учётной записи сотрудника" width={720}>
    <form onSubmit={submit} style={formStyle}>
      <div style={{fontSize:13,color:'#555'}}>Используйте только при создании нового аккаунта для того же сотрудника. Перепривязываются существующие замечания по всем объектам, включая устранённые. Сами записи и выпущенные акты остаются на месте.</div>
      <div style={rowStyle}>
        <Field label="Старый удалённый профиль"><select required disabled={busy} value={fromKey} onChange={e=>chooseSource(e.target.value)} style={inputStyle}><option value="" disabled>Выберите старую запись</option>{sources.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></Field>
        <Field label="Новая рабочая запись"><select required disabled={busy||!source} value={toKey} onChange={e=>{setToKey(e.target.value);setIncludeLegacy(false);clearResult();}} style={inputStyle}><option value="" disabled>Выберите рабочую запись</option>{targets.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></Field>
      </div>
      {!sources.length&&<div style={{padding:10,background:'#e8f5e9',borderRadius:4}}>Старых удалённых профилей с замечаниями больше нет.</div>}
      {source&&!targets.length&&<ErrorText error="Не найден действующий профиль с таким же ФИО. Проверьте документ нового пользователя в users."/>}
      {source&&legacyCount>0&&<div style={{padding:10,background:'#fff8e1',borderRadius:4,fontSize:13}}>
        {legacyAllowed?<label style={{display:'flex',gap:8,alignItems:'flex-start'}}><input type="checkbox" checked={includeLegacy} disabled={busy} onChange={e=>{setIncludeLegacy(e.target.checked);clearResult();}}/><span>Включить также {legacyCount} замечаний без UID с тем же ФИО. Отметьте только если уверены, что они принадлежат этому сотруднику.</span></label>:<span>Есть записи без UID с таким ФИО: {legacyCount}. Пока их принадлежность неоднозначна, они не будут перенесены автоматически.</span>}
      </div>}
      <div style={{padding:12,background:'#f3f5f7',borderRadius:4,fontSize:14}}>Будет перепривязано: <b>{source?candidates.length:'—'}</b><br/>Не устранено: {unresolved} · Устранено: {resolved}{candidates.length-unresolved-resolved>0?' · Другие статусы: '+(candidates.length-unresolved-resolved):''}</div>
      {busy&&progress&&<div aria-live="polite">Обработано {progress.processed} из {progress.total}</div>}
      {result&&<div role="status" style={{padding:10,background:result.error?'#fff3e0':'#e8f5e9',borderRadius:4,fontSize:14}}>Перепривязано: <b>{result.moved}</b>. Пропущено: {result.skipped}.{result.remaining?' Осталось: '+result.remaining+'.':''}</div>}
      <ErrorText error={error}/>
      <div style={actionsStyle}><button type="button" disabled={busy} onClick={onClose} style={secondaryStyle}>Закрыть</button><button type="submit" disabled={busy||!source||!target||!candidates.length} style={primaryStyle}>{busy?'Перепривязка…':'Перепривязать всю историю'}</button></div>
    </form>
  </ModalFrame>;
}
