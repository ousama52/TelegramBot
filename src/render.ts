import type { BotCommand, InlineKeyboardMarkup, InlineQueryResultsButton } from "grammy/types";
import { combinationQuery, combinationSizes, type CombinationSize } from "./big2-spread.js";
import { CPU_PLAYER_ID, cpuSeat, MAX_PLAYERS, type Game, type GameMode, type GameState, type GameType, type Player } from "./game.js";
import { cardKey, type Card } from "./games/big2/cards.js";
import type { Score } from "./games/big2/hands.js";
import { ends } from "./games/dominoes/index.js";
import type { LobbyReply } from "./lobby.js";

export const handQuery = "hand";
export const cpuQuery = "cpu";
export const groupCommands: BotCommand[] = [
  { command: "new", description: "Open a Big 2 or Dominoes lobby" },
  { command: "join", description: "Join the current lobby" },
  { command: "start", description: "Start the game as host" },
  { command: "leave", description: "Leave the lobby before the game starts" },
  { command: "end", description: "End the current game as host" },
  { command: "terminate", description: "End the current game as host" },
];
export const privateCommands: BotCommand[] = [
  { command: "start", description: "Open the CPU practice menu" },
  { command: "leave", description: "Leave your current game" },
  { command: "end", description: "End the game you host or your CPU practice" },
  { command: "terminate", description: "End the game you host or your CPU practice" },
];
export const groupMenuKeyboard: InlineKeyboardMarkup = {
  inline_keyboard: [[
    { text: "New Big 2", callback_data: "group:big2" },
    { text: "New Dominoes", callback_data: "group:dominoes" },
  ]],
};
export const practiceMenuKeyboard: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "Play CPU", callback_data: "practice:menu" }]],
};
export const practiceChoicesKeyboard: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "Big 2 vs CPU", callback_data: "practice:big2" }],
    [{ text: "Dominoes vs CPU", callback_data: "practice:dominoes" }],
  ],
};
export const lobbyKeyboard: InlineKeyboardMarkup = {
  inline_keyboard: [[
    { text: "Join", callback_data: "lobby:join" },
    { text: "Start", callback_data: "lobby:start" },
    { text: "Leave", callback_data: "lobby:leave" },
  ]],
};
export const receiptKeyboard: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "Move status", callback_data: "move:receipt" }]],
};
const showHandButton = { text: "Show cards", switch_inline_query_current_chat: handQuery };
const combinationLabels = { 2: "Pairs", 3: "Triples", 5: "Five cards" } as const;
export const combinationSizeButton = (size: CombinationSize) => ({
  text: combinationLabels[size], switch_inline_query_current_chat: `${combinationQuery} ${size}`,
});
const endGameButton = { text: "End game", callback_data: "lobby:end" };
const endPracticeButton = { text: "End practice", callback_data: "lobby:end-practice" };
const handKeyboard: InlineKeyboardMarkup = { inline_keyboard: [[showHandButton]] };
const multiplayerKeyboard: InlineKeyboardMarkup = { inline_keyboard: [[showHandButton, endGameButton]] };
const practiceKeyboard: InlineKeyboardMarkup = { inline_keyboard: [[showHandButton, endPracticeButton]] };

function addCombinationButton(keyboard: InlineKeyboardMarkup, type: GameType): InlineKeyboardMarkup {
  return type === "big2"
    ? { inline_keyboard: [...keyboard.inline_keyboard, combinationSizes.map(combinationSizeButton)] }
    : keyboard;
}
export const resumePracticeKeyboard = (type: GameType) => addCombinationButton(handKeyboard, type);
export const practiceStartKeyboard: InlineKeyboardMarkup = { inline_keyboard: [[endPracticeButton]] };
export const noKeyboard: InlineKeyboardMarkup = { inline_keyboard: [] };

const titles: Record<GameType, string> = { big2: "Big 2", dominoes: "Dominoes" };
const practiceTitle = (type: GameType) => `${titles[type]} vs CPU`;
const suits: Record<string, string> = { D: "♦", C: "♣", H: "♥", S: "♠" };

