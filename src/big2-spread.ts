import { resolve } from "node:path";
import sharp from "sharp";
import { cardKey, DECK, type Card } from "./games/big2/cards.js";
import { scoreHand } from "./games/big2/hands.js";

export const combinationQuery = "combo";
export const combinationSizes = [2, 3, 5] as const;
export type CombinationSize = (typeof combinationSizes)[number];
const cardWidth = 176;
const cardHeight = 264;
const gap = 10;
const margin = 12;
const faces = new Map<Card, Promise<Buffer>>();

export function spreadSize(count: number) {
  return { width: margin * 2 + count * cardWidth + (count - 1) * gap, height: margin * 2 + cardHeight };
}

export function spreadUrl(cards: readonly Card[]): string | undefined {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = host ? `https://${host}` : process.env.WEBHOOK_URL;
  if (!base) return undefined;
  const url = new URL("/api/big2-spread", base);
  if (url.protocol !== "https:") return undefined;
  url.searchParams.set("cards", cards.map((card) => card.toString(36).padStart(2, "0")).join(""));
  return url.href;
}

export function parseSpread(value: string | null): Card[] | null {
  if (!value || !/^(?:[a-z0-9]{4}|[a-z0-9]{6}|[a-z0-9]{10})$/.test(value)) return null;
  const cards = [...value.matchAll(/[a-z0-9]{2}/g)].map(([part]) => Number.parseInt(part, 36));
  if (cards.some((card, index) => card >= DECK.length || (index > 0 && card <= cards[index - 1]))) return null;
  return scoreHand(cards) ? cards : null;
}

function resizedFace(card: Card): Promise<Buffer> {
  const cached = faces.get(card);
  if (cached) return cached;
  const image = sharp(resolve("assets", "stickers", "cards", `${cardKey(card)}.webp`))
    .resize(cardWidth, cardHeight, { fit: "contain", background: "#00000000" }).png().toBuffer()
    .catch((error: unknown) => {
      faces.delete(card);
      throw error;
    });
  faces.set(card, image);
  return image;
}

export async function renderSpread(cards: readonly Card[]): Promise<Buffer> {
  const layers = await Promise.all(cards.map(async (card, index) => ({
    input: await resizedFace(card), left: margin + index * (cardWidth + gap), top: margin,
  })));
  return sharp({ create: { ...spreadSize(cards.length), channels: 3, background: "#101d2d" } })
    .composite(layers).jpeg({ quality: 90 }).toBuffer();
}
