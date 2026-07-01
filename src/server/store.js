const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const PADS_FILE = path.join(DATA_DIR, 'pads.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PADS_FILE)) {
    fs.writeFileSync(PADS_FILE, JSON.stringify({}));
  }
}

function readAll() {
  ensureDataDir();
  try {
    return JSON.parse(fs.readFileSync(PADS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeAll(data) {
  ensureDataDir();
  fs.writeFileSync(PADS_FILE, JSON.stringify(data, null, 2));
}

function getPad(padId) {
  const pads = readAll();
  if (!pads[padId]) {
    pads[padId] = {
      id: padId,
      text: '',
      revisions: [],
      chatMessages: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    writeAll(pads);
  }
  return pads[padId];
}

function savePad(padId, padData) {
  const pads = readAll();
  pads[padId] = { ...pads[padId], ...padData, updatedAt: Date.now() };
  writeAll(pads);
  return pads[padId];
}

function addRevision(padId, revision) {
  const pads = readAll();
  const pad = pads[padId] || getPad(padId);
  if (!pad.revisions) pad.revisions = [];
  pad.revisions.push({
    ...revision,
    timestamp: Date.now(),
    revNum: pad.revisions.length
  });
  pads[padId] = pad;
  writeAll(pads);
  return pad.revisions[pad.revisions.length - 1];
}

function addChatMessage(padId, message) {
  const pads = readAll();
  const pad = pads[padId] || getPad(padId);
  if (!pad.chatMessages) pad.chatMessages = [];
  pad.chatMessages.push({
    ...message,
    timestamp: Date.now()
  });
  pads[padId] = pad;
  writeAll(pads);
  return pad.chatMessages[pad.chatMessages.length - 1];
}

function listPads() {
  const pads = readAll();
  return Object.keys(pads).map(id => ({
    id,
    createdAt: pads[id].createdAt,
    updatedAt: pads[id].updatedAt
  }));
}

function deletePad(padId) {
  const pads = readAll();
  delete pads[padId];
  writeAll(pads);
}

module.exports = {
  getPad,
  savePad,
  addRevision,
  addChatMessage,
  listPads,
  deletePad
};
