import RemarkRow from './RemarkRow';
import { canRepeatRemark } from '../utils/remarkUtils';

export default function RemarksTable({ remarks, parentIds, owners, inspectors, onAssignInspector, onUpdate, onDelete, onRepeat }) {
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
          {remarks.map(r => (
            <RemarkRow 
              key={r.id} 
              remark={r}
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
      {remarks.length === 0 && (
        <p style={{ textAlign: 'center', marginTop: 20 }}>Замечаний не найдено.</p>
      )}
    </div>
  );
}