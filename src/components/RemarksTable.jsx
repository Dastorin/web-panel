import { useState } from 'react';
import RemarkRow from './RemarkRow';
import { updateDraftRows, selectVisibleDraftRows } from '../utils/remarkLiveEdits';
import { canRepeatRemark } from '../utils/remarkUtils';

export default function RemarksTable({ remarks, parentIds, owners, inspectors, onAssignInspector, onUpdate, onDelete, onRepeat, allRemarks, disabled }) {
  // While a row contains an active/failed draft, do not unmount it if the
  // server changes its status or even deletes it. A deleted row is read-only.
  const [pinned,setPinned]=useState(()=>new Map());
  const onDraftActivity=(row,field,active)=>setPinned(previous=>updateDraftRows(previous,row,field,active));
  const {visible,matching,existing}=selectVisibleDraftRows(allRemarks,remarks,pinned);

  return (
    <div style={{ maxHeight: '65vh', overflowY: 'auto', border: '1px solid #ccc', borderRadius: 4 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead style={{ position: 'sticky', top: 0, zIndex: 10, background: '#e0e0e0' }}>
          <tr style={{ textAlign: 'left' }}>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0' }}>Объект</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0', width: '120px' }}>Влияние</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0', width: '30%' }}>Описание</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0' }}>Дата выдачи</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0' }}>Инспектор</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0' }}>Статус</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0' }}>Дедлайн</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0' }}>Дата устранения</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0' }}>Номер письма</th>
            <th style={{ padding: 10, border: '1px solid #ccc', background: '#e0e0e0', textAlign: 'center' }}>Действия</th>
          </tr>
        </thead>
        <tbody>
          {visible.map(r => (
            <RemarkRow 
              key={r.id} 
              remark={r}
              disabled={disabled}
              deleted={!existing.has(r.id)}
              outsideFilter={!matching.has(r.id)}
              onDraftActivity={onDraftActivity}
              canRepeat={canRepeatRemark(r, parentIds)}
              owners={owners}
              inspectors={inspectors}
              onAssignInspector={onAssignInspector}
              onUpdate={onUpdate} 
              onDelete={onDelete} 
              onRepeat={onRepeat} 
            />
          ))}
        </tbody>
      </table>
      {visible.length === 0 && (
        <p style={{ textAlign: 'center', marginTop: 20 }}>Замечаний не найдено.</p>
      )}
    </div>
  );
}