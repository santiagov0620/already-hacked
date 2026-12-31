// A fingerprint of everything that the results depend on. Every result file keeps it, and a test compares it with the code in the folder.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const FILES = ['rules/guarded.rules', 'rules/ordinary.rules', 'rules/ask-always.rules', ...['rules', 'world', 'guard', 'harm', 'small', 'search', 'failures', 'twins', 'words', 'check', 'company', 'work', 'rng'].map(f => `src/${f}.ts`)]
export const code = () => createHash('sha256').update(FILES.map(f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\0')).digest('hex').slice(0, 16)
