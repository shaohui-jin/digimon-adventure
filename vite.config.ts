import { createReadStream, existsSync, mkdirSync, cpSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig, type Plugin } from "vite"
import vue from "@vitejs/plugin-vue"

const root = dirname(fileURLToPath(import.meta.url))
const dataFiles = ["digimon.json", "evolutions.json", "nc-art.json", "profiles.json", "site.json"]

function dexData(): Plugin {
  return {
    name: "dex-data",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.split("?")[0]?.match(/^\/data\/([^/]+)$/)?.[1]
        if (!name || !dataFiles.includes(name)) return next()
        const file = resolve(root, "data", name)
        if (!existsSync(file)) return next()
        res.setHeader("Content-Type", "application/json; charset=utf-8")
        createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      const dest = resolve(root, "dist", "data")
      mkdirSync(dest, { recursive: true })
      for (const name of dataFiles) {
        const file = resolve(root, "data", name)
        if (existsSync(file)) cpSync(file, resolve(dest, name))
      }
    },
  }
}

export default defineConfig({
  base: "./",
  plugins: [vue(), dexData()],
  server: {
    port: 5173,
    watch: {
      ignored: ["**/data/cache/**", "**/public/art/**"],
    },
  },
})
