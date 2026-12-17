import { logRecommendations } from '../log-recommendations'
import { getLastLog, mockConsoleLog } from './__helpers__/console'
import {
  buildAudit,
  buildCategory,
  buildLighthouseLhr,
} from './__helpers__/lhr-fixtures'

describe('logRecommendations', () => {
  beforeEach(() => {
    mockConsoleLog()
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
