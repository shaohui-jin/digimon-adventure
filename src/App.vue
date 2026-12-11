<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import DetailPanel from "./components/DetailPanel.vue"
import DexCard from "./components/DexCard.vue"
import EvolutionCanvas from "./components/EvolutionCanvas.vue"
import { artUrl, loadArt, loadCatalog, loadEvolutions, loadProfiles, loadSite } from "./api"
import { indexEvolutions } from "./graph"
import { LEVEL_COLUMNS, levelDir } from "./levels"
import type { Digimon, EvoEdge, EvoMode, Profile } from "./types"
import { digimonId } from "./types"

const catalog = ref<Digimon[]>([])
const fetchedAt = ref("")
const edges = ref<EvoEdge[]>([])
const profiles = ref<Record<string, Profile>>({})
const ncArt = ref<Record<string, string | null>>({})
const ncSkins = ref<Record<string, string[]>>({})
const workflowUrl = ref("")
const error = ref("")
const ready = ref(false)
const query = ref("")
const level = ref("全部")
const onlyArt = ref(false)
const selectedId = ref("agumon")
const mode = ref<EvoMode>("new_century")
const depth = ref(1)
const detailOpen = ref(false)
const media = window.matchMedia("(max-width: 960px)")
const narrow = ref(media.matches)

const levels = computed(() => {
  const values = [...new Set(catalog.value.map((item) => item.level).filter(Boolean))]
  values.sort((a, b) => {
    const left = LEVEL_COLUMNS.indexOf(levelDir(a))
    const right = LEVEL_COLUMNS.indexOf(levelDir(b))
    return (left === -1 ? 99 : left) - (right === -1 ? 99 : right) || a.localeCompare(b, "zh")
  })
  return ["全部", ...values]
})

const visible = computed(() => {
  const q = query.value.trim().toLowerCase()
  return catalog.value.filter((item) => {
    if (level.value !== "全部" && item.level !== level.value) return false
    if (onlyArt.value && !portraitOf(item.slug)) return false
    if (!q) return true
    return [item.name_zh, item.name_ja, item.name_en, item.slug]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(q))
  })
})

const selected = computed(
  () => catalog.value.find((item) => digimonId(item) === selectedId.value) ?? null,
)

const evoIndex = computed(() => indexEvolutions(edges.value))

const primary = computed(() => {
  const out: Record<string, string | null> = { ...ncArt.value }
  for (const [slug, profile] of Object.entries(profiles.value)) {
    if (profile.images[0]) out[slug] = profile.images[0]
  }
  return out
})

function portraitOf(slug: string | null) {
  return slug ? primary.value[slug] ?? null : null
}

function urls(paths: string[] | undefined) {
  return (paths ?? []).map((path) => artUrl(path)).filter((path): path is string => Boolean(path))
}

function select(id: string) {
  selectedId.value = id
  detailOpen.value = true
}

function closeDetail() {
  detailOpen.value = false
}

const center = computed(() => {
  if (!selected.value) return ""
  return selected.value.slug || `pending:${selected.value.name_zh}`
})
const depthCap = computed(() => (mode.value === "new_century" ? 6 : 3))

function setMode(next: EvoMode) {
  mode.value = next
  depth.value = 1
}

function expand() {
  if (depth.value < depthCap.value) depth.value += 1
}

function onMedia() {
  narrow.value = media.matches
}

onMounted(async () => {
  media.addEventListener("change", onMedia)
  try {
    const [dex, evo, pictures, bios, site] = await Promise.all([
      loadCatalog(),
      loadEvolutions(),
      loadArt(),
      loadProfiles(),
      loadSite(),
    ])
    catalog.value = dex.digimon
    fetchedAt.value = dex.fetched_at
    edges.value = evo.edges
    workflowUrl.value = site.update_workflow_url
    const mapped: Record<string, string | null> = {}
    for (const [slug, path] of Object.entries(pictures.images)) mapped[slug] = artUrl(path)
    ncArt.value = mapped
    const skinMap: Record<string, string[]> = {}
    for (const [slug, paths] of Object.entries(pictures.skins ?? {})) skinMap[slug] = urls(paths)
    ncSkins.value = skinMap
    const biosMapped: Record<string, Profile> = {}
    for (const [slug, profile] of Object.entries(bios.profiles ?? {})) {
      biosMapped[slug] = { ...profile, images: urls(profile.images) }
    }
    profiles.value = biosMapped
    if (!catalog.value.some((item) => digimonId(item) === selectedId.value)) {
      selectedId.value = catalog.value[0] ? digimonId(catalog.value[0]) : ""
    }
    ready.value = true
  } catch (err) {
    error.value = err instanceof Error ? err.message : "图鉴数据没有读出来"
  }
})

onUnmounted(() => {
  media.removeEventListener("change", onMedia)
})
</script>

<template>
  <div v-if="error" class="error">{{ error }}</div>
  <div v-else-if="!ready" class="status">正在读取图鉴…</div>
  <div v-else class="app">
    <header class="topbar">
      <div>
        <h1>数码兽图鉴</h1>
        <p>
          数据更新于 {{ fetchedAt }}。线上页面不会直接抓取，更新请到 GitHub Actions 运行「更新图鉴」。
          <a v-if="workflowUrl" :href="workflowUrl" target="_blank" rel="noreferrer">打开工作流</a>
        </p>
      </div>
    </header>
    <main class="workspace" :class="{ 'detail-open': detailOpen }">
      <section class="browser">
        <div class="filters">
          <div class="search-row">
            <input v-model="query" type="search" placeholder="搜中文名、日文名或英文名" />
            <label>
              <input v-model="onlyArt" type="checkbox" />
              只看有立绘
            </label>
          </div>
          <div class="levels">
            <button
              v-for="item in levels"
              :key="item"
              type="button"
              :class="{ on: level === item }"
              @click="level = item"
            >
              {{ item }}
            </button>
          </div>
          <p class="count">{{ visible.length }} / {{ catalog.length }}</p>
        </div>
        <div class="grid-scroll">
          <div class="grid">
            <DexCard
              v-for="item in visible"
              :key="digimonId(item)"
              :name="item.name_zh"
              :level="item.level"
              :art="portraitOf(item.slug)"
              :current="digimonId(item) === selectedId"
              @select="select(digimonId(item))"
            />
          </div>
        </div>
      </section>
      <section v-if="selected" class="stage">
        <div class="stage-head">
          <h2>{{ selected.name_zh }} 的进化</h2>
          <div class="stage-actions">
            <button v-if="narrow" type="button" @click="closeDetail">返回</button>
            <div class="modes">
              <button type="button" :class="{ on: mode === 'new_century' }" @click="setMode('new_century')">新世纪</button>
              <button type="button" :class="{ on: mode === 'all' }" @click="setMode('all')">全作品</button>
            </div>
            <button type="button" :disabled="depth >= depthCap" @click="expand">再展开一层</button>
          </div>
        </div>
        <EvolutionCanvas
          :center="center"
          :mode="mode"
          :depth="depth"
          :digimon="catalog"
          :index="evoIndex"
          :art="primary"
          @select="select"
        />
      </section>
      <DetailPanel
        v-if="selected"
        :digimon="selected"
        :profile="selected.slug ? profiles[selected.slug] ?? null : null"
        :nc-art="selected.slug ? ncArt[selected.slug] ?? null : null"
        :skins="selected.slug ? ncSkins[selected.slug] ?? [] : []"
      />
    </main>
  </div>
</template>
