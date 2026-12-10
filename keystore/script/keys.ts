// Generates the Ed25519 pair the worker signs leases with and the app verifies them with.
//
//   bun run keys
//
// Put the private key in the worker only. The public key goes into the worker (`/health` prints it)
// and into the app build as VITE_VINTAGECODE_LICENSE_KEY.

const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair

const toBase64 = (buffer: ArrayBuffer) => Buffer.from(new Uint8Array(buffer)).toString("base64")

const pkcs8 = toBase64(await crypto.subtle.exportKey("pkcs8", pair.privateKey))
const spki = toBase64(await crypto.subtle.exportKey("spki", pair.publicKey))
const kid = `vc-${spki.replace(/[^A-Za-z0-9]/g, "").slice(-8).toLowerCase()}`

console.log("Private key (worker secret LICENSE_PRIVATE_KEY):")
console.log(pkcs8)
console.log("")
console.log("Public key (worker secret LICENSE_PUBLIC_KEY, and the app build):")
console.log(spki)
console.log("")
console.log("Key id (worker secret LICENSE_KID):")
console.log(kid)
console.log("")
console.log("Worker:")
console.log(`  bunx wrangler secret put LICENSE_PRIVATE_KEY`)
console.log(`  bunx wrangler secret put LICENSE_PUBLIC_KEY`)
console.log(`  bunx wrangler secret put LICENSE_KID`)
console.log("")
console.log("App build:")
console.log(`  VITE_VINTAGECODE_LICENSE_KEY=${spki}`)
console.log(`  VITE_VINTAGECODE_LICENSE_URL=https://<your-worker-host>`)
