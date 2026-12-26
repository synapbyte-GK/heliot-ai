// Copies the built frontend (frontend/dist) into desktop/web for packaging.
const fs = require('node:fs')
const path = require('node:path')

const source = path.join(__dirname, '..', '..', 'frontend', 'dist')
const target = path.join(__dirname, '..', 'web')

if (!fs.existsSync(path.join(source, 'index.html'))) {
  console.error('Missing frontend/dist. Run "npm run build" in frontend first.')
  process.exit(1)
}

fs.rmSync(target, { recursive: true, force: true })
fs.cpSync(source, target, { recursive: true })
console.log(`Synced frontend build to ${target}`)
