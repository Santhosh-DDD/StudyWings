// Copies the pdf.js worker into public/ so it is served as a static file.
// Vite's dev server must not transform this large pre-minified module
// (doing so can exhaust memory on some machines). Runs before dev/build.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = require.resolve('pdfjs-dist/build/pdf.worker.min.mjs')
const target = resolve(root, 'public/pdfjs/pdf.worker.min.mjs')

mkdirSync(dirname(target), { recursive: true })
copyFileSync(source, target)
console.log(`pdf.js worker copied to ${target}`)
