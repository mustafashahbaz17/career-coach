// The public home page at "/": what Career Coach is, what each part does, the plans and questions.
// Editorial layout: left-aligned type, hairline rules between items, cards only for the plan table's buttons.
// The three screenshots are of the real app with a sample student and sample organisations
// (made by scripts/walkthrough-clips/shoot.py), and their captions say so.
// Reads: plan_limits (through PlanCards). Calls no n8n webhooks.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import BaraPose from '../components/mascot/BaraPose'
import Doodle from '../components/Doodle'
import PlanCards from '../components/PlanCards'
import EligibilityCheck from '../components/EligibilityCheck'
import { useAuth } from '../auth/AuthProvider'
import { useScrollReveal } from '../lib/useMotion'
import HowItWorks, { type Step } from '../components/HowItWorks'
import ScrollText from '../components/ScrollText'
import ToolCarousel, { type Tool } from '../components/ToolCarousel'

const STEPS: Step[] = [
  { clip: 'profile', address: 'careercoach-pk.vercel.app/onboarding', label: 'Your details, filled from a CV.', title: 'Add your details', text: 'Upload your CV as a PDF or paste your LinkedIn link, and the form fills itself. Check it, add your CGPA, and continue.' },
  { clip: 'quiz', address: 'careercoach-pk.vercel.app/onboarding/quiz', label: 'The interest quiz and the career tracks it gives.', title: 'Take the interest quiz', text: 'A few questions about what you enjoy. You get your top three career tracks, each with a reason.' },
  { clip: 'matches', address: 'careercoach-pk.vercel.app/matches', label: 'Openings you’re eligible for, with reasons.', title: 'Check matches and apply', text: 'See the openings you’re eligible for, save the ones you want to your tracker, and tailor your CV for each.' },
]

const A = 'careercoach-pk.vercel.app'
const TOOLS: Tool[] = [
  { clip: 'matches', title: 'Eligibility matches', address: `${A}/matches`, short: 'Openings checked against each programme’s rules first, then ranked, with the reasons you qualify and what’s missing.' },
  { clip: 'tracker', title: 'Application tracker', address: `${A}/tracker`, short: 'Every application on one board, with the days left to each deadline and reminder emails before it closes.' },
  { clip: 'cv', title: 'CV tailoring', address: `${A}/cv`, short: 'Line-by-line rewordings for the role you pick. You accept, edit or reject each one.' },
  { clip: 'interview', title: 'Voice interview practice', premium: true, address: `${A}/interview`, short: 'Coach Capy asks the questions out loud, you answer by voice, and you get a report you can download.' },
  { clip: 'coach', title: 'Coach chat', address: `${A}/coach`, short: 'Recruitment questions answered using your profile and tracker.' },
  { clip: 'negotiate', title: 'Negotiation drafts', premium: true, address: `${A}/negotiate`, short: 'A polite email to HR and talking points for a call, in a warm or direct tone.' },
  { clip: 'vent', title: 'Vent space', address: `${A}/vent`, short: 'A private chat for rejections and pressure. Coach Capy is an AI, not a counsellor.' },
]

type Feature = { id: string; title: string; text: string; premium?: boolean; shot?: { src: string; alt: string; w: number; h: number } }
const SHOT = (name: string, alt: string, h = 900) => ({ src: `/media/shots/${name}.webp`, alt, w: 1440, h })

