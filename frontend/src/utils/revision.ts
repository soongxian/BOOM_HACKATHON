/** Format either a bare revision or one already carrying a revision prefix. */
export function formatRevision(revision: string | null | undefined) {
  const value = (revision ?? '').trim().replace(/^(?:rev\.?\s+)+/i, '').trim()
  return value ? `Rev ${value}` : ''
}

/** Fix the duplicated prefix in titles saved by older versions of the adapter. */
export function displaySubmissionTitle(title: string) {
  return title.replace(/(·\s*)rev\.?(?:\s+rev\.?)+(?=\s)/gi, '$1Rev')
}
