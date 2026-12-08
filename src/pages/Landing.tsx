// The public home page at "/": what Career Coach is, what each part does, the plans and questions.
// Editorial layout: left-aligned type, hairline rules between items, cards only for the plan table's buttons.
// The three screenshots are of the real app with a sample student and sample organisations
// (made by scripts/walkthrough-clips/shoot.py), and their captions say so.
// Reads: plan_limits (through PlanTable). Calls no n8n webhooks.
import { Link } from 'react-router-dom'
import BaraPose from '../components/mascot/BaraPose'
import PlanTable from '../components/PlanTable'
import { useAuth } from '../auth/AuthProvider'

const STEPS = [
  { title: 'Set up in about 3 minutes', text: 'Upload your CV or paste your LinkedIn link to fill in your profile, then answer a short interest quiz.' },
  { title: 'See where you fit', text: 'Get your top career tracks and the openings you’re eligible for, ranked, with what you’re still missing.' },
  { title: 'Apply and prepare', text: 'Save openings to your tracker, tailor your CV for each one, and practise the interview.' },
]

type Feature = { id: string; title: string; text: string; premium?: boolean; shot?: { src: string; alt: string; w: number; h: number } }
const SHOT = (name: string, alt: string, h = 900) => ({ src: `/media/shots/${name}.webp`, alt, w: 1440, h })

const FEATURES: Feature[] = [
  {
    id: 'matches', title: 'Know what you’re eligible for',
    text: 'Your degree, CGPA and graduation year are checked against every open internship, trainee programme and scholarship first. Then the ones that fit are ranked, with why you qualify and what you’re still missing. Openings our team hasn’t checked by hand are labelled.',
    shot: SHOT('matches', 'The Matches page: ranked openings for a sample student, each with a fit score, why she qualifies and a Save to tracker button'),
  },
  {
    id: 'tracker', title: 'Never miss a deadline',
    text: 'Every application on one board, from Saved to Offer. Move cards as things change. Days left are counted in Pakistan time, and deadlines three days away turn red.',
  },
  {
    id: 'cv', title: 'A CV for every role, with your approval',
    text: 'Pick a role and get suggestions line by line. Nothing changes until you accept, edit or reject it, and it only rewords what’s already in your CV. Save a tailored version for each application.',
    shot: SHOT('cv', 'CV studio: suggested rewordings of a sample CV for one role, each with Accept, Edit and Reject'),
  },
  {
    id: 'interview', title: 'Practise before the real interview', premium: true,
    text: 'Timed questions for your role from our question bank, then a score out of 10 with feedback on structure, relevance, evidence and communication that quotes what you actually wrote.',
  },
  {
    id: 'coach', title: 'Ask anything about recruitment season',
    text: 'A coach that already knows your profile, tracks and tracker, so its answers are about your season. Your chat is saved for you alone, and you can clear it any time.',
  },
  {
    id: 'negotiate', title: 'Ask for a better offer, politely', premium: true,
    text: 'Turn an offer into a polite, confident email to HR, with talking points in case they call. You edit it and send it yourself. Nothing about your offer is saved.',
  },
  {
    id: 'vent', title: 'A calm place when it gets heavy',
    text: 'Rejections and pressure from home are part of the season. Talk them through privately. It isn’t a crisis service, so helplines are always on the page.',
  },
]

const PROMISES: [string, string][] = [
  ['Eligibility first', 'Hard rules like CGPA, degree and graduation year are checked before anything is ranked. Optional details like gender are used only for programmes with those rules, never to steer your career.'],
  ['You approve every change', 'CV suggestions wait for you. Career Coach never invents experience, never applies for you and never emails a recruiter.'],
  ['Your data stays yours', 'Each account can only read its own profile, applications and chats, and you can delete your chats yourself.'],
  ['Made for here', 'Pakistani universities and cities, prices in PKR, deadlines in Pakistan time. Anything we haven’t checked by hand is labelled.'],
]

