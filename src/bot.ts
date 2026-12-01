import type { Bot, Context } from "grammy";
import type { Update } from "grammy/types";
import { postCpuStickers } from "./cpu-stickers.js";
import { logError } from "./errors.js";
import { cpuSeat, type GameType, type TableTarget } from "./game.js";
import type { GameStore } from "./game-store.js";
import { confirmGroupExit, createGroupGame, newGroupGame, runGameCommand } from "./group-commands.js";
import { answerHand, selectedResult } from "./inline.js";
import { updateLobby, type LobbyAction } from "./lobby.js";
import {
  currentStatus, groupExitPrompt, lobbyReplies, practiceChoicesKeyboard, practiceMenuKeyboard,
  resumePracticeKeyboard, strings,
} from "./render.js";
import type { StickerCatalog } from "./stickers.js";
import { refreshTable } from "./table.js";

export const allowedUpdates: Array<Exclude<keyof Update, "update_id">> = [
  "message", "callback_query", "inline_query", "chosen_inline_result",
];

function callbackTarget(ctx: Context): TableTarget | null {
  const action = ctx.callbackQuery;
  if (action?.inline_message_id) return { inlineMessageId: action.inline_message_id };
  if (action?.message) return { chatId: action.message.chat.id, messageId: action.message.message_id };
  return null;
}

async function lobbyCallback(ctx: Context, store: GameStore, action: LobbyAction): Promise<void> {
  const target = callbackTarget(ctx);
  if (!target || !ctx.from) {
    await ctx.answerCallbackQuery({ text: strings.unavailable });
    return;
  }
  const { id, first_name, last_name } = ctx.from;
  const name = [first_name, last_name].filter(Boolean).join(" ");
  let text: string;
  try {
    text = lobbyReplies[await updateLobby(store, target, { id, name }, action)];
  } catch (error) {
    logError("Update lobby", error);
    text = strings.unavailable;
  }
  try {
    await ctx.answerCallbackQuery({ text });
  } finally {
    await refreshTable(ctx.api, store, target);
  }
}

export function configureBot(bot: Bot, username: string, store: GameStore, stickers: StickerCatalog): void {
  bot.on("inline_query", (ctx) => answerHand(ctx, store, stickers));
  bot.on("chosen_inline_result", (ctx) => selectedResult(ctx, store, stickers));
  bot.callbackQuery(/^lobby:(join|start|leave|end|end-practice)$/, (ctx) =>
    lobbyCallback(ctx, store, ctx.match[1] as LobbyAction),
  );
  bot.callbackQuery("move:receipt", (ctx) => ctx.answerCallbackQuery({ text: strings.movePending }));
  bot.callbackQuery("move:rejected", (ctx) => ctx.answerCallbackQuery({ text: strings.moveStale }));
  bot.callbackQuery(/^practice:(menu|big2|dominoes)$/, (ctx) =>
    practiceCallback(ctx, store, stickers, ctx.match[1] as "menu" | GameType),
  );
  bot.callbackQuery(/^group:(big2|dominoes)$/, (ctx) => createGroupGame(ctx, store, ctx.match[1] as GameType));
  bot.callbackQuery(/^exit:(leave|forfeit):([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/, (ctx) =>
    confirmGroupExit(ctx, store, ctx.match[1] as "leave" | "forfeit", ctx.match[2]),
  );
  bot.command("new", newGroupGame);
  bot.command("join", (ctx) => runGameCommand(ctx, store, "join"));
  bot.command("leave", (ctx) => runGameCommand(ctx, store, "leave"));
  bot.command(["end", "terminate"], (ctx) => runGameCommand(ctx, store, "end"));
  bot.command("start", async (ctx) => {
    if (ctx.chat.type !== "private") {
      await runGameCommand(ctx, store, "start");
      return;
    }
    if (ctx.match !== "status" || !ctx.from) {
      const help = [strings.showHelp(username), strings.practiceHelp].join("\n\n");
      await ctx.reply(help, { reply_markup: practiceMenuKeyboard });
      return;
    }
    let status: string;
    try {
      status = currentStatus(await store.active(ctx.from.id), ctx.from.id);
    } catch (error) {
      logError("Read player status", error);
      status = strings.unavailable;
    }
    await ctx.reply(status);
  });
  bot.catch(({ error, ctx }) => logError(`Telegram update ${ctx.update.update_id}`, error));
}

async function practiceCallback(
  ctx: Context, store: GameStore, stickers: StickerCatalog, choice: "menu" | GameType,
): Promise<void> {
  const message = ctx.callbackQuery?.message;
  const user = ctx.from;
  if (!message || message.chat.type !== "private" || !user) {
    await ctx.answerCallbackQuery({ text: strings.unavailable });
    return;
  }

  try {
    if (choice === "menu") {
      const game = await store.active(user.id);
      if (game && cpuSeat(game.players) === -1) {
        const { text, reply_markup } = groupExitPrompt(game);
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(text, { reply_markup });
        return;
      }
      await ctx.answerCallbackQuery();
      await ctx.editMessageText(game ? strings.practiceResume : strings.practiceChoose, {
        reply_markup: game ? resumePracticeKeyboard(game.type) : practiceChoicesKeyboard,
      });
      return;
    }

    const target = { chatId: message.chat.id, messageId: message.message_id };
    const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    const result = await store.openGame(choice, "cpu", { id: user.id, name }, target);
    if (result.kind !== "ready") {
      const active = await store.active(user.id);
      const text = active && cpuSeat(active.players) !== -1 ? strings.practiceResume : strings.practiceBlocked;
      await ctx.answerCallbackQuery({ text, show_alert: true });
      return;
    }
    try {
      await ctx.answerCallbackQuery();
    } finally {
      await refreshTable(ctx.api, store, target);
      if (result.opening) await postCpuStickers(ctx.api, target.chatId, result.opening, stickers);
    }
  } catch (error) {
    logError("Open CPU practice", error);
    await ctx.answerCallbackQuery({ text: strings.unavailable }).catch(() => {});
  }
}
