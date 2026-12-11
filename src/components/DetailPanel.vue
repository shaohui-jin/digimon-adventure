<script setup lang="ts">
import { computed, ref, watch } from "vue"
import type { Digimon, Profile } from "../types"

const props = defineProps<{
  digimon: Digimon
  profile: Profile | null
  ncArt: string | null
  skins: string[]
}>()

const names = computed(() =>
  [props.digimon.name_ja, props.digimon.name_en].filter(Boolean).join(" · "),
)
const debut = computed(() =>
  [props.digimon.debut_label, props.digimon.debut_work].filter(Boolean).join(" "),
)
const reference = computed(() => {
  if (props.digimon.in_official_reference === true) return "官网图鉴已收录"
  if (props.digimon.in_official_reference === false) return "官网图鉴未收录"
  return "还没有单独图鉴页"
})
const picked = ref(0)
const shots = computed(() => {
  const list: Array<{ src: string; label: string }> = []
  const dex = props.profile?.images ?? []
  dex.forEach((src, index) => list.push({ src, label: dex.length > 1 ? `图鉴${index + 1}` : "图鉴" }))
  if (props.ncArt) list.push({ src: props.ncArt, label: "新世纪" })
  props.skins.forEach((src, index) => list.push({ src, label: `皮肤${index + 1}` }))
  return list
})
const active = computed(() => shots.value[picked.value] ?? shots.value[0] ?? null)

watch(
  () => props.digimon.slug,
  () => {
    picked.value = 0
  },
)
watch(shots, (list) => {
  if (picked.value >= list.length) picked.value = 0
})
</script>

<template>
  <article class="detail">
    <div class="detail-scroll">
      <h2 :title="digimon.name_zh">{{ digimon.name_zh }}</h2>
      <p class="sub" :title="names">{{ names || "暂无日文名和英文名" }}</p>
      <span class="badge">{{ digimon.level }}</span>
      <div v-if="active" class="hero">
        <img :src="active.src" :alt="active.label" />
      </div>
      <div v-if="shots.length > 1" class="shots">
        <button
          v-for="(shot, index) in shots"
          :key="`${shot.label}-${shot.src}`"
          type="button"
          :class="{ on: index === picked }"
          :title="shot.label"
          @click="picked = index"
        >
          <img :src="shot.src" :alt="shot.label" />
        </button>
      </div>
      <ul class="facts">
        <li v-if="profile?.type">类型 {{ profile.type }}</li>
        <li v-if="profile?.attribute">属性 {{ profile.attribute }}</li>
        <li v-if="profile?.field">领域 {{ profile.field }}</li>
        <li v-if="debut">{{ debut }}</li>
        <li>{{ reference }}</li>
        <li v-for="move in profile?.moves ?? []" :key="`${move.zh}-${move.en}`">
          {{ move.zh }}<template v-if="move.en"> · {{ move.en }}</template>
        </li>
      </ul>
      <p v-if="profile?.profile_zh" class="profile-text">{{ profile.profile_zh }}</p>
    </div>
  </article>
</template>

<style scoped>
h2 {
  margin: 0;
  font-size: var(--dx-fs-page);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub {
  margin: var(--dx-s1) 0 0;
  color: var(--dx-text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  margin-top: var(--dx-s2);
  padding: 0 7px;
  border-radius: var(--dx-r-tag);
  border: 1px solid var(--dx-line);
  background: rgba(255, 255, 255, 0.05);
  color: var(--dx-ok);
  font-size: var(--dx-fs-micro);
}

.facts {
  margin: var(--dx-s2) 0 0;
  padding: 0;
  list-style: none;
  color: var(--dx-text-2);
}

.facts li { margin: var(--dx-s1) 0; }

.detail-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}

.hero {
  height: 160px;
  margin-top: var(--dx-s2);
  border-radius: var(--dx-r-tag);
  background: var(--dx-page);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.hero img {
  max-width: 100%;
  max-height: 160px;
  object-fit: contain;
}

.shots {
  display: flex;
  gap: 6px;
  margin-top: var(--dx-s2);
  overflow-x: auto;
}

.shots button {
  flex: none;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 1px solid var(--dx-line);
  border-radius: var(--dx-r-tag);
  background: var(--dx-page);
  overflow: hidden;
  cursor: pointer;
}

.shots button.on { border-color: var(--dx-accent); }

.shots img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.profile-text {
  margin: var(--dx-s2) 0 0;
  color: var(--dx-text-2);
  line-height: 1.5;
  white-space: pre-wrap;
}
</style>
