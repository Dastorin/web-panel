import { useState, useRef } from 'react';
import { draftChanged, sameFieldValue } from '../utils/remarkLiveEdits';

// When idle, render the latest server value. While focused or after a failed
// save, keep a local draft and the exact field value that editing started from.
export default function LiveFieldEditor({label,value,rawValue,type='text',multiline=false,placeholder,style,disabled,required=false,onSave,onActivity}) {
  const [session,setSession]=useState(null);
  const ref=useRef(null);
  const lock=useRef(false);
  const cancelBlur=useRef(false);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const replace=next=>{ref.current=next;setSession(next);};
  const reset=()=>{
    replace(null);setFailed(false);onActivity(false);
  };
  const begin=()=>{
    if(disabled||ref.current||lock.current)return;
    replace({base:value,expected:rawValue,draft:value});
    onActivity(true);
  };
  const change=e=>{
    const draft=e.target.value;
    const prev=ref.current || {base:value,expected:rawValue,draft:value};
    if(!ref.current)onActivity(true);
    replace({...prev,draft});setFailed(false);
  };
  const commit=async()=>{
    if(cancelBlur.current){cancelBlur.current=false;return;}
    const current=ref.current;
    if(!current||lock.current)return;
    if(!draftChanged(current.draft,current.base)){reset();return;}
    if(disabled||(required&&!current.draft)){setFailed(true);return;}
    lock.current=true;setBusy(true);
    try {
      if(await onSave(current.draft,current.expected)) reset();
      else setFailed(true);
    } catch {setFailed(true);}
    finally{lock.current=false;setBusy(false);}
  };
  const different=!!session&&!sameFieldValue(rawValue,session.expected);
  const props={
    'aria-label':label, value:session?.draft??value, placeholder, style,
    onFocus:begin,onChange:change,onBlur:commit,readOnly:disabled||busy,
    onKeyDown:e=>{
      if(e.key==='Escape'){e.preventDefault();cancelBlur.current=true;reset();e.currentTarget.blur();}
      else if(e.key==='Enter'&&!multiline){e.preventDefault();e.currentTarget.blur();}
    }
  };
  return <>
    {multiline?<textarea {...props}/>:<input {...props} type={type}/>}
    {busy&&<div style={{fontSize:11,color:'#666'}}>Сохранение…</div>}
    {session&&(failed||different)&&<div role="status" style={{fontSize:11,color:'#a65000',overflowWrap:'anywhere'}}>
      {different?'Поле изменилось на сервере. Текущий черновик не перезаписывает новые данные.':'Правка не сохранена.'}
      {different&&<div>На сервере: {value||'—'}</div>}
      <div style={{display:'flex',gap:4,flexWrap:'wrap',marginTop:4}}>
        {failed&&!different&&<button type="button" disabled={disabled||busy} onMouseDown={e=>e.preventDefault()} onClick={commit}>Повторить</button>}
        <button type="button" disabled={busy} onMouseDown={e=>e.preventDefault()} onClick={reset}>Сбросить черновик</button>
      </div>
    </div>}
  </>;
}
