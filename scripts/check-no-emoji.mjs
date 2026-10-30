import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}\u{25A0}-\u{25FF}]/u
let bad = 0

const walk = (dir) => readdirSync(dir).forEach((file) => {
  const path = join(dir, file)
  if (statSync(path).isDirectory()) return walk(path)
  if (!/\.(tsx?|css)$/.test(file)) return

  readFileSync(path, 'utf8').split('\n').forEach((line, index) => {
    const trimmed = line.trim()
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('{/*')) return
    if (trimmed.includes('©')) return
    if (RE.test(line)) {
      console.error(`${path}:${index + 1}: ${trimmed.slice(0, 120)}`)
      bad += 1
    }
  })
})

;['app', 'components'].forEach(walk)
process.exit(bad ? 1 : 0)