const FAQ = [
  { q: 'Who is Career Coach for?', a: 'Final-year and penultimate-year university students in Pakistan applying for management-trainee programmes, Big 4 and corporate internships, graduate jobs, fellowships and scholarships.' },
  { q: 'Is my data private?', a: 'Yes. Your details, quiz answers, applications and chats are visible only to you: each account can only ever read its own data. Optional details like gender or nationality are used only to check eligibility rules for specific programmes (for example a women-only scholarship), never to decide what careers you should consider.' },
  { q: 'What does the AI do, and what doesn’t it do?', a: 'It suggests career tracks from your quiz, ranks the openings you’re eligible for, suggests CV changes that you accept or reject, gives feedback on practice answers, and drafts negotiation emails. It never sends anything, applies anywhere or contacts a recruiter on your behalf.' },
  { q: 'Are the screenshots of real students?', a: 'No. They’re screenshots of the real app using a sample student we made up. The organisations in them are sample names, and the AI suggestions shown are examples.' },
  { q: 'Is this a replacement for a career counsellor?', a: 'No. Career Coach helps you organise and prepare for recruitment season, but it isn’t professional career advice or mental-health support. Talk to your university’s career office or someone you trust for big decisions.' },
]

function Shot({ s, eager }: { s: NonNullable<Feature['shot']>; eager?: boolean }) {
  return <img className="ed-shot" src={s.src} alt={s.alt} width={s.w} height={s.h} loading={eager ? 'eager' : 'lazy'} decoding="async" />
}

export default function Landing() {
  const { session, profile } = useAuth()
  return (
    <div className="ed">
      {/* Hero: headline, one sentence, one button, one link. Then the real product, large. */}
      <section className="wrap ed-hero" aria-labelledby="ed-title">
        <h1 id="ed-title">Your recruitment season, handled.</h1>
        <p className="ed-lead">
          Career Coach finds the internships, trainee programmes and scholarships you’re eligible for, keeps every deadline on one board,
          and helps you tailor your CV and practise the interview.
        </p>
        <div className="ed-actions">
          <Link className="btn pri" to="/signup">Get started free</Link>
          <Link to="/walkthrough">See how it works</Link>
        </div>
      </section>
      <figure className="wrap ed-hero-shot">
        <Shot eager s={SHOT('tracker', 'The application tracker: a sample student’s applications in columns from Saved to Offer, each with its deadline', 700)} />
        <figcaption>The tracker, with a sample student’s applications. Organisations are sample names.</figcaption>
      </figure>

      {/* Why: one short paragraph */}
      <section className="wrap ed-sec ed-why" aria-labelledby="why-h">
        <h2 id="why-h">The season, without the scramble</h2>
        <p>
          Deadlines live in WhatsApp groups, eligibility rules hide in PDFs, and one general CV goes to every company. Career Coach puts
          the openings you actually qualify for, every deadline and a CV tailored to each role in one place, so the season is spent
          preparing instead of chasing.
        </p>
      </section>

      {/* How it works: a real sequence, so it's numbered */}
      <section id="how" className="wrap ed-sec" aria-labelledby="how-h">
        <h2 id="how-h">How it works</h2>
        <ol className="ed-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="ed-n" aria-hidden="true">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Features: two columns of text with hairlines; a screenshot only for matches and CV (the tracker is the hero) */}
      <section id="features" className="wrap ed-sec" aria-labelledby="feat-h">
        <div className="ed-head">
          <h2 id="feat-h">What’s inside</h2>
          <Link to="/walkthrough">Every step, with recordings</Link>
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
        <h2 id="trust-h">What we promise</h2>
        <dl className="ed-promises">
          {PROMISES.map(([t, d]) => (
            <div key={t}><dt>{t}</dt><dd>{d}</dd></div>
          ))}
        </dl>
      </section>

      {/* Plans: one comparison table */}
      <section id="plans" className="wrap ed-sec" aria-labelledby="plans-h">
        <div className="ed-head">
          <h2 id="plans-h">Plans</h2>
          <p className="muted small" style={{ margin: 0 }}>Prices are early estimates we’re testing with students. No card needed.</p>
        </div>
        <PlanTable signedIn={!!session} current={session ? ((profile?.plan as 'free' | 'pro' | 'premium') || 'free') : null} />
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
      <section className="wrap ed-sec ed-close" aria-labelledby="close-h">
        <div>
          <h2 id="close-h">Start your season organised.</h2>
          <p>Set up takes about 3 minutes, and the Free plan stays free.</p>
          <div className="ed-actions">
            <Link className="btn pri" to="/signup">Get started free</Link>
            <Link to="/walkthrough">See how it works</Link>
          </div>
        </div>
        <BaraPose pose="offer" size={112} label="Bara, the Career Coach capybara, holding an offer letter" />
      </section>
    </div>
  )
}