const FEATURES: Feature[] = [
  {
    id: 'matches', title: 'Eligibility matches',
    text: 'Programmes set rules: a minimum CGPA, accepted degrees, a graduation year, sometimes a women-only seat. Your details are checked against those rules before anything is ranked, so a 2.9 CGPA won’t be shown a programme that asks for 3.0. Each match says why you qualify and what you’re missing. Openings nobody on our team has opened and checked yet are marked Not yet verified.',
    shot: SHOT('matches', 'The Matches page: ranked openings for a sample student, each with a fit score, why she qualifies and a Save to tracker button'),
  },
  {
    id: 'tracker', title: 'Application tracker',
    text: 'Six columns, from Saved to Withdrawn. Move a card with its menu, or drag it on a laptop. Each card counts the days to its deadline in Pakistan time, and a card still in Saved turns red three days out. Switch on email reminders and we email you 3 days and 1 day before each deadline. The Free plan holds 10 cards.',
  },
  {
    id: 'cv', title: 'CV tailoring',
    text: 'Upload your CV once. Your browser reads the PDF, and we keep the text, not the file. Pick a role from your tracker, paste the job ad if you have it, and you get rewordings line by line, each with a reason. Suggestions only reword lines already in your CV.',
    shot: SHOT('cv', 'CV studio: suggested rewordings of a sample CV for one role, each with Accept, Edit and Reject'),
  },
  {
    id: 'interview', title: 'Voice interview practice', premium: true,
    text: 'Pick a company round (Unilever, Reckitt, P&G, Nestlé or BAT), a consulting case interview (McKinsey, BCG, Bain, Deloitte, PwC, EY or KPMG) or any role. Coach Capy reads each question aloud and you answer out loud, then check the words before they’re scored. Three AI raters score each answer, and the feedback quotes your own words. At the end you get a report on each behaviour the company looks for, your pace and timing, which you can download as a PDF.',
  },
  {
    id: 'coach', title: 'Coach chat',
    text: 'Ask how to prepare for an assessment centre, how to explain a low CGPA, or which tracker card to work on first. The coach reads your profile, career tracks and tracker before it answers. Clear chat deletes the conversation.',
  },
  {
    id: 'negotiate', title: 'Negotiation email drafts', premium: true,
    text: 'Enter the role, the monthly salary offered in PKR and what you’d like instead. You get an email to HR in a warm or direct tone, talking points for a phone call, and a list of things not to say. The offer details aren’t saved.',
  },
  {
    id: 'vent', title: 'Vent space',
    text: 'A private chat with Coach Capy for rejections, a week of five deadlines, or pressure from home. Coach Capy is an AI, not a counsellor. Rescue 1122 and the Taskeen helpline (0316-8275336) stay on the page, and move above the reply when a message sounds serious.',
  },
]

const PROMISES: [string, string][] = [
  ['Eligibility before ranking', 'CGPA, degree and graduation year are checked first. Gender and nationality, if you add them, are used only for programmes that restrict by them, such as a women-only scholarship.'],
  ['Suggestions wait for you', 'A CV suggestion sits next to your original line until you accept, edit or reject it.'],
  ['Your CV file stays on your device', 'We don’t store the PDF. Your browser reads it, and only the text is saved to your account.'],
  ['Who can see what', 'Each account can read only its own profile, applications and chats. The team’s admin page shows names, emails, universities and plans, not chats or Vent messages.'],
  ['Pakistan time, PKR, local universities', 'Days left are counted in Pakistan time, salaries are in PKR, and the university field suggests Pakistani universities as you type.'],
]

const FAQ = [
  { q: 'Who is Career Coach for?', a: 'University students in Pakistan in their final or second-to-last year, applying for management trainee programmes, summer internships, graduate jobs, fellowships and scholarships.' },
  { q: 'Is my data private?', a: 'Each account can read only its own details, quiz answers, applications and chats. Gender and nationality are optional. They are used only to check programmes with rules about them (a women-only scholarship, for example) and never to pick your career tracks.' },
  { q: 'What does the AI do?', a: 'It writes the reasons for your career tracks, ranks the openings you’re eligible for, suggests CV rewordings, grades practice answers and drafts negotiation emails. It can be wrong, so check what it says. Nothing leaves Career Coach unless you send it: the negotiation email opens in your own email app, and Apply opens the programme’s own page.' },
  { q: 'Are the screenshots of real students?', a: 'No. They show the real app with a sample student we made up. The organisations are sample names, and the AI suggestions are examples.' },
  { q: 'Is this a replacement for a career counsellor?', a: 'No. It isn’t professional career advice or mental-health support. For big decisions, talk to your university’s career office or someone you trust.' },
]

function Shot({ s, eager }: { s: NonNullable<Feature['shot']>; eager?: boolean }) {
  return <img className="ed-shot" src={s.src} alt={s.alt} width={s.w} height={s.h} loading={eager ? 'eager' : 'lazy'} decoding="async" />
}

