const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const { getPlayer } = require('../utils/db');
const { list, status, taskLine, rewardLine } = require('../utils/quests');

module.exports = {
  data: new SlashCommandBuilder().setName('quests-list').setDescription('Affiche tes quêtes en cours'),
  async execute(interaction) {
    const player = getPlayer(interaction.user.id);
    const blocks = [];
    let done = 0;

    for (const q of list()) {
      const s = status(q, player);
      if (s.state === 'done') done++;
      if (s.state === 'available') {
        const ticket = player.tickets[q.id];
        const open = ticket && interaction.guild.channels.cache.has(ticket);
        blocks.push(
          `**${q.name}**${q.repeatable ? ' 🔁' : ''}\n${taskLine(q)}\n${rewardLine(q)}` +
          (open ? `\n🎫 Ticket ouvert : <#${ticket}>` : '')
        );
      } else if (s.state === 'cooldown') {
        blocks.push(`**${q.name}** 🔁\n⏳ Refaisable <t:${Math.floor(s.availableAt / 1000)}:R>`);
      }
    }

    let text = blocks.length
      ? blocks.join('\n\n') + '\n\nQuête accomplie ? Fais `/quests-rewards`.'
      : 'Aucune quête disponible pour le moment.';
    if (text.length > 4000) text = text.slice(0, 3990) + '\n…';

    const embed = new EmbedBuilder()
      .setTitle('📜 Tes quêtes')
      .setDescription(text)
      .setFooter({ text: `Quêtes terminées : ${done}` });
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
