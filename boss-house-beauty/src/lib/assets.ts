import fs from "node:fs";
import path from "node:path";

/** Lista, no servidor, quais fotografias já existem em /public/images. */
export function availableImages(): string[] {
  const dir = path.join(process.cwd(), "public", "images");
  try {
    return fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)).map((f) => `/images/${f}`);
  } catch {
    return [];
  }
}
