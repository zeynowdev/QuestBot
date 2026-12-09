const { EmbedBuilder } = require('discord.js');
const config = require('../config');
const { log, quests, meta, saveMeta, getPlayer, save } = require('./db');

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

async function getRanking(guild) {
  const since = Date.now() - WEEK_MS;
  let members = guild.members.cache;
  try { members = await guild.members.fetch(); } catch {}

  const scores = {};
  for (const e of log) {
    if (e.at < since || !quests[e.questId] || !members.has(e.userId)) continue;
    scores[e.userId] = (scores[e.userId] || 0) + 1;
  }
  const ranking = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return { since, ranking };
}

// Attribue les médailles (rôles permanents) au top 3 et renvoie les lignes à afficher
async function awardMedals(guild, ranking) {
  const lines = [];
  for (let i = 0; i < Math.min(3, ranking.length); i++) {
    const userId = ranking[i][0];
    const roleId = config.MEDAL_ROLE_IDS?.[i];
    getPlayer(userId).medals.push(i + 1);

    let line = `${medals[i]} <@${userId}>`;
    if (roleId && !roleId.startsWith('ID_')) {
      try {
        const member = await guild.members.fetch(userId);
        await member.roles.add(roleId, 'Médaille du classement hebdomadaire');
        line += ` reçoit la médaille <@&${roleId}>`;
      } catch (err) {
        console.error(`Médaille impossible pour ${userId} :`, err.message);
        line += ' (médaille non attribuée : vérifie les permissions du bot)';
      }
    }
    lines.push(line);
  }
  save();
  return lines;
}

async function postWeekly(client, { award = true } = {}) {
  const channel = await client.channels.fetch(config.WEEKLY_CHANNEL_ID).catch(() => null);
  if (!channel) throw new Error('Salon du classement hebdomadaire introuvable');

  const { since, ranking } = await getRanking(channel.guild);
  const medalLines = award && ranking.length ? await awardMedals(channel.guild, ranking) : [];

  const range = `Du <t:${Math.floor(since / 1000)}:D> au <t:${Math.floor(Date.now() / 1000)}:D>\n\n`;
  let text = range + (ranking.length
    ? ranking.map(([id, n], i) => `${medals[i] ?? `**${i + 1}.**`} <@${id}> : ${n} validation${n > 1 ? 's' : ''}`).join('\n')
    : 'Aucune quête validée cette semaine.');
  if (medalLines.length) text += `\n\n🏅 **Médailles de la semaine**\n${medalLines.join('\n')}`;

  const embed = new EmbedBuilder()
    .setTitle('🏆 Classement hebdomadaire des quêtes')
    .setDescription(text)
    .setFooter({ text: 'Validations des 7 derniers jours' });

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
