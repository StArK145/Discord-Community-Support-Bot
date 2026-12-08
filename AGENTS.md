# Project Rules: Discord AI Community Support Bot

- **Module System:** Always use Node.js ES Modules (`"type": "module"`) with explicit `.js` file extensions in relative imports.
- **Embeddings Constraint:** Always use `@huggingface/transformers` with `Xenova/all-MiniLM-L6-v2` (`dtype: 'q8'`, 384 dimensions, `pooling: 'mean'`, `normalize: true`). Never change vector dimensions from `384`.
- **Chunk Length Constraint:** `all-MiniLM-L6-v2` truncates inputs past 256 word-pieces. Never pass text longer than 850 characters into `generateEmbedding()`.
- **Similarity Threshold:** Keep default `match_threshold` at `0.60` in Supabase RPC queries.
- **LLM Provider:** Use the `openai` SDK pointed at `https://openrouter.ai/api/v1` with `OPENROUTER_API_KEY`.
- **Discord Interaction Safety:** Always call `await interaction.deferReply()` as the first line in `/ask` before running embeddings or LLM calls.