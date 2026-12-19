import * as XLSX from 'xlsx-js-style';

const formatDate = (timestamp) => {
  if (!timestamp) return '';
  const date = timestamp.toDate();
  return date.toLocaleDateString('ru-RU');
};

// --- СТИЛИ ---
const thinBorder = {
  top: { style: 'thin', color: { rgb: '000000' } },
  bottom: { style: 'thin', color: { rgb: '000000' } },
  left: { style: 'thin', color: { rgb: '000000' } },
  right: { style: 'thin', color: { rgb: '000000' } }
};

const headerStyle = {
  font: { bold: true, color: { rgb: '000000' }, size: 11 },
  fill: { fgColor: { rgb: 'E0E0E0' } }, // Светло-серый фон шапки
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: thinBorder
};

const cellStyleCenter = {
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: thinBorder
};

const cellStyleLeft = {
  alignment: { horizontal: 'left', vertical: 'center', wrapText: true },
  border: thinBorder
};

export const generateExcel = (objects, allRemarks, fileName) => {
  const workbook = XLSX.utils.book_new();

  // ==========================================
  // 1. ФОРМИРУЕМ ЛИСТ "СВОД"
  // ==========================================
  const summaryHeaders = [
    'Объект',
    'Общее количество дефектов',
    'Количество неустраненных дефектов',
    'Количество устраненных дефектов',
    'Количество неустраненных замечаний, препятствующих вводу в эксплуатацию',
    'Количество неустраненных замечаний, не препятствующих вводу в эксплуатацию'
  ];

  const summaryData = [summaryHeaders];
  let totalAll = 0, totalUnresolved = 0, totalResolved = 0, totalBlocking = 0, totalNonBlocking = 0;

  objects.forEach(obj => {
    const objRemarks = allRemarks.filter(r => r.objectId === obj.id);
    
    const total = objRemarks.length;
    const unresolved = objRemarks.filter(r => r.status === 'unresolved').length;
    const resolved = objRemarks.filter(r => r.status === 'resolved').length;
    const blocking = objRemarks.filter(r => r.status === 'unresolved' && r.category === 'blocking').length;
    const nonBlocking = objRemarks.filter(r => r.status === 'unresolved' && r.category === 'non_blocking').length;

    totalAll += total;
    totalUnresolved += unresolved;
    totalResolved += resolved;
    totalBlocking += blocking;
    totalNonBlocking += nonBlocking;

    summaryData.push([obj.name, total, unresolved, resolved, blocking, nonBlocking]);
  });

  summaryData.push(['ИТОГО', totalAll, totalUnresolved, totalResolved, totalBlocking, totalNonBlocking]);

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
  
  // Стили для Свода
  summarySheet['!cols'] = [
    { wch: 25 }, { wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 25 }, { wch: 25 }
  ];
  
  // Применяем стили к Своду
  for (let r = 0; r < summaryData.length; r++) {
    for (let c = 0; c < summaryHeaders.length; c++) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (!summarySheet[cellRef]) continue;
      
      if (r === 0) {
        summarySheet[cellRef].s = headerStyle; // Шапка
      } else if (r === summaryData.length - 1) {
        summarySheet[cellRef].s = { ...cellStyleCenter, font: { bold: true } }; // ИТОГО жирным
      } else {
        summarySheet[cellRef].s = c === 0 ? cellStyleLeft : cellStyleCenter; // Данные
      }
    }
  }
  summarySheet['!rows'] = [{ hpt: 45 }]; // Высота шапки

  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Свод');


  // ==========================================
  // 2. ФОРМИРУЕМ ЛИСТЫ ОБЪЕКТОВ
  // ==========================================
  const objectHeaders = [
    'Влияние на ввод в эксплуатацию',
    'Описание дефекта/недоделки',
    'Дата выдачи замечания',
    'Замечание выдал ФИО',
    'Отметка АО "ЛОМО" об устранении дефекта/недоделки',
    'Срок устранения дефекта/недоделки',
    'Дата устранения дефекта/недоделки',
    'Номер и дата письма о направлении замечания'
  ];

  objects.forEach(obj => {
    const objRemarks = allRemarks
      .filter(r => r.objectId === obj.id)
      .sort((a, b) => a.issueDate.toMillis() - b.issueDate.toMillis());

    const sheetData = [objectHeaders];

    objRemarks.forEach(r => {
      const fullDescription = r.locationPrefix
        ? `${r.locationPrefix}. ${r.description}`
        : r.description;

      sheetData.push([
        r.category === 'blocking' ? 'Замечания, препятствующие вводу в эксплуатацию' : 'Замечания, не препятствующие вводу в эксплуатацию',
        fullDescription,
        formatDate(r.issueDate),
        r.inspectorFio,
        r.status === 'resolved' ? 'устранено' : '',
        formatDate(r.deadline),
        formatDate(r.resolvedAt),
        r.letterNumberDate || ''
      ]);
    });

    const sheet = XLSX.utils.aoa_to_sheet(sheetData);

    // Ширина колонок
    sheet['!cols'] = [
      { wch: 35 }, // Влияние
      { wch: 60 }, // Описание
      { wch: 15 }, // Дата выдачи
      { wch: 20 }, // Инспектор
      { wch: 20 }, // Отметка
      { wch: 15 }, // Срок
      { wch: 15 }, // Дата устранения
      { wch: 35 }  // Номер письма
    ];

    // Применяем стили к листу объекта
    for (let r = 0; r < sheetData.length; r++) {
      for (let c = 0; c < objectHeaders.length; c++) {
        const cellRef = XLSX.utils.encode_cell({ r, c });
        if (!sheet[cellRef]) continue;

        if (r === 0) {
          sheet[cellRef].s = headerStyle; // Шапка
        } else {
          // Данные: 0 (Влияние) и 1 (Описание) - выравниваем по левому краю и переносим
          // Остальные (даты, ФИО, статус) - по центру
          sheet[cellRef].s = (c === 0 || c === 1) ? cellStyleLeft : cellStyleCenter;
        }
      }
    }
    sheet['!rows'] = [{ hpt: 45 }]; // Высота шапки

    const sheetName = obj.name.substring(0, 31).replace(/[\\\/\?\*\[\]:]/g, ''); 
    XLSX.utils.book_append_sheet(workbook, sheet, sheetName);
  });

  XLSX.writeFile(workbook, `${fileName}.xlsx`);
};