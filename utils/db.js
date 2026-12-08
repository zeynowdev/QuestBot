const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dir, { recursive: true });

const files = {
  players: path.join(dir, 'players.json'),
  quests: path.join(dir, 'quests.json'),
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

function getPlayer(id) {
  if (!players[id]) players[id] = {};
  const p = players[id];
  p.welcomed ??= false;
  p.completed ??= {}; // { questId: { count, lastAt } }
  p.tickets ??= {};   // { questId: channelId }
  p.granted ??= [];   // quêtes attribuées de force
  return p;
}

module.exports = {
  players,
  quests,
  getPlayer,
  save: () => write(files.players, players),
  saveQuests: () => write(files.quests, quests),
  files,
};
