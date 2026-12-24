// One listener per collection, independent of UI filters. Only confirmed server
// snapshots replace rows; metadata events distinguish stale data and pending writes.
export const DASHBOARD_COLLECTIONS = ['objects', 'remarks', 'users'];
export const initialLiveState = () => Object.fromEntries(DASHBOARD_COLLECTIONS.map(name => [
  name, { rows: [], confirmed: false, status: 'connecting', error: '' },
]));
export const snapshotRows = (name, snapshot) => {
  const rows = snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
  if (name === 'objects') rows.sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));
  if (name === 'remarks') rows.sort((a,b)=>(b.issueDate?.toMillis?.()||0)-(a.issueDate?.toMillis?.()||0));
  return rows;
};
export function applyLiveSnapshot(previous, name, snapshot) {
  const { fromCache, hasPendingWrites } = snapshot.metadata;
  if (fromCache || hasPendingWrites) {
    return { ...previous, status: fromCache ? 'cache' : 'pending', error: '' };
  }
  return { rows: snapshotRows(name,snapshot), confirmed: true, status: 'live', error: '' };
}
export function liveSummary(state, online = true) {
  const entries = DASHBOARD_COLLECTIONS.map(name => state[name]);
  const ready = entries.every(e=>e.confirmed);
  const errors = DASHBOARD_COLLECTIONS.filter(name=>state[name].status==='error')
    .map(name=>name+': '+state[name].error);
  const current = online && ready && entries.every(e=>e.status==='live');
  return { ready, current, errors, pending: entries.some(e=>e.status==='pending'),
    stale: !online || entries.some(e=>e.status==='cache') };
}

// Independent of React and Firebase for lifecycle testing. Guard callbacks,
// including those already queued at cleanup; terminal error is not polled.
export function subscribeDashboard(attach, onSnapshot, onError) {
  let active = true;
  const unsubscribers = [];
  for (const name of DASHBOARD_COLLECTIONS) {
    try {
      const unsub = attach(name,
        snapshot => { if (active) onSnapshot(name,snapshot); },
        error => { if (active) onError(name,error); });
      unsubscribers.push(unsub);
    } catch (error) {
      if (active) onError(name,error);
    }
  }
  return () => {
    if (!active) return;
    active = false;
    unsubscribers.forEach(unsub=>unsub());
  };
}
