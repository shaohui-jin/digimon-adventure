import type { ArtIndex, Catalog, Evolutions, ProfilesFile, SiteConfig } from "./types"

const base = import.meta.env.BASE_URL

async function loadJson<T>(name: string): Promise<T> {
  const response = await fetch(`${base}data/${name}`)
  if (!response.ok) throw new Error(`读取 ${name} 失败 (${response.status})`)
  return response.json() as Promise<T>
}

export function loadCatalog() {
  return loadJson<Catalog>("digimon.json")
}

export function loadEvolutions() {
  return loadJson<Evolutions>("evolutions.json")
}

export function loadArt() {
  return loadJson<ArtIndex>("nc-art.json")
}

export function loadProfiles() {
  return loadJson<ProfilesFile>("profiles.json")
}

export function loadSite() {
  return loadJson<SiteConfig>("site.json")
}

export function artUrl(path: string | undefined): string | null {
  if (!path) return null
  if (/^https?:\/\//.test(path)) return path
  return `${base}${path.replace(/^\//, "")}`
}
