// The public home page at "/": markets Career Coach. What it is, who it's for, what each feature does
// (each shown with a short recording of the real app, src/components/DemoVideo.tsx), plans and questions.
// Every clip uses a sample student and sample organisations, and says so in its caption.
// It reads nothing from the database and calls no n8n webhooks.
import { Link } from 'react-router-dom'
import DemoVideo, { type DemoClip } from '../components/DemoVideo'
import BaraPose from '../components/mascot/BaraPose'
import Icon from '../components/Icon'

const ADDR = 'careercoach-pk.vercel.app'
const SAMPLE = 'Sample student and organisations; AI replies are examples.'
const SAMPLE_NO_AI = 'Sample student and organisations.'

const BEFORE = [
  'Deadlines scattered across WhatsApp groups, emails and careers pages',
  'Guessing whether your CGPA and degree even qualify',
  'One general CV sent to every company',
  'Walking into interviews without any practice',
]
const AFTER = [
  'The openings you qualify for, and why you qualify',
  'Every application on one board, with reminders 3 days and 1 day before',
  'A CV tailored to each role, line by line, with your approval',
  'Timed interview practice with feedback before the real thing',
]

const STEPS = [
  { title: 'Set up in about 3 minutes', text: 'Upload your CV or paste your LinkedIn link to fill in your profile, then answer a short interest quiz.' },
  { title: 'See where you fit', text: 'Get your top career tracks and the openings you’re eligible for, ranked, with what you’re still missing.' },
  { title: 'Apply and prepare', text: 'Save openings to your tracker, tailor your CV for each one, and practise the interview.' },
]

const FEATURES: { id: string; clip: DemoClip; path: string; title: string; text: string; points: string[]; premium?: boolean; caption: string }[] = [
  {
    id: 'matches', clip: 'matches', path: '/matches', title: 'Know what you’re eligible for',
    text: 'Career Coach checks your degree, CGPA and graduation year against every open internship, trainee programme and scholarship first, then ranks the ones that fit you.',
    points: ['Why you qualify, in plain words', 'What you’re still missing, so you can fix it', 'Openings our team hasn’t checked yet are labelled'],
    caption: `Finding matches and saving one to the tracker. ${SAMPLE}`,
  },
  {
    id: 'tracker', clip: 'tracker', path: '/tracker', title: 'Never miss a deadline',
    text: 'Every application on one board: Saved, Applied, Interview, Offer. Move cards as things change, and get an email 3 days and 1 day before a deadline.',
    points: ['Add openings from your matches, or ones you found yourself', 'Days left, counted in Pakistan time', 'Reminders on or off for each card'],
    caption: `Adding an application, moving a card and setting a reminder. ${SAMPLE_NO_AI}`,
  },
  {
    id: 'cv', clip: 'cv', path: '/cv', title: 'A CV for every role, with your approval',
    text: 'Pick a role and the AI suggests changes line by line. Nothing changes until you accept it, and it only rewords what’s already in your CV.',
    points: ['Accept, edit or reject each suggestion', 'Save a tailored version for each application', 'Upload a PDF or paste your CV once'],
    caption: `Reviewing a CV for a role and accepting two suggestions. ${SAMPLE}`,
  },
  {
    id: 'interview', clip: 'interview', path: '/interview', title: 'Practise before the real interview', premium: true,
    text: 'Timed questions written for your role, then a score out of 10 with specific feedback on structure, relevance, evidence and communication.',
    points: ['A timer on every answer, like the real thing', 'Feedback that quotes what you actually said', 'A summary of what to work on next'],
    caption: `Answering a timed question and getting feedback. ${SAMPLE}`,
  },
  {
    id: 'coach', clip: 'coach', path: '/coach', title: 'Ask anything about recruitment season',
    text: 'A coach that already knows your profile, career tracks and tracker, so its answers are about your season, not anyone’s.',
    points: ['Follow-up questions suggested under each answer', 'Your chat is saved, and only you can see it', 'Clear it any time'],
    caption: `Asking the coach what to focus on this week. ${SAMPLE}`,
  },
  {
    id: 'negotiate', clip: 'negotiate', path: '/negotiate', title: 'Ask for a better offer, politely', premium: true,
    text: 'Turn an offer into a polite, confident email to HR, with talking points if they call you instead. You edit it and send it yourself.',
    points: ['Warm or direct tone', 'Talking points and what not to say', 'Nothing about your offer is saved'],
    caption: `Drafting a salary email from an offer. ${SAMPLE}`,
  },
  {
    id: 'vent', clip: 'vent', path: '/vent', title: 'A calm place when it gets heavy',
    text: 'Rejections and pressure from home are part of the season. Talk them through with Bara, privately. It isn’t a crisis service, so helplines are always on the page.',
    points: ['Only you can read your messages', 'Delete your history any time', 'Helplines shown when a message sounds serious'],
    caption: `Talking through a rejection in the Vent space. ${SAMPLE}`,
  },
]

