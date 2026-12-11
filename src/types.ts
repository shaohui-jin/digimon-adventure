export interface Digimon {
  slug: string | null
  url: string | null
  alias_url?: string
  level: string
  name_ja: string | null
  name_en: string | null
  name_zh: string
  debut: string | null
  debut_label: string | null
  debut_work: string | null
  in_official_reference: boolean | null
}

export interface Catalog {
  source: string
  fetched_at: string
  count: number
  digimon: Digimon[]
}

export interface EvoEdge {
  from: string
  to: string
  from_name: string
  to_name: string
  modes: Array<"all" | "new_century">
  label?: string
}

export interface Evolutions {
  fetched_at: string | null
  edges: EvoEdge[]
}

export interface ArtIndex {
  fetched_at: string | null
  storage: "local"
  commit: string | null
  images: Record<string, string>
  skins?: Record<string, string[]>
}

export interface ProfileMove {
  zh: string
  en: string
  ja: string
}

export interface Profile {
  type: string
  attribute: string
  field: string
  moves: ProfileMove[]
  profile_zh: string
  images: string[]
}

export interface ProfilesFile {
  fetched_at: string | null
  storage?: "local"
  profiles: Record<string, Profile>
}

export interface SiteConfig {
  update_workflow_url: string
}

export type EvoMode = "new_century" | "all"

export function digimonId(digimon: Digimon): string {
  return digimon.slug || `pending:${digimon.name_zh}`
}
