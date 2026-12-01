import type { InlineQueryResult, InlineQueryResultsButton } from "grammy/types";
import { combinationSizes, spreadSize, spreadUrl, type CombinationSize } from "./big2-spread.js";
import type { Game, GameMode, GameType } from "./game.js";
import { cardKey } from "./games/big2/cards.js";
import { canPass, legalBig2Plays } from "./games/big2/index.js";
import { legalDominoMoves, tileKey } from "./games/dominoes/index.js";
import { encodeMove, newGameId } from "./move.js";
import { combinationSizeButton, combinationTitle, handCounts, inlineNotice, lobbyKeyboard, practiceStartKeyboard, receiptKeyboard, strings } from "./render.js";
import type { StickerCatalog } from "./stickers.js";

export type InlineAnswer = {
  results: InlineQueryResult[];
  button?: InlineQueryResultsButton;
  next_offset?: string;
};

const pendingMessage = { message_text: strings.movePending };
const moveSend = { reply_markup: receiptKeyboard, input_message_content: pendingMessage };

function moveSticker(id: string, fileId: string): InlineQueryResult {
  return { type: "sticker", id: `s:${id}`, sticker_file_id: fileId, reply_markup: receiptKeyboard };
}

function textMoveSticker(id: string, fileId: string): InlineQueryResult {
  return { type: "sticker", id, sticker_file_id: fileId, ...moveSend };
}

function statusSticker(key: string, fileId: string, status: string): InlineQueryResult {
  return { type: "sticker", id: `status:${key}`, sticker_file_id: fileId,
    input_message_content: { message_text: status } };
}

export function newGameResults(mode: GameMode): InlineQueryResult[] {
  const types: GameType[] = ["big2", "dominoes"];
  return types.map((type) => ({
    type: "article",
    id: newGameId(type, mode),
    title: strings.newGameTitle(type, mode),
    input_message_content: { message_text: strings.newGameMessage(type, mode) },
    reply_markup: mode === "cpu" ? practiceStartKeyboard : lobbyKeyboard,
  }));
}

function big2Results(game: Game, seat: number, stickers: StickerCatalog): InlineAnswer {
  const state = game.state;
  if (state?.type !== "big2") return { results: [] };
  const plays = legalBig2Plays(state, seat);
  const singles = new Set(plays.filter(({ cards }) => cards.length === 1).map(({ cards }) => cards[0]));
  const status = handCounts(game);
  const results = state.hands[seat].map((card) => {
    const key = cardKey(card);
    const fileId = stickers.big2.get(key)!;
    return singles.has(card)
      ? moveSticker(encodeMove(game, { type: "big2", move: { kind: "play", cards: [card] } }), fileId)
      : statusSticker(key, fileId, status);
  });
  if (canPass(state, seat)) {
    results.unshift(textMoveSticker(encodeMove(game, { type: "big2", move: { kind: "pass" } }), stickers.controls.get("pass")!));
  }
  return { results };
}

function dominoResults(game: Game, seat: number, stickers: StickerCatalog): InlineAnswer {
  const state = game.state;
  if (state?.type !== "dominoes") return { results: [] };
  const moves = legalDominoMoves(state, seat);
  const counts = new Map<string, number>();
  for (const move of moves) {
    if (move.kind === "place") counts.set(move.key, (counts.get(move.key) ?? 0) + 1);
  }
  const results = moves.map((move) => {
    const id = encodeMove(game, { type: "dominoes", move });
    if (move.kind !== "place") return textMoveSticker(id, stickers.controls.get(move.kind)!);
    const faces = counts.get(move.key) === 1 || move.side === "first" ? stickers.dominoes : stickers[move.side];
    return moveSticker(id, faces.get(move.key)!);
  });
  const status = handCounts(game);
  for (const tile of state.hands[seat]) {
    const key = tileKey(tile);
    if (!counts.has(key)) results.push(statusSticker(key, stickers.dominoes.get(key)!, status));
  }
  return { results };
}

export function handResults(game: Game, seat: number, stickers: StickerCatalog): InlineAnswer {
  return game.type === "big2" ? big2Results(game, seat, stickers) : dominoResults(game, seat, stickers);
}

export function combinationMenu(game: Game, seat: number): InlineAnswer {
  const state = game.state;
  if (state?.type !== "big2") return { results: [] };
  const hands = legalBig2Plays(state, seat);
  return { results: combinationSizes.map((size) => {
    const button = combinationSizeButton(size);
    return {
      type: "article", id: `size:${size}`, title: button.text,
      description: strings.combinationCount(hands.filter(({ cards }) => cards.length === size).length),
      input_message_content: { message_text: strings.combinationPrompt },
      reply_markup: { inline_keyboard: [[button]] },
    };
  }) };
}

export function combinationResults(game: Game, seat: number, size: CombinationSize, offset: string): InlineAnswer {
  const state = game.state;
  if (state?.type !== "big2") return { results: [] };
  const hands = legalBig2Plays(state, seat).filter(({ cards }) => cards.length === size);
  if (!hands.length) return { results: [], button: inlineNotice(strings.combinationEmpty(size)) };

  const version = `${game.version.toString(36)}:${size}`;
  const page = /^([a-z0-9]+:[235]):(\d{1,4})$/.exec(offset);
  const index = Number(page?.[2]);
  const start = page?.[1] === version && index < hands.length ? index : 0;
  const next = start + 50;
  const results = hands.slice(start, next).map(({ cards, score }): InlineQueryResult => {
    const id = encodeMove(game, { type: "big2", move: { kind: "play", cards } });
    const title = combinationTitle(cards, score);
    const url = spreadUrl(cards);
    if (!url) return { type: "article", id, title, ...moveSend };
    const { width, height } = spreadSize(cards.length);
    return {
      type: "photo", id: `s:${id}`, title, caption: title, photo_url: url, thumbnail_url: url,
      photo_width: width, photo_height: height, reply_markup: receiptKeyboard,
    };
  });
  return { results, next_offset: next < hands.length ? `${version}:${next}` : "" };
}
