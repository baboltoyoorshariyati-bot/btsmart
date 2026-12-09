'use strict';
// نقطه ورود سامانه عملیات بابل طیور
require('./lib/load-env').loadEnv();
const http = require('http');
const config = require('./lib/config');
const log = require('./lib/logger');
const store = require('./lib/store');
const sec = require('./lib/security');
const { createHandler } = require('./lib/http');
const {withBodyDeadline, BACKUP_MS} = require('./lib/request-deadline');
const { manager: tlsManager } = require('./lib/tls-manager');
require('./lib/routes');
const { activateDueRemoteOrders } = require('./lib/domain');
const autoBackup = require('./lib/auto-backup');

const release = store.acquireLock();
store.init();
// Repair only auditable, still-open legacy telephone orders. The order and its
// new audit entry commit together; on failure neither change is retained.
require('./lib/transport-transaction')(()=>{
  if(!store.verifyAuditChain().ok) { log.error('store','legacy phone deadline repair skipped: audit chain invalid'); return; }
  const count=require('./lib/legacy-phone-business-day').recover(store.get(),(order,details)=>store.audit(null,'LEGACY_PHONE_BUSINESS_DAY_REPAIRED','order',order.id,details));
  if(count) log.info('store','legacy phone business days repaired',{count});
});
// Upgrade old receipt-confirmed shipments without fabricating a sales return.
require('./lib/transport-transaction')(()=>{
  const locked=new Set(require('./lib/store-stock-legacy-guard').capture(store.sql)?.ids||[]);
  const now=store.nowIso();
  const count=require('./lib/store-transport').reconcileConfirmed(store.get(),now,(order,details)=>store.audit(null,'STORE_TRANSPORT_RECEIPT_RECONCILED','order',order.id,details),locked);
  if(count) log.info('store','confirmed store receipts reconciled',{count});
});

const appHandler = withBodyDeadline(createHandler());
const server = http.createServer((req,res)=>tlsManager.httpHandler(req,res,appHandler));
server.requestTimeout = BACKUP_MS;
server.headersTimeout = 15000;
server.keepAliveTimeout = 5000;

// Run missed backups on restart; the schedule is independent of browser sessions.
try { autoBackup.runDue(); } catch (e) { log.error('auto-backup', 'scheduler startup failed', {error:e.message}); }

// وظایف زمان‌بندی‌شده: فعال‌سازی سفارش‌های آینده و پاک‌سازی نشست‌های منقضی
const timers = [
  setInterval(() => { try { store.refresh(); activateDueRemoteOrders(); } catch (e) { log.error('scheduler', 'activation failed', { error: e.message }); } }, 15000),
  setInterval(() => sec.pruneSessions(), 30 * 1000),
  setInterval(() => { try { autoBackup.runDue(); } catch (e) { log.error('auto-backup', 'scheduler failed', {error:e.message}); } }, 60 * 1000),
];
timers.forEach((t) => t.unref());

let stopping = false;
function shutdown(signal, exitCode = 0) {
  if (stopping) return;
  stopping = true;
  log.info('server', 'shutting down', { signal });
  timers.forEach(clearInterval);
  tlsManager.close();
  server.close(() => { store.sql.close(); release(); process.exit(exitCode); });
  server.closeIdleConnections();
  setTimeout(() => { release(); process.exit(exitCode); }, 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
function fatal(e) {
  log.error('process', 'fatal error', { error: e?.message || String(e), stack: e?.stack });
  shutdown('fatal', 1);
}
process.on('uncaughtException', fatal);
process.on('unhandledRejection', fatal);
server.on('error', fatal);

tlsManager.init(appHandler).then(() => {
  server.listen(config.PORT, config.HOST, () => {
    log.info('server', 'listening', { host: config.HOST, port: server.address().port, env: config.APP_ENV });
  });
}).catch(fatal);
