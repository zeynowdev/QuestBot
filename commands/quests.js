const { SlashCommandBuilder, EmbedBuilder, AttachmentBuilder, MessageFlags } = require('discord.js');
const { quests, getPlayer, save, saveQuests, files } = require('../utils/db');
const { list, get, isStaff, slugify, wouldCycle, status, taskLine, rewardLine } = require('../utils/quests');
const fs = require('fs');

const flags = MessageFlags.Ephemeral;

const addExtras = (sub) => sub
  .addStringOption((o) => o.setName('emoji').setDescription('Emoji de la tâche (par défaut 📜)').setMaxLength(60))
  .addBooleanOption((o) => o.setName('depart').setDescription('Attribuée d\'office aux nouveaux joueurs'))
  .addStringOption((o) => o.setName('suivante').setDescription('Quête débloquée après validation').setAutocomplete(true))
  .addBooleanOption((o) => o.setName('repetable').setDescription('Peut être refaite après validation'))
  .addIntegerOption((o) => o.setName('delai_heures').setDescription('Délai avant de pouvoir la refaire, en heures (0 = aucun)').setMinValue(0).setMaxValue(8760))
  .addIntegerOption((o) => o.setName('max_validations').setDescription('Nombre max de validations (0 = illimité)').setMinValue(0).setMaxValue(1000));

const questOption = (o) => o.setName('quete').setDescription('Quête concernée').setRequired(true).setAutocomplete(true);

function describe(q) {
  const next = q.next ? get(q.next)?.name ?? '?' : 'aucune';
  const rep = q.repeatable
    ? `oui (délai : ${q.cooldownHours ? q.cooldownHours + ' h' : 'aucun'}, max : ${q.maxCompletions || 'illimité'})`
    : 'non';
  return `**${q.name}** (\`${q.id}\`)\n${taskLine(q)}\n${rewardLine(q)}\n` +
    `🚩 Départ : ${q.start ? 'oui' : 'non'} · ➡️ Suivante : ${next} · 🔁 Répétable : ${rep}`;
}

function checkNext(id, raw) {
  if (!raw) return { ok: true, value: undefined };
  if (raw === 'none') return { ok: true, value: null };
  if (!quests[raw]) return { ok: false, error: 'Quête suivante introuvable.' };
  if (raw === id || wouldCycle(id, raw)) return { ok: false, error: 'Cela créerait une boucle entre les quêtes.' };
  return { ok: true, value: raw };
}

