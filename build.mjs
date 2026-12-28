import { execFileSync } from 'node:child_process'
import { copyFileSync, rmSync } from 'node:fs'

rmSync('dist', { recursive: true, force: true })
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc'], { stdio: 'inherit' })
for (const file of ['index.html', 'style.css', 'module.svg', 'mark.svg']) {
  copyFileSync('src/' + file, 'dist/' + file)
}
