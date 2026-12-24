import { useState, useEffect, useRef } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { DASHBOARD_COLLECTIONS, initialLiveState, applyLiveSnapshot, liveSummary, subscribeDashboard } from '../utils/dashboardLive';

export default function useDashboardLive() {
  const [state,setState] = useState(initialLiveState);
  const stateRef = useRef(state);
  const [generation,setGeneration] = useState(0);
  const [online,setOnline] = useState(()=>navigator.onLine);
  const onlineRef = useRef(online);
  useEffect(()=>{
    const update=()=>{ onlineRef.current=navigator.onLine; setOnline(navigator.onLine); };
    window.addEventListener('online',update);
    window.addEventListener('offline',update);
    update();
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  useEffect(()=>{
    const publish=next=>{stateRef.current=next;setState(next);};
    return subscribeDashboard(
      (name,next,error)=>onSnapshot(collection(db,name),{includeMetadataChanges:true},next,error),
      (name,snapshot)=>publish({...stateRef.current,[name]:applyLiveSnapshot(stateRef.current[name],name,snapshot)}),
      (name,error)=>publish({...stateRef.current,[name]:{...stateRef.current[name],status:'error',error:error.message||String(error)}}),
    );
  },[generation]);
  const retry=()=>{
    // Only the explicit retry button reconnects after a terminal listener error.
    if (!liveSummary(stateRef.current,onlineRef.current).errors.length) return;
    const next=Object.fromEntries(DASHBOARD_COLLECTIONS.map(name=>[name,
      {...stateRef.current[name],status:'connecting',error:''}]));
    stateRef.current=next;setState(next);setGeneration(n=>n+1);
  };
  return {state, ...liveSummary(state,online), retry,
    isCurrent:uid=>{
      const profile=stateRef.current.users.rows.find(u=>u.id===uid);
      return auth.currentUser?.uid===uid&&liveSummary(stateRef.current,onlineRef.current && navigator.onLine).current
        &&profile?.role==='manager'&&profile.active!==false;
    }};
}
