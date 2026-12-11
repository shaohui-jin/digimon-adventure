<script setup lang="ts">
import { Handle, Position } from "@vue-flow/core"
import type { GraphNodeData } from "../graph"

defineProps<{ data: GraphNodeData }>()
</script>

<template>
  <div class="evo-node" :class="{ center: data.center, more: data.more }">
    <Handle v-if="!data.more" type="target" :position="Position.Left" />
    <template v-if="!data.more">
      <img v-if="data.art" :src="data.art" :alt="data.name" />
      <div v-else class="ph">{{ data.name.slice(0, 1) }}</div>
    </template>
    <strong :title="data.name">{{ data.name }}</strong>
    <em v-if="data.level">{{ data.level }}</em>
    <Handle v-if="!data.more" type="source" :position="Position.Right" />
  </div>
</template>

<style scoped>
.evo-node {
  width: 156px;
  padding: 6px;
  border: 1px solid var(--dx-line);
  border-left-width: 2px;
  border-radius: var(--dx-r);
  background: var(--dx-card);
  text-align: left;
}

.evo-node.center {
  background: var(--dx-accent-weak);
  border-left-color: var(--dx-accent);
}

.evo-node.more {
  border-style: dashed;
  background: transparent;
  text-align: center;
}

.evo-node.more strong {
  color: var(--dx-text-3);
  font-weight: 500;
}

.evo-node img,
.evo-node .ph {
  width: 100%;
  height: 64px;
  object-fit: contain;
  background: var(--dx-page);
  border-radius: var(--dx-r-tag);
}

.evo-node .ph {
  display: grid;
  place-items: center;
  color: var(--dx-text-3);
}

.evo-node strong,
.evo-node em {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-style: normal;
}

.evo-node strong {
  margin-top: 4px;
  font-size: var(--dx-fs-body);
}

.evo-node em {
  color: var(--dx-text-3);
  font-size: var(--dx-fs-micro);
}

.evo-node :deep(.vue-flow__handle) {
  width: 6px;
  height: 6px;
  background: var(--dx-line-strong);
  border: 0;
}
</style>
