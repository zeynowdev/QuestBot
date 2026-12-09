const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const config = require('../config');
const { getPlayer, save, logValidation } = require('../utils/db');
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


async function handleButton(interaction) {
  if (!interaction.member.roles.cache.has(config.STAFF_ROLE_ID)) {
    return interaction.reply({ content: 'Réservé aux gérants.', flags });
  }

  const [action, userId, questId] = interaction.customId.split(':');
  const player = getPlayer(userId);

  if (action === 'quest_validate') {
    const quest = get(questId);
    if (!quest) return interaction.reply({ content: 'Cette quête n\'existe plus.', flags });
    if (player.tickets[questId] !== interaction.channel.id) {
      return interaction.reply({ content: 'Ce ticket a déjà été traité.', flags });
    }

    const rec = (player.completed[questId] ??= { count: 0, lastAt: 0 });
    rec.count += 1;
    rec.lastAt = Date.now();
    delete player.tickets[questId];
    save();
    logValidation(userId, questId);

    const closeRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`quest_close:${userId}:${questId}`).setLabel('Fermer le ticket').setStyle(ButtonStyle.Secondary),
    );
    await interaction.update({ components: [closeRow] });

    const next = quest.next ? get(quest.next) : null;
    const s = status(quest, player);
    let msg = `✅ Quête **${quest.name}** validée par ${interaction.user} ! (validation n°${rec.count})\n` +
      `💰 Récompense à verser à <@${userId}> : **${quest.reward}**`;
    if (next) msg += `\n🔓 Nouvelle quête débloquée : **${next.name}**`;
    if (s.state === 'cooldown') msg += `\n🔁 Cette quête sera refaisable <t:${Math.floor(s.availableAt / 1000)}:R>.`;
    else if (s.state === 'available') msg += '\n🔁 Cette quête est refaisable immédiatement.';
    await interaction.channel.send(msg);
    dm(interaction.client, userId,
      `✅ Ta quête **${quest.name}** a été validée sur **${interaction.guild.name}** !\n` +
      `🎁 Récompense : **${quest.reward}**` +
      (next ? `\n🔓 Nouvelle quête débloquée : **${next.name}**. Tape \`/quests-list\` !` : ''));

  } else if (action === 'quest_refuse') {
    await interaction.reply(`❌ Preuve refusée par ${interaction.user}. <@${userId}>, ajoute une preuve plus claire.`);
    dm(interaction.client, userId,
      `❌ Ta preuve pour **${get(questId)?.name ?? 'ta quête'}** a été refusée sur **${interaction.guild.name}**. ` +
      `Retourne dans ton ticket et ajoute une preuve plus claire.`);

  } else if (action === 'quest_close') {
    if (player.tickets[questId] === interaction.channel.id) {
      delete player.tickets[questId];
      save();
    }
    await interaction.reply('Fermeture du ticket dans 5 secondes...');
    setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
  }
}

async function dm(client, userId, content) {
  try {
    const user = await client.users.fetch(userId);
    await user.send(content);
  } catch {} // MP fermés : on ignore, le message du ticket sert de repli
}
