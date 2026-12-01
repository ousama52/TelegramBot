import "./local-env.js";
import { Bot } from "grammy";
import { requireSetting, verifyBotUsername } from "../src/config.js";
import { logError } from "../src/errors.js";
import { groupCommands, privateCommands } from "../src/render.js";

async function registerCommands(): Promise<void> {
  const bot = new Bot(requireSetting("BOT_TOKEN"));
  await bot.init();
  const username = verifyBotUsername(bot.botInfo.username);
  await bot.api.setMyCommands(groupCommands, { scope: { type: "all_group_chats" } });
  await bot.api.setMyCommands(privateCommands, { scope: { type: "all_private_chats" } });
  console.log(`Registered group and private slash commands for @${username}.`);
}

registerCommands().catch((error) => {
  logError("Register Telegram commands", error);
  process.exitCode = 1;
});
