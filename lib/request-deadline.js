'use strict';
// Node's requestTimeout is server-wide. Keep the ordinary 30-second body
// deadline while giving the authenticated, streamed backup upload more time.
const STANDARD_MS = 30_000;
const BACKUP_MS = 2 * 60 * 60 * 1000;
function withBodyDeadline(handler, options = {}) {
  const standard = options.standardMs ?? STANDARD_MS;
  const backup = options.backupMs ?? BACKUP_MS;
  return (req, res) => {
    const pathname = String(req.url || '').split('?')[0];
    const isBackup = req.method === 'POST' && pathname === '/api/admin/backups/upload';
    const timer = setTimeout(() => {
      if (req.complete || res.writableEnded) return;
      if (!res.headersSent) {
        res.writeHead(408, {'Connection':'close','Content-Type':'text/plain; charset=utf-8'});
        res.end('Request Timeout', () => req.destroy());
      } else req.destroy();
    }, isBackup ? backup : standard);
    timer.unref();
    const clear = () => clearTimeout(timer);
    req.once('end', clear);
    req.once('close', clear);
    res.once('finish', clear);
    return handler(req, res);
  };
}
module.exports = { withBodyDeadline, STANDARD_MS, BACKUP_MS };
