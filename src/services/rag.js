import {
  generateEmbedding,
  generateRagAnswer,
  MAX_EMBEDDING_CHARS,
} from './ai.js';
import { searchSimilarChunks } from './vectorStore.js';

// MiniLM-L6-v2 scores lower than larger models (0.55-0.65 sweet spot);
// keep 0.60 as the RPC default in vectorStore.js/schema.sql, and pass 0.55 for /ask queries.
const DEFAULT_MATCH_THRESHOLD = 0.55;
const DEFAULT_MATCH_COUNT = 5;

/**
 * Answer a user's support question using vector retrieval + OpenRouter LLM synthesis.
 * @param {string} question
 * @returns {Promise<{
 *   answer: string,
 *   sources: Array<{ id: number, thread_id: string, title: string, thread_url: string, content: string, similarity: number }>
 * }>}
 */
export async function answerQuestion(question) {
  const normalizedQuestion = question.trim().slice(0, MAX_EMBEDDING_CHARS);
  if (!normalizedQuestion) {
    return {
      answer: 'Please provide a valid question.',
      sources: [],
    };
  }

  const queryEmbedding = await generateEmbedding(normalizedQuestion);
  const matches = await searchSimilarChunks(queryEmbedding, {
    matchThreshold: DEFAULT_MATCH_THRESHOLD,
    matchCount: DEFAULT_MATCH_COUNT,
  });

  if (matches.length === 0) {
    return {
      answer:
        "I couldn't find any resolved support threads matching your question. Try rephrasing it or creating a new post in the support forum.",
      sources: [],
    };
  }

  const answer = await generateRagAnswer({
    question: normalizedQuestion,
    contexts: matches,
  });

  return {
    answer,
    sources: matches,
  };
}
