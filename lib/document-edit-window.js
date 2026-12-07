'use strict';
// Seven elapsed 24-hour days from the original document's issuance, not seven
// business days. A correction does not reset this clock.
const EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
function documentEditExpiry(baseAt) {
  const stamp = Date.parse(baseAt || '');
  return Number.isFinite(stamp) ? new Date(stamp + EDIT_WINDOW_MS).toISOString() : null;
}
function withinDocumentEditWindow(baseAt, now = Date.now()) {
  const expiresAt = documentEditExpiry(baseAt);
  return expiresAt !== null && now <= Date.parse(expiresAt);
}
module.exports = { EDIT_WINDOW_MS, documentEditExpiry, withinDocumentEditWindow };
