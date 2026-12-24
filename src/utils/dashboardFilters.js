// Only display preferences are persisted locally; no remarks or credentials.
const ALL = 'all';
const STATUSES = new Set([ALL, 'unresolved', 'resolved']);

export function dashboardFilterStorageKey(projectId, uid) {
  return projectId && uid
    ? 'vdn-lomo:web:filters:v1:' + JSON.stringify([projectId, uid])
    : null;
}

export function normalizeDashboardFilters(value) {
  return {
    objectId: typeof value?.objectId === 'string' && value.objectId.trim() ? value.objectId : ALL,
    status: STATUSES.has(value?.status) ? value.status : ALL,
  };
}

export function readDashboardFilters(key, storage) {
  try {
    if (key) return normalizeDashboardFilters(JSON.parse((storage ?? globalThis.localStorage).getItem(key)));
  } catch {
    // Invalid settings, blocked storage or unavailable browser storage.
  }
  return normalizeDashboardFilters(null);
}

export function writeDashboardFilters(key, value, storage) {
  try {
    if (!key) return false;
    (storage ?? globalThis.localStorage).setItem(key, JSON.stringify(normalizeDashboardFilters(value)));
    return true;
  } catch {
    return false;
  }
}

// Call only after a successful server response, never against the initial [].
export function reconcileDashboardFilters(value, objects) {
  const filters = normalizeDashboardFilters(value);
  if (filters.objectId !== ALL && !objects.some(o => o.id === filters.objectId)) {
    return { filters: { ...filters, objectId: ALL }, objectMissing: true };
  }
  return { filters, objectMissing: false };
}

// The "All objects" view is not a selection of an actual object.
// Require a deliberate choice rather than silently using objects[0].
export function initialFormObjectId(filterObject, objects) {
  return filterObject !== ALL && objects.some(o => o.id === filterObject) ? filterObject : '';
}
