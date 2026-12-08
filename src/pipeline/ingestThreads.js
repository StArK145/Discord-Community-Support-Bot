import { ChannelType, SnowflakeUtil } from 'discord.js';
import { env } from '../config/env.js';
import { getThreadRecord, upsertThreadWithChunks } from '../services/vectorStore.js';
import { processThread } from './processor.js';

const MAX_MESSAGES_PER_THREAD = 200;
const inFlightThreads = new Set();

async function fetchThreadMessages(thread) {
  const collected = [];
  let before;

  while (collected.length < MAX_MESSAGES_PER_THREAD) {
    const batch = await thread.messages.fetch({
      limit: 100,
      ...(before ? { before } : {}),
    });

    if (batch.size === 0) break;
    collected.push(...batch.values());
    before = batch.last().id;

    if (batch.size < 100) break;
  }

  return collected;
}

function getLastActivityTimestamp(thread) {
  const snowflakeTs = thread.lastMessageId
    ? Number(SnowflakeUtil.timestampFrom(thread.lastMessageId))
    : thread.createdTimestamp || 0;
  return Math.max(snowflakeTs, thread.archiveTimestamp || 0);
}

/**
 * Ingest a single resolved forum thread if it has new messages since last ingestion.
 * Returns 'ingested' | 'skipped'.
 * @param {import('discord.js').ThreadChannel} thread
 * @returns {Promise<'ingested' | 'skipped'>}
 */
export async function ingestSingleThread(thread) {
  if (inFlightThreads.has(thread.id)) {
    return 'skipped';
  }

  inFlightThreads.add(thread.id);
  try {
    const messages = await fetchThreadMessages(thread);
    if (messages.length === 0) {
      return 'skipped';
    }

    const sorted = [...messages].sort((a, b) => a.createdTimestamp - b.createdTimestamp);
    const lastMessageId = sorted[sorted.length - 1].id;

    const existing = await getThreadRecord(thread.id);
    if (existing && existing.last_message_id === lastMessageId) {
      return 'skipped';
    }

    const lastActivityMs = getLastActivityTimestamp(thread);
    const processed = await processThread({
      threadId: thread.id,
      guildId: thread.guildId,
      title: thread.name,
      threadUrl: thread.url,
      lastMessageId,
      resolvedAt: new Date(lastActivityMs || Date.now()).toISOString(),
      messages: sorted,
    });

    if (!processed) {
      return 'skipped';
    }

    await upsertThreadWithChunks(processed);
    console.log(`[ingest] Stored "${thread.name}" (${processed.chunks.length} chunk(s))`);
    return 'ingested';
  } finally {
    inFlightThreads.delete(thread.id);
  }
}

/**
 * Scan the configured Discord Forum channel for resolved threads within the lookback window,
 * distill them, generate embeddings, and store them in Supabase.
 * @param {import('discord.js').Client} client
 * @param {{ lookbackHours?: number }} [options]
 */
export async function ingestResolvedThreads(client, { lookbackHours = 25 } = {}) {
  const channel = await client.channels.fetch(env.SUPPORT_FORUM_CHANNEL_ID);
  if (!channel || channel.type !== ChannelType.GuildForum) {
    throw new Error(
      `SUPPORT_FORUM_CHANNEL_ID (${env.SUPPORT_FORUM_CHANNEL_ID}) is not a valid Forum channel.`
    );
  }

  const [activeResult, archivedResult] = await Promise.all([
    channel.threads.fetchActive(),
    channel.threads.fetchArchived({ limit: 100 }),
  ]);

  const threadMap = new Map();
  for (const thread of activeResult.threads.values()) {
    threadMap.set(thread.id, thread);
  }
  for (const thread of archivedResult.threads.values()) {
    threadMap.set(thread.id, thread);
  }

  const cutoffMs = Number.isFinite(lookbackHours)
    ? Date.now() - lookbackHours * 60 * 60 * 1000
    : 0;

  const stats = {
    scanned: 0,
    skipped: 0,
    ingested: 0,
    failed: 0,
  };

  for (const thread of threadMap.values()) {
    if (!thread.appliedTags?.includes(env.RESOLVED_TAG_ID)) {
      continue;
    }

    const lastActivityMs = getLastActivityTimestamp(thread);
    if (lastActivityMs < cutoffMs) {
      continue;
    }

    stats.scanned += 1;

    try {
      const outcome = await ingestSingleThread(thread);
      if (outcome === 'ingested') {
        stats.ingested += 1;
      } else {
        stats.skipped += 1;
      }
    } catch (error) {
      stats.failed += 1;
      console.error(`[ingest] Failed thread ${thread.id} ("${thread.name}"):`, error);
    }
  }

  console.log(
    `[ingest] Complete — scanned: ${stats.scanned}, ingested: ${stats.ingested}, skipped: ${stats.skipped}, failed: ${stats.failed}`
  );
  return stats;
}
