const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { players, quests, log, getPlayer } = require('../utils/db');
const { list, status } = require('../utils/quests');

const distinct = (p) =>
  Object.entries(p.completed || {}).filter(([id, r]) => quests[id] && (r?.count || 0) > 0).length;
const total = (p) =>
  Object.entries(p.completed || {}).reduce((n, [id, r]) => n + (quests[id] ? r?.count || 0 : 0), 0);

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quests-profile')
    .setDescription('Affiche les statistiques de quêtes d\'un joueur')
    .addUserOption((o) => o.setName('joueur').setDescription('Joueur (toi par défaut)')),

  async execute(interaction) {
    const user = interaction.options.getUser('joueur') ?? interaction.user;
    const player = getPlayer(user.id);

    const done = distinct(player);
    const validations = total(player);
    const available = list().filter((q) => status(q, player).state === 'available').length;
    const weekly = log.filter((e) => e.userId === user.id && e.at >= Date.now() - 7 * 24 * 3600 * 1000 && quests[e.questId]).length;

    const scores = Object.values(players).map(distinct).filter((n) => n > 0).sort((a, b) => b - a);
    const rank = done > 0 ? scores.findIndex((n) => n <= done) + 1 : null;

    const count = (r) => player.medals.filter((m) => m === r).length;
    const medalText = player.medals.length
      ? `🥇 ×${count(1)}  🥈 ×${count(2)}  🥉 ×${count(3)}`
      : 'Aucune pour le moment';

    const embed = new EmbedBuilder()
      .setTitle(`📊 Profil de ${user.displayName ?? user.username}`)
      .setThumbnail(user.displayAvatarURL())
      .addFields(
        { name: '✅ Quêtes terminées', value: String(done), inline: true },
        { name: '🔁 Validations totales', value: String(validations), inline: true },
        { name: '📅 Cette semaine', value: String(weekly), inline: true },
        { name: '🏆 Rang général', value: rank ? `#${rank} sur ${scores.length}` : 'Non classé', inline: true },
        { name: '📜 Quêtes disponibles', value: String(available), inline: true },
        { name: '🏅 Médailles', value: medalText, inline: true },
      );

    await interaction.reply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
