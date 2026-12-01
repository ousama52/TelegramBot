import type { Api } from "grammy";
import { SetupError } from "./errors.js";
import { TILES, tileKey } from "./games/dominoes/index.js";

export const controlKeys = ["draw", "pass", "play"] as const;
export const directionKeys = TILES.map(tileKey);

export function pickerPacks(username: string) {
  const suffix = `_by_${username.toLowerCase()}`;
  return {
    controls: { name: "game_controls" + suffix, title: "Card and Tile Game Controls", keys: controlKeys },
    left: { name: "domino_left" + suffix, title: "Dominoes · Left End", keys: directionKeys },
    right: { name: "domino_right" + suffix, title: "Dominoes · Right End", keys: directionKeys },
  };
}

export async function loadPickerStickers(api: Api, username: string) {
  const packs = pickerPacks(username);
  async function load(pack: typeof packs[keyof typeof packs]): Promise<ReadonlyMap<string, string>> {
    const { stickers } = await api.getStickerSet(pack.name);
    if (stickers.length !== pack.keys.length) throw new SetupError(`Incomplete sticker pack ${pack.name}.`);
    return new Map(pack.keys.map((key, index) => [key, stickers[index].file_id]));
  }
  const [controls, left, right] = await Promise.all([load(packs.controls), load(packs.left), load(packs.right)]);
  return { controls, left, right };
}
