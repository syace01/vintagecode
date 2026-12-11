import { existsSync, writeFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The sample a new install opens on: two files and one script, so a person can press Run at once.
 * Each file is written only when it is missing, so a sample the person edited is never overwritten.
 */
const FILES: Readonly<Record<string, string>> = {
  "README.md": `# Sample project

This is a small example, so you can try VintageCode at once.

- \`hello.js\` prints one line.
- \`npm start\` runs it with Node.
- Ask the model to change the greeting, then run it again.

Change anything here, or delete the folder when you are done.
`,
  "hello.js": `// A small script to try the app on. Ask the model to change the greeting.
const name = process.argv[2] ?? "world"

console.log(\`Hello, \${name}!\`)
`,
  "package.json": `{
  "name": "vintagecode-sample",
  "private": true,
  "scripts": {
    "start": "node hello.js"
  }
}
`,
}

export const SAMPLE_FILES = Object.freeze(Object.keys(FILES))

/**
 * Where the sample lives: under the app's own data folder, not the person's Documents. A first run must
 * not leave a folder in a place they keep their own work, and uninstalling takes the sample with it.
 */
export function sampleDirectory(userDataPath: string, name: string) {
  return join(userDataPath, "projects", name)
}

/** Writes the missing sample files into `directory` and answers the names it wrote. */
export function writeSample(directory: string): string[] {
  const written: string[] = []

  for (const [name, content] of Object.entries(FILES)) {
    const path = join(directory, name)

    if (existsSync(path)) continue

    writeFileSync(path, content, "utf8")
    written.push(name)
  }

  return written
}
