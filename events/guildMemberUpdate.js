const config = require('../config');
const { getPlayer, save } = require('../utils/db');

module.exports = {
  name: 'guildMemberUpdate',
  async execute(oldMember, newMember) {
    if (!newMember.roles.cache.has(config.ROLE_ID)) return;
    if (oldMember.roles?.cache?.has(config.ROLE_ID)) return;

    const player = getPlayer(newMember.id);
    if (player.welcomed) return; // uniquement la première fois
    player.welcomed = true;
    save();

    const channel = await newMember.guild.channels.fetch(config.WELCOME_CHANNEL_ID).catch(() => null);
    if (!channel) return console.error('Salon de bienvenue introuvable');

    await channel.send(
      `Hey ${newMember}, bienvenue au Sirlanka Ruby ! 🎉\n\n` +
      `Rends-toi dans le salon <#${config.TUTO_CHANNEL_ID}> afin de découvrir le jeu en profondeur. ` +
      `Tu peux également réaliser des quêtes !\n\n` +
      `📜 Tape \`/quests-list\` pour voir les quêtes qui te sont confiées.\n` +
      `🏆 Une fois ta quête accomplie, fais \`/quests-rewards NOM_DE_LA_QUETE\` : un ticket s'ouvrira où tu pourras déposer ta preuve et empocher ta récompense.`
    );
  },
};
