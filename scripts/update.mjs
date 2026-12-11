import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync, readdirSync } from "node:fs"
import { dirname, join, extname } from "node:path"
import { fileURLToPath } from "node:url"
import { levelDir } from "./levels.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const dataDir = join(root, "data")
const cacheDir = join(dataDir, "cache", "wiki")
const UA = "digimon-dex-sync/1.0"

const PRIORITY = [
  "Agumon",
  "Koromon",
  "Botamon",
  "Greymon",
  "Geo Greymon",
  "Tyranomon",
  "Metal Greymon",
  "War Greymon",
  "Agumon -Yuki no Kizuna-",
  "Gabumon",
]

function today() {
  const date = new Date()
  const pad = (value) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch {
    return fallback
  }
}

function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}

function stepsRequested() {
  const flag = process.argv.find((arg) => arg.startsWith("--steps="))
  if (!flag) return new Set(["catalog", "profiles", "art", "evo"])
  return new Set(flag.slice("--steps=".length).split(",").filter(Boolean))
}

async function fetchText(url, timeout = 25000) {
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/json;q=0.9,*/*;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(timeout),
  })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.text()
}

async function fetchPage(url) {
  try {
    return await fetchText(url)
  } catch (error) {
    console.log(`直连失败，改走镜像：${url} (${error.message})`)
    return fetchText(`https://r.jina.ai/${url}`, 60000)
  }
}

function decode(text) {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

function canonUrl(url, base) {
  try {
    return new URL(url, base).href
      .replace(/^https?:\/\/(?:www\.)?digimons\.net/i, "http://www.digimons.net")
      .replace(/\/$/, "")
  } catch {
    return null
  }
}

function cellText(html) {
  return decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
}

function parseSortHtml(html, base) {
  const rows = []
  for (const row of html.match(/<tr\b[\s\S]*?<\/tr>/gi) || []) {
    const href = row.match(/href="([^"]*index\.html)"/i)?.[1]
    if (!href) continue
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cellText(cell[1]))
    if (cells.length < 5) continue
    const url = canonUrl(href, base)
    rows.push({
      url,
      slug: slugFromUrl(url),
      level: cells[1],
      name_ja: cells[2],
      name_en: cells[3],
      name_zh: cells[4],
    })
  }
  return rows
}

function parseChnHtml(html, base) {
  const linked = []
  const plain = []
  const debuts = new Map()
  for (const card of html.match(/<div class="digimon-card"[\s\S]*?<\/div>/gi) || []) {
    const date = card.match(/class="date">([^<]+)/)?.[1]?.trim() || ""
    const found = date.match(/(\d{4})年(\d{2})月/)
    const debut = found
      ? { debut: `${found[1]}-${found[2]}`, debut_label: `${found[1]}年${found[2]}月` }
      : { debut: null, debut_label: null }
    const level = cellText(card.match(/class="level[^"]*">([^<]*)/)?.[1] || "")
    const work = cellText(card.match(/class="debut">([\s\S]*?)<\/span>/)?.[1] || "")
    const name = cellText(card.match(/class="name">([\s\S]*?)<\/span>/)?.[1] || "")
    const href = card.match(/<a\b[^>]*href="([^"]+)"/i)?.[1]
    if (!name) continue
    if (href) {
      const url = canonUrl(href, base)
      const row = { url, slug: slugFromUrl(url), level, name_zh: name, debut_work: work, ...debut }
      linked.push(row)
      if (url) debuts.set(url, { debut: row.debut, debut_label: row.debut_label, debut_work: work })
    } else {
      plain.push({ url: null, slug: null, level, name_ja: null, name_en: null, name_zh: name, debut_work: work, ...debut })
    }
  }
  return { linked, plain, debuts }
}

function slugFromUrl(url) {
  return url?.match(/\/digimon\/([^/]+)\/index\.html/i)?.[1] ?? null
}

function blankRecord(partial) {
  return {
    url: partial.url ?? null,
    slug: partial.slug ?? null,
    level: partial.level || null,
    name_ja: partial.name_ja ?? null,
    name_en: partial.name_en ?? null,
    name_zh: partial.name_zh ?? null,
    debut: partial.debut ?? null,
    debut_label: partial.debut_label ?? null,
    debut_work: partial.debut_work ?? null,
    in_official_reference: partial.in_official_reference ?? null,
    ...(partial.alias_url ? { alias_url: partial.alias_url } : {}),
  }
}

async function updateCatalog() {
  const previous = join(dataDir, "digimon.json")
  const [sortText, chnText, missingText] = await Promise.all([
    fetchPage("http://www.digimons.net/digimon/sort.html"),
    fetchPage("http://digimons.net/digimon/chn.html"),
    fetchPage("http://www.digimons.net/digimon/uncollected.html"),
  ])
  const sortRows = parseSortHtml(sortText, "http://www.digimons.net/digimon/sort.html")
  const chnParsed = parseChnHtml(chnText, "http://digimons.net/digimon/chn.html")
  const debuts = chnParsed.debuts
  const uncollected = new Set(
    parseSortHtml(missingText, "http://www.digimons.net/digimon/uncollected.html")
      .map((row) => row.slug)
      .filter(Boolean),
  )
  const byUrl = new Map()
  const bySlug = new Map()
  const byName = new Map()
  const records = []

  for (const source of sortRows) {
    const row = retarget(source)
    const debut = row.url ? debuts.get(row.url) || {} : {}
    const record = blankRecord({
      ...row,
      ...debut,
      in_official_reference: row.slug ? !uncollected.has(row.slug) : null,
    })
    records.push(record)
    if (record.url) byUrl.set(record.url, record)
    if (record.slug && !bySlug.has(record.slug)) bySlug.set(record.slug, record)
    if (record.name_zh && !byName.has(record.name_zh)) byName.set(record.name_zh, record)
  }

  for (const row of chnParsed.linked) {
    const existing = byUrl.get(row.url) || bySlug.get(row.slug) || byName.get(row.name_zh)
    if (existing) {
      existing.debut = row.debut || existing.debut
      existing.debut_label = row.debut_label || existing.debut_label
      existing.debut_work = row.debut_work || existing.debut_work
      if (!existing.level && row.level) existing.level = row.level
      if (!existing.url) {
        existing.url = row.url
        existing.slug = existing.slug || row.slug
        existing.in_official_reference = existing.slug ? !uncollected.has(existing.slug) : null
      } else if (row.url !== existing.url && !existing.alias_url) {
        existing.alias_url = row.url
      }
      continue
    }
    const record = blankRecord({
      ...row,
      name_ja: null,
      name_en: null,
      in_official_reference: row.slug ? !uncollected.has(row.slug) : null,
    })
    records.push(record)
    if (record.url) byUrl.set(record.url, record)
    if (record.name_zh) byName.set(record.name_zh, record)
  }

  const names = new Set(records.map((record) => record.name_zh))
  for (const row of chnParsed.plain) {
    if (names.has(row.name_zh)) continue
    records.push(blankRecord({ ...row, in_official_reference: null }))
    names.add(row.name_zh)
  }

  const merged = []
  const byJa = new Map()
  for (const record of records) {
    if (record.name_ja && byJa.has(record.name_ja)) {
      const kept = byJa.get(record.name_ja)
      if (!kept.debut && record.debut) {
        kept.debut = record.debut
        kept.debut_label = record.debut_label
        kept.debut_work = record.debut_work
      }
      if (record.url && record.url !== kept.url) kept.alias_url = record.url
      continue
    }
    if (record.name_ja) byJa.set(record.name_ja, record)
    merged.push(record)
  }

  if (merged.length < 1000) {
    throw new Error(`目录只解析出 ${merged.length} 条，保留原来的文件`)
  }
  await fillMissingNames(merged)

  const payload = {
    source: "http://digimons.net/digimon/",
    index_url: "http://www.digimons.net/digimon/sort.html",
    chinese_index_url: "http://digimons.net/digimon/chn.html",
    uncollected_url: "http://www.digimons.net/digimon/uncollected.html",
    fetched_at: today(),
    count: merged.length,
    digimon: merged,
  }
  writeJson(previous, payload)
  const header = ["slug", "name_zh", "name_ja", "name_en", "level", "debut", "debut_work", "in_official_reference", "url", "alias_url"]
  const lines = merged.map((record) => header.map((key) => csvField(record[key])).join(","))
  writeFileSync(join(dataDir, "digimon.csv"), `\uFEFF${[header.join(","), ...lines].join("\r\n")}\r\n`)
  console.log(`目录 ${merged.length} 条`)
}

function retarget(row) {
  if (row.slug && row.name_en && norm(row.slug) !== norm(row.name_en)) {
    return { ...row, slug: slugifyEn(row.name_en), url: null }
  }
  return row
}

function slugifyEn(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")
}

async function fillMissingNames(records) {
  const pending = records.filter((record) => record.url && !record.name_en)
  await pool(pending, 4, async (record) => {
    try {
      const html = await fetchText(record.url)
      const japanese = html.match(/<th>\s*日本語\s*<\/th>\s*<td>([^<]*)<\/td>/)?.[1]?.trim()
      const english = html.match(/<th>\s*English\s*<\/th>\s*<td>([^<]*)<\/td>/)?.[1]?.trim()
      if (japanese) record.name_ja = japanese
      if (english) record.name_en = english
    } catch (error) {
      console.log(`名字失败 ${record.name_zh}: ${error.message}`)
    }
  })
  if (pending.length) console.log(`补了 ${pending.length} 条缺少的日文名和英文名`)
}

function csvField(value) {
  if (value == null || value === "") return ""
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function norm(value) {
  return String(value || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "")
}

function nameIndex(catalog) {
  const index = new Map()
  for (const digimon of catalog) {
    if (!digimon.slug || !digimon.name_en) continue
    const key = norm(digimon.name_en)
    if (!index.has(key)) index.set(key, digimon)
  }
  return index
}

function absWiki(src) {
  if (src.startsWith("http")) return src
  return `https://wikimon.net${src.startsWith("/") ? src : `/${src}`}`
}

function fullFromThumb(src) {
  return absWiki(src).replace("/images/thumb/", "/images/").replace(/\/\d+px-[^/]+$/, "")
}

function thumbsIn(html) {
  const found = []
  const seen = new Set()
  for (const match of html.matchAll(/src="([^"]*\/images\/thumb\/[^"]+)"/g)) {
    const src = match[1]
    const file = decodeURIComponent(src.split("/").slice(-2)[0] || "")
    if (!file || seen.has(file)) continue
    seen.add(file)
    found.push({ file, full: fullFromThumb(src) })
  }
  return found
}

function parseGallery(text) {
  if (text.includes("<table") && text.includes("/images/thumb/")) {
    const found = []
    for (const table of text.split("<table").slice(1)) {
      const link = table.match(/<a\b[^>]*href="\/(?!File:)([^"]+)"[^>]*title="([^"]+)"/)
      if (!link) continue
      const title = decode(link[2])
      for (const thumb of thumbsIn(table)) found.push({ title, ...thumb })
    }
    if (found.length) return found
  }
  if (text.includes("gallerybox")) {
    const found = []
    for (const block of text.split('class="gallerybox"').slice(1)) {
      const src = block.match(/\bsrc="([^"]+)"/)?.[1]
      const link = block.match(/class="gallerytext"[\s\S]*?<a\b([^>]*)>([\s\S]*?)<\/a>/)
      if (!src || !link || !src.includes("/images/thumb/")) continue
      const title = link[1].match(/title="([^"]+)"/)?.[1] || link[2].replace(/<[^>]+>/g, "").trim()
      const file = decodeURIComponent(src.split("/").slice(-2)[0] || "")
      found.push({ title: decode(title), file, full: fullFromThumb(src) })
    }
    if (found.length) return found
  }
  const found = []
  const chunks = text.split(/!\[[^\]]*\]\((https?:\/\/wikimon\.net\/images\/thumb\/[^)]+)\)/)
  for (let i = 1; i < chunks.length; i += 2) {
    const src = chunks[i]
    const after = chunks[i + 1] || ""
    const link = after.match(/\[([^\]]+)\]\(https?:\/\/wikimon\.net\/(?!File:)([^)\s"]+)/)
    if (!link) continue
    const file = decodeURIComponent(src.split("/").slice(-2)[0] || "")
    found.push({ title: link[1], file, full: fullFromThumb(src) })
  }
  return found
}

function chooseArt(items, catalog) {
  const index = nameIndex(catalog)
  const grouped = new Map()
  for (const item of items) {
    const digimon = index.get(norm(item.title))
    if (!digimon) continue
    const list = grouped.get(digimon.slug) ?? []
    list.push({ ...item, digimon })
    grouped.set(digimon.slug, list)
  }
  const chosen = []
  for (const [slug, list] of grouped) {
    const seen = new Set()
    const files = []
    for (const item of list) {
      if (seen.has(item.file)) continue
      seen.add(item.file)
      files.push(item)
    }
    files.sort((a, b) => variantRank(a.file) - variantRank(b.file) || a.file.localeCompare(b.file))
    chosen.push({ slug, digimon: files[0].digimon, files })
  }
  return chosen
}

function variantRank(file) {
  const numbered = file.match(/(?:^|[_\-])(\d+)\.(?:png|jpe?g|webp|gif)$/i) || file.match(/new_century(\d+)\./i)
  const rank = numbered ? Number(numbered[1]) : 0
  return rank > 1 ? rank : 0
}

async function download(url, dest) {
  if (existsSync(dest) && statSync(dest).size > 0) return
  let last = new Error(`下载失败 ${url}`)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60000) })
      if (!response.ok) throw new Error(`${response.status} ${url}`)
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.length < 32) throw new Error(`空文件 ${url}`)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, bytes)
      return
    } catch (error) {
      last = error instanceof Error ? error : new Error(String(error))
    }
  }
  throw last
}

async function pool(items, size, worker) {
  let cursor = 0
  async function run() {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      await worker(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: size }, run))
}

async function updateArt() {
  const catalog = readJson(join(dataDir, "digimon.json"), { digimon: [] }).digimon
  const previous = readJson(join(dataDir, "nc-art.json"), { images: {}, skins: {} })
  const gallery = await fetchPage("https://wikimon.net/Gallery:Digimon_New_Century")
  const items = parseGallery(gallery)
  if (!items.length) throw new Error("新世纪画廊没有解析出图片，保留原来的立绘索引")
  const chosen = chooseArt(items, catalog)
  const extra = chosen.reduce((sum, item) => sum + Math.max(0, item.files.length - 1), 0)
  console.log(`画廊 ${items.length} 张，对上目录 ${chosen.length} 只，皮肤 ${extra} 张`)
  const images = { ...previous.images }
  const skins = { ...(previous.skins || {}) }
  let done = 0
  await pool(chosen, 6, async (item) => {
    const saved = []
    for (let index = 0; index < item.files.length; index += 1) {
      const file = item.files[index]
      const ext = extname(file.file).toLowerCase() || ".png"
      const suffix = index === 0 ? "" : `-${index + 1}`
      const relative = `art/new-century/${levelDir(item.digimon.level)}/${item.slug}${suffix}${ext}`
      const local = join(root, "public", relative)
      try {
        await download(file.full, local)
        if (index === 0) images[item.slug] = relative
        else saved.push(relative)
      } catch (error) {
        console.log(`立绘失败 ${item.slug}: ${error.message}`)
      }
    }
    if (saved.length) skins[item.slug] = saved
    done += 1
    if (done % 25 === 0) console.log(`立绘 ${done}/${chosen.length}`)
  })
  writeJson(join(dataDir, "nc-art.json"), {
    fetched_at: today(),
    storage: "local",
    commit: null,
    images,
    skins,
  })
  console.log(`立绘索引 ${Object.keys(images).length} 条，皮肤 ${Object.keys(skins).length} 只`)
}

function sliceSection(html, title) {
  const marker = `<h3 class="title3">${title}</h3>`
  const start = html.indexOf(marker)
  if (start < 0) return ""
  const rest = html.slice(start + marker.length)
  const next = rest.search(/<h3 class="title3">/)
  return next < 0 ? rest : rest.slice(0, next)
}

function fieldValue(html, label) {
  const match = html.match(new RegExp(`<th>\\s*${label}\\s*</th>\\s*<td>([\\s\\S]*?)</td>`))
  return decode((match?.[1] || "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim()
}

function simplifiedParagraphs(html) {
  const tab = html.match(/data-tab="简体中文"[\s\S]*?<\/div>/)?.[0] || ""
  return [...tab.matchAll(/<p>([\s\S]*?)<\/p>/gi)]
    .map((match) => decode(match[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
}

function profileImages(html, pageUrl) {
  const starts = ['class="digimon_img"', 'class="digimon_x_img"']
    .map((marker) => html.indexOf(marker))
    .filter((at) => at >= 0)
  if (!starts.length) return []
  const start = Math.min(...starts)
  const end = html.indexOf('class="digimon_name', start)
  const block = html.slice(start, end > start ? end : start + 5000)
  const urls = []
  const seen = new Set()
  for (const match of block.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)) {
    const src = match[1]
    if (!src || src.includes("/core/")) continue
    const abs = new URL(src, pageUrl).href
    if (seen.has(abs)) continue
    seen.add(abs)
    urls.push(abs)
  }
  return urls
}

function parseProfile(html, pageUrl) {
  const basics = sliceSection(html, "基本资料")
  const movesHeading = html.match(/<h3 class="title3">(必杀技[^<]*)<\/h3>/)?.[1] || ""
  const movesBody = movesHeading ? sliceSection(html, movesHeading) : ""
  const moves = []
  for (const row of movesBody.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td>([\s\S]*?)<\/td>/gi)].map((cell) =>
      decode(cell[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim(),
    )
    if (!cells.some(Boolean)) continue
    moves.push({ zh: cells[0] || "", en: cells[1] || "", ja: cells[2] || "" })
  }
  return {
    type: fieldValue(basics, "类型"),
    attribute: fieldValue(basics, "属性"),
    field: fieldValue(basics, "适应领域"),
    moves,
    profile_zh: simplifiedParagraphs(sliceSection(html, "设定资料")),
    imageUrls: profileImages(html, pageUrl),
  }
}

async function updateProfiles() {
  const catalog = readJson(join(dataDir, "digimon.json"), { digimon: [] }).digimon
  const previous = readJson(join(dataDir, "profiles.json"), { profiles: {} })
  const profiles = { ...(previous.profiles || {}) }
  const cacheRoot = join(dataDir, "cache", "profiles")
  mkdirSync(cacheRoot, { recursive: true })
  const targets = catalog.filter((record) => record.slug && record.url && /^[a-z0-9_+-]+$/i.test(record.slug))
  targets.sort((a, b) => Number(b.slug === "agumon") - Number(a.slug === "agumon"))
  const file = join(dataDir, "profiles.json")
  let done = 0
  const flush = () => writeJson(file, { fetched_at: today(), profiles })
  flush()
  await pool(targets, 3, async (record) => {
    const cache = join(cacheRoot, `${record.slug}.html`)
    const missing = join(cacheRoot, `${record.slug}.missing`)
    try {
      let html = ""
      if (existsSync(missing)) html = ""
      else if (existsSync(cache)) html = readFileSync(cache, "utf8")
      else {
        try {
          html = await fetchText(record.url)
          if (!html.includes('class="digimon_img"') && !html.includes('class="digimon_x_img"') && !html.includes("设定资料")) {
            throw new Error(`页面不完整 ${record.url}`)
          }
          writeFileSync(cache, html)
        } catch (error) {
          if (String(error.message).startsWith("404")) writeFileSync(missing, "")
          else console.log(`资料失败 ${record.slug}: ${error.message}`)
          return
        }
      }
      if (!html) return
      const parsed = parseProfile(html, record.url)
      const images = []
      for (let index = 0; index < parsed.imageUrls.length; index += 1) {
        const url = parsed.imageUrls[index]
        let ext = ".jpg"
        try {
          ext = extname(new URL(url).pathname).toLowerCase() || ".jpg"
        } catch { /* keep jpg */ }
        if (!/^\.(png|jpe?g|webp|gif)$/.test(ext)) ext = ".jpg"
        const relative = `art/dex/${record.slug}/${index + 1}${ext}`
        const local = join(root, "public", relative)
        try {
          await download(url, local)
          images.push(relative)
        } catch (error) {
          console.log(`插图失败 ${record.slug}: ${error.message}`)
        }
      }
      profiles[record.slug] = {
        type: parsed.type,
        attribute: parsed.attribute,
        field: parsed.field,
        moves: parsed.moves,
        profile_zh: parsed.profile_zh,
        images,
      }
    } finally {
      done += 1
      if (done % 40 === 0) {
        flush()
        console.log(`资料 ${done}/${targets.length}`)
      }
    }
  })
  writeJson(file, { fetched_at: today(), storage: "local", profiles })
  const withArt = Object.values(profiles).filter((item) => item.images?.length).length
  console.log(`资料 ${Object.keys(profiles).length} 条，有插图 ${withArt} 只`)
}

