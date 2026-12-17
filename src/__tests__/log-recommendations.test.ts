import { noop } from 'es-toolkit'

import { logRecommendations } from '../log-recommendations'
import {
  buildAudit,
  buildCategory,
  buildLighthouseLhr,
} from './__helpers__/lhr-fixtures'

/** The last string `logRecommendations` printed, as the terminal would show it. */
const getLastLog = (): string => vi.mocked(console.log).mock.calls.at(-1)?.[0]

const FAILING_AUDIT = buildAudit('render-blocking-resources', {
  title: 'Eliminate render-blocking resources',
  score: 0.3,
})

describe('logRecommendations', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(noop)
  })

  it('heads the output with the audited URL, and the label if there is one', () => {
    logRecommendations(
      buildLighthouseLhr({ finalDisplayedUrl: 'https://example.com/pricing' }),
      {}
    )
    expect(getLastLog()).toContain(
      '───── Lighthouse recommendations — https://example.com/pricing ─────'
    )

    // The label is what tells two runs of one URL apart in a single log.
    logRecommendations(buildLighthouseLhr(), { label: 'mobile' })
    expect(getLastLog()).toContain('Lighthouse recommendations: mobile —')
  })

  it('says so rather than going quiet when a category has nothing failing', () => {
    logRecommendations(
      buildLighthouseLhr({
        categories: [buildCategory('seo', 1, ['passing'])],
        audits: [buildAudit('passing', { score: 1 })],
      }),
      {}
    )

    expect(getLastLog()).toContain('Seo: 100 — nothing to flag')
  })

  it("reports a category's score, and N/A where it has none", () => {
    logRecommendations(
      buildLighthouseLhr({ categories: [buildCategory('performance', null)] }),
      {}
    )

    expect(getLastLog()).toContain('Performance: N/A')
  })

  it('lists an audit under its title, id, and score', () => {
    logRecommendations(
      buildLighthouseLhr({
        categories: [buildCategory('performance', 0.4, [FAILING_AUDIT.id])],
        audits: [FAILING_AUDIT],
      }),
      {}
    )

    expect(getLastLog()).toContain('  • Eliminate render-blocking resources')
    expect(getLastLog()).toContain('      render-blocking-resources · score 30')
  })

  it('leaves out the audits that passed, and the ones with no score to fail', () => {
    logRecommendations(
      buildLighthouseLhr({
        categories: [
          buildCategory('performance', 0.4, [
            'passed',
            'informative',
            'failed',
          ]),
        ],
        audits: [
          buildAudit('passed', { score: 1, title: 'Passed audit' }),
          // Informative audits carry no score, so there is nothing to be below.
          buildAudit('informative', {
            score: null,
            scoreDisplayMode: 'informative',
            title: 'Informative audit',
          }),
          buildAudit('failed', { score: 0.2, title: 'Failed audit' }),
        ],
      }),
      {}
    )

    expect(getLastLog()).toContain('Failed audit')
    for (const absent of ['Passed audit', 'Informative audit']) {
      expect(getLastLog(), absent).not.toContain(absent)
    }
  })
})