export const strings = {
  chatOnly: "Open the bot in a group or private chat to play.",
  groupOnly: "Open Show cards on your group game table.",
  unavailable: "The game is temporarily unavailable. Try again.",
  noActiveGame: "You are between games.",
  lobbyWaiting: "Waiting for the host to start.",
  lobbyPosting: "Opening the game…",
  lobbyBusy: "You’re already in a game. Leave its lobby, end practice, or finish the game before starting another.",
  movePending: "Move submitted…",
  moveAccepted: "Move played.",
  moveRejected: "Move not applied",
  moveStale: "This move expired. Open Show cards again to see the current choices.",
  pass: "Pass",
  draw: "Draw",
  playHand: "Play hand",
  placementLabel: { left: "← LEFT", right: "RIGHT →" },
  combinationPrompt: "Choose a Big 2 hand size.",
  combinationCount: (count: number) => `${count} playable ${count === 1 ? "combination" : "combinations"}`,
  combinationEmpty: (size: CombinationSize) => `No playable ${combinationLabels[size].toLowerCase()} right now.`,
  showHelp: (username: string) =>
    `Play Big 2 and Dominoes with 2 to 4 players. Type @${username} in a group to start or join.`,
  practiceHelp: "Tap Play CPU to practice Big 2 or Dominoes on your own.",
  practiceChoose: "Choose a game to play against the CPU.",
  practiceBlocked: "You’re already in a group game. Use /leave here before starting CPU practice.",
  practiceResume: "You already have a practice game. Open Show cards to keep playing, or use End practice on its table.",
  groupChoose: "Choose a game to open a lobby.",
  groupOccupied: "A game is already open in this group. Use /join to enter its lobby.",
  groupNoGame: "Use /new to open a lobby. For a game opened inline, use the buttons on its table.",
  noGameToExit: "You don’t have an active game. Use /start to open the practice menu.",
  waitingFor: (name: string) => `Not your turn. Waiting for ${name}.`,
  yourTurn: "It’s your turn. Open Show cards on your game table.",
  newGameTitle: (type: GameType, mode: GameMode) => mode === "cpu" ? practiceTitle(type) : `New ${titles[type]}`,
  newGameMessage: (type: GameType, mode: GameMode) => mode === "cpu"
    ? `${practiceTitle(type)}\nStarting practice…`
    : `${titles[type]}\nOpening the lobby…`,
} as const;

export function groupExitPrompt(game: Game): { text: string; reply_markup: InlineKeyboardMarkup } {
  const playing = game.status === "playing";
  return {
    text: playing
      ? "You’re in a group match. Leaving now will end the match for everyone."
      : "You’re in a group lobby. Leave it to start another game or practice against the CPU.",
    reply_markup: {
      inline_keyboard: [[{
        text: playing ? "Leave and end match" : "Leave lobby",
        callback_data: `exit:${playing ? "forfeit" : "leave"}:${game.id}`,
      }]],
    },
  };
}

export const lobbyReplies: Record<LobbyReply, string> = {
  joined: "You joined the game.",
  alreadyJoined: "You’re already in this lobby.",
  busy: strings.lobbyBusy,
  full: "This lobby is full.",
  left: "You left the lobby.",
  notJoined: "You aren’t in this lobby.",
  started: "Game started.",
  hostOnly: "Only the host can start or end the game.",
  needPlayers: "At least two players are needed.",
  closed: "This lobby is closed.",
  pending: strings.lobbyPosting,
  practiceEnded: "Practice ended.",
  practiceHostOnly: "Only the player who started this practice can end it.",
  ended: "Game ended.",
};

export function inlineNotice(text: string): InlineQueryResultsButton {
  return { text, start_parameter: "status" };
}

const playerName = (name: string) => name.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, 48) || "Player";
export const nameOf = (player: Player) => player.id === CPU_PLAYER_ID ? "CPU" : playerName(player.name);
const playerAt = (game: Game, index: number) => nameOf(game.players[index]);

export function cardLabels(cards: readonly Card[]): string {
  return cards.map((card) => {
    const [rank, suit] = cardKey(card);
    return (rank === "T" ? "10" : rank) + suits[suit];
  }).join(" ");
}

export function combinationTitle(cards: readonly Card[], score: Score): string {
  const fiveCardNames = ["", "Straight", "Flush", "Full house", "Four of a kind", "Straight flush"];
  const name = score.size === 2 ? "Pair" : score.size === 3 ? "Triple" : fiveCardNames[score.category];
  return `${name} · ${cardLabels(cards)}`;
}

function lobbyText(game: Game): string {
  const names = game.players.map((player) => player.id === game.hostId ? `${nameOf(player)} (host)` : nameOf(player));
  return [`${titles[game.type]} lobby`, `Players (${names.length}/${MAX_PLAYERS})`, ...names].join("\n");
}

