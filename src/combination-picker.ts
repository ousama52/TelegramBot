import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { requireSetting } from "./config.js";
import type { Game } from "./game.js";
import type { Card } from "./games/big2/cards.js";

export const combinationQuery = "combo";
const key = () => createHash("sha256").update("telegram-big2-combination:").update(requireSetting("BOT_TOKEN")).digest();
const context = (game: Game, seat: number) => Buffer.from(`${game.id}:${game.version}:${game.players[seat].id}`);

export function sealCards(game: Game, seat: number, cards: readonly Card[]): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(context(game, seat));
  return Buffer.concat([iv, cipher.update(Buffer.from(cards)), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

export function openCards(game: Game, seat: number, token: string): Card[] | null {
  if (!/^[A-Za-z0-9_-]{39,44}$/.test(token)) return null;
  const data = Buffer.from(token, "base64url");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
    decipher.setAAD(context(game, seat));
    decipher.setAuthTag(data.subarray(-16));
    return [...Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()])];
  } catch {
    return null;
  }
}
