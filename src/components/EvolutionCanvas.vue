<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"
import { VueFlow } from "@vue-flow/core"
import type { VueFlowStore } from "@vue-flow/core"
import { Background } from "@vue-flow/background"
import { Controls } from "@vue-flow/controls"
import "@vue-flow/core/dist/style.css"
import "@vue-flow/core/dist/theme-default.css"
import "@vue-flow/controls/dist/style.css"
import EvoNode from "./EvoNode.vue"
import { buildEvolutionGraph } from "../graph"
import type { EvoIndex } from "../graph"
import type { Digimon, EvoMode } from "../types"

const props = defineProps<{
  center: string
  mode: EvoMode
  depth: number
  digimon: Digimon[]
  index: EvoIndex
  art: Record<string, string | null>
}>()

const emit = defineEmits<{
  select: [id: string]
}>()

const flow = ref<VueFlowStore | null>(null)
const fit = { padding: 0.2, maxZoom: 1, minZoom: 0.8 }

const graph = computed(() =>
  buildEvolutionGraph({
    center: props.center,
    mode: props.mode,
    depth: props.depth,
    digimon: props.digimon,
    index: props.index,
    art: props.art,
  }),
)

const empty = computed(() => graph.value.nodes.length <= 1 && graph.value.edges.length === 0)

function onInit(store: VueFlowStore) {
  flow.value = store
  void store.fitView(fit)
}

watch(
  () => `${props.center}|${props.mode}|${props.depth}|${graph.value.nodes.length}`,
  async () => {
    if (empty.value) {
      flow.value = null
      return
    }
    await nextTick()
    await flow.value?.fitView({ ...fit, duration: 160 })
  },
)

function onNodeClick(event: { node: { id: string; data: { slug: string | null; more: boolean } } }) {
  if (event.node.data.more || !event.node.data.slug) return
  emit("select", event.node.id)
}
</script>

<template>
  <div class="canvas-wrap">
    <div v-if="empty" class="canvas-empty">这条路线还没有进化数据。运行 npm run update 之后会补上。</div>
    <VueFlow
      v-else
      :nodes="graph.nodes"
      :edges="graph.edges"
      :nodes-draggable="false"
      :nodes-connectable="false"
      :min-zoom="0.8"
      :max-zoom="1"
      :zoom-on-scroll="true"
      :prevent-scrolling="true"
      fit-view-on-init
      @init="onInit"
      @node-click="onNodeClick"
    >
      <template #node-digimon="nodeProps">
        <EvoNode :data="nodeProps.data" />
      </template>
      <Background :bg-color="'#10141c'" pattern-color="#2c3444" />
      <Controls :fit-view-params="fit" position="bottom-right" />
    </VueFlow>
  </div>
</template>

<style scoped>
.canvas-wrap {
  flex: 1;
  min-height: 0;
  margin: var(--dx-s2);
  border: 1px solid var(--dx-line);
  border-radius: var(--dx-r);
  overflow: hidden;
  background: var(--dx-page);
}

.canvas-wrap :deep(.vue-flow) {
  width: 100%;
  height: 100%;
  background: var(--dx-page);
}

.canvas-wrap :deep(.vue-flow__controls) {
  border: 1px solid var(--dx-line);
  border-radius: var(--dx-r);
  overflow: hidden;
  box-shadow: none;
}

.canvas-empty {
  height: 100%;
  display: grid;
  place-items: center;
  padding: 24px;
  text-align: center;
  color: var(--dx-text-3);
}
</style>
