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
as $$
  select
    tc.id,
    tc.thread_id,
    st.title,
    st.thread_url,
    tc.content,
    1 - (tc.embedding <=> query_embedding) as similarity
  from thread_chunks tc
  join support_threads st on st.thread_id = tc.thread_id
  where 1 - (tc.embedding <=> query_embedding) > match_threshold
  order by tc.embedding <=> query_embedding
  limit match_count;
$$;
