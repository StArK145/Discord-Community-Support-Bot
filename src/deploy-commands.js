import { REST, Routes } from 'discord.js';
import { env } from './config/env.js';
import * as askCommand from './commands/ask.js';

const commands = [askCommand.data.toJSON()];
const rest = new REST().setToken(env.DISCORD_TOKEN);

async function deploy() {
  console.log(`Registering ${commands.length} guild slash command(s)...`);

  await rest.put(
    Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, env.DISCORD_GUILD_ID),
    { body: commands }
  );

  console.log('Successfully registered guild slash commands.');
}

deploy().catch((error) => {
  console.error('Failed to deploy slash commands:', error);
  process.exitCode = 1;
});
