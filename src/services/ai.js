import { pipeline, env as transformersEnv } from '@huggingface/transformers';
import OpenAI from 'openai';
import { env } from '../config/env.js';

export const MAX_EMBEDDING_CHARS = 850;
const EXPECTED_DIMENSIONS = 384;

transformersEnv.cacheDir = env.TRANSFORMERS_CACHE_DIR;

let extractorPromise = null;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline('feature-extraction', env.EMBEDDING_MODEL, {
      dtype: 'q8',
    });
  }
  return extractorPromise;
}

const openrouterClients = [env.OPENROUTER_API_KEY, env.OPENROUTER_API_KEY_2]
  .filter(Boolean)
  .map(
    (apiKey) =>
      new OpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey,
      })
  );

/**
 * Call OpenRouter chat completions with automatic failover across configured API keys.
 * @param {import('openai').OpenAI.Chat.ChatCompletionCreateParamsNonStreaming} params
 */
async function createChatCompletion(params) {
  let lastError;

  for (let i = 0; i < openrouterClients.length; i += 1) {
    try {
      return await openrouterClients[i].chat.completions.create(params);
    } catch (error) {
      lastError = error;
      const hasNext = i < openrouterClients.length - 1;
      if (hasNext) {
        console.warn(
          `[ai] OpenRouter key #${i + 1} failed (${error.status || error.message}). Failing over to key #${i + 2}...`
        );
      }
    }
  }

  throw lastError;
}

/**
 * Generate a 384-dimensional L2-normalized mean-pooled embedding for text <= 850 chars.
 * @param {string} text
 * @returns {Promise<number[]>}
 */
export async function generateEmbedding(text) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw new Error('Cannot generate embedding for empty text.');
  }

  const normalized = text.trim();
  if (normalized.length > MAX_EMBEDDING_CHARS) {
    throw new Error(
      `Text length (${normalized.length}) exceeds ${MAX_EMBEDDING_CHARS}-character limit for ${env.EMBEDDING_MODEL}.`
    );
  }

  const extractor = await getExtractor();
  const output = await extractor(normalized, {
    pooling: 'mean',
    normalize: true,
  });

  const embedding = Array.from(output.data);
  if (embedding.length !== EXPECTED_DIMENSIONS) {
    throw new Error(
      `Expected ${EXPECTED_DIMENSIONS}-dimensional embedding, got ${embedding.length}.`
    );
  }

  return embedding;
}

/**
 * Distill a resolved Discord support thread into a concise Problem + Solution summary.
 * Returns null if the thread lacks an actionable resolution.
 * @param {{ title: string, transcript: string }} params
 * @returns {Promise<string | null>}
 */
export async function distillThread({ title, transcript }) {
  const response = await createChatCompletion({
    model: env.DISTILL_MODEL,
    temperature: 0.2,
    max_tokens: 400,
    messages: [
      {
        role: 'system',
        content: [
          'You distill resolved Discord community support threads into a concise knowledge-base entry.',
          'Output a clear "Problem: ... Solution: ..." summary strictly under 850 characters.',
          'Include key error messages, commands, flags, or configuration names needed to recognize and fix the issue.',
          'Do not include usernames, greetings, or filler.',
          'If the thread does not contain a clear, actionable solution, respond with exactly: SKIP',
        ].join(' '),
      },
      {
        role: 'user',
        content: `Thread Title: ${title}\n\nTranscript:\n${transcript}`,
      },
    ],
  });

  const result = response.choices[0]?.message?.content?.trim();
  if (!result || result.toUpperCase() === 'SKIP') {
    return null;
  }

  return result;
}

/**
 * Generate a grounded support answer using retrieved thread chunks.
 * @param {{ question: string, contexts: Array<{ title: string, thread_url: string, content: string, similarity: number }> }} params
 * @returns {Promise<string>}
 */
export async function generateRagAnswer({ question, contexts }) {
  const formattedContext = contexts
    .map(
      (ctx, idx) =>
        `[${idx + 1}] Thread: ${ctx.title} (similarity: ${(ctx.similarity * 100).toFixed(0)}%)\n${ctx.content}`
    )
    .join('\n\n');

  const response = await createChatCompletion({
    model: env.CHAT_MODEL,
    temperature: 0.2,
    max_tokens: 800,
    messages: [
      {
        role: 'system',
        content: [
          'You are a helpful community support assistant.',
          'Answer the user question using ONLY the provided resolved support thread excerpts.',
          'Be concise, accurate, and actionable. Reference relevant steps or commands from the excerpts.',
          'If the excerpts do not contain enough information to answer confidently, state that clearly instead of guessing.',
        ].join(' '),
      },
      {
        role: 'user',
        content: `Question:\n${question}\n\nSupport Thread Excerpts:\n${formattedContext}`,
      },
    ],
  });

  return (
    response.choices[0]?.message?.content?.trim() ||
    'I could not generate an answer from the retrieved support threads.'
  );
}
