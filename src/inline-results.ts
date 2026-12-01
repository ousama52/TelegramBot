import type { InlineQueryResult, InlineQueryResultsButton } from "grammy/types";
import type { Game, GameMode, GameType } from "./game.js";
import { cardKey } from "./games/big2/cards.js";
import { canPass, legalBig2Plays } from "./games/big2/index.js";
import { legalDominoMoves, tileKey } from "./games/dominoes/index.js";
import { encodeMove, newGameId } from "./move.js";
import { handCounts, handTitle, lobbyKeyboard, practiceStartKeyboard, receiptKeyboard, strings, tileTitle } from "./render.js";
import type { StickerCatalog } from "./stickers.js";

export type InlineAnswer = {
  results: InlineQueryResult[];
  button?: InlineQueryResultsButton;
  next_offset?: string;
};

const pendingMessage = { message_text: strings.movePending };
const moveSend = { reply_markup: receiptKeyboard, input_message_content: pendingMessage };

function moveArticle(id: string, title: string): InlineQueryResult {
  return { type: "article", id, title, ...moveSend };
}

function moveSticker(id: string, fileId: string): InlineQueryResult {
  return { type: "sticker", id: `s:${id}`, sticker_file_id: fileId, reply_markup: receiptKeyboard };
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

function pageStart(offset: string, revision: string, length: number): number {
  const match = /^([0-9a-z]{1,6}):(\d{1,4})$/.exec(offset);
  const index = Number(match?.[2]);
  return match?.[1] === revision && index < length ? index : 0;
}

function big2Results(game: Game, seat: number, stickers: StickerCatalog, offset: string): InlineAnswer {
  const state = game.state;
  if (state?.type !== "big2") return { results: [] };
  const plays = legalBig2Plays(state, seat);
  const singles = new Set(plays.filter(({ cards }) => cards.length === 1).map(({ cards }) => cards[0]));
  const combinations = plays.filter(({ cards }) => cards.length > 1);
  const pass = canPass(state, seat);
  const revision = game.version.toString(36);
  const start = pageStart(offset, revision, combinations.length);
  const status = handCounts(game);
  const results = start > 0 ? [] : state.hands[seat].map((card) => {
    const key = cardKey(card);
    const fileId = stickers.big2.get(key)!;
    return singles.has(card)
      ? moveSticker(encodeMove(game, { type: "big2", move: { kind: "play", cards: [card] } }), fileId)
      : statusSticker(key, fileId, status);
  });
  const pageSize = 50 - results.length - Number(pass);
  results.push(...combinations.slice(start, start + pageSize).map(({ cards, score }) => {
    const id = encodeMove(game, { type: "big2", move: { kind: "play", cards } });
    return moveArticle(id, handTitle(score, cards));
  }));
  if (pass) results.push(moveArticle(encodeMove(game, { type: "big2", move: { kind: "pass" } }), strings.pass));
  const next = start + pageSize;
  return { results, next_offset: next < combinations.length ? `${revision}:${next}` : "" };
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
    if (move.kind !== "place") return moveArticle(id, move.kind === "pass" ? strings.pass : strings.draw);
    return counts.get(move.key) === 1
      ? moveSticker(id, stickers.dominoes.get(move.key)!)
      : moveArticle(id, tileTitle(move.key, move.side));
  });
  const status = handCounts(game);
  for (const tile of state.hands[seat]) {
    const key = tileKey(tile);
    if (!counts.has(key)) results.push(statusSticker(key, stickers.dominoes.get(key)!, status));
  }
  return { results: [
    ...results.filter(({ type }) => type === "sticker"),
    ...results.filter(({ type }) => type !== "sticker"),
  ] };
}

export function handResults(game: Game, seat: number, stickers: StickerCatalog, offset: string): InlineAnswer {
  return game.type === "big2" ? big2Results(game, seat, stickers, offset) : dominoResults(game, seat, stickers);
}
