const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dir, { recursive: true });

const files = {
  players: path.join(dir, 'players.json'),
  quests: path.join(dir, 'quests.json'),
  log: path.join(dir, 'log.json'),
  meta: path.join(dir, 'meta.json'),
};

function load(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; }
}

function write(file, data) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
  fs.renameSync(file + '.tmp', file);
}

const players = load(files.players);
const quests = load(files.quests);
const logData = load(files.log);
logData.entries ??= [];
const meta = load(files.meta);

function getPlayer(id) {
  if (!players[id]) players[id] = {};
  const p = players[id];
  p.welcomed ??= false;
  p.completed ??= {};
  p.tickets ??= {};
  p.granted ??= [];
  p.medals ??= [];   // rangs obtenus au classement hebdo, ex. [1, 3, 1]
  return p;
}

function logValidation(userId, questId) {
  logData.entries.push({ userId, questId, at: Date.now() });
  write(files.log, logData);
}

module.exports = {
  players,
  quests,
  log: logData.entries,
  meta,
  getPlayer,
  logValidation,
  save: () => write(files.players, players),
  saveQuests: () => write(files.quests, quests),
  saveMeta: () => write(files.meta, meta),
  files,
};
