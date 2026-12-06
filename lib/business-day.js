'use strict';
// Business-day calculations are based on the server's configured local time.
// This module does not alter recorded timestamps or scheduled calendar dates.
const pad = value => String(value).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function localDay(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string' && DATE_ONLY.test(value)) return value;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? key(d) : '';
}

// Local calendar minute for warehouse-entry timestamps. Use one instant so a
// request crossing midnight cannot combine yesterday's date and today's time.
function localMinute(value) {
  if (value === null || value === undefined || value === '') return '';
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? `${key(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}` : '';
}

// An event at exactly 17:00 belongs to the following business day.
// Calendar arithmetic (not an added 24 hours) handles DST and month/year ends.
function businessDay(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string' && DATE_ONLY.test(value)) return value;
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  if (d.getHours() >= 17) d.setDate(d.getDate() + 1);
  return key(d);
}

// The activation instant must be persisted by the caller, not recomputed on
// restart. Events before that instant retain their former calendar-day bucket.
// Missing/invalid activation fails closed to the legacy calculation.
function eventDay(value, activatedAt) {
  if (value === null || value === undefined || value === '' || activatedAt === null || activatedAt === undefined || activatedAt === '') return localDay(value);
  if (typeof value === 'string' && DATE_ONLY.test(value)) return value;
  const event = new Date(value).getTime();
  const activation = new Date(activatedAt).getTime();
  if (!Number.isFinite(event) || !Number.isFinite(activation)) return localDay(value);
  return event >= activation ? businessDay(value) : localDay(value);
}

// The date and time of a future appointment are physical calendar time. The
// choice is classified by when it was made, not by its future occurrence.
function scheduledDay(value, recordedAt, activatedAt) {
  const registered = new Date(recordedAt).getTime(), activation = new Date(activatedAt).getTime();
  if (!recordedAt || !activatedAt || !Number.isFinite(registered) || !Number.isFinite(activation) || registered < activation) return localDay(value);
  return businessDay(value);
}
// Future scheduled entry determines its own business day. Immediate entries
// use the registration/approval instant, not a stale same-day time field.
function newOrderDueDay(recordedAt, scheduledAt) {
  const recorded=new Date(recordedAt).getTime();
  if (!Number.isFinite(recorded)) return null;
  const scheduled=scheduledAt?new Date(scheduledAt).getTime():NaN;
  return businessDay(Number.isFinite(scheduled)&&scheduled>recorded ? scheduledAt : recordedAt)||null;
}
// Centralized order projection: no scheduled timestamp means no due day.
function orderScheduledDay(order, activatedAt) {
  if (order?.shippingDueBusinessDay) return order.shippingDueBusinessDay;
  if (order?.businessDueDay) {
    // Orders saved by the prior build may have stored the calendar date for a
    // future evening. Derive the business day from the already-recorded entry
    // time without changing the timestamp or an explicit shipping override.
    const recordedAt=order.scheduleSetAt||order.approvedAt||order.createdAt;
    return order.scheduledAt&&recordedAt ? newOrderDueDay(recordedAt,order.scheduledAt)||order.businessDueDay : order.businessDueDay;
  }
  return order?.scheduledAt ? scheduledDay(order.scheduledAt, order.scheduleSetAt || order.approvedAt || order.createdAt, activatedAt) : null;
}
module.exports = { localDay, localMinute, businessDay, eventDay, scheduledDay, orderScheduledDay, newOrderDueDay };
