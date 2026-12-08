import cron from 'node-cron';
import { ingestResolvedThreads } from './ingestThreads.js';

/**
 * Start the daily cron job (every 24h) with a 25h lookback window for overlap safety.
 * @param {import('discord.js').Client} client
 */
export function startScheduler(client) {
  let isRunning = false;

  const task = cron.schedule('0 0 * * *', async () => {
    if (isRunning) {
      console.warn('[scheduler] Previous ingestion run still in progress; skipping tick.');
      return;
    }

    isRunning = true;
    console.log('[scheduler] Starting scheduled 24h thread ingestion (25h lookback)...');

    try {
      await ingestResolvedThreads(client, { lookbackHours: 25 });
    } catch (error) {
      console.error('[scheduler] Scheduled ingestion failed:', error);
    } finally {
      isRunning = false;
    }
  });

  console.log('[scheduler] Daily thread ingestion scheduled (cron: "0 0 * * *").');
  return task;
}
