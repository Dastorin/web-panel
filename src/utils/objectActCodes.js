// Codes are persisted in the existing objects documents; never infer a prefix at issuance.
const INITIAL_CODES = {
  'КОРПУС МСК': ['МСК', 'ИНЖ'],
  'КОРПУС 109': ['109', 'РОТ'],
  'КОРПУС 134': ['134', 'РОТ'],
  'КОРПУС 197': ['197', 'РОТ'],
  'КОРПУС 198': ['198', 'ИНЖ'],
  'КОРПУС СВО': ['СВО', 'РОТ'],
  'ТЕСТ': ['ТСТ', 'ИНЖ'],
};
const CODE_RE = /^[А-ЯЁA-Z0-9]{3}$/;
const PREFIX_RE = /^[А-ЯЁA-Z0-9]{3}-[А-ЯЁA-Z0-9]{3}$/;
export const normalizeActCode = value => String(value ?? '').trim().toUpperCase();
export const isActCode = value => typeof value === 'string' && value.length === 3 && CODE_RE.test(value);
export const isActPrefix = value => typeof value === 'string' && value.length === 7 && PREFIX_RE.test(value);

export const requireActCodes = (objectCode, contractorCode) => {
  const actObjectCode = normalizeActCode(objectCode);
  const actContractorCode = normalizeActCode(contractorCode);
  if (!isActCode(actObjectCode) || !isActCode(actContractorCode)) {
    throw new Error('В каждом обозначении должно быть ровно 3 заглавные буквы или цифры, без пробелов.');
  }
  return { actObjectCode, actContractorCode };
};
export const objectActPrefix = object => {
  if (!isActCode(object?.actObjectCode) || !isActCode(object?.actContractorCode)) return '';
  return `${object.actContractorCode}-${object.actObjectCode}`;
};

// Exact normalized names only. Do not silently overwrite configured codes.
export const suggestObjectActCodes = object => {
  const name=String(object?.name ?? '').trim().replace(/\s+/g,' ').toUpperCase();
  const defaults=Object.hasOwn(INITIAL_CODES,name)?INITIAL_CODES[name]:['',''];
  return {
    actObjectCode:object?.actObjectCode == null || object.actObjectCode === '' ? defaults[0] : String(object.actObjectCode),
    actContractorCode:object?.actContractorCode == null || object.actContractorCode === '' ? defaults[1] : String(object.actContractorCode),
  };
};
export const collectObjectCodeChanges = (objects,drafts) => {
  return objects.flatMap(object => {
    const draft=drafts[object.id];
    if (!draft) return [];
    const beforeObject=object.actObjectCode ?? '';
    const beforeContractor=object.actContractorCode ?? '';
    if (draft.actObjectCode === beforeObject && draft.actContractorCode === beforeContractor) return [];
    try {
      const codes=requireActCodes(draft.actObjectCode,draft.actContractorCode);
      if (codes.actObjectCode===beforeObject && codes.actContractorCode===beforeContractor) return [];
      return [{ id:object.id,name:object.name,beforeObject,beforeContractor,...codes }];
    } catch (error) {
      throw new Error(`${object.name}: ${error.message}`);
    }
  });
};

// Existing INZH-MSK document is retained exactly as it is. This is the only
// exceptional ID; new counters use their exact display prefix.
export const LEGACY_ACT_PREFIX = 'ИНЖ-МСК';
export const LEGACY_COUNTER_ID = 'INZH-MSK';
export const counterIdForPrefix = prefix => {
  if (!isActPrefix(prefix)) throw new Error('Некорректный префикс акта.');
  return prefix===LEGACY_ACT_PREFIX ? LEGACY_COUNTER_ID : prefix;
};
export const firstActNumber = prefix => {
  if (!isActPrefix(prefix)) throw new Error('Некорректный префикс акта.');
  return prefix===LEGACY_ACT_PREFIX ? 12 : 1;
};
