// The end-of-interview report: its shape (written by interview-grading into interview_sessions.report after
// the last answer) and the PDF the student downloads. The PDF is built in the browser from the saved
// report, so nothing new runs on a server. jsPDF is loaded only when the student clicks Download.
//
// Shape of interview_sessions.report (version 1). The same shape is in n8n/interview-grading.md.
export type Rating = 'strong' | 'some' | 'not_shown'
export type InterviewReport = {
  version: 1
  band: 'Ready' | 'Nearly there' | 'Needs practice' // overall_score >= 7.5 Ready, >= 5.5 Nearly there
  overall_score: number // 0 to 10, one decimal: the average of the answers' scores
  headline: string // one sentence
  role_title: string
  company: string | null // null for "Any role"
  programme: string | null
  round_label: string | null
  behaviours: { key: string; name: string; rating: Rating }[] // the company framework; [] for "Any role"
  delivery: { avg_wpm: number | null; on_time: number; answers: number; note: string }
  fluency_tip: string | null // only when the student left Fluency reminders on
  strengths: string[]
  improve: string[]
  next_steps: string[]
  answers: { question_index: number; question: string; score: number; tip: string }[]
}

export const RATING_LABEL: Record<Rating, string> = { strong: 'Strong', some: 'Some', not_shown: 'Not shown' }

/** Is this a report we can show? (old sessions have none; a half-written one is ignored) */
export function isReport(r: unknown): r is InterviewReport {
  const x = r as InterviewReport | null
  return !!x && typeof x === 'object' && typeof x.band === 'string' && typeof x.overall_score === 'number'
    && Array.isArray(x.behaviours) && Array.isArray(x.answers) && !!x.delivery
}

const fileName = (r: InterviewReport, when: Date) =>
  `career-coach-interview-${(r.company || 'any-role').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${when.toISOString().slice(0, 10)}.pdf`

/** Build the PDF and start the download. */
export async function downloadReportPdf(r: InterviewReport, when = new Date()) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 56
  let y = M
  const green: [number, number, number] = [58, 69, 52], ink: [number, number, number] = [42, 42, 42], muted: [number, number, number] = [100, 100, 100]
  const room = (h: number) => { if (y + h > H - M) { doc.addPage(); y = M } }
  const text = (s: string, size = 11, opts: { bold?: boolean; color?: [number, number, number]; gap?: number; indent?: number } = {}) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...(opts.color ?? ink))
    const lines = doc.splitTextToSize(s, W - 2 * M - (opts.indent ?? 0)) as string[]
    for (const line of lines) { room(size * 1.45); doc.text(line, M + (opts.indent ?? 0), y + size); y += size * 1.45 }
    y += opts.gap ?? 4
  }
  const heading = (s: string) => { y += 10; room(40); text(s, 13, { bold: true, color: green, gap: 2 }); doc.setDrawColor(220, 214, 200); doc.line(M, y, W - M, y); y += 8 }
  const list = (items: string[]) => items.forEach((it) => text(`•  ${it}`, 11, { indent: 6, gap: 2 }))

  // Title block
  doc.setFillColor(...green); doc.rect(0, 0, W, 6, 'F')
  text('Interview practice report', 22, { bold: true, color: green, gap: 2 })
  const where = r.company ? `${r.company}${r.programme ? `, ${r.programme}` : ''}${r.round_label ? `: ${r.round_label}` : ''}` : `Any role: ${r.role_title}`
  text(where, 11, { color: muted, gap: 0 })
  text(when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), 10, { color: muted, gap: 14 })

  text(`${r.band}  (${r.overall_score.toFixed(1)} / 10)`, 18, { bold: true, gap: 4 })
  if (r.headline) text(r.headline, 11, { gap: 6 })

  if (r.behaviours.length) {
    heading(r.company ? `${r.company}'s framework` : 'Behaviours')
    for (const b of r.behaviours) {
      room(18)
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(...ink); doc.text(b.name, M, y + 11)
      doc.setFont('helvetica', 'bold'); doc.setTextColor(...(b.rating === 'strong' ? green : b.rating === 'some' ? ink : muted))
      doc.text(RATING_LABEL[b.rating], W - M, y + 11, { align: 'right' })
      y += 18
    }
  }

  heading('Delivery')
  text(r.delivery.note, 11, { gap: 2 })
  const pace = r.delivery.avg_wpm ? `About ${Math.round(r.delivery.avg_wpm)} words a minute. ` : ''
  text(`${pace}${r.delivery.on_time} of ${r.delivery.answers} answers finished within the time.`, 10, { color: muted })
  if (r.fluency_tip) text(r.fluency_tip, 11)

  if (r.strengths.length) { heading('What went well'); list(r.strengths) }
  if (r.improve.length) { heading('What to work on'); list(r.improve) }
  if (r.next_steps.length) { heading('Next steps'); list(r.next_steps) }

  if (r.answers.length) {
    heading('Question by question')
    for (const a of r.answers) {
      room(44) // keep a question with its score
      text(`Q${a.question_index + 1}. ${a.question}`, 11, { bold: true, gap: 0 })
      text(`${a.score.toFixed(1)} / 10. ${a.tip}`, 10, { color: muted, gap: 8 })
    }
  }

  // Footer on every page
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...muted)
    doc.text('Career Coach: practice feedback from AI raters, not a hiring decision.', M, H - 28)
    doc.text(`${i} / ${pages}`, W - M, H - 28, { align: 'right' })
  }
  doc.save(fileName(r, when))
}