const fixText = (s) => s.replace(/\\n/g, '\n');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quest')
    .setDescription('Gestion des quêtes (gérants)')
    .addSubcommand((s) => addExtras(s.setName('create').setDescription('Créer une quête')
      .addStringOption((o) => o.setName('nom').setDescription('Nom de la quête').setMaxLength(80).setRequired(true))
      .addStringOption((o) => o.setName('description').setDescription('Tâche à accomplir (\\n pour un retour à la ligne)').setMaxLength(1000).setRequired(true))
      .addStringOption((o) => o.setName('recompense').setDescription('Récompense (texte libre)').setMaxLength(100).setRequired(true))))
    .addSubcommand((s) => addExtras(s.setName('edit').setDescription('Modifier une quête')
      .addStringOption(questOption)
      .addStringOption((o) => o.setName('nom').setDescription('Nouveau nom').setMaxLength(80))
      .addStringOption((o) => o.setName('description').setDescription('Nouvelle description').setMaxLength(1000))
      .addStringOption((o) => o.setName('recompense').setDescription('Nouvelle récompense').setMaxLength(100))))
    .addSubcommand((s) => s.setName('delete').setDescription('Supprimer une quête').addStringOption(questOption))
    .addSubcommand((s) => s.setName('list').setDescription('Voir toutes les quêtes'))
    .addSubcommand((s) => s.setName('give').setDescription('Attribuer de force une quête à un joueur')
      .addUserOption((o) => o.setName('joueur').setDescription('Joueur').setRequired(true))
      .addStringOption(questOption))
    .addSubcommand((s) => s.setName('reset').setDescription('Remettre une quête à zéro pour un joueur')
      .addUserOption((o) => o.setName('joueur').setDescription('Joueur').setRequired(true))
      .addStringOption(questOption))
    .addSubcommand((s) => s.setName('export').setDescription('Télécharger les fichiers de données (sauvegarde)')),

  async autocomplete(interaction) {
    if (!isStaff(interaction.member)) return interaction.respond([]);
    const focused = interaction.options.getFocused(true);
    const typed = focused.value.toLowerCase();
    const current = interaction.options.getString('quete');
    const out = list()
      .filter((q) => q.name.toLowerCase().includes(typed) && !(focused.name === 'suivante' && q.id === current))
      .map((q) => ({ name: q.name.slice(0, 100), value: q.id }));
    if (focused.name === 'suivante') out.unshift({ name: '— Aucune (retirer) —', value: 'none' });
    await interaction.respond(out.slice(0, 25));
  },

  async execute(interaction) {
    const reply = (content) => interaction.reply({ content, flags });
    if (!isStaff(interaction.member)) return reply('Réservé aux gérants.');
    const o = interaction.options;
    const sub = o.getSubcommand();

    if (sub === 'create') {
      const name = o.getString('nom');
      const id = slugify(name);
      if (!id) return reply('Nom invalide.');
      if (quests[id]) return reply(`Une quête \`${id}\` existe déjà. Utilise \`/quest edit\`.`);
      const next = checkNext(id, o.getString('suivante'));
      if (!next.ok) return reply(next.error);

      quests[id] = {
        id,
        name,
        emoji: o.getString('emoji') ?? '📜',
        description: fixText(o.getString('description')),
        reward: o.getString('recompense'),
        start: o.getBoolean('depart') ?? false,
        next: next.value ?? null,
        repeatable: o.getBoolean('repetable') ?? false,
        cooldownHours: o.getInteger('delai_heures') ?? 0,
        maxCompletions: o.getInteger('max_validations') ?? 0,
      };
      saveQuests();
      return reply(`✅ Quête créée :\n${describe(quests[id])}`);
    }

    if (sub === 'edit') {
      const q = get(o.getString('quete'));
      if (!q) return reply('Quête introuvable.');
      const next = checkNext(q.id, o.getString('suivante'));
      if (!next.ok) return reply(next.error);

      if (o.getString('nom')) q.name = o.getString('nom');
      if (o.getString('emoji')) q.emoji = o.getString('emoji');
      if (o.getString('description')) q.description = fixText(o.getString('description'));
      if (o.getString('recompense')) q.reward = o.getString('recompense');
      if (o.getBoolean('depart') !== null) q.start = o.getBoolean('depart');
      if (next.value !== undefined) q.next = next.value;
      if (o.getBoolean('repetable') !== null) q.repeatable = o.getBoolean('repetable');
      if (o.getInteger('delai_heures') !== null) q.cooldownHours = o.getInteger('delai_heures');
      if (o.getInteger('max_validations') !== null) q.maxCompletions = o.getInteger('max_validations');
      saveQuests();
      return reply(`✏️ Quête modifiée :\n${describe(q)}`);
    }

    if (sub === 'delete') {
      const q = get(o.getString('quete'));
      if (!q) return reply('Quête introuvable.');
      delete quests[q.id];
      for (const other of list()) if (other.next === q.id) other.next = null;
      saveQuests();
      return reply(`🗑️ Quête **${q.name}** supprimée. Les liens vers elle ont été retirés.`);
    }

    if (sub === 'list') {
      const all = list();
      let text = all.length ? all.map(describe).join('\n\n') : 'Aucune quête. Crée-en une avec `/quest create`.';
      if (text.length > 4000) text = text.slice(0, 3990) + '\n…';
      const embed = new EmbedBuilder().setTitle(`📚 Quêtes (${all.length})`).setDescription(text);
      return interaction.reply({ embeds: [embed], flags });
    }

    if (sub === 'give') {
      const q = get(o.getString('quete'));
      const user = o.getUser('joueur');
      if (!q) return reply('Quête introuvable.');
      const player = getPlayer(user.id);
      if (!player.granted.includes(q.id)) player.granted.push(q.id);
      save();

      const s = status(q, player);
      if (s.state === 'done') {
        return reply(`⚠️ ${user} a déjà terminé **${q.name}**. Utilise \`/quest reset\` pour la lui remettre à zéro.`);
      }
      if (s.state === 'cooldown') {
        return reply(`🎯 **${q.name}** attribuée à ${user}, mais elle est en délai : refaisable <t:${Math.floor(s.availableAt / 1000)}:R>.`);
      }
      return reply(`🎯 Quête **${q.name}** attribuée à ${user}. Il peut la voir avec \`/quests-list\`.`);
    }

    if (sub === 'reset') {
      const q = get(o.getString('quete'));
      const user = o.getUser('joueur');
      if (!q) return reply('Quête introuvable.');
      const player = getPlayer(user.id);
      delete player.completed[q.id];
      delete player.tickets[q.id];
      save();
      return reply(`🔄 Quête **${q.name}** remise à zéro pour ${user}.`);
    }

    if (sub === 'export') {
      const attachments = [];
      for (const [name, file] of Object.entries(files)) {
        if (fs.existsSync(file)) attachments.push(new AttachmentBuilder(file, { name: `${name}.json` }));
      }
      if (!attachments.length) return reply('Aucun fichier à exporter pour le moment.');
      return interaction.reply({ content: 'Sauvegarde des données :', files: attachments, flags });
    }
  },
};