export default function Landing() {
  // Below the first screen, headings, the screenshot, steps, features, plans and questions fade up as you scroll (once each; off with reduced motion)
  const [root, setRoot] = useState<HTMLElement | null>(null)
  useScrollReveal(root, 'landing')
  const { session, profile } = useAuth()
  return (
    <div className="ed" ref={setRoot}>
      {/* Hero: headline, one sentence, one button, one link. Then the real product, large. */}
      <section className="wrap ed-hero hero-split" aria-labelledby="ed-title">
        <div className="hero-copy">
        <h1 id="ed-title">See which programmes you <span className="mark">qualify</span> for, and when they close.</h1>
        <p className="ed-lead">
          Career Coach checks your CGPA, degree and graduation year against management trainee programmes, internships and scholarships,
          keeps the ones you save on a deadline board, and helps you tailor your CV and practise the interview.
        </p>
        <div className="ed-actions">
          <Link className="btn pri" to="/signup">Get started free</Link>
          <Link to="/walkthrough">See how it works</Link>
        </div>
        <Doodle text="free, no card needed" />
        </div>
        <EligibilityCheck />
      </section>
      <figure className="wrap ed-hero-shot">
        <Shot eager s={SHOT('tracker', 'The application tracker: a sample student’s applications in columns from Saved to Offer, each with its deadline', 700)} />
        <figcaption>The tracker, with a sample student’s applications. Organisations are sample names.</figcaption>
      </figure>

      {/* Why: one short paragraph */}
      <section className="wrap ed-sec ed-why" aria-labelledby="why-h">
        <h2 id="why-h">Why we built it</h2>
        <ScrollText text={'Deadlines arrive as WhatsApp forwards, society emails and posts on careers pages. The rules for who can apply sit in PDFs. It’s easy to end up sending one general CV everywhere. Career Coach reads your details once, checks them against each opening’s rules, puts the openings you save on one board with the days left to each deadline, and emails you before they close.'} />
      </section>

      {/* How it works: a real sequence, so it's numbered */}
      <section id="how" className="wrap ed-sec ed-band" aria-labelledby="how-h">
        <h2 id="how-h">How it works</h2>
        <HowItWorks steps={STEPS} />
      </section>

      {/* The tools as a 3D carousel of screen recordings */}
      <section id="tools" className="wrap ed-sec" aria-labelledby="tools-h">
        <h2 id="tools-h">The tools at work</h2>
        <ToolCarousel tools={TOOLS} />
      </section>

      {/* Features: two columns of text with hairlines; a screenshot only for matches and CV (the tracker is the hero) */}
      <section id="features" className="wrap ed-sec" aria-labelledby="feat-h">
        <div className="ed-head">
          <h2 id="feat-h">Features</h2>
          <Link to="/walkthrough">Step-by-step guide</Link>
        </div>
        <div className="ed-features">
          {FEATURES.map((f) => (
            <article key={f.id} id={`f-${f.id}`} className={`ed-feature${f.shot ? ' has-shot' : ''}`} aria-labelledby={`f-${f.id}-h`}>
              <h3 id={`f-${f.id}-h`}>{f.title}{f.premium && <span className="ed-prem">Premium</span>}</h3>
              <div className="ed-feature-body">
                <p>{f.text}</p>
                {f.shot && (
                  <figure>
                    <Shot s={f.shot} />
                    <figcaption>Sample student and organisations; the AI suggestions shown are examples.</figcaption>
                  </figure>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Promises: a short definition list */}
      <section id="trust" className="wrap ed-sec" aria-labelledby="trust-h">
        <h2 id="trust-h">Built for students in Pakistan</h2>
        <dl className="ed-promises">
          {PROMISES.map(([t, d]) => (
            <div key={t}><dt>{t}</dt><dd>{d}</dd></div>
          ))}
        </dl>
      </section>

      {/* Plans: three cards */}
      <section id="plans" className="wrap ed-sec" aria-labelledby="plans-h">
        <div className="ed-head">
          <h2 id="plans-h">Plans</h2>
          <p className="muted small" style={{ margin: 0 }}>Prices are early estimates we’re testing with students. No card needed.</p>
        </div>
        <PlanCards signedIn={!!session} current={session ? ((profile?.plan as 'free' | 'pro' | 'premium') || 'free') : null} />
      </section>

      {/* Questions */}
      <section id="faq" className="wrap ed-sec faq ed-faq" aria-labelledby="faq-h">
        <h2 id="faq-h">Questions</h2>
        <div>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Close */}
      <section className="wrap ed-sec ed-close ed-band" aria-labelledby="close-h">
        <div>
          <h2 id="close-h">Create a free account</h2>
          <p>Free covers your profile, career tracks, your top 7 matches, a tracker for 10 applications and 2 CV reviews a month.</p>
          <div className="ed-actions">
            <Link className="btn pri" to="/signup">Get started free</Link>
            <Link to="/walkthrough">See how it works</Link>
          </div>
        </div>
        <BaraPose pose="offer" size={112} label="Coach Capy, the Career Coach capybara, holding an offer letter" />
      </section>
    </div>
  )
}
