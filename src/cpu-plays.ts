import { InputFile, type Api } from "grammy";
import { renderSpread } from "./big2-spread.js";
import { logError } from "./errors.js";
import type { GameState } from "./game.js";
import { cardKey } from "./games/big2/cards.js";
import { tileKey } from "./games/dominoes/index.js";
import type { StickerCatalog } from "./stickers.js";

export async function postCpuPlays(
  api: Api, chatId: number, steps: readonly GameState[], stickers: StickerCatalog,
): Promise<void> {
  for (const state of steps) {
    if (state.type === "big2" && state.action?.kind === "play" && state.lastPlay && state.lastPlay.cards.length > 1) {
      try {
        const spread = await renderSpread(state.lastPlay.cards);
        await api.sendPhoto(chatId, new InputFile(spread, "big2-play.jpg"));
      } catch (error) {
        logError("Post CPU Big 2 spread", error);
      }
      continue;
    }
    const keys = state.type === "dominoes"
      ? (state.action?.kind === "place" ? [tileKey(state.action.tile)] : [])
      : (state.action?.kind === "play" ? state.lastPlay?.cards.map(cardKey) ?? [] : []);
    for (const key of keys) {
      const fileId = stickers[state.type].get(key);
      if (!fileId) continue;
      try {
        await api.sendSticker(chatId, fileId);
      } catch (error) {
        logError("Post CPU play sticker", error);
      }
    }
  }
}
