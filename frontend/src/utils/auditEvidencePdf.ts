import { jsPDF } from 'jspdf'
import { autoTable, type UserOptions } from 'jspdf-autotable'
import { stages } from '@/api/adapter'
import type { AuditEntry, Submission } from '@/api/client'
import { label, list, record } from '@/utils/analysisPatches'
import { auditSummary, evidenceChanges, evidenceCosts, evidenceDate, evidenceMoney, evidencePercent, evidenceStages, evidenceVariance } from '@/utils/auditEvidence'

const ink = '#0f172a'
const muted = '#475569'
const accent = '#1d4ed8'
const line = '#dfe5ef'
const missing = '-'
const text = (value: unknown) => (label(value) || missing).replace(/[\u2010-\u2015]/g, '-')
const amount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined

type ReportDocument = jsPDF & { lastAutoTable?: { finalY: number } }

/** Build a real, paginated PDF from the saved audit evidence, without using HTML or a print dialog. */
export function buildEvidenceReportPdf(entry: AuditEntry, submission: Submission): ArrayBuffer {
  const summary = auditSummary(entry, submission)
  const costs = evidenceCosts(submission.variance)
  const report = record(submission.ai_variance_report)
  const semantic = record(submission.ai_semantic_result)
  const changes = evidenceChanges(submission.request.baseline, submission.request.proposed)
  const { states, material } = evidenceStages(submission)
  const threshold = submission.request.materiality_threshold_pct
  const doc: ReportDocument = new jsPDF({ format: 'a4', unit: 'mm', orientation: 'portrait', putOnlyUsedFonts: true })
  doc.setProperties({ title: `${summary.title} - Submission evidence`, subject: 'Finance audit report', author: 'BOOM', creator: 'BOOM Finance Audit Log' })
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  const margin = 16
  const contentWidth = width - 2 * margin
  const top = 21
  const bottom = height - 19
  let y = top

  function space(needed: number) {
    if (y + needed > bottom) {
      doc.addPage()
      y = top
    }
  }

  function paragraph(value: unknown, size = 10, color = ink, bold = false) {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(color)
    const lineHeight = size * 0.43
    const lines: string[] = doc.splitTextToSize(text(value), contentWidth)
    for (const value of lines) {
      space(lineHeight + 2)
      doc.setFont('helvetica', bold ? 'bold' : 'normal')
      doc.setFontSize(size)
      doc.setTextColor(color)
      doc.text(value, margin, y + size * 0.35)
      y += lineHeight
    }
    y += 1.5
  }

  function heading(title: string, major = true) {
    space(major ? 35 : 25)
    y += major ? 3 : 1.5
    paragraph(title, major ? 13 : 11, major ? accent : ink, true)
    if (major) {
      doc.setDrawColor(line)
      doc.line(margin, y, width - margin, y)
      y += 2.5
    }
  }

  function table(headings: string[], rows: string[][], proportions?: number[], options: Partial<UserOptions> = {}) {
    space(15)
    autoTable(doc, {
      startY: y,
      head: [headings.map(text)],
      body: rows.map((row) => row.map(text)),
      theme: 'striped',
      margin: { top, bottom: height - bottom, left: margin, right: margin },
      tableWidth: contentWidth,
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: { font: 'helvetica', fontSize: 9, textColor: ink, cellPadding: 1.5, valign: 'top', overflow: 'linebreak', lineColor: line },
      headStyles: { fillColor: '#e7eefc', textColor: '#153b88', fontStyle: 'bold' },
      alternateRowStyles: { fillColor: '#f4f6fa' },
      columnStyles: proportions ? Object.fromEntries(proportions.map((fraction, index) => [index, { cellWidth: fraction * contentWidth }])) : {},
      ...options,
    })
    y = (doc.lastAutoTable?.finalY ?? y) + 3
  }

  function findingsTable(values: unknown[], emptyMessage: string) {
    if (!values.length) { paragraph(emptyMessage, 10, muted); return }
    table(['Severity', 'Entity', 'Field', 'Finding'], values.map((value) => {
      const item = record(value)
      const details = [label(value), label(item.current_value ?? item.actual_value) && `Current: ${label(item.current_value ?? item.actual_value)}`,
        label(item.suggested_value) && `Suggested: ${label(item.suggested_value)}`, label(item.suggested_fix ?? item.fix) && `Suggested fix: ${label(item.suggested_fix ?? item.fix)}`].filter(Boolean).join('\n')
      return [text(item.severity), text(item.entity_id ?? item.part_id), text(item.field), details || missing]
    }), [0.13, 0.20, 0.19, 0.48])
  }

  paragraph(summary.title, 19, ink, true)
  paragraph(`Decision: ${summary.status}    |    Risk: ${summary.risk || 'Not recorded'}${summary.offline ? '    |    Offline demo' : ''}`, 11,
    ink, true)
  paragraph(`Submission: ${summary.id}`, 9, muted)

  heading('Overview')
  table(['Baseline cost', 'Proposed cost', 'Cost variance', 'Variance %'], [[evidenceMoney(costs.baseline), evidenceMoney(costs.proposed), evidenceMoney(costs.delta, true), evidencePercent(costs.pct)]], [0.25, 0.25, 0.25, 0.25], {
    bodyStyles: { fontStyle: 'bold', fontSize: 12 },
  })
  table(['Submission details', 'Recorded value'], [
    ['Submitted by', submission.request.submitted_by || missing], ['Department', submission.request.department || missing],
    ['Submitted at', evidenceDate(submission.created_at)], ['Materiality threshold', Number.isFinite(threshold) ? `${threshold}%` : missing],
  ], [0.35, 0.65])
  heading('Process validation', false)
  table(['Stage', 'Result'], stages.map((stage, index) => [stage, states[index]]), [0.62, 0.38])
  heading('Change notes', false)
  paragraph(submission.request.change_notes || 'No change notes recorded.')
  heading('Finance decision', false)
  table(['Reviewer', 'Decision', 'Decision time'], [[summary.reviewer, summary.status, summary.date]], [0.34, 0.24, 0.42])
  paragraph(summary.comment || 'No comment recorded.')

  heading(`BOM changes (${changes.length})`)
  if (changes.length) {
    table(['Component', 'Field', 'Change', 'Baseline', 'Proposed'], changes.map((change) => [change.component, change.field, change.kind, change.before, change.after]), [0.24, 0.21, 0.13, 0.21, 0.21])
  } else paragraph('No BOM changes recorded.', 10, muted)

  heading('Cost analysis')
  const variances = evidenceVariance(submission.variance)
  if (variances.length) table(['Variance category', 'Recorded amount'], variances.map((row) => [row.name, evidenceMoney(row.value, true)]), [0.67, 0.33])
  else paragraph('No recorded variance breakdown available.', 10, muted)
  paragraph(`Materiality assessment: ${costs.pct === undefined || !Number.isFinite(threshold) ? 'Not available' : material ? `Threshold met or exceeded (${threshold}%)` : `Below threshold (${threshold}%)`}`, 10, muted)

  heading('AI and validation review')
  const hard = Array.isArray(submission.hard_rule_violations) ? submission.hard_rule_violations : list(record(submission.hard_rule_violations).violations)
  const findings = Array.isArray(submission.ai_semantic_result) ? submission.ai_semantic_result : list(semantic.findings ?? semantic.violations ?? semantic.issues)
  heading('Hard rule findings', false)
  findingsTable(hard, 'No hard rule findings reported.')
  heading('Engineering findings', false)
  if (label(semantic.status ?? semantic.message)) paragraph(semantic.status ?? semantic.message)
  findingsTable(findings, 'No engineering findings reported.')

  heading('Variance investigation', false)
  if (!submission.ai_variance_report) paragraph('No variance investigation recorded.', 10, muted)
  else {
    paragraph(report.executive_summary ?? 'No executive summary recorded.')
    heading('Recommendation', false)
    paragraph(report.recommended_action ?? 'No recommendation recorded.')
    heading('Root causes', false)
    const causes = list(report.root_causes)
    if (causes.length) table(['Entity', 'Root cause', 'Impact'], causes.map((value) => {
      const item = record(value)
      return [text(item.entity_id), text(value), evidenceMoney(amount(item.impact), true)]
    }), [0.22, 0.58, 0.20])
    else paragraph('None reported.', 10, muted)
    const questions = list(report.follow_up_questions).map(label).filter(Boolean)
    const suggestions = list(report.value_suggestions)
    if (!questions.length && !suggestions.length) {
      paragraph('Follow-up questions and value suggestions: None reported.', 10, muted)
    } else {
      if (questions.length) {
        heading('Follow-up questions', false)
        questions.forEach((question, index) => paragraph(`${index + 1}. ${question}`))
      } else paragraph('Follow-up questions: None reported.', 10, muted)
      if (suggestions.length) {
        heading('Value suggestions', false)
        table(['Entity', 'Field', 'Current', 'Suggested', 'Estimated delta / unit'], suggestions.map((value) => {
          const item = record(value)
          return [text(item.entity_id), text(item.field), text(item.current_value), text(item.suggested_value), evidenceMoney(amount(item.estimated_delta_per_unit), true)]
        }), [0.20, 0.22, 0.20, 0.20, 0.18])
      } else paragraph('Value suggestions: None reported.', 10, muted)
    }
  }

  const count = doc.getNumberOfPages()
  for (let page = 1; page <= count; page++) {
    doc.setPage(page)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(accent)
    doc.text('BOOM  |  FINANCE AUDIT', margin, 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(muted)
    doc.text('SUBMISSION EVIDENCE', width - margin, 12, { align: 'right' })
    doc.setDrawColor(line)
    doc.line(margin, 15, width - margin, 15)
    doc.line(margin, height - 14, width - margin, height - 14)
    doc.text('Saved evidence  |  Read-only report', margin, height - 9)
    doc.text(`Page ${page} of ${count}`, width - margin, height - 9, { align: 'right' })
  }
  return doc.output('arraybuffer')
}
