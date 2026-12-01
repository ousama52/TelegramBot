import type { Context } from "grammy";
import { logError } from "./errors.js";
import { cpuSeat, type GameType } from "./game.js";
import type { GameStore } from "./game-store.js";
import { updateLobby, type LobbyAction } from "./lobby.js";
import { groupExitPrompt, groupMenuKeyboard, lobbyReplies, practiceMenuKeyboard, strings } from "./render.js";
import { refreshTable } from "./table.js";

export async function newGroupGame(ctx: Context): Promise<void> {
  if (ctx.chat?.type === "group" || ctx.chat?.type === "supergroup") {
    await ctx.reply(strings.groupChoose, { reply_markup: groupMenuKeyboard });
  }
}

export async function createGroupGame(ctx: Context, store: GameStore, type: GameType): Promise<void> {
  const message = ctx.callbackQuery?.message;
  const user = ctx.from;
  if (!message || !user || (message.chat.type !== "group" && message.chat.type !== "supergroup")) {
    await ctx.answerCallbackQuery({ text: strings.unavailable });
    return;
  }
  const target = { chatId: message.chat.id, messageId: message.message_id };
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
  try {
    const result = await store.openGame(type, "multiplayer", { id: user.id, name }, target);
    if (result.kind !== "ready") {
      await ctx.answerCallbackQuery({ text: result.kind === "occupied" ? strings.groupOccupied : strings.lobbyBusy });
      return;
    }
    await ctx.answerCallbackQuery();
    await refreshTable(ctx.api, store, target);
  } catch (error) {
    logError("Create group lobby", error);
    await ctx.answerCallbackQuery({ text: strings.unavailable }).catch(() => {});
  }
}

export async function runGameCommand(
  ctx: Context, store: GameStore, action: Extract<LobbyAction, "join" | "start" | "leave" | "end">,
): Promise<void> {
  const { chat, from: user } = ctx;
  if (!chat || !user) return;
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
  try {
    if (chat.type === "private") {
      if (action !== "end" && action !== "leave") return;
      const game = await store.active(user.id);
      if (!game) {
        await ctx.reply(strings.noGameToExit, { reply_markup: practiceMenuKeyboard });
        return;
      }
      const practice = cpuSeat(game.players) !== -1;
      if (!practice && (action === "leave" || game.hostId !== user.id)) {
        const { text, reply_markup } = groupExitPrompt(game);
        await ctx.reply(text, { reply_markup });
        return;
      }
      const result = await updateLobby(store, { id: game.id }, { id: user.id, name }, practice ? "end-practice" : "end");
      await refreshTable(ctx.api, store, game.target);
      await ctx.reply(lobbyReplies[result], { reply_markup: practiceMenuKeyboard });
      return;
    }
    if (chat.type !== "group" && chat.type !== "supergroup") return;
    const target = await store.groupTarget(chat.id);
    if (!target) {
      if (action === "start") await newGroupGame(ctx);
      else await ctx.reply(strings.groupNoGame);
      return;
    }
    const result = await updateLobby(store, target, { id: user.id, name }, action);
    await refreshTable(ctx.api, store, target);
    await ctx.reply(lobbyReplies[result]);
  } catch (error) {
    logError("Run Telegram game command", error);
    await ctx.reply(strings.unavailable);
  }
}

export async function confirmGroupExit(
  ctx: Context, store: GameStore, action: "leave" | "forfeit", id: string,
): Promise<void> {
  const user = ctx.from;
  if (ctx.chat?.type !== "private" || !user) {
    await ctx.answerCallbackQuery({ text: strings.unavailable });
    return;
  }
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
  try {
    const result = await updateLobby(store, { id }, { id: user.id, name }, action);
    await ctx.answerCallbackQuery();
    await Promise.all([
      refreshTable(ctx.api, store, { id }),
      ctx.editMessageText(lobbyReplies[result], { reply_markup: practiceMenuKeyboard }),
    ]);
  } catch (error) {
    logError("Leave group game from private chat", error);
    await ctx.answerCallbackQuery({ text: strings.unavailable }).catch(() => {});
  }
}
