# Discord AI Community Support Bot

An AI-powered Discord community support bot built with Node.js (ES Modules), `discord.js` v14, Supabase (`pgvector`), local `@huggingface/transformers` embeddings (`Xenova/all-MiniLM-L6-v2`), and OpenRouter free-tier LLMs with automatic API key failover.

---

## Try the Bot on Discord

Join the test Discord server to try the bot live:

**Discord Invite:** https://discord.gg/YpS6yXFsW

### 1. Ask a Question (`/ask`)
1. Join the server using the invite link above.
2. In a channel where the bot is active, type `/ask` and enter a support question in the `question` option, for example:
   - `How do I fix the ENOENT .env error when starting the dev server?`
3. The bot will:
   - Embed your question locally using `Xenova/all-MiniLM-L6-v2` (384 dimensions).
   - Search Supabase (`pgvector`) for matching resolved forum threads.
   - Reply with a grounded answer and clickable links to the source threads.

### 2. Test Live Forum Ingestion
1. Open the support **Forum** channel in the server.
2. Create a new post describing a problem and reply inside the thread with the solution.
3. Apply the **Resolved** tag to the post.
4. The bot automatically detects the `Resolved` tag (`ThreadUpdate` / `ThreadCreate` trigger), distills a concise `Problem + Solution` summary, generates 384-d embeddings, and stores it in Supabase.
5. Run `/ask` with a related question to verify the newly resolved post is retrieved and cited.

---

## Self-Hosting & Setup

### Prerequisites
- Node.js 18+ (ES Modules)
- A Discord Bot Application (with **Message Content Intent** enabled)
- A Supabase project with [supabase/schema.sql](supabase/schema.sql) applied
- At least one OpenRouter API key (free-tier models: `openrouter/free` or `*:free`)

### Configuration
1. Copy `.env.example` to `.env` and fill in your credentials:
   - **Discord:** `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_GUILD_ID`, `SUPPORT_FORUM_CHANNEL_ID`, `RESOLVED_TAG_ID`
   - **Supabase:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - **OpenRouter:** `OPENROUTER_API_KEY`, optional `OPENROUTER_API_KEY_2` (automatic failover), `DISTILL_MODEL=openrouter/free`, `CHAT_MODEL=openrouter/free`
2. Install dependencies:
   ```bash
   npm install
   ```
3. Register slash commands and run an initial backfill:
   ```bash
   npm run deploy-commands
   npm run ingest -- --all
   ```
4. Start the bot:
   ```bash
   npm start
   ```

### Scripts
- `npm start` — Start the bot (`node src/index.js`)
- `npm run dev` — Start the bot in watch mode (`node --watch src/index.js`)
- `npm run deploy-commands` — Register `/ask` slash command to your guild
- `npm run ingest` — Run the ingestion pipeline once (pass `-- --all` for full backfill)

### Project Structure
- `src/config/` — Environment validation (`env.js`) and Supabase client (`supabase.js`)
- `src/commands/` — Discord slash commands (`ask.js`)
- `src/services/` — Embeddings & OpenRouter failover (`ai.js`), vector search/upsert (`vectorStore.js`), RAG orchestration (`rag.js`)
- `src/pipeline/` — Thread transcript distillation & chunking (`processor.js`), forum ingestion (`ingestThreads.js`, `runIngestOnce.js`), 24h cron (`scheduler.js`)
- `src/utils/` — Discord embed formatter (`formatEmbed.js`)
- `supabase/` — `pgvector` schema and `match_support_chunks` RPC (`schema.sql`)
