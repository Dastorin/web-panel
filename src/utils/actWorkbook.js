import { ACT_TEMPLATE } from './actTemplateData.js';
import { isActPrefix } from './objectActCodes.js';

const encoder = new TextEncoder();
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const escapeXml = value => String(value ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');

export const dateParts = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) throw new Error('Некорректная дата акта.');
  const [,y,m,d] = match;
  const time = Date.UTC(Number(y), Number(m)-1,Number(d));
  if (new Date(time).toISOString().slice(0,10) !== value) throw new Error('Некорректная дата акта.');
  return { year:y, month:months[Number(m)-1], day:String(Number(d)), display:`${d}.${m}.${y}`, serial:(time-Date.UTC(1899,11,30))/86400000 };
};
export const actNumber = (sequence, date, prefix) => {
  if (!isActPrefix(prefix)) throw new Error('Некорректный префикс акта.');
  if (!Number.isSafeInteger(sequence) || sequence<1) throw new Error('Некорректный номер акта.');
  return `№${prefix}_${sequence} от ${dateParts(date).display}`;
};

// Wrap at conservative widths from the supplied 12 pt merged columns. Do not lose data.
const wrapLines = (value, width) => {
  const lines = [];
  for (const paragraph of String(value ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    let line = '';
    for (let word of paragraph.trim().split(/\s+/).filter(Boolean)) {
      while (word.length > width) {
        if (line) { lines.push(line); line = ''; }
        lines.push(word.slice(0,width)); word=word.slice(width);
      }
      if (line && line.length + word.length + 1 > width) { lines.push(line); line=''; }
      line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
  }
  return lines;
};

export const makeActDetailRows = remarks => remarks.flatMap((remark, i) => {
  const description = wrapLines(remark.description || 'Описание не указано', 57);
  const location = wrapLines(remark.locationPrefix || 'Место не указано', 25);
  const parts = Math.max(1, Math.ceil(description.length/18), Math.ceil(location.length/18));
  return Array.from({length:parts}, (_,n) => {
    const text = description.slice(n*18,(n+1)*18).join('\n');
    const place = location.slice(n*18,(n+1)*18).join('\n');
    const height = Math.min(390, Math.max(30, Math.max(text.split('\n').length,place.split('\n').length)*15+6));
    return { n:n===0 ? i+1 : '', text, place, height };
  });
});

const cellXml = (col,row,style,value) => {
  const attrs = `r="${col}${row}" s="${style}"`;
  if (value === undefined || value === null || value === '') return `<c ${attrs}/>`;
  if (typeof value === 'number') return `<c ${attrs} t="n"><v>${value}</v></c>`;
  return `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
};
const rowXml = (row, index, overrides={}, height=row.h) => {
  const cells=row.cells.map(([col,style,value]) => {
    const override=overrides[col]; return cellXml(col,index,override?.style ?? style,override ? override.value : value);
  });
  // In case a new output cell was not explicitly present in an originally blank row.
  for(const [col,override] of Object.entries(overrides)) if(!row.cells.some(c=>c[0]===col)) cells.push(cellXml(col,index,override.style ?? 10,override.value));
  return `<row r="${index}" spans="1:92"${height ? ` ht="${height}" customHeight="1"` : ''}>${cells.join('')}</row>`;
};
const entry = (value, style) => ({value,style});

// Generate the supplied form, using only static template layout and current report data.
export const buildActParts = ({ sequence, date, prefix, deadline, objectTitle, issuerFio, recipientFio, recipientPosition, remarks }, logoBytes) => {
  if (!Number.isSafeInteger(sequence) || sequence<1) throw new Error('Некорректный номер акта.');
  if (!remarks.length) throw new Error('Нет неустранённых замечаний для акта.');
  const issue=dateParts(date), due=dateParts(deadline), number=actNumber(sequence,date,prefix);
  const details=makeActDetailRows(remarks); const shift=details.length-3; const endRow=37+shift;
  if (endRow>1048576) throw new Error('Акт превышает размер листа Excel.');
  const rows=[];
  const overridesByRow={
    4:{C:entry(issue.day),H:entry(issue.month),V:entry(`${issue.year} г.`),BL:entry(number)},
    8:{N:entry(issue.day),S:entry(issue.month),AG:entry(issue.year),AS:entry(issue.day),AX:entry(issue.month),BL:entry(issue.year)},
    10:{A:entry(objectTitle)},16:{A:entry(`Количество несоответствий: ${remarks.length}`,10)},
    23:{AE:entry(remarks.length===1 ? '1' : `1–${remarks.length}`)},
    25:{U:entry(due.day),Z:entry(due.month),AN:entry(`${due.year} г.`)},
    33:{A:entry('Замечания выдал: Инженер СК АО «ЛОМО»'),BJ:entry(issuerFio),CD:entry(issue.serial)},
    35:{A:entry(`Замечания получил: ${recipientPosition || ''}`),BJ:entry(recipientFio),CD:entry(issue.serial)},
  };
  const templateDetail=ACT_TEMPLATE.rows.find(row=>row.r===18);
  for (const row of ACT_TEMPLATE.rows) {
    if(row.r===18) {
      details.forEach((detail,i)=>rows.push(rowXml(templateDetail,17+i,{A:entry(detail.n),F:entry(detail.text),BL:entry(detail.place)},detail.height)));
    } else {
      const index=row.r>=20 ? row.r+shift : row.r;
      const adjustedHeight=row.r===10 ? Math.min(390,Math.max(33.6,wrapLines(objectTitle,90).length*17+10)) : row.r===16 ? 20 : row.r===32 ? 10 : row.r===37 ? 8 : row.h;
      rows.push(rowXml(row,index,overridesByRow[row.r],adjustedHeight));
    }
  }
  const merges=ACT_TEMPLATE.merges.map(ref=>ref.replace(/([A-Z]+)(\d+)/g,(_,col,r)=>col+(Number(r)>=20?Number(r)+shift:Number(r))));
  for(let i=0;i<details.length;i++){const r=17+i;merges.push(`A${r}:E${r}`,`F${r}:BK${r}`,`BL${r}:CN${r}`);}
  const sheet=`${xml}<worksheet xmlns="${NS}" xmlns:r="${REL}" xmlns:x14ac="http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:CN${endRow}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews>${ACT_TEMPLATE.sheetFormat}${ACT_TEMPLATE.cols}<sheetData>${rows.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells><pageMargins left="0.5905511811" right="0.1968503937" top="0.74" bottom="0.1968503937" header="0.1968503937" footer="0"/><pageSetup paperSize="9" fitToWidth="1" fitToHeight="0" orientation="portrait"/><headerFooter differentFirst="1" alignWithMargins="0"><oddFooter>Страница &amp;P из &amp;N</oddFooter><firstHeader>&amp;L&amp;G</firstHeader><firstFooter>Страница &amp;P из &amp;N</firstFooter></headerFooter><legacyDrawingHF r:id="rId2"/></worksheet>`;
  const rels = list => `${xml}<Relationships xmlns="${PKG}">${list.map(([id,type,target])=>`<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;
  const contents=`${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`;
  return {
    '[Content_Types].xml':contents,
    '_rels/.rels':rels([['rId1','officeDocument','xl/workbook.xml']]),
    'xl/workbook.xml':`${xml}<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets><sheet name="1" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">'1'!$A$1:$CN$${endRow}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'1'!$12:$15</definedName></definedNames><calcPr calcMode="autoNoTable" iterate="1" iterateCount="100" iterateDelta="0.001"/></workbook>`,
    'xl/_rels/workbook.xml.rels':rels([['rId1','worksheet','worksheets/sheet1.xml'],['rId2','theme','theme/theme1.xml'],['rId3','styles','styles.xml']]),
    'xl/worksheets/sheet1.xml':sheet,
    'xl/styles.xml':ACT_TEMPLATE.styles,
    'xl/theme/theme1.xml':ACT_TEMPLATE.theme,
    'xl/worksheets/_rels/sheet1.xml.rels':rels([['rId2','vmlDrawing','../drawings/vmlDrawing1.vml']]),
    'xl/drawings/vmlDrawing1.vml':ACT_TEMPLATE.vml,
    'xl/drawings/_rels/vmlDrawing1.vml.rels':rels([['rId1','image','../media/image1.jpeg']]),
    'xl/media/image1.jpeg':logoBytes,
  };
};

// Small ZIP (store method) encoder for OOXML: no dependencies or private template data.
const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1 ? 0xedb88320^(c>>>1) : c>>>1;return c>>>0;});
const crc32=bytes=>{let c=0xffffffff;for(const byte of bytes)c=crcTable[(c^byte)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const header=(size)=>{const bytes=new Uint8Array(size);return {bytes,view:new DataView(bytes.buffer)};};
export const makeZip = parts => {
  const local=[], central=[];let offset=0, directorySize=0;
  for(const [filename,content] of Object.entries(parts)) {
    const name=encoder.encode(filename);const data=typeof content==='string'?encoder.encode(content):new Uint8Array(content);const crc=crc32(data);
    const l=header(30);l.view.setUint32(0,0x04034b50,true);l.view.setUint16(4,20,true);l.view.setUint16(6,0x800,true);l.view.setUint16(12,33,true);l.view.setUint32(14,crc,true);l.view.setUint32(18,data.length,true);l.view.setUint32(22,data.length,true);l.view.setUint16(26,name.length,true);
    const c=header(46);c.view.setUint32(0,0x02014b50,true);c.view.setUint16(4,20,true);c.view.setUint16(6,20,true);c.view.setUint16(8,0x800,true);c.view.setUint16(14,33,true);c.view.setUint32(16,crc,true);c.view.setUint32(20,data.length,true);c.view.setUint32(24,data.length,true);c.view.setUint16(28,name.length,true);c.view.setUint32(42,offset,true);
    local.push(l.bytes,name,data);central.push(c.bytes,name);offset+=30+name.length+data.length;directorySize+=46+name.length;
  }
  const end=header(22);end.view.setUint32(0,0x06054b50,true);end.view.setUint16(8,Object.keys(parts).length,true);end.view.setUint16(10,Object.keys(parts).length,true);end.view.setUint32(12,directorySize,true);end.view.setUint32(16,offset,true);
  const result=new Uint8Array(offset+directorySize+22);let cursor=0;for(const bytes of [...local,...central,end.bytes]){result.set(bytes,cursor);cursor+=bytes.length;}return result;
};
export const buildActWorkbook=(params,logoBytes)=>makeZip(buildActParts(params,logoBytes));
export const downloadAct = (bytes, filename) => {
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60_000);
};
