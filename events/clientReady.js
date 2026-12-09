const { REST, Routes } = require('discord.js');
const config = require('../config');

module.exports = {
  name: 'clientReady',
  once: true,
  async execute(client) {
    console.log(`Connecté en tant que ${client.user.tag}`);
    const rest = new REST().setToken(process.env.TOKEN);
    const body = [...client.commands.values()].map((c) => c.data.toJSON());
    await rest.put(Routes.applicationGuildCommands(client.user.id, config.GUILD_ID), { body });
    console.log('Slash commands enregistrées');
    require('../utils/weekly').start(client);
  },
};
