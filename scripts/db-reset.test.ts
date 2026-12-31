import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

test.each([['--remote'], ['--remote=production'], ['--workdir', '/autre/projet']])(
  'db:reset refuse %s',
  (...options) => {
    const { status, stderr } = spawnSync(process.execPath, ['scripts/db-reset.ts', ...options], {
      encoding: 'utf8',
      env: { ...process.env, PATH: '' }, // sans PATH, aucune vraie commande ne peut partir
    })
    expect(status).toBe(1)
    expect(stderr).toContain(`Refusé : ${options.join(' ')}`)
  },
)
