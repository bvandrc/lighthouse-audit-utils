import { compact, orderBy } from 'es-toolkit'
import type { RunnerResult } from 'lighthouse'
import type Details from 'lighthouse/types/lhr/audit-details'
import type { RequiredNonNullable } from 'type-fest'

type Lhr = RunnerResult['lhr']
type Audit = Lhr['audits'][string]
type AuditDetails = NonNullable<Audit['details']>

/** The audit's metric savings, less the metrics with nothing to save. */
const resolveMetricSavings = (audit: Audit) =>
  Object.entries(audit.metricSavings ?? {}).filter(
    (entry): entry is [string, number] => !!entry[1]
  )

/** CLS savings are a unitless shift score; every other metric is milliseconds. */
const metricValueType = (metric: string): Details.ItemValueType =>
  metric === 'CLS' ? 'numeric' : 'ms'

export type FormattingArgs = {
  /**
   * Rows shown per audit before collapsing to "…and N more"
   * @default 5
   */
  maxItems?: number | undefined
  /**
   * Max length of a single value before it's truncated with an "…"
   * @default 120
   */
  maxValueLength?: number | undefined
}

const formatValue = (
  value: Details.ItemValue | undefined,
  valueType: Details.ItemValueType,
  maxValueLength: number
): string => {
  if (value === undefined || typeof value === 'boolean') {
    return ''
  }

  if (typeof value === 'number') {
    if (valueType === 'bytes') {
      // Keep a decimal on small values so sub-KiB assets don't read as "0 KiB".
      const kib = value / 1024
      const rounded = kib >= 100 ? Math.round(kib) : Math.round(kib * 10) / 10
      return `${rounded} KiB`
    }
    if (valueType === 'ms' || valueType === 'timespanMs') {
      return `${Math.round(value)} ms`
    }
    return String(Math.round(value * 100) / 100)
  }

  const text = (() => {
    if (typeof value === 'string') {
      return value
    }
    // `IcuMessage` is the only object value without a `type` tag.
    if (!('type' in value)) {
      return ''
    }
    switch (value.type) {
      case 'url':
        return value.value
      case 'link':
        return value.url || value.text
      case 'code':
        return String(value.value)
      case 'node':
        return value.nodeLabel ?? value.selector ?? value.snippet ?? ''
      case 'source-location':
        return `${value.url}:${value.line}:${value.column}`
      default:
        return ''
    }
  })()

  // Node labels and snippets carry the element's own line breaks — flatten them
  // so one item stays on one line.
  const singleLine = text.replace(/\s+/g, ' ').trim()

  return singleLine.length > maxValueLength
    ? `${singleLine.slice(0, maxValueLength)}…`
    : singleLine
}

/**
 * The individual offenders the report UI lists under an audit — the specific
 * render-blocking scripts, oversized images, failing DOM nodes, and so on.
 */
const formatItems = (
  details: AuditDetails | undefined,
  { maxItems, maxValueLength }: RequiredNonNullable<FormattingArgs>
): string[] => {
  if (details?.type !== 'opportunity' && details?.type !== 'table') {
    return []
  }

  const [identity, ...measures] = details.headings.filter(({ key }) => !!key)
  if (!identity) {
    return []
  }

  /** Columns worth repeating alongside an item's identity (URL, node, ...). */
  const MEASURE_TYPES: Details.ItemValueType[] = [
    'bytes',
    'ms',
    'timespanMs',
    'numeric',
  ]

  const lines = details.items.slice(0, maxItems).map((item) => {
    const columns = [
      formatValue(item[identity.key ?? ''], identity.valueType, maxValueLength),
      ...measures
        .filter(({ valueType }) => MEASURE_TYPES.includes(valueType))
        .map(
          (heading) =>
            `${heading.label}: ${formatValue(item[heading.key ?? ''], heading.valueType, maxValueLength)}`
        ),
    ]
    return `        - ${compact(columns).join('  ·  ')}`
  })

  const remaining = details.items.length - maxItems
  if (remaining > 0) {
    lines.push(`        - …and ${remaining} more`)
  }
  return lines
}

/**
 * Print the same recommendations the Lighthouse report UI shows, so a run is
 * actionable from the terminal/CI log without opening the HTML report.
 */
export const logRecommendations = (
  /** The Lighthouse result object */
  lhr: Lhr,
  {
    label,
    maxItems = 5,
    maxValueLength = 120,
  }: {
    /** Distinguishes runs of the same URL in one log (e.g. `desktop`/`mobile`). */
    label?: string | undefined
  } & FormattingArgs
) => {
  const lines = [
    '',
    `───── Lighthouse recommendations${label ? `: ${label}` : ''} — ${lhr.finalDisplayedUrl} ─────`,
  ]

  for (const category of Object.values(lhr.categories)) {
    const categoryScoreValue =
      category.score === null ? 'N/A' : Math.round(category.score * 100)
    const categoryLine = `${category.title}: ${categoryScoreValue}`

    const failing = orderBy(
      category.auditRefs
        .map(({ id }) => lhr.audits[id])
        .filter((audit) => !!audit && audit.score !== null && audit.score < 1),
      [
        (audit) =>
          Math.max(0, ...resolveMetricSavings(audit).map(([, ms]) => ms)),
        ({ score }) => score ?? 0,
      ],
      ['desc', 'asc']
    )

    if (!failing.length) {
      lines.push('', `${categoryLine} — nothing to flag`)
      continue
    }

    lines.push('', categoryLine)

    for (const audit of failing) {
      const displayValue = audit.displayValue ? ` (${audit.displayValue})` : ''

      const savingsValue: string = (() => {
        // Most opportunities already spell out their savings in `displayValue`.
        if (audit.displayValue?.toLowerCase().includes('savings')) {
          return ''
        }

        const overallSavingsBytes =
          audit.details?.type === 'opportunity'
            ? audit.details.overallSavingsBytes
            : undefined
        const estSavings = compact([
          ...resolveMetricSavings(audit).map(
            ([metric, value]) =>
              `${metric} ${formatValue(value, metricValueType(metric), maxValueLength)}`
          ),
          formatValue(overallSavingsBytes, 'bytes', maxValueLength),
        ])

        return estSavings.length
          ? ` — est. savings: ${estSavings.join(', ')}`
          : ''
      })()

      const scoreValue =
        audit.score === null ? 'N/A' : Math.round(audit.score * 100)

      lines.push(`  • ${audit.title}${displayValue}${savingsValue}`)
      lines.push(`      ${audit.id} · score ${scoreValue}`)
      lines.push(...formatItems(audit.details, { maxItems, maxValueLength }))
    }
  }

  lines.push('')
  console.log(lines.join('\n'))
}
