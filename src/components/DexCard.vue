<script setup lang="ts">
defineProps<{
  name: string
  level: string
  art: string | null
  current: boolean
}>()

defineEmits<{
  select: []
}>()
</script>

<template>
  <button type="button" class="dex-card" :class="{ current }" :title="name" @click="$emit('select')">
    <div class="card-top">
      <span class="card-name">{{ name }}</span>
      <em v-if="level" class="tag">{{ level }}</em>
    </div>
    <div class="portrait">
      <img v-if="art" :src="art" :alt="name" loading="lazy" decoding="async" />
      <span v-else>{{ name.slice(0, 1) }}</span>
    </div>
  </button>
</template>

<style scoped>
.dex-card {
  display: flex;
  flex-direction: column;
  gap: var(--dx-s2);
  width: 100%;
  min-width: 0;
  margin: 0;
  padding: 9px 11px;
  border: 1px solid var(--dx-line);
  border-left-width: 2px;
  border-radius: var(--dx-r);
  background: var(--dx-card);
  color: inherit;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  content-visibility: auto;
  contain-intrinsic-size: auto 180px;
}

.dex-card:hover { background: var(--dx-btn-hover); }

.dex-card.current,
.dex-card.current:hover {
  background: var(--dx-accent-weak);
  border-left-color: var(--dx-accent);
}

.card-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.card-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--dx-fs-body);
  font-weight: 600;
}

.tag {
  flex: none;
  max-width: 46%;
  height: 18px;
  padding: 0 7px;
  border-radius: var(--dx-r-tag);
  border: 1px solid var(--dx-line);
  background: rgba(255, 255, 255, 0.05);
  color: var(--dx-text-3);
  font-size: var(--dx-fs-micro);
  font-style: normal;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.portrait {
  height: 112px;
  border-radius: var(--dx-r-tag);
  background: var(--dx-page);
  display: grid;
  place-items: center;
  overflow: hidden;
}

.portrait img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.portrait span {
  font-size: 28px;
  color: var(--dx-text-3);
}
</style>
