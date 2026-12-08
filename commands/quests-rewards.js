const {
  SlashCommandBuilder, ChannelType, PermissionFlagsBits,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const config = require('../config');
const { getPlayer, save } = require('../utils/db');
const { list, get, status, taskLine, rewardLine } = require('../utils/quests');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quests-rewards')
    .setDescription('Ouvre un ticket pour récupérer la récompense d\'une quête')
    .addStringOption((o) =>
      o.setName('quete').setDescription('Nom de la quête').setRequired(true).setAutocomplete(true)),

  async autocomplete(interaction) {
    const player = getPlayer(interaction.user.id);
    const typed = interaction.options.getFocused().toLowerCase();
    const choices = list()
      .filter((q) => status(q, player).state === 'available' && q.name.toLowerCase().includes(typed))
      .map((q) => ({ name: q.name.slice(0, 100), value: q.id }));
    await interaction.respond(choices.slice(0, 25));
  },

  async execute(interaction) {
    const player = getPlayer(interaction.user.id);
    const quest = get(interaction.options.getString('quete'));
    const reply = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

    if (!quest) return reply('Quête introuvable.');
    const s = status(quest, player);
    if (s.state === 'cooldown') return reply(`Tu pourras refaire cette quête <t:${Math.floor(s.availableAt / 1000)}:R>.`);
    if (s.state !== 'available') return reply('Cette quête n\'est pas disponible pour toi.');

    const existing = player.tickets[quest.id];
    if (existing && interaction.guild.channels.cache.has(existing)) {
      return reply(`Tu as déjà un ticket ouvert pour cette quête : <#${existing}>`);
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel = await interaction.guild.channels.create({
      name: `quete-${interaction.user.username}`,
      type: ChannelType.GuildText,
      parent: config.TICKET_CATEGORY_ID,
      permissionOverwrites: [
        { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ReadMessageHistory] },
        { id: config.STAFF_ROLE_ID, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
        { id: interaction.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] },
      ],
    });

    player.tickets[quest.id] = channel.id;
    save();

    const id = `${interaction.user.id}:${quest.id}`;
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`quest_validate:${id}`).setLabel('Valider').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`quest_refuse:${id}`).setLabel('Refuser').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`quest_close:${id}`).setLabel('Fermer le ticket').setStyle(ButtonStyle.Secondary),
    );

    await channel.send({
      content:
        `${interaction.user} <@&${config.STAFF_ROLE_ID}>\n` +
        `**Quête : ${quest.name}**\n${taskLine(quest)}\n${rewardLine(quest)}\n\n` +
        `Dépose ici ta preuve (capture d'écran). Un gérant va la vérifier.`,
      components: [row],
    });

    await interaction.editReply(`Ton ticket est ouvert : ${channel}`);
  },
};
