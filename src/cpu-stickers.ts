import type { Api } from "grammy";
import { logError } from "./errors.js";
import type { GameState } from "./game.js";
import { cardKey } from "./games/big2/cards.js";
import { tileKey } from "./games/dominoes/index.js";
import type { StickerCatalog } from "./stickers.js";

export async function postCpuStickers(
  api: Api, chatId: number, steps: readonly GameState[], stickers: StickerCatalog,
): Promise<void> {
  for (const state of steps) {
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
