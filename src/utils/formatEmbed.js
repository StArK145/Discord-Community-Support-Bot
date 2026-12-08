import { EmbedBuilder } from 'discord.js';

const MAX_TITLE_LENGTH = 250;
const MAX_DESCRIPTION_LENGTH = 4000;
const MAX_FIELD_LENGTH = 1024;

function truncate(text, maxLength) {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3)}...`;
}

function deduplicateSources(sources) {
  const byThread = new Map();
  for (const src of sources) {
    const existing = byThread.get(src.thread_id);
    if (!existing || src.similarity > existing.similarity) {
      byThread.set(src.thread_id, src);
    }
  }
  return Array.from(byThread.values()).sort((a, b) => b.similarity - a.similarity);
}

/**
 * Build a Discord embed for a RAG answer and its cited support threads.
 * @param {{
 *   question: string,
 *   answer: string,
 *   sources: Array<{ thread_id: string, title: string, thread_url: string, similarity: number }>
 * }} params
 * @returns {EmbedBuilder}
 */
export function buildAnswerEmbed({ question, answer, sources }) {
  const uniqueSources = deduplicateSources(sources);
  const hasSources = uniqueSources.length > 0;

  const embed = new EmbedBuilder()
    .setColor(hasSources ? 0x57f287 : 0xfee75c)
    .setTitle(truncate(`Q: ${question}`, MAX_TITLE_LENGTH))
    .setDescription(truncate(answer, MAX_DESCRIPTION_LENGTH))
    .setTimestamp();

  if (hasSources) {
    const lines = [];
    let currentLength = 0;

    for (const src of uniqueSources) {
      const pct = Math.round(src.similarity * 100);
      const line = `• [${truncate(src.title, 80)}](${src.thread_url}) (${pct}% match)`;
      const nextLength = currentLength + (lines.length > 0 ? 1 : 0) + line.length;
      if (nextLength > MAX_FIELD_LENGTH) break;
      lines.push(line);
      currentLength = nextLength;
    }

    if (lines.length > 0) {
      embed.addFields({
        name: 'Related Support Threads',
        value: lines.join('\n'),
      });
    }
  }

  return embed;
}