const PROMISES = [
  { title: 'Eligibility first', text: 'Hard rules like CGPA, degree and graduation year are checked before anything is ranked. Optional details like gender are only used for programmes with those rules, never to steer your career.' },
  { title: 'You approve every change', text: 'CV suggestions wait for you to accept, edit or reject them. Career Coach never invents experience, never applies for you and never emails a recruiter.' },
  { title: 'Your data stays yours', text: 'Each account can only ever read its own profile, applications and chats. You can delete your chats and vent messages yourself.' },
  { title: 'Made for here', text: 'Pakistani universities and cities, prices in PKR, and every deadline counted in Pakistan time. Anything we haven’t checked by hand is labelled.' },
]

const PLANS = [
  { key: 'free', name: 'Free', price: 0, line: 'Profile, quiz and career tracks, your top 5 matches, a tracker for up to 10 applications, and 2 CV reviews a month.' },
  { key: 'pro', name: 'Pro', price: 499, line: 'Every match plus what you’re missing, an unlimited tracker, 15 CV reviews a month and a Monday digest email.' },
  { key: 'premium', name: 'Premium', price: 999, line: 'Everything in Pro, plus the timed interview simulator and help negotiating your offer.' },
]

const FAQ = [
  { q: 'Who is Career Coach for?', a: 'Final-year and penultimate-year university students in Pakistan applying for management-trainee programmes, Big 4 and corporate internships, graduate jobs, fellowships and scholarships.' },
  { q: 'Is my data private?', a: 'Yes. Your details, quiz answers, applications and chats are visible only to you: each account can only ever read its own data. Optional details like gender or nationality are used only to check eligibility rules for specific programmes (for example a women-only scholarship), never to decide what careers you should consider.' },
  { q: 'What does the AI do, and what doesn’t it do?', a: 'It suggests career tracks from your quiz, ranks the openings you’re eligible for, suggests CV changes that you accept or reject, gives feedback on practice answers, and drafts negotiation emails. It never sends anything, applies anywhere or contacts a recruiter on your behalf.' },
  { q: 'Do the videos show real students?', a: 'No. They’re recordings of the real app using a sample student we made up. The organisations in them are sample names, and the AI replies shown are examples.' },
  { q: 'Is this a replacement for a career counsellor?', a: 'No. Career Coach helps you organise and prepare for recruitment season, but it isn’t professional career advice or mental-health support. Talk to your university’s career office or someone you trust for big decisions.' },
]

