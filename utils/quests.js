const { quests } = require('./db');
const config = require('../config');

const list = () => Object.values(quests);
const get = (id) => quests[id] || null;
const isStaff = (member) => member.roles.cache.has(config.STAFF_ROLE_ID);

const slugify = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const taskLine = (q) => `${q.emoji || '📜'} | Tâche à accomplir: ${q.description}`;
const rewardLine = (q) => `🎁 | Récompense: ${q.reward}`;

// Débloquée si "de départ", attribuée de force, ou si une quête qui la précède a été validée
function isUnlocked(q, player) {
  if (q.start) return true;
  if (player.granted?.includes(q.id)) return true;
  return list().some((p) => p.next === q.id && (player.completed[p.id]?.count || 0) > 0);
}

// états : locked | available | cooldown | done
function status(q, player) {
  if (!isUnlocked(q, player)) return { state: 'locked' };
  const rec = player.completed[q.id];
  const count = rec?.count || 0;
  if (count === 0) return { state: 'available', count };
  if (!q.repeatable) return { state: 'done', count };
  if (q.maxCompletions > 0 && count >= q.maxCompletions) return { state: 'done', count };
  if (q.cooldownHours > 0) {
    const at = rec.lastAt + q.cooldownHours * 3600 * 1000;
    if (Date.now() < at) return { state: 'cooldown', count, availableAt: at };
  }
  return { state: 'available', count };
}

function wouldCycle(id, nextId) {
  const seen = new Set();
  let cur = nextId;
  while (cur && !seen.has(cur)) {
    if (cur === id) return true;
    seen.add(cur);
    cur = quests[cur]?.next;
  }
  return false;
}

module.exports = { list, get, isStaff, slugify, status, wouldCycle, taskLine, rewardLine };
