const { quests } = require('./db');
const config = require('../config');

const list = () => Object.values(quests);
const get = (id) => quests[id] || null;
const isStaff = (member) => member.roles.cache.has(config.STAFF_ROLE_ID);

const slugify = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

// Une quête est débloquée si elle est "de départ" ou si une quête qui la précède a été validée
function isUnlocked(q, player) {
  if (q.start) return true;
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

// Empêche les boucles (A -> B -> A)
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

module.exports = { list, get, isStaff, slugify, status, wouldCycle };