function cacheFile(title) {
  return join(cacheDir, `${title.replace(/[^a-zA-Z0-9._-]+/g, "_")}.json`)
}

function parseWikitext(wikitext) {
  const refs = new Map()
  for (const match of wikitext.matchAll(/<ref\b([^>]*)>([\s\S]*?)<\/ref>/gi)) {
    const name = match[1].match(/name\s*=\s*"?([^"\s>]+)"?/)?.[1]
    if (name) refs.set(name, match[2])
  }
  const read = (heading) => {
    const body = wikitext.match(new RegExp(`==\\s*${heading}\\s*==([\\s\\S]*?)(?=\\n==[^=]|$)`))?.[1] || ""
    const rows = []
    for (const line of body.split("\n")) {
      const trimmed = line.trim()
      if (!/^\*\s+/.test(trimmed) || trimmed.startsWith("**")) continue
      const visible = trimmed.replace(/^\*\s+/, "").replace(/<ref\b[^>]*\/>/gi, " ").replace(/<ref\b[\s\S]*?<\/ref>/gi, " ")
      const linkAt = visible.indexOf("[[")
      if (linkAt < 0) continue
      const before = visible.slice(0, linkAt).replace(/'/g, "").trim()
      if (/^any\b/i.test(before)) continue
      const link = visible.slice(linkAt).match(/^\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/)
      if (!link) continue
      const name = (link[2] || link[1]).replace(/''/g, "").trim()
      if (!name || /^any\b/i.test(name)) continue
      const cited = [...trimmed.matchAll(/<ref\b[^>]*name\s*=\s*"?([^"\s>/]+)"?/gi)]
        .map((item) => refs.get(item[1]) || "")
        .join("\n")
      rows.push({
        name,
        nc: /\[\[Digimon New Century\]\]/i.test(`${trimmed}\n${cited}`),
        label: /warp evolution/i.test(trimmed) ? "warp" : /\(with (?!or\b)/i.test(trimmed) ? "jogress" : "",
      })
    }
    return rows
  }
  return { from: read("Evolves From"), to: read("Evolves To") }
}

function parseHtmlEvo(html) {
  const nc = new Set()
  for (const note of html.match(/<li\b[^>]*id="cite_note[^"]*"[\s\S]*?<\/li>/gi) || []) {
    if (!/Digimon New Century/i.test(note)) continue
    const id = note.match(/id="cite_note-([^"]+)"/)?.[1]
    if (id) nc.add(id)
  }
  const section = (title) => {
    const start = html.search(new RegExp(`<span[^>]*id="${title.replace(/\s/g, "_")}"`, "i"))
    if (start < 0) return ""
    const rest = html.slice(start)
    const next = rest.slice(20).search(/<h2\b/i)
    return next < 0 ? rest : rest.slice(0, next + 20)
  }
  const read = (title) => {
    const rows = []
    for (const item of section(title).match(/<li\b[\s\S]*?<\/li>/gi) || []) {
      const text = item.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
      if (/^any\b/i.test(text)) continue
      const href = item.match(/<a\b[^>]*href="\/([^"#]+)"[^>]*>/i)?.[1]
      if (!href || href.startsWith("File:") || href.startsWith("Category:")) continue
      const cites = [...item.matchAll(/cite_note-([^"#]+)/g)].map((match) => match[1])
      rows.push({
        name: decodeURIComponent(href).replace(/_/g, " "),
        nc: cites.some((cite) => nc.has(cite)),
        label: /warp/i.test(text) ? "warp" : /\bwith\b/i.test(text) ? "jogress" : "",
      })
    }
    return rows
  }
  return { from: read("Evolves_From"), to: read("Evolves_To") }
}

async function loadEvolution(title) {
  const api = `https://wikimon.net/api.php?action=parse&page=${encodeURIComponent(title)}&prop=wikitext&format=json&redirects=1`
  try {
    const payload = JSON.parse(await fetchText(api, 20000))
    const wikitext = payload?.parse?.wikitext?.["*"]
    if (wikitext) {
      const parsed = parseWikitext(wikitext)
      if (parsed.from.length || parsed.to.length) return parsed
    }
  } catch {
    // The HTML page is the fallback when the API is blocked.
  }
  const html = await fetchText(`https://wikimon.net/index.php?title=${encodeURIComponent(title)}`)
  return parseHtmlEvo(html)
}

function rebuildEvolutions(catalog) {
  const index = nameIndex(catalog)
  const resolve = (name) => {
    const hit = index.get(norm(name))
    return hit ? { id: hit.slug, name: hit.name_zh } : { id: `ext:${name}`, name }
  }
  const edges = new Map()
  if (!existsSync(cacheDir)) return []
  for (const file of readdirSync(cacheDir)) {
    if (!file.endsWith(".json")) continue
    const page = readJson(join(cacheDir, file), null)
    if (!page?.title) continue
    const self = resolve(page.title)
    const add = (fromName, toName, item) => {
      const from = resolve(fromName)
      const to = resolve(toName)
      if (from.id === to.id) return
      const key = `${from.id}->${to.id}`
      const current = edges.get(key) || {
        from: from.id,
        to: to.id,
        from_name: from.name,
        to_name: to.name,
        modes: [],
        label: item.label || "",
      }
      if (!current.modes.includes("all")) current.modes.push("all")
      if (item.nc && !current.modes.includes("new_century")) current.modes.push("new_century")
      if (!current.label && item.label) current.label = item.label
      edges.set(key, current)
    }
    for (const item of page.from || []) add(item.name, page.title, item)
    for (const item of page.to || []) add(page.title, item.name, item)
  }
  return [...edges.values()]
}

async function updateEvolutions() {
  const catalog = readJson(join(dataDir, "digimon.json"), { digimon: [] }).digimon
  const titles = [...new Set(catalog.map((item) => item.name_en).filter(Boolean))]
  titles.sort((a, b) => {
    const ai = PRIORITY.indexOf(a)
    const bi = PRIORITY.indexOf(b)
    return (ai === -1 ? 9999 : ai) - (bi === -1 ? 9999 : bi)
  })
  mkdirSync(cacheDir, { recursive: true })
  const priority = titles.filter((title) => PRIORITY.includes(title))
  const rest = titles.filter((title) => !PRIORITY.includes(title))
  await fetchEvolutionTitles(priority)
  writeEvolutionFile(catalog, "优先路线")
  await fetchEvolutionTitles(rest)
  if (!writeEvolutionFile(catalog, "全部")) {
    throw new Error("没有解析出进化关系，保留原来的文件")
  }
}

async function fetchEvolutionTitles(titles) {
  let done = 0
  await pool(titles, 4, async (title) => {
    const file = cacheFile(title)
    if (!existsSync(file)) {
      try {
        const parsed = await loadEvolution(title)
        writeJson(file, { title, ...parsed })
      } catch (error) {
        if (String(error.message).startsWith("404")) writeJson(file, { title, from: [], to: [] })
        else console.log(`进化失败 ${title}: ${error.message}`)
      }
    }
    done += 1
    if (done % 50 === 0) console.log(`进化进度 ${done}/${titles.length}`)
  })
}

function writeEvolutionFile(catalog, label) {
  const edges = rebuildEvolutions(catalog)
  if (!edges.length) {
    console.log(`${label}还没有进化边`)
    return 0
  }
  writeJson(join(dataDir, "evolutions.json"), { fetched_at: today(), edges })
  console.log(`${label}进化边 ${edges.length}`)
  return edges.length
}

const steps = stepsRequested()
const failures = []
if (steps.has("catalog")) {
  try {
    await updateCatalog()
  } catch (error) {
    failures.push(`目录：${error.message}`)
    console.log(`目录更新失败：${error.message}`)
  }
}
if (steps.has("profiles")) {
  try {
    await updateProfiles()
  } catch (error) {
    failures.push(`资料：${error.message}`)
    console.log(`资料更新失败：${error.message}`)
  }
}
if (steps.has("art")) {
  try {
    await updateArt()
  } catch (error) {
    failures.push(`立绘：${error.message}`)
    console.log(`立绘更新失败：${error.message}`)
  }
}
if (steps.has("evo")) {
  try {
    await updateEvolutions()
  } catch (error) {
    failures.push(`进化：${error.message}`)
    console.log(`进化更新失败：${error.message}`)
  }
}
if (failures.length === steps.size) {
  console.log(failures.join("\n"))
  process.exit(1)
}
