import { levelDir, LEVEL_COLUMNS } from "./levels"
import type { Digimon, EvoEdge, EvoMode } from "./types"
import { digimonId } from "./types"

export interface GraphNodeData {
  slug: string | null
  name: string
  level: string
  art: string | null
  center: boolean
  more: boolean
}

export interface EvoAdjacency {
  outgoing: Map<string, EvoEdge[]>
  incoming: Map<string, EvoEdge[]>
}

export interface EvoIndex {
  all: EvoAdjacency
  new_century: EvoAdjacency
}

const COLUMN_CAP = 8
const LABEL_CAP = 12

export function indexEvolutions(edges: EvoEdge[]): EvoIndex {
  const all = emptyAdj()
  const next = emptyAdj()
  for (const edge of edges) {
    if (edge.modes.includes("all")) pushEdge(all, edge)
    if (edge.modes.includes("new_century")) pushEdge(next, edge)
  }
  return { all, new_century: next }
}

export function buildEvolutionGraph(options: {
  center: string
  mode: EvoMode
  depth: number
  digimon: Digimon[]
  index: EvoIndex
  art: Record<string, string | null>
}) {
  const modeKey = options.mode === "new_century" ? "new_century" : "all"
  const adj = options.index[modeKey]
  const byId = new Map(options.digimon.map((item) => [digimonId(item), item]))
  const rankOf = (id: string) => LEVEL_COLUMNS.indexOf(levelDir(byId.get(id)?.level))
  const seen = new Set<string>([options.center])
  const distance = new Map<string, number>([[options.center, 0]])
  let frontier: Array<{ id: string; direction: "any" | "up" | "down" }> = [
    { id: options.center, direction: "any" },
  ]
  const kept: EvoEdge[] = []
  const keptKeys = new Set<string>()
  for (let step = 0; step < options.depth; step += 1) {
    const nextFrontier: Array<{ id: string; direction: "any" | "up" | "down" }> = []
    for (const current of frontier) {
      for (const edge of [...(adj.outgoing.get(current.id) ?? []), ...(adj.incoming.get(current.id) ?? [])]) {
        const other = edge.from === current.id ? edge.to : edge.from
        const currentRank = rankOf(current.id)
        const otherRank = rankOf(other)
        const outward =
          current.direction === "any" ||
          edge.label === "warp" ||
          (current.direction === "up" && otherRank > currentRank) ||
          (current.direction === "down" && otherRank < currentRank)
        if (!outward) continue
        const key = `${edge.from}->${edge.to}`
        if (!keptKeys.has(key)) {
          keptKeys.add(key)
          kept.push(edge)
        }
        if (!seen.has(other)) {
          seen.add(other)
          distance.set(other, step + 1)
          const direction =
            otherRank > currentRank ? "up" : otherRank < currentRank ? "down" : current.direction
          nextFrontier.push({ id: other, direction: direction === "any" ? "up" : direction })
        }
      }
    }
    frontier = nextFrontier
  }

  const columns = new Map<string, string[]>()
  for (const id of seen) {
    const column = levelDir(byId.get(id)?.level)
    const list = columns.get(column) ?? []
    list.push(id)
    columns.set(column, list)
  }

  const nodes = LEVEL_COLUMNS.flatMap((column, columnIndex) => {
    const ids = columns.get(column) ?? []
    ids.sort((a, b) => {
      const gap = (distance.get(a) ?? 99) - (distance.get(b) ?? 99)
      return gap || nameOf(a, byId).localeCompare(nameOf(b, byId), "zh")
    })
    const shown = ids.slice(0, COLUMN_CAP)
    const hidden = ids.length - shown.length
    const placed: ReturnType<typeof nodeOf>[] = shown.map((id, row) =>
      nodeOf(id, columnIndex, row, options, byId),
    )
    if (hidden > 0) {
      placed.push({
        id: `more:${column}`,
        type: "digimon",
        position: { x: columnIndex * 188, y: shown.length * 124 },
        draggable: false,
        data: {
          slug: null,
          name: `还有 ${hidden} 个`,
          level: "",
          art: null,
          center: false,
          more: true,
        } satisfies GraphNodeData,
      })
    }
    return placed
  })

  const nodeIds = new Set(nodes.map((node) => node.id))
  const linked = kept.filter((edge) => nodeIds.has(edge.from) && nodeIds.has(edge.to))
  const showLabel = linked.length <= LABEL_CAP
  const flowEdges = linked.map((edge) => ({
    id: `${edge.from}->${edge.to}`,
    source: edge.from,
    target: edge.to,
    label: showLabel ? edgeLabel(edge.label) : "",
    labelBgPadding: [4, 2] as [number, number],
    labelBgBorderRadius: 4,
    labelBgStyle: { fill: "#10141c" },
    labelStyle: { fill: "#a4b0c2", fontSize: 10 },
    style: { stroke: "#3a465c" },
    type: "smoothstep",
  }))

  return { nodes, edges: flowEdges }
}

function nodeOf(
  id: string,
  columnIndex: number,
  row: number,
  options: { center: string; art: Record<string, string | null> },
  byId: Map<string, Digimon>,
): {
  id: string
  type: string
  position: { x: number; y: number }
  draggable: boolean
  data: GraphNodeData
} {
  const digimon = byId.get(id)
  const slug = digimon?.slug ?? null
  return {
    id,
    type: "digimon",
    position: { x: columnIndex * 188, y: row * 124 },
    draggable: false,
    data: {
      slug,
      name: digimon?.name_zh || id.replace(/^ext:/, ""),
      level: digimon?.level || "",
      art: slug ? options.art[slug] ?? null : null,
      center: id === options.center,
      more: false,
    } satisfies GraphNodeData,
  }
}

function edgeLabel(label: string | undefined) {
  if (label === "warp") return "跃迁"
  if (label === "jogress") return "合体"
  return ""
}

function nameOf(id: string, byId: Map<string, Digimon>) {
  return byId.get(id)?.name_zh || id
}

function emptyAdj(): EvoAdjacency {
  return { outgoing: new Map(), incoming: new Map() }
}

function pushEdge(adj: EvoAdjacency, edge: EvoEdge) {
  const fromList = adj.outgoing.get(edge.from) ?? []
  fromList.push(edge)
  adj.outgoing.set(edge.from, fromList)
  const toList = adj.incoming.get(edge.to) ?? []
  toList.push(edge)
  adj.incoming.set(edge.to, toList)
}
