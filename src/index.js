import http from 'node:http';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { env } from './config/env.js';
import { generateEmbedding } from './services/ai.js';
import * as askCommand from './commands/ask.js';
import { ingestSingleThread } from './pipeline/ingestThreads.js';
import { startScheduler } from './pipeline/scheduler.js';

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.MessageContent],
});

let scheduledTask = null;

// Minimal HTTP server so Render free-tier Web Services detect an open $PORT.
const port = Number(process.env.PORT) || 3000;
const healthServer = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ status: 'ok', botReady: client.isReady() }));
});

healthServer.listen(port, '0.0.0.0', () => {
  console.log(`[http] Health server listening on port ${port}`);
});

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`[bot] Logged in as ${readyClient.user.tag}`);

  try {
    console.log('[bot] Warming up local embedding model...');
    await generateEmbedding('warmup');
    console.log('[bot] Embedding model ready.');
  } catch (error) {
    console.error('[bot] Failed to warm up embedding model:', error);
  }

  scheduledTask = startScheduler(readyClient);
});

client.on(Events.ThreadUpdate, async (oldThread, newThread) => {
  if (newThread.parentId !== env.SUPPORT_FORUM_CHANNEL_ID) return;

  const hadResolvedTag = oldThread.appliedTags?.includes(env.RESOLVED_TAG_ID) ?? false;
  const hasResolvedTag = newThread.appliedTags?.includes(env.RESOLVED_TAG_ID) ?? false;
  if (hadResolvedTag || !hasResolvedTag) return;

  console.log(`[trigger] Thread "${newThread.name}" marked resolved. Ingesting...`);
  try {
    await ingestSingleThread(newThread);
  } catch (error) {
    console.error(`[trigger] Failed to ingest resolved thread ${newThread.id}:`, error);
  }
});

client.on(Events.ThreadCreate, async (thread, newlyCreated) => {
  if (!newlyCreated) return;
  if (thread.parentId !== env.SUPPORT_FORUM_CHANNEL_ID) return;
  if (!thread.appliedTags?.includes(env.RESOLVED_TAG_ID)) return;

  console.log(`[trigger] New thread "${thread.name}" created with resolved tag. Ingesting...`);
  try {
    await ingestSingleThread(thread);
  } catch (error) {
    console.error(`[trigger] Failed to ingest new resolved thread ${thread.id}:`, error);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== askCommand.data.name) return;

  await askCommand.execute(interaction);
});

function shutdown(signal) {
  console.log(`[bot] Received ${signal}, shutting down...`);
  if (scheduledTask) {
    scheduledTask.stop();
  }
  healthServer.close();
  client.destroy();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

client.login(env.DISCORD_TOKEN).catch((error) => {
  console.error('[bot] Failed to log in:', error);
  process.exit(1);
});
