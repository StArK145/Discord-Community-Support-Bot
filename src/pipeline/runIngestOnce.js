import { Client, Events, GatewayIntentBits } from 'discord.js';
import { env } from '../config/env.js';
import { generateEmbedding } from '../services/ai.js';
import { ingestResolvedThreads } from './ingestThreads.js';

async function main() {
  const fullBackfill = process.argv.includes('--all');
  const lookbackHours = fullBackfill ? Infinity : 25;

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.MessageContent],
  });

  try {
    await new Promise((resolve, reject) => {
      client.once(Events.ClientReady, resolve);
      client.once(Events.Error, reject);
      client.login(env.DISCORD_TOKEN).catch(reject);
    });

    console.log(`[ingest] Logged in as ${client.user.tag}. Warming up embedding model...`);
    await generateEmbedding('warmup');

    console.log(
      `[ingest] Starting ${fullBackfill ? 'full backfill' : '25h lookback'} ingestion...`
    );
    await ingestResolvedThreads(client, { lookbackHours });
  } finally {
    client.destroy();
  }
}

main().catch((error) => {
  console.error('[ingest] Fatal error:', error);
  process.exitCode = 1;
});