function outcomeLine(game: Game): string {
  const outcome = game.state?.outcome;
  if (!outcome) return "";
  return outcome.winner === null ? "Draw. The lowest pip total was tied." : `Winner: ${playerAt(game, outcome.winner)}`;
}

export function moveLine(game: Game, state = game.state): string {
  if (!state?.action) return "";
  const { player, kind } = state.action;
  const name = playerAt(game, player);
  if (kind === "pass") return `${name} passed.`;
  if (state.type === "dominoes" && state.action.kind === "draw") {
    const count = state.action.count;
    return `${name} drew ${count} ${count === 1 ? "tile" : "tiles"}.`;
  }
  if (state.type === "dominoes" && state.action.kind === "place") {
    const { side } = state.action;
    const tile = side === "right" ? state.chain[state.chain.length - 1] : state.chain[0];
    const placement = side === "first" ? "to open the chain" : `on the ${side}`;
    return `${name} placed [${tile[0]}|${tile[1]}] ${placement}.`;
  }
  if (state.type === "big2" && state.lastPlay) {
    return `${name} played ${cardLabels(state.lastPlay.cards)}.`;
  }
  return "";
}

function gameDetails(game: Game): string[] {
  const state = game.state;
  if (!state) return [];
  if (state.type === "big2") {
    const last = state.lastPlay;
    return last
      ? [`Last play: ${playerAt(game, last.player)} · ${cardLabels(last.cards)}`,
        state.leading ? "New round. Lead with any legal hand." : ""]
      : ["Opening play must include 3♦."];
  }

  const open = ends(state.chain);
  return [
    open ? `Chain: ${state.chain.map(([left, right]) => `[${left}|${right}]`).join("")}` : "Chain: empty",
    open ? `Open ends: ${open[0]} left · ${open[1]} right` : "Open with the highest double or highest pip total.",
    `Boneyard: ${state.boneyard.length}`,
  ];
}

export function table(game: Game): { text: string; keyboard: InlineKeyboardMarkup } {
  if (game.status === "lobby") return { text: lobbyText(game), keyboard: lobbyKeyboard };
  const practice = cpuSeat(game.players) !== -1;
  const title = practice ? practiceTitle(game.type) : titles[game.type];
  if (game.status === "abandoned") {
    const message = practice ? lobbyReplies.practiceEnded : "This game has been closed.";
    return { text: `${title}\n${message}`, keyboard: noKeyboard };
  }
  const state = game.state;
  if (!state) throw new Error("A started game must have state.");
  const status = outcomeLine(game) || `Turn: ${playerAt(game, state.turn)}`;
  const summary = [title, status, ...gameDetails(game), state.type === "dominoes" || state.action?.kind === "pass" ? moveLine(game) : ""].filter(Boolean);
  return {
    text: [...summary, "", handCounts(game)].join("\n"),
    keyboard: game.status === "playing" ? addCombinationButton(practice ? practiceKeyboard : multiplayerKeyboard, game.type) : noKeyboard,
  };
}

export function handCounts(game: Game): string {
  const unit = game.type === "big2" ? "card" : "tile";
  return game.state!.hands.map(({ length }, seat) =>
    `${playerAt(game, seat)}: ${length} ${unit}${length === 1 ? "" : "s"}`,
  ).join("\n");
}

export function practiceTurn(game: Game, steps: readonly GameState[]): { text: string; keyboard: InlineKeyboardMarkup } {
  const state = game.state!;
  const actions = steps.map((step) => moveLine(game, step));
  const details = state.type === "dominoes" ? gameDetails(game) : gameDetails(game).slice(1);
  const next = outcomeLine(game) || (state.action?.kind === "draw" && steps.length === 1
    ? "Open Show cards to play a matching tile or pass."
    : "Your turn.");
  return {
    text: [...actions, "", ...details.filter(Boolean), next].join("\n"),
    keyboard: state.outcome ? noKeyboard : addCombinationButton(handKeyboard, game.type),
  };
}

export function currentStatus(game: Game | null, userId: number): string {
  if (!game) return strings.noActiveGame;
  if (!game.state) return strings.lobbyWaiting;
  const player = game.players[game.state.turn];
  return player.id === userId ? strings.yourTurn : strings.waitingFor(nameOf(player));
}
