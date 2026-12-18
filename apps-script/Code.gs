/**
 * Chamcha order receiver: receives orders from the hub's order page (order.html) and saves them to Google Drive.
 *
 * Each order is saved as one folder:
 *   Uploads จากทีม / YYYY-MM-DD / HHmm <sender> /
 *     photo and video files (a file over 6 MB is saved as <name>.part01, .part02, ... in _parts)
 *     order.json        <- read by the nightly run
 *     คำสั่งงาน.txt      <- for people reading the folder in Drive
 *
 * How to set it up: see apps-script/README.md
 */

// ===== Settings =====
const UPLOAD_ROOT_ID = '1ontKmD9M9oJYh7vV0ziJ55BgEt2uR2Qr'; // "Uploads จากทีม" folder
const TEAM_PIN = '';            // Set a PIN (for example '4729') so only the team can send orders. Empty = no PIN needed.
const TZ = 'Asia/Bangkok';
const MAX_FILES = 40;
// ======================

function doGet() {
  return json_({ ok: true, service: 'chamcha-order', pin: !!TEAM_PIN });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    if (TEAM_PIN && String(req.pin || '') !== TEAM_PIN) return json_({ ok: false, error: 'pin' });
    switch (req.action) {
      case 'ping':   return json_({ ok: true });
      case 'start':  return json_(start_(req));
      case 'chunk':  return json_(chunk_(req));
      case 'finish': return json_(finish_(req));
      default:       return json_({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function start_(req) {
  const o = req.order || {};
  const now = new Date();
  const day = dayFolder_(Utilities.formatDate(now, TZ, 'yyyy-MM-dd'));
  const sender = clean_(o.sender || 'ทีม', 40);
  const folder = day.createFolder(Utilities.formatDate(now, TZ, 'HHmm') + ' ' + sender);
  return { ok: true, orderId: folder.getId(), dayFolderId: day.getId() };
}

function chunk_(req) {
  const folder = orderFolder_(req.orderId);
  const name = clean_(req.name || 'file', 120);
  const bytes = Utilities.base64Decode(req.data);
  if (req.total > 1) {
    const parts = sub_(folder, '_parts');
    const partName = name + '.part' + ('0' + (req.index + 1)).slice(-2);
    const f = parts.createFile(Utilities.newBlob(bytes, 'application/octet-stream', partName));
    return { ok: true, fileId: f.getId() };
  }
  const f = folder.createFile(Utilities.newBlob(bytes, req.mime || 'application/octet-stream', name));
  return { ok: true, fileId: f.getId() };
}

function finish_(req) {
  const folder = orderFolder_(req.orderId);
  const o = req.order || {};
  const files = (req.files || []).slice(0, MAX_FILES);
  const now = new Date();
  const order = {
    version: 1,
    orderId: req.orderId,
    createdAt: Utilities.formatDate(now, TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"),
    sender: clean_(o.sender || '', 40),
    make: clean_(o.make || 'auto', 20),
    languages: (o.languages || []).map(function (x) { return clean_(x, 10); }),
    channels: (o.channels || []).map(function (x) { return clean_(x, 10); }),
    details: String(o.details || '').slice(0, 3000),
    notes: String(o.notes || '').slice(0, 3000),
    caption: String(o.caption || '').slice(0, 3000),
    files: files.map(function (f) {
      return {
        name: clean_(f.name, 120), mime: String(f.mime || ''), size: Number(f.size || 0),
        type: f.type === 'video' ? 'video' : 'image', ids: (f.ids || []).map(String)
      };
    })
  };
  folder.createFile(Utilities.newBlob(JSON.stringify(order, null, 2), 'application/json', 'order.json'));
  folder.createFile(Utilities.newBlob(summary_(order), 'text/plain', 'คำสั่งงาน.txt'));
  return { ok: true, folderUrl: folder.getUrl() };
}

function summary_(o) {
  const MAKE = { auto: 'ให้ระบบเลือกให้', reel: 'คลิปสั้น (รีล)', slideshow: 'สไลด์โชว์รูป', carousel: 'ภาพชุด (carousel)' };
  return [
    'ผู้ส่ง: ' + o.sender,
    'เวลา: ' + o.createdAt,
    'อยากได้: ' + (MAKE[o.make] || o.make),
    'ภาษา: ' + o.languages.join(', '),
    'ช่องทาง: ' + o.channels.join(', '),
    '', 'รายละเอียด:', o.details || '-',
    '', 'หมายเหตุ / รูปแบบที่อยากได้:', o.notes || '-',
    '', 'แคปชั่นที่อยากใช้:', o.caption || '-',
    '', 'ไฟล์ ' + o.files.length + ' ไฟล์: ' + o.files.map(function (f) { return f.name; }).join(', ')
  ].join('\n');
}

function dayFolder_(name) {
  const root = DriveApp.getFolderById(UPLOAD_ROOT_ID);
  const it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function orderFolder_(id) {
  const folder = DriveApp.getFolderById(String(id));
  // Accept only folders inside the upload root (the day's folder's parent is the root)
  const day = folder.getParents().next();
  const root = day.getParents().next();
  if (root.getId() !== UPLOAD_ROOT_ID) throw new Error('bad order');
  return folder;
}

function sub_(folder, name) {
  const it = folder.getFoldersByName(name);
  return it.hasNext() ? it.next() : folder.createFolder(name);
}

function clean_(s, max) {
  return String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run this once in the editor to approve Drive access before deploying */
function testSetup() {
  const f = DriveApp.getFolderById(UPLOAD_ROOT_ID);
  Logger.log('OK: ' + f.getName());
}
