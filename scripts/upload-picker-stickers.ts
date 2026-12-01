import "./local-env.js";
import { Api, GrammyError, InputFile } from "grammy";
import sharp from "sharp";
import { botOwnerId, requireSetting, verifyBotUsername } from "../src/config.js";
import { logError } from "../src/errors.js";
import { pickerPacks } from "../src/picker-stickers.js";
import { strings } from "../src/render.js";

const emoji = { controls: "🎮", left: "⬅️", right: "➡️" } as const;
const labels = { draw: strings.draw, pass: strings.pass, play: strings.playHand };

function badge(text: string, height: number, size: number): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="${height}">
    <rect x="8" y="4" width="496" height="${height - 8}" rx="30" fill="#102641" stroke="#e7bd63" stroke-width="6"/>
    <text x="256" y="${height / 2}" dominant-baseline="central" text-anchor="middle"
      font-family="Arial, sans-serif" font-size="${size}" font-weight="bold" fill="#fff7e8">${text}</text>
    </svg>`);
}

async function artwork(kind: keyof typeof emoji, key: string): Promise<Buffer> {
  if (kind === "controls") return sharp(badge(labels[key as keyof typeof labels], 250, 100)).webp().toBuffer();
  const tile = await sharp(`assets/stickers/dominoes/${key}.webp`).toBuffer();
  return sharp({ create: { width: 512, height: 380, channels: 4, background: "#00000000" } })
    .composite([{ input: tile, gravity: "north" }, { input: badge(strings.placementLabel[kind], 98, 69), gravity: "south" }])
    .webp().toBuffer();
}

async function upload(): Promise<void> {
  const api = new Api(requireSetting("BOT_TOKEN"), { timeoutSeconds: 60 });
  const owner = botOwnerId();
  const username = verifyBotUsername((await api.getMe()).username);
  const packs = pickerPacks(username);
  for (const kind of ["controls", "left", "right"] as const) {
    const pack = packs[kind];
    const existing = await api.getStickerSet(pack.name).catch((error: unknown) => {
      if (error instanceof GrammyError && /STICKERSET_INVALID|sticker set not found/i.test(error.description)) return null;
      throw error;
    });
    if (existing?.stickers.length === pack.keys.length) continue;
    if (existing) throw new Error(`Unexpected sticker count in ${pack.name}.`);
    const stickers = await Promise.all(pack.keys.map(async (key) => ({
      sticker: new InputFile(await artwork(kind, key), `${key}.webp`),
      format: "static" as const,
      emoji_list: [emoji[kind]],
    })));
    await api.createNewStickerSet(owner, pack.name, pack.title, stickers);
    console.log(`Created ${pack.name} (${pack.keys.length} stickers).`);
  }
}

upload().catch((error) => {
  logError("Upload picker stickers", error);
  process.exitCode = 1;
});
