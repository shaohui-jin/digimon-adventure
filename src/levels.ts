const LEVEL_DIR: Record<string, string> = {
  "幼年期Ⅰ": "baby-1",
  "幼年期Ⅱ": "baby-2",
  成长期: "child",
  成熟期: "adult",
  完全体: "perfect",
  究极体: "ultimate",
  装甲体: "armor",
  混合体: "hybrid",
  不明: "unknown",
  "-": "unknown",
}

export const LEVEL_COLUMNS = [
  "baby-1",
  "baby-2",
  "child",
  "adult",
  "perfect",
  "ultimate",
  "armor",
  "hybrid",
  "unknown",
]

export function levelDir(level: string | null | undefined): string {
  const base = String(level || "")
    .replace(/\s*\(XW\)\s*$/, "")
    .trim()
  return LEVEL_DIR[base] || "unknown"
}
