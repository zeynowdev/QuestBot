const { EmbedBuilder } = require('discord.js');
const config = require('../config');
const { log, quests, meta, saveMeta } = require('./db');

const TZ = 'Europe/Paris';
const WEEK_MS = 7 * 24 * 3600 * 1000;
const medals = ['🥇', '🥈', '🥉'];
const dayIndex = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function parisNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      weekday: 'short', hour: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  return {
    key: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: dayIndex[parts.weekday],
    hour: Number(parts.hour),
  };
}

async function buildEmbed(guild) {
  const since = Date.now() - WEEK_MS;
  let members = guild.members.cache;
  try { members = await guild.members.fetch(); } catch {}

  const scores = {};
  for (const e of log) {
    if (e.at < since || !quests[e.questId] || !members.has(e.userId)) continue;
    scores[e.userId] = (scores[e.userId] || 0) + 1;
  }
  const ranking = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 10);

  const embed = new EmbedBuilder()
    .setTitle('🏆 Classement hebdomadaire des quêtes')
    .setFooter({ text: 'Validations des 7 derniers jours' });

  const range = `Du <t:${Math.floor(since / 1000)}:D> au <t:${Math.floor(Date.now() / 1000)}:D>\n\n`;
  embed.setDescription(
    range + (ranking.length
      ? ranking.map(([id, n], i) => `${medals[i] ?? `**${i + 1}.**`} <@${id}> : ${n} validation${n > 1 ? 's' : ''}`).join('\n')
      : 'Aucune quête validée cette semaine.')
  );
  return embed;
}

async function postWeekly(client) {
  const channel = await client.channels.fetch(config.WEEKLY_CHANNEL_ID).catch(() => null);
  if (!channel) throw new Error('Salon du classement hebdomadaire introuvable');
  const embed = await buildEmbed(channel.guild);
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
}

async function tick(client) {
  const now = parisNow();
  if (now.weekday !== config.WEEKLY_DAY || now.hour < config.WEEKLY_HOUR) return;
  if (meta.lastWeeklyKey === now.key) return;
  meta.lastWeeklyKey = now.key; // marqué avant l'envoi pour éviter les doublons
  saveMeta();
  try { await postWeekly(client); } catch (err) { console.error('Classement hebdo :', err.message); }
}

function start(client) {
  tick(client);
  setInterval(() => tick(client), 60 * 1000);
}

module.exports = { start, postWeekly };
