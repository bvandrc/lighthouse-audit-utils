import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { writeReports } from '../write-reports'
import {
  buildLighthouseLhr,
  buildRunnerResult,
} from './__helpers__/lhr-fixtures'

/** Every file in `directory`, keyed by name, with its contents. */
const readReports = async (directory: string) => {
  const names = await readdir(directory)
  const contents = await Promise.all(
    names.map((name) => readFile(path.join(directory, name), 'utf8'))
  )
  return Object.fromEntries(names.map((name, i) => [name, contents[i]]))
}

describe('writeReports', () => {
  let tempDirectory: string
  // A subdirectory that doesn't exist yet, so each case also covers its creation.
  let reportsDirectory: string

  beforeEach(async () => {
    tempDirectory = await mkdtemp(path.join(tmpdir(), 'write-reports-'))
    reportsDirectory = path.join(tempDirectory, 'reports')
  })

  afterEach(async () => {
    await rm(tempDirectory, { recursive: true, force: true })
  })

  it('names each report for the format at its own index', async () => {
    await writeReports(
      buildRunnerResult(buildLighthouseLhr({ output: ['html', 'json'] }), [
        '<html>',
        '{}',
      ]),
      { directory: reportsDirectory, name: 'home' }
    )

    expect(await readReports(reportsDirectory)).toEqual({
      'home.html': '<html>',
      'home.json': '{}',
    })
  })

  it('handles the single-format run, where neither value is a list', async () => {
    await writeReports(
      buildRunnerResult(buildLighthouseLhr({ output: 'json' }), '{"a":1}'),
      { directory: reportsDirectory, name: 'pricing' }
    )

    expect(await readReports(reportsDirectory)).toEqual({
      'pricing.json': '{"a":1}',
    })
  })
})
