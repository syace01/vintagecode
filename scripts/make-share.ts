// Renders branding/share.svg to branding/share.png, the 1200x630 card a social post attaches. It lives in
// `branding/` and not in `site/`, because `site/` has a 100 KB budget and no page loads the card. Run with
// `bun scripts/make-share.ts`. sharp comes from the keystore's node_modules, so this needs no new
// dependency in a package we own.
import { createRequire } from "node:module"

const root = `${import.meta.dir}/..`
const require = createRequire(`${root}/keystore/package.json`)
const sharp = require("sharp") as (input: string, options?: { density?: number }) => any

const png: Buffer = await sharp(`${root}/branding/share.svg`, { density: 96 }).resize(1200, 630).png().toBuffer()

await Bun.write(`${root}/branding/share.png`, png)

const meta = await sharp(png).metadata()

console.log(`share card: ${meta.width}x${meta.height} png, ${png.byteLength} bytes`)

if (meta.width !== 1200 || meta.height !== 630) process.exit(1)
