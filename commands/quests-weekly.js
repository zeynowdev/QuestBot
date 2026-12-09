const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { isStaff } = require('../utils/quests');
const { postWeekly } = require('../utils/weekly');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quests-weekly')
    .setDescription('Poster le classement hebdomadaire maintenant (gérants)'),
  async execute(interaction) {
    const flags = MessageFlags.Ephemeral;
    if (!isStaff(interaction.member)) return interaction.reply({ content: 'Réservé aux gérants.', flags });
    await interaction.deferReply({ flags });
    try {
      await postWeekly(interaction.client, { award: false });      
      await interaction.editReply('✅ Classement posté dans le salon prévu.');
    } catch (err) {
      await interaction.editReply(`❌ ${err.message}`);
    }
  },
};
