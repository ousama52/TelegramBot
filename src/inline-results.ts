import type { InlineQueryResult, InlineQueryResultsButton } from "grammy/types";
import { combinationQuery, openCards, sealCards } from "./combination-picker.js";
import type { Game, GameMode, GameType } from "./game.js";
import { cardKey } from "./games/big2/cards.js";
import { canPass, legalBig2Plays } from "./games/big2/index.js";
import { legalDominoMoves, tileKey } from "./games/dominoes/index.js";
import { encodeMove, newGameId } from "./move.js";
import { cardLabels, handCounts, inlineNotice, lobbyKeyboard, practiceStartKeyboard, receiptKeyboard, strings } from "./render.js";
import type { StickerCatalog } from "./stickers.js";

export type InlineAnswer = {
  results: InlineQueryResult[];
  button?: InlineQueryResultsButton;
};

const pendingMessage = { message_text: strings.movePending };
const moveSend = { reply_markup: receiptKeyboard, input_message_content: pendingMessage };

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
    results.unshift(moveSticker(encodeMove(game, { type: "big2", move: { kind: "pass" } }), stickers.controls.get("pass")!));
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
    if (move.kind === "draw") {
      return { type: "sticker" as const, id, sticker_file_id: stickers.controls.get("draw")!, ...moveSend };
    }
    if (move.kind === "pass") return moveSticker(id, stickers.controls.get("pass")!);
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

export function combinationResults(game: Game, seat: number, stickers: StickerCatalog, query: string): InlineAnswer {
  const state = game.state;
  if (state?.type !== "big2") return { results: [] };
  const selected = query === combinationQuery ? [] : openCards(game, seat, query.slice(combinationQuery.length + 1));
  if (!selected) return { results: [], button: inlineNotice(strings.combinationExpired) };
  const hands = legalBig2Plays(state, seat).map(({ cards }) => cards)
    .filter((cards) => cards.length > 1 && selected.every((card) => cards.includes(card)));
  if (!hands.length) return { results: [], button: inlineNotice(strings.combinationEmpty) };

  const results: InlineQueryResult[] = [];
  const complete = hands.find((cards) => cards.length === selected.length);
  if (complete) {
    const id = encodeMove(game, { type: "big2", move: { kind: "play", cards: complete } });
    results.push({ type: "sticker", id, sticker_file_id: stickers.controls.get("play")!, ...moveSend });
  }
  const remaining = new Set(hands.flat().filter((card) => !selected.includes(card)));
  for (const card of remaining) {
    const token = sealCards(game, seat, [...selected, card]);
    results.push({
      type: "sticker", id: `pick:${token}`, sticker_file_id: stickers.big2.get(cardKey(card))!,
      input_message_content: { message_text: strings.combinationPrompt },
      reply_markup: { inline_keyboard: [[{
        text: strings.combinationContinue, switch_inline_query_current_chat: `${combinationQuery}:${token}`,
      }]] },
    });
  }
  return { results, button: selected.length ? inlineNotice(strings.combinationSelection(cardLabels(selected))) : undefined };
}
