# Project Specification: Discord AI Community Support Bot

## 1. Tech Stack & Architecture
- **Runtime:** Node.js (ES Modules, `"type": "module"`)
- **Discord Client:** `discord.js` v14 (Slash commands + Forum channel thread reader)
- **Database:** Supabase (`@supabase/supabase-js`) with `pgvector` (`vector(384)`)
- **Local Embeddings:** `@huggingface/transformers` running **`Xenova/all-MiniLM-L6-v2`** (`dtype: 'q8'`, 384 dimensions, mean pooling, L2 normalized)
- **LLM Provider:** OpenRouter (`openai` SDK configured with `baseURL: "https://openrouter.ai/api/v1"`)
- **Scheduler:** `node-cron` (runs every 24h with a 25h lookback window for overlap safety)

---

## 2. Critical Model Constraints (`Xenova/all-MiniLM-L6-v2`)
- **Dimensions:** Strictly `384`.
- **Max Token Length:** `all-MiniLM-L6-v2` truncates inputs after **256 word-pieces (~180 words / ~900 characters)**.
  - The LLM distillation prompt during ingestion MUST produce concise `Problem + Solution` summaries under **850 characters** (or split longer threads into <= 850-char chunks with 100-char overlap).
- **Similarity Threshold:** Use `0.60` as default `match_threshold` in Supabase RPC (MiniLM scores lower than BGE/OpenAI; `0.55–0.65` is the sweet spot).
- **Startup Warmup:** Call `await generateEmbedding('warmup')` once during bot startup in `src/index.js` and cache ONNX weights in `./.cache/transformers` so the first `/ask` command doesn't hit cold-start latency.

---

## 3. Supabase Database Schema (`supabase/schema.sql`)

```sql
create extension if not exists vector;

create table if not exists support_threads (
  thread_id text primary key,
  guild_id text not null,
  title text not null,
  thread_url text not null,
  last_message_id text,
  resolved_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists thread_chunks (
  id bigserial primary key,
  thread_id text references support_threads(thread_id) on delete cascade,
  content text not null,
  embedding vector(384),
  created_at timestamptz default now()
);

create index if not exists thread_chunks_embedding_idx
  on thread_chunks using hnsw (embedding vector_cosine_ops);

create or replace function match_support_chunks (
  query_embedding vector(384),
  match_threshold float default 0.60,
  match_count int default 5
)
returns table (
  id bigint,
  thread_id text,
  title text,
  thread_url text,
  content text,
  similarity float
)
language sql stable
as $$ select tc.id, tc.thread_id, st.title, st.thread_url, tc.content, 1 - (tc.embedding <=> query_embedding) as similarity from thread_chunks tc join support_threads st on st.thread_id = tc.thread_id where 1 - (tc.embedding <=> query_embedding) > match_threshold order by tc.embedding <=> query_embedding limit match_count; $$;