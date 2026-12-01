import type { Context } from "grammy";
import { combinationQuery, combinationSizes } from "./big2-spread.js";
import { postCpuPlays } from "./cpu-plays.js";
import { logError } from "./errors.js";
import { cpuSeat } from "./game.js";
import type { GameStore } from "./game-store.js";
import { combinationMenu, combinationResults, handResults, newGameResults, type InlineAnswer } from "./inline-results.js";
import { decodeMove, decodeNewGame, playMove, type MoveResult } from "./move.js";
import { cpuQuery, currentStatus, inlineNotice, moveLine, practiceTurn, strings } from "./render.js";
import type { StickerCatalog } from "./stickers.js";
import { editInlineNotice, editMediaReceipt, refreshTable } from "./table.js";

const notice = (message: string): InlineAnswer => ({ results: [], button: inlineNotice(message) });

async function availableResults(
  store: GameStore, stickers: StickerCatalog, query: NonNullable<Context["inlineQuery"]>,
): Promise<InlineAnswer> {
  if (query.chat_type === "channel") return notice(strings.chatOnly);
  const privateChat = query.chat_type === "private" || query.chat_type === "sender";
  const game = await store.active(query.from.id);
  if (!game) {
    const practice = privateChat || query.query.trim().toLowerCase() === cpuQuery;
    return { results: newGameResults(practice ? "cpu" : "multiplayer") };
  }
  if (privateChat && cpuSeat(game.players) === -1) {
    return notice(query.query.trim().toLowerCase() === cpuQuery ? strings.practiceBlocked : strings.groupOnly);
  }
  const seat = game.players.findIndex(({ id }) => id === query.from.id);
  if (!game.state || seat === -1) return notice(currentStatus(game, query.from.id));
  const text = query.query.trim();
  if (game.type === "big2") {
    const size = combinationSizes.find((count) => text === `${combinationQuery} ${count}`);
    if (size) return combinationResults(game, seat, size, query.offset);
    if (text === combinationQuery || text.startsWith(`${combinationQuery}:`)) return combinationMenu(game, seat);
  }
  return handResults(game, seat, stickers);
}

export async function answerHand(ctx: Context, store: GameStore, stickers: StickerCatalog): Promise<void> {
  if (!ctx.inlineQuery) return;
  let answer: InlineAnswer;
  try {
    answer = await availableResults(store, stickers, ctx.inlineQuery);
  } catch (error) {
    logError("Read inline results", error);
    answer = notice(strings.unavailable);
  }
  const { results, ...options } = answer;
  await ctx.answerInlineQuery(results, { is_personal: true, cache_time: 0, ...options });
}

export async function selectedResult(ctx: Context, store: GameStore, stickers: StickerCatalog): Promise<void> {
  const selection = ctx.chosenInlineResult;
  if (!selection) return;
  const { result_id, from, inline_message_id } = selection;
  const newGame = decodeNewGame(result_id);
  if (newGame && inline_message_id) {
    try {
      const name = [from.first_name, from.last_name].filter(Boolean).join(" ");
      const result = await store.openGame(newGame.type, newGame.mode, { id: from.id, name }, { inlineMessageId: inline_message_id });
      if (result.kind === "busy") await editInlineNotice(ctx.api, inline_message_id, strings.lobbyBusy);
      else await refreshTable(ctx.api, store, { inlineMessageId: inline_message_id });
    } catch (error) {
      logError("Open game", error);
      await editInlineNotice(ctx.api, inline_message_id, strings.unavailable);
    }
    return;
  }

  const media = result_id.startsWith("s:");
  const move = decodeMove(media ? result_id.slice(2) : result_id);
  if (!move) return;
  let receipt: string;
  let result: MoveResult | undefined;
  try {
    result = await playMove(store, from.id, move, inline_message_id);
    receipt = result.kind === "stale" ? strings.moveStale : strings.moveAccepted;
  } catch (error) {
    logError("Play move", error);
    receipt = strings.unavailable;
  }
  const table = refreshTable(ctx.api, store, { id: move.id });
  if (inline_message_id) {
    await (media
      ? editMediaReceipt(ctx.api, inline_message_id, receipt)
      : result?.kind === "duplicate" ? Promise.resolve()
      : editInlineNotice(ctx.api, inline_message_id, result?.kind === "played"
        ? moveLine(result.game, result.steps[0]) || receipt : receipt));
  }
  await table;
  if (result?.kind === "played" && cpuSeat(result.game.players) !== -1 && "chatId" in result.game.target) {
    const { text, keyboard } = practiceTurn(result.game, result.steps);
    try {
      await postCpuPlays(ctx.api, result.game.target.chatId, result.steps.slice(1), stickers);
      await ctx.api.sendMessage(result.game.target.chatId, text, { reply_markup: keyboard });
    } catch (error) {
      logError("Post CPU turn summary", error);
    }
  }
}
