import { distillThread, generateEmbedding, MAX_EMBEDDING_CHARS } from '../services/ai.js';

const MAX_TRANSCRIPT_CHARS = 12_000;
const CHUNK_OVERLAP = 100;

/**
 * Format Discord thread messages into a chronological transcript.
 * @param {Array<{ author?: { username?: string, bot?: boolean }, content?: string, createdTimestamp: number }>} messages
 * @returns {string}
 */
export function formatThreadTranscript(messages) {
  const sorted = [...messages].sort((a, b) => a.createdTimestamp - b.createdTimestamp);

  const lines = [];
  for (const msg of sorted) {
    const content = msg.content?.trim();
    if (!content) continue;
    const author = msg.author?.username || 'User';
    lines.push(`${author}: ${content}`);
  }

  const transcript = lines.join('\n');
  if (transcript.length <= MAX_TRANSCRIPT_CHARS) {
    return transcript;
  }

  // Keep the opening problem statement and the most recent resolution messages.
  const head = transcript.slice(0, 4_000);
  const tail = transcript.slice(-(MAX_TRANSCRIPT_CHARS - 4_050));
  return `${head}\n\n...[truncated]...\n\n${tail}`;
}

/**
 * Split text into chunks of at most maxLength characters with overlap.
 * Guarantees every returned chunk is <= MAX_EMBEDDING_CHARS (850).
 * @param {string} text
 * @param {number} [maxLength=850]
 * @param {number} [overlap=100]
 * @returns {string[]}
 */
export function chunkText(text, maxLength = MAX_EMBEDDING_CHARS, overlap = CHUNK_OVERLAP) {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxLength) return [clean];

  const safeMax = Math.min(maxLength, MAX_EMBEDDING_CHARS);
  const safeOverlap = Math.min(overlap, Math.floor(safeMax / 2));
  const chunks = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + safeMax, clean.length);

    if (end < clean.length) {
      const slice = clean.slice(start, end);
      const breakAt = Math.max(slice.lastIndexOf('\n'), slice.lastIndexOf('. '), slice.lastIndexOf(' '));
      if (breakAt > Math.floor(safeMax * 0.5)) {
        end = start + breakAt + 1;
      }
    }

    const chunk = clean.slice(start, end).trim();
    if (chunk) {
      chunks.push(chunk);
    }

    if (end >= clean.length) break;
    start = Math.max(end - safeOverlap, start + 1);
  }

  return chunks;
}

/**
 * Distill a thread into concise Problem + Solution chunks and generate 384-d embeddings.
 * Returns null if the thread has no actionable content or resolution.
 * @param {{
 *   threadId: string,
 *   guildId: string,
 *   title: string,
 *   threadUrl: string,
 *   lastMessageId: string | null,
 *   resolvedAt: string,
 *   messages: Array<any>
 * }} threadData
 */
export async function processThread({
  threadId,
  guildId,
  title,
  threadUrl,
  lastMessageId,
  resolvedAt,
  messages,
}) {
  const transcript = formatThreadTranscript(messages);
  if (!transcript) {
    return null;
  }

  const distilled = await distillThread({ title, transcript });
  if (!distilled) {
    return null;
  }

  const textChunks = chunkText(distilled, MAX_EMBEDDING_CHARS, CHUNK_OVERLAP);
  if (textChunks.length === 0) {
    return null;
  }

  const chunks = [];
  for (const content of textChunks) {
    const embedding = await generateEmbedding(content);
    chunks.push({ content, embedding });
  }

  return {
    threadId,
    guildId,
    title,
    threadUrl,
    lastMessageId,
    resolvedAt,
    chunks,
  };
}
