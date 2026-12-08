import { SlashCommandBuilder } from 'discord.js';
import { MAX_EMBEDDING_CHARS } from '../services/ai.js';
import { answerQuestion } from '../services/rag.js';
import { buildAnswerEmbed } from '../utils/formatEmbed.js';

export const data = new SlashCommandBuilder()
  .setName('ask')
  .setDescription('Ask the AI support bot a question based on resolved community threads')
  .addStringOption((option) =>
    option
      .setName('question')
      .setDescription('Your support question')
      .setRequired(true)
      .setMaxLength(MAX_EMBEDDING_CHARS)
  );

/**
 * Handle the /ask slash command interaction.
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 */
export async function execute(interaction) {
  await interaction.deferReply();

  try {
    const question = interaction.options.getString('question', true);
    const { answer, sources } = await answerQuestion(question);
    const embed = buildAnswerEmbed({ question, answer, sources });

    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    console.error('[/ask] Error handling interaction:', error);
    await interaction.editReply({
      content:
        'Sorry, something went wrong while searching the support knowledge base. Please try again later.',
    });
  }
}
