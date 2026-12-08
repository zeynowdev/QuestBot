const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const config = require('../config');
const { getPlayer, save } = require('../utils/db');
const { get, status } = require('../utils/quests');

const flags = MessageFlags.Ephemeral;

module.exports = {
  name: 'interactionCreate',
  async execute(interaction) {
    try {
      if (interaction.isAutocomplete()) {
        return interaction.client.commands.get(interaction.commandName)?.autocomplete?.(interaction);
      }
      if (interaction.isChatInputCommand()) {
        return interaction.client.commands.get(interaction.commandName)?.execute(interaction);
      }
      if (interaction.isButton() && interaction.customId.startsWith('quest_')) {
        return handleButton(interaction);
      }
    } catch (err) {
      console.error(err);
      const msg = { content: 'Une erreur est survenue.', flags };
      if (interaction.replied || interaction.deferred) interaction.followUp(msg).catch(() => {});
      else if (!interaction.isAutocomplete()) interaction.reply(msg).catch(() => {});
    }
  },
};
