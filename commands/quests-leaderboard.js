const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { players, quests } = require('../utils/db');

const medals = ['🥇', '🥈', '🥉'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quests leaderboard')
    .setDescription('Classement des joueurs par quêtes accomplies')
    .addStringOption((o) =>
      o.setName('critere')
        .setDescription('Mode de calcul (par défaut : quêtes différentes)')
        .addChoices(
          { name: 'Quêtes différentes terminées', value: 'distinct' },
          { name: 'Validations totales (répétables incluses)', value: 'total' },
        )),

  async execute(interaction) {
    await interaction.deferReply();
    const mode = interaction.options.getString('critere') ?? 'distinct';

    // Membres actuellement sur le serveur (pour ignorer ceux qui sont partis)
    let members = interaction.guild.members.cache;
    try { members = await interaction.guild.members.fetch(); } catch {}

    const ranking = [];
    for (const [userId, p] of Object.entries(players)) {
      if (!members.has(userId)) continue;
      let score = 0;
      for (const [questId, rec] of Object.entries(p.completed || {})) {
        if (!quests[questId]) continue; // quête supprimée
        const count = rec?.count || 0;
        if (count <= 0) continue;
        score += mode === 'total' ? count : 1;
      }
      if (score > 0) ranking.push({ userId, score });
    }
    ranking.sort((a, b) => b.score - a.score);

    const label = mode === 'total' ? 'validation' : 'quête';
    const plural = (n) => `${n} ${label}${n > 1 ? 's' : ''}`;

    const embed = new EmbedBuilder()
      .setTitle('🏆 Classement des quêtes')
      .setFooter({ text: mode === 'total' ? 'Validations totales' : 'Quêtes différentes terminées' });

    if (!ranking.length) {
      embed.setDescription('Personne n\'a encore terminé de quête.');
    } else {
      const top = ranking.slice(0, 10);
      let text = top
        .map((r, i) => `${medals[i] ?? `**${i + 1}.**`} <@${r.userId}> : ${plural(r.score)}`)
        .join('\n');

      const myIndex = ranking.findIndex((r) => r.userId === interaction.user.id);
      if (myIndex >= 10) {
        text += `\n\n…\n**${myIndex + 1}.** ${interaction.user} : ${plural(ranking[myIndex].score)}`;
      } else if (myIndex === -1) {
        text += '\n\nTu n\'as pas encore terminé de quête.';
      }
      embed.setDescription(text);
    }

    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
