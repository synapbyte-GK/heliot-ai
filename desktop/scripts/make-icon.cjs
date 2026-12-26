// Builds the app icon PNGs from the HELIOT.AI brand mark (no image editor needed).
const fs = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')

const mark = `
  <g transform="translate(512 512) scale(16) translate(-24 -24)">
    <circle cx="24" cy="19" r="8.2" fill="#0c3a2a" />
    <path d="M19 17.3c2.8-3.2 7.2-3.2 10 0-2.8 3.2-7.2 3.2-10 0Z" fill="#b9e769" />
    <path d="M24 36c-6.4 0-10.8-3.3-12-8.6 6.2-.9 11 2.5 12 8.6Z" fill="#0c3a2a" />
    <path d="M24 36c6.4 0 10.8-3.3 12-8.6-6.2-.9-11 2.5-12 8.6Z" fill="#166b4a" />
    <path d="M24 29.5V38" stroke="#0c3a2a" strokeWidth="2.4" strokeLinecap="round" />
  </g>`

const defs = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d5f394" />
      <stop offset="1" stop-color="#a6de55" />
    </linearGradient>
  </defs>`

const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${defs}<rect width="1024" height="1024" rx="228" fill="url(#bg)"/><g transform="translate(512 512) scale(1.72) translate(-512 -512)">${mark}</g></svg>`

const foreground = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><g transform="translate(512 512) scale(1.1) translate(-512 -512)">${mark}</g></svg>`

const background = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${defs}<rect width="1024" height="1024" fill="url(#bg)"/></svg>`

const splash = `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732"><rect width="2732" height="2732" fill="#08251b"/><g transform="translate(1366 1366) scale(4.4) translate(-512 -512)">${mark}</g></svg>`

const targets = [
  ['../build/icon.png', icon],
  ['../web-icon-ignore.png', null],
  ['../../frontend/assets/icon-only.png', icon],
  ['../../frontend/assets/icon-foreground.png', foreground],
  ['../../frontend/assets/icon-background.png', background],
  ['../../frontend/assets/splash.png', splash],
  ['../../frontend/assets/splash-dark.png', splash],
]

async function main() {
  for (const [rel, svg] of targets) {
    if (!svg) continue
    const out = path.join(__dirname, rel)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    await sharp(Buffer.from(svg)).png().toFile(out)
    console.log(`wrote ${out}`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
