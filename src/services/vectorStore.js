import { supabase } from '../config/supabase.js';

/**
 * Fetch an existing support_threads record by thread_id.
 * @param {string} threadId
 */
export async function getThreadRecord(threadId) {
  const { data, error } = await supabase
    .from('support_threads')
    .select('thread_id, last_message_id, updated_at')
    .eq('thread_id', threadId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch thread ${threadId}: ${error.message}`);
  }

  return data;
}

/**
 * Upsert thread metadata and replace its associated vector chunks atomically-as-possible.
 * @param {{
 *   threadId: string,
 *   guildId: string,
 *   title: string,
 *   threadUrl: string,
 *   lastMessageId: string | null,
 *   resolvedAt: string,
 *   chunks: Array<{ content: string, embedding: number[] }>
 * }} params
 */
export async function upsertThreadWithChunks({
  threadId,
  guildId,
  title,
  threadUrl,
  lastMessageId,
  resolvedAt,
  chunks,
}) {
  const now = new Date().toISOString();

  const { error: upsertError } = await supabase.from('support_threads').upsert(
    {
      thread_id: threadId,
      guild_id: guildId,
      title,
      thread_url: threadUrl,
      last_message_id: lastMessageId,
      resolved_at: resolvedAt,
      updated_at: now,
    },
    { onConflict: 'thread_id' }
  );

  if (upsertError) {
    throw new Error(`Failed to upsert support_threads (${threadId}): ${upsertError.message}`);
  }

  const { error: deleteError } = await supabase
    .from('thread_chunks')
    .delete()
    .eq('thread_id', threadId);

  if (deleteError) {
    throw new Error(`Failed to clear old chunks for ${threadId}: ${deleteError.message}`);
  }

  if (chunks.length === 0) {
    return;
  }

  const rows = chunks.map((chunk) => ({
    thread_id: threadId,
    content: chunk.content,
    embedding: chunk.embedding,
  }));

  const { error: insertError } = await supabase.from('thread_chunks').insert(rows);

  if (insertError) {
    throw new Error(`Failed to insert chunks for ${threadId}: ${insertError.message}`);
  }
}

/**
 * Search for similar support thread chunks using pgvector cosine similarity.
 * @param {number[]} queryEmbedding
 * @param {{ matchThreshold?: number, matchCount?: number }} [options]
 */
export async function searchSimilarChunks(
  queryEmbedding,
  { matchThreshold = 0.60, matchCount = 5 } = {}
) {
  const { data, error } = await supabase.rpc('match_support_chunks', {
    query_embedding: queryEmbedding,
    match_threshold: matchThreshold,
    match_count: matchCount,
  });

  if (error) {
    throw new Error(`Vector search failed: ${error.message}`);
  }

  return data ?? [];
}
