import 'dotenv/config';

const REQUIRED_ENV_VARS = [
  'DISCORD_TOKEN',
  'DISCORD_CLIENT_ID',
  'DISCORD_GUILD_ID',
  'SUPPORT_FORUM_CHANNEL_ID',
  'RESOLVED_TAG_ID',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'OPENROUTER_API_KEY',
];

const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]?.trim());

if (missing.length > 0) {
  throw new Error(
    `Missing required environment variables: ${missing.join(', ')}. Check your .env file against .env.example.`
  );
}

const DISTILL_MODEL = process.env.DISTILL_MODEL?.trim() || 'openrouter/free';
const CHAT_MODEL = process.env.CHAT_MODEL?.trim() || 'openrouter/free';

function assertFreeTierModel(name, modelId) {
  if (modelId !== 'openrouter/free' && !modelId.endsWith(':free')) {
    throw new Error(
      `${name} ("${modelId}") must be an OpenRouter free-tier model ("openrouter/free" or ending in ":free").`
    );
  }
}

assertFreeTierModel('DISTILL_MODEL', DISTILL_MODEL);
assertFreeTierModel('CHAT_MODEL', CHAT_MODEL);

/**
 * Validated, immutable application configuration.
 */
export const env = Object.freeze({
  DISCORD_TOKEN: process.env.DISCORD_TOKEN.trim(),
  DISCORD_CLIENT_ID: process.env.DISCORD_CLIENT_ID.trim(),
  DISCORD_GUILD_ID: process.env.DISCORD_GUILD_ID.trim(),
  SUPPORT_FORUM_CHANNEL_ID: process.env.SUPPORT_FORUM_CHANNEL_ID.trim(),
  RESOLVED_TAG_ID: process.env.RESOLVED_TAG_ID.trim(),
  SUPABASE_URL: process.env.SUPABASE_URL.trim(),
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY.trim(),
  EMBEDDING_MODEL: process.env.EMBEDDING_MODEL?.trim() || 'Xenova/all-MiniLM-L6-v2',
  TRANSFORMERS_CACHE_DIR: process.env.TRANSFORMERS_CACHE_DIR?.trim() || './.cache/transformers',
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY.trim(),
  OPENROUTER_API_KEY_2: process.env.OPENROUTER_API_KEY_2?.trim() || null,
  DISTILL_MODEL,
  CHAT_MODEL,
});