export default function Landing() {
  return (
    <div className="wrap landing mk">
      {/* 1. Hero: the promise, then the app itself */}
      <section className="mk-hero" aria-labelledby="mk-title">
        <div className="mk-hero-text">
          <span className="chip teal">For final- and penultimate-year students in Pakistan</span>
          <h1 id="mk-title">Your recruitment season, handled.</h1>
          <p className="lead">
            Career Coach finds the internships, trainee programmes and scholarships you’re eligible for, keeps every deadline on one board,
            and helps you tailor your CV and practise the interview.
          </p>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <Link className="btn pri" to="/signup">Get started free</Link>
            <Link className="btn" to="/walkthrough">Watch the walkthrough</Link>
          </div>
          <p className="small mk-note">Free to start. No card needed.</p>
        </div>
        <div className="mk-hero-media">
          <BaraPose pose="hello" size={92} className="mk-bara" label="Bara, the Career Coach capybara, waving" />
          <DemoVideo clip="hero" priority address={`${ADDR}/dashboard`} title="A tour of Career Coach: dashboard, matches, tracker and CV studio"
            caption={`From your dashboard to matches, your tracker and CV studio. ${SAMPLE}`} />
        </div>
      </section>

      {/* 2. Before and after */}
      <section id="why" className="mk-sec" aria-labelledby="why-h">
        <h2 id="why-h">Recruitment season, before and after</h2>
        <div className="mk-ba">
          <div className="mk-ba-col before">
            <h3>Without Career Coach</h3>
            <ul>{BEFORE.map((x) => <li key={x}><span className="mk-x" aria-hidden="true">✕</span>{x}</li>)}</ul>
          </div>
          <div className="mk-ba-col after">
            <h3>With Career Coach</h3>
            <ul>{AFTER.map((x) => <li key={x}><Icon name="check" size={16} />{x}</li>)}</ul>
          </div>
        </div>
      </section>

      {/* 3. How it works: a real sequence, so it's numbered */}
      <section id="how" className="mk-sec" aria-labelledby="how-h">
        <div className="mk-head">
          <h2 id="how-h">How it works</h2>
          <Link className="btn sm" to="/walkthrough">See every step in the walkthrough</Link>
        </div>
        <ol className="mk-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="mk-n" aria-hidden="true">{i + 1}</span>
              <h3>{s.title}</h3>
              <p className="muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. Features: text beside a recording of the real screen, alternating sides */}
      <section id="features" className="mk-sec" aria-labelledby="feat-h">
        <div className="mk-head">
          <div>
            <h2 id="feat-h">What’s inside</h2>
            <p className="muted" style={{ margin: 0 }}>Every screen below is a recording of the real app, using a sample student.</p>
          </div>
        </div>
        <div className="mk-features">
          {FEATURES.map((f, i) => (
            <article key={f.id} id={`f-${f.id}`} className={`mk-feature${i % 2 ? ' flip' : ''}`} aria-labelledby={`f-${f.id}-h`}>
              <div className="mk-feature-text">
                <h3 id={`f-${f.id}-h`}>{f.title}{f.premium && <span className="chip gold mk-prem">Premium</span>}</h3>
                <p>{f.text}</p>
                <ul className="mk-points">{f.points.map((p) => <li key={p}><Icon name="check" size={15} />{p}</li>)}</ul>
                <Link className="mk-link" to={`/walkthrough#${f.id}`}>How to use it</Link>
              </div>
              <DemoVideo clip={f.clip} address={`${ADDR}${f.path}`} title={f.title} caption={f.caption} />
            </article>
          ))}
        </div>
      </section>

      {/* 5. Promises */}
      <section id="trust" className="mk-sec" aria-labelledby="trust-h">
        <h2 id="trust-h">Built for students in Pakistan, honestly</h2>
        <div className="mk-promises">
          {PROMISES.map((p) => (
            <div className="card" key={p.title}>
              <h3>{p.title}</h3>
              <p className="muted small" style={{ margin: 0 }}>{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Plans */}
      <section id="plans" className="mk-sec stack-m" aria-labelledby="plans-h">
        <div className="mk-head">
          <div>
            <h2 id="plans-h">Plans</h2>
            <p className="muted" style={{ margin: 0 }}>Prices are early estimates we’re testing with students.</p>
          </div>
          <Link className="btn sm" to="/pricing">Compare plans</Link>
        </div>
        <div className="grid g3">
          {PLANS.map((p) => (
            <div className={`card price ${p.key === 'premium' ? 'feat' : ''}`} key={p.key}>
              <div className="row between">
                <h3>{p.name}</h3>
                {p.key === 'premium' && <span className="chip gold">Interview and offer</span>}
              </div>
              <div>
                <span className="amt">PKR {p.price.toLocaleString()}</span>
                <span className="muted">/month {p.price > 0 && <span className="chip line">est.</span>}</span>
              </div>
              <p className="small muted">{p.line}</p>
              <div style={{ marginTop: 'auto' }}>
                <Link className={`btn full ${p.key === 'free' ? 'pri' : ''}`} to="/signup">
                  {p.key === 'free' ? 'Start free' : 'Start free, upgrade later'}
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Questions */}
      <section id="faq" className="mk-sec faq" style={{ maxWidth: 780 }} aria-labelledby="faq-h">
        <h2 id="faq-h" style={{ marginBottom: 14 }}>Questions</h2>
        {FAQ.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>

      {/* 8. Closing call to action */}
      <section className="mk-close" aria-labelledby="close-h">
        <BaraPose pose="offer" size={120} label="Bara holding an offer letter" />
        <div className="stack-s">
          <h2 id="close-h">Start your season organised</h2>
          <p className="muted" style={{ margin: 0 }}>Set up takes about 3 minutes, and the Free plan stays free.</p>
        </div>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <Link className="btn pri" to="/signup">Get started free</Link>
          <Link className="btn" to="/walkthrough">Watch the walkthrough</Link>
        </div>
      </section>
    </div>
  )
}
