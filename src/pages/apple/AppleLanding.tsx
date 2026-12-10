// A copy of the home page in an Apple.com style, at "/apple", for comparing designs.
// It uses its own files only (this one and apple.css); the original landing page is unchanged.
// Every style is scoped under .ap so nothing leaks into the rest of the site.
// Motion: a scroll-linked hero screenshot, a word-by-word statement, a pinned "how it works" sequence,
// fade-ups as sections enter, and videos that play only while on screen. All of it switches off with reduced motion.
// Screenshots and recordings show the real app with a sample student; captions and the footer say so.
// Reads: nothing from the database. Calls no n8n webhooks.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import BaraPose from '../../components/mascot/BaraPose'
import { PLANS } from '../../components/PlanCards'
import { useAuth } from '../../auth/AuthProvider'
import './apple.css'

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* ---------- content ---------- */

const STATEMENT =
  'Deadlines arrive as WhatsApp forwards. The rules for who can apply sit in PDFs. One general CV goes everywhere. Career Coach puts all of it in one calm place.'

const STEPS = [
  { k: 'Step 1', title: 'Add your details.', text: 'Upload your CV as a PDF or paste your LinkedIn link, and the form fills itself. Check it, add your CGPA, done.', img: '/media/profile.jpg', alt: 'The profile form, filled in from a sample student’s CV' },
  { k: 'Step 2', title: 'Take the interest quiz.', text: 'A few questions about what you enjoy. You get your top three career tracks, each with a reason.', img: '/media/quiz.jpg', alt: 'The interest quiz, partway through' },
  { k: 'Step 3', title: 'See matches. Apply.', text: 'See the openings you’re eligible for, save the ones you want, and tailor your CV for each one.', img: '/media/shots/matches.webp', alt: 'Matches for a sample student, each with why they qualify' },
]

type Tile = { id: string; title: string; line: string; span: 'wide' | 'narrow' | 'third'; dark?: boolean; premium?: boolean }
const TILES: Tile[] = [
  { id: 'matches', span: 'wide', title: 'Eligibility matches.', line: 'Your CGPA, degree and graduation year are checked against each programme’s rules before anything is ranked. Every match says why you qualify, and what you’re missing.' },
  { id: 'tracker', span: 'narrow', title: 'One board for every deadline.', line: 'Saved to Offer. Days left counted in Pakistan time.' },
  { id: 'cv', span: 'narrow', title: 'CV tailoring.', line: 'Line-by-line rewordings for each role, each with a reason. Nothing is changed until you accept it.' },
  { id: 'interview', span: 'wide', dark: true, premium: true, title: 'Practise out loud.', line: 'Coach Capy reads each question aloud and you answer by voice. Three AI raters score every answer and quote your own words back to you.' },
  { id: 'coach', span: 'third', title: 'Coach chat.', line: 'It reads your profile and tracker before it answers.' },
  { id: 'negotiate', span: 'third', premium: true, title: 'Negotiate the offer.', line: 'An email to HR, talking points for the call, and what not to say.' },
  { id: 'vent', span: 'third', title: 'Vent space.', line: 'A private place for the hard weeks. Helplines stay on the page.' },
]

const PROMISES: [string, string][] = [
  ['Eligibility before ranking.', 'CGPA, degree and graduation year are checked first, so a 2.9 never sees a programme that asks for 3.0.'],
  ['Your CV file stays with you.', 'Your browser reads the PDF. Only the text is saved to your account.'],
  ['Suggestions wait for you.', 'A CV suggestion sits next to your line until you accept, edit or reject it.'],
  ['Only you see your data.', 'Each account can read only its own profile, applications and chats.'],
  ['Made for Pakistan.', 'Pakistan time, salaries in PKR, and Pakistani universities as you type.'],
]

const PLAN_LINES: Record<string, string[]> = {
  free: ['Profile, quiz and career tracks', 'Your top 7 matches', 'Tracker for 10 applications', '2 CV reviews a month'],
  pro: ['Everything in Free', 'All matches, with what you’re missing', 'Unlimited tracker', 'More CV reviews and coach messages'],
  premium: ['Everything in Pro', 'Voice interview practice', 'Negotiation email drafts', 'The highest monthly limits'],
}

const FAQ = [
  { q: 'Who is Career Coach for?', a: 'University students in Pakistan in their final or second-to-last year, applying for management trainee programmes, summer internships, graduate jobs, fellowships and scholarships.' },
  { q: 'Is my data private?', a: 'Each account can read only its own details, quiz answers, applications and chats. Gender and nationality are optional, and are used only to check programmes with rules about them, such as a women-only scholarship.' },
  { q: 'What does the AI do?', a: 'It writes the reasons for your career tracks, ranks the openings you’re eligible for, suggests CV rewordings, grades practice answers and drafts negotiation emails. It can be wrong, so check what it says.' },
  { q: 'Are the screenshots of real students?', a: 'No. They show the real app with a sample student we made up. The organisations are sample names, and the AI suggestions are examples.' },
  { q: 'Is this a replacement for a career counsellor?', a: 'No. It isn’t professional career advice or mental-health support. For big decisions, talk to your university’s career office or someone you trust.' },
]

/* ---------- motion helpers ---------- */

// Adds .is-in to every [data-rv] inside root when it scrolls into view (once).
function useReveal(root: HTMLElement | null) {
  useEffect(() => {
    if (!root) return
    const els = root.querySelectorAll<HTMLElement>('[data-rv]')
    if (reduced() || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('is-in')); return }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) }
    }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' })
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [root])
}

// Calls fn(progress 0..1) as el scrolls through the viewport. start/end are viewport fractions for el's top.
function useScrollProgress(el: HTMLElement | null, fn: (p: number) => void, mode: 'enter' | 'through' = 'enter') {
  const cb = useRef(fn)
  useEffect(() => { cb.current = fn })
  useEffect(() => {
    if (!el) return
    if (reduced()) { cb.current(1); return }
    let raf = 0
    const run = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      const p = mode === 'enter'
        ? (vh - r.top) / (vh * 0.9)                     // 0 when the top enters, 1 when it's 10% from the top
        : -r.top / Math.max(1, r.height - vh)          // 0 at the start of a tall section, 1 at its end
      cb.current(Math.min(1, Math.max(0, p)))
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(run) }
    run()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [el, mode])
}

// A muted recording that plays only while it is on screen (and never with reduced motion).
function Clip({ id, label }: { id: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v || reduced() || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { v.play().catch(() => {}) } else v.pause()
    }, { threshold: 0.35 })
    io.observe(v)
    return () => io.disconnect()
  }, [])
  // The still frame is the box's background (always cropped to fill); the video fades in over it once it plays.
  const [playing, setPlaying] = useState(false)
  return (
    <div className="ap-clip" style={{ backgroundImage: `url(/media/${id}.jpg)` }}>
      <video ref={ref} className={playing ? 'is-playing' : ''} src={`/media/${id}.mp4`}
        muted loop playsInline preload="none" aria-label={label} onPlaying={() => setPlaying(true)} />
    </div>
  )
}

/* ---------- page ---------- */

export default function AppleLanding() {
  const { session } = useAuth()
  const [root, setRoot] = useState<HTMLElement | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const [menu, setMenu] = useState(false)
  const [heroShot, setHeroShot] = useState<HTMLElement | null>(null)
  const [statement, setStatement] = useState<HTMLElement | null>(null)
  const [steps, setSteps] = useState<HTMLElement | null>(null)
  const [active, setActive] = useState(0)
  const [stepP, setStepP] = useState(0)
  const [open, setOpen] = useState<number | null>(0)

  useReveal(root)

  // Tab title for this page, put back when leaving
  useEffect(() => {
    const before = document.title
    document.title = 'Career Coach – Recruitment season, sorted.'
    return () => { document.title = before }
  }, [])

  // The bar gets its hairline and frosted fill once you scroll
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  // Hero screenshot: tilted back and smaller, it flattens and grows as it scrolls in
  useScrollProgress(heroShot, (p) => heroShot?.style.setProperty('--p', p.toFixed(4)))

  // Statement: each word brightens in turn as the section passes
  useScrollProgress(statement, (p) => {
    if (!statement) return
    const words = statement.querySelectorAll<HTMLElement>('.ap-word')
    const lit = p * words.length * 1.15
    words.forEach((w, i) => w.classList.toggle('lit', i < lit))
  }, 'through')

  // How it works: the pinned section steps through 1, 2, 3
  useScrollProgress(steps, (p) => {
    setStepP(p)
    setActive(Math.min(STEPS.length - 1, Math.floor(p * STEPS.length * 0.999)))
  }, 'through')

  const cta = session ? { to: '/dashboard', label: 'Open your dashboard' } : { to: '/signup', label: 'Get started free' }
  const links: [string, string][] = [['#overview', 'Overview'], ['#how', 'How it works'], ['#features', 'Features'], ['#plans', 'Plans'], ['#faq', 'FAQ']]

  return (
    <div className="ap" ref={setRoot}>
      {/* ---------- global bar ---------- */}
      <header className={`ap-nav${scrolled ? ' is-scrolled' : ''}${menu ? ' is-open' : ''}`}>
        <nav className="ap-nav-in" aria-label="Main">
          <Link to="/apple" className="ap-brand" onClick={() => setMenu(false)}>
            <img src="/logo-mark.png" alt="" width={22} height={22} />
            <span>Career Coach</span>
          </Link>
          <ul className="ap-nav-links">
            {links.map(([h, t]) => <li key={h}><a href={h}>{t}</a></li>)}
          </ul>
          <div className="ap-nav-end">
            {!session && <Link to="/signin" className="ap-nav-signin">Sign in</Link>}
            <Link to={cta.to} className="ap-pill ap-pill-s">{session ? 'Dashboard' : 'Get started'}</Link>
            <button type="button" className="ap-burger" aria-expanded={menu} aria-controls="ap-menu" aria-label={menu ? 'Close menu' : 'Open menu'} onClick={() => setMenu((m) => !m)}>
              <span /><span />
            </button>
          </div>
        </nav>
        <div id="ap-menu" className="ap-menu" hidden={!menu}>
          <ul>
            {links.map(([h, t], i) => <li key={h} style={{ ['--i' as string]: i }}><a href={h} onClick={() => setMenu(false)}>{t}</a></li>)}
            {!session && <li style={{ ['--i' as string]: links.length }}><Link to="/signin">Sign in</Link></li>}
          </ul>
        </div>
      </header>

      <main>
        {/* ---------- hero ---------- */}
        <section id="overview" className="ap-hero" aria-labelledby="ap-h1">
          <p className="ap-eyebrow ap-load" style={{ ['--d' as string]: '0ms' }}>Career Coach</p>
          <h1 id="ap-h1" className="ap-load" style={{ ['--d' as string]: '90ms' }}>Recruitment season.<br /><span className="ap-grad">Sorted.</span></h1>
          <p className="ap-sub ap-load" style={{ ['--d' as string]: '180ms' }}>
            See which programmes you qualify for, and when they close. Then tailor your CV and practise the interview.
          </p>
          <div className="ap-ctas ap-load" style={{ ['--d' as string]: '270ms' }}>
            <Link to={cta.to} className="ap-pill">{cta.label}</Link>
            <Link to="/walkthrough" className="ap-link">See how it works</Link>
          </div>
          <p className="ap-fine ap-load" style={{ ['--d' as string]: '330ms' }}>Free. No card needed.</p>
        </section>

        <figure className="ap-hero-shot" ref={setHeroShot}>
          <div className="ap-frame">
            <div className="ap-frame-bar" aria-hidden="true"><i /><i /><i /><span>careercoach-pk.vercel.app/tracker</span></div>
            <img src="/media/shots/tracker.webp" width={1440} height={700} alt="The application tracker: a sample student’s applications in columns from Saved to Rejected, each with its deadline" />
          </div>
          <figcaption>The tracker, with a sample student. Organisations are sample names.</figcaption>
        </figure>

        {/* ---------- statement ---------- */}
        <section className="ap-statement" ref={setStatement} aria-label="Why we built it">
          <div className="ap-statement-pin">
            <p>
              {STATEMENT.split(' ').map((w, i) => <span key={i} className="ap-word">{w} </span>)}
            </p>
          </div>
        </section>

        {/* ---------- how it works (pinned) ---------- */}
        <section id="how" className="ap-how" ref={setSteps} aria-labelledby="how-h">
          <div className="ap-how-pin">
            <div className="ap-how-copy">
              <h2 id="how-h" className="ap-h2">Three steps.<br />Then you’re ready.</h2>
              <ol className="ap-how-list">
                {STEPS.map((s, i) => (
                  <li key={s.k} className={i === active ? 'is-active' : ''} aria-current={i === active ? 'step' : undefined}>
                    <span className="ap-how-k">{s.k}</span>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                  </li>
                ))}
              </ol>
              <div className="ap-how-bar" aria-hidden="true"><i style={{ transform: `scaleX(${stepP})` }} /></div>
            </div>
            <div className="ap-how-stage">
              {STEPS.map((s, i) => (
                <img key={s.k} src={s.img} alt={s.alt} className={i === active ? 'is-active' : ''} loading="lazy" decoding="async" />
              ))}
            </div>
          </div>
        </section>

        {/* ---------- features (bento) ---------- */}
        <section id="features" className="ap-feat" aria-labelledby="feat-h">
          <div className="ap-head" data-rv>
            <h2 id="feat-h" className="ap-h2">Everything you need.<br /><span className="ap-dim">Nothing you don’t.</span></h2>
            <Link to="/walkthrough" className="ap-link">Step-by-step guide</Link>
          </div>
          <div className="ap-bento">
            {TILES.map((t, i) => (
              <article key={t.id} className={`ap-tile ap-${t.span}${t.dark ? ' is-dark' : ''}`} data-rv style={{ ['--i' as string]: i % 3 }}>
                <div className="ap-tile-copy">
                  {t.premium && <span className="ap-badge">Premium</span>}
                  <h3>{t.title}</h3>
                  <p>{t.line}</p>
                </div>
                <div className="ap-tile-media"><Clip id={t.id} label={`Recording of ${t.title.replace(/\.$/, '')} with a sample student`} /></div>
              </article>
            ))}
          </div>
          <p className="ap-fine ap-center">Recordings show the real app with a sample student.</p>
        </section>

        {/* ---------- promises ---------- */}
        <section className="ap-dark" aria-labelledby="trust-h">
          <div className="ap-wrap">
            <h2 id="trust-h" className="ap-h2" data-rv>Built for Pakistan.<br /><span className="ap-grad">Private by design.</span></h2>
            <dl className="ap-promises">
              {PROMISES.map(([t, d], i) => (
                <div key={t} data-rv style={{ ['--i' as string]: i % 3 }}><dt>{t}</dt><dd>{d}</dd></div>
              ))}
            </dl>
          </div>
        </section>

        {/* ---------- plans ---------- */}
        <section id="plans" className="ap-plans" aria-labelledby="plans-h">
          <div className="ap-wrap">
            <h2 id="plans-h" className="ap-h2 ap-center" data-rv>Pick your plan.</h2>
            <p className="ap-sub ap-center" data-rv>Start free. Upgrade when the offers start coming in.</p>
            <div className="ap-plan-grid">
              {PLANS.map((p, i) => (
                <article key={p.key} className={`ap-plan${p.key === 'pro' ? ' is-rec' : ''}`} data-rv style={{ ['--i' as string]: i }}>
                  {p.key === 'pro' && <span className="ap-badge">Recommended</span>}
                  <h3>{p.name}</h3>
                  <p className="ap-price"><b>PKR {p.price.toLocaleString()}</b><span>{p.price ? ' / month, est.' : ' / month'}</span></p>
                  <ul>{PLAN_LINES[p.key].map((l) => <li key={l}>{l}</li>)}</ul>
                  <Link to={session ? '/pricing' : '/signup'} className={p.key === 'pro' ? 'ap-pill' : 'ap-pill ap-pill-ghost'}>
                    {p.price ? `Choose ${p.name}` : 'Start free'}
                  </Link>
                </article>
              ))}
            </div>
            <p className="ap-fine ap-center">Prices are early estimates we’re testing with students. <Link to="/pricing" className="ap-link">Compare plans in detail</Link></p>
          </div>
        </section>

        {/* ---------- FAQ ---------- */}
        <section id="faq" className="ap-faq" aria-labelledby="faq-h">
          <div className="ap-wrap ap-narrow">
            <h2 id="faq-h" className="ap-h2" data-rv>Questions? Answers.</h2>
            <ul>
              {FAQ.map((f, i) => (
                <li key={f.q} className={open === i ? 'is-open' : ''} data-rv>
                  <h3>
                    <button type="button" aria-expanded={open === i} aria-controls={`ap-faq-${i}`} onClick={() => setOpen(open === i ? null : i)}>
                      {f.q}<span className="ap-plus" aria-hidden="true" />
                    </button>
                  </h3>
                  <div id={`ap-faq-${i}`} className="ap-faq-a" role="region" aria-hidden={open !== i}>
                    <div><p>{f.a}</p></div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- close ---------- */}
        <section className="ap-close" aria-labelledby="close-h">
          <div data-rv className="ap-close-bara"><BaraPose pose="offer" size={128} label="Coach Capy, the Career Coach capybara, holding an offer letter" /></div>
          <h2 id="close-h" className="ap-h2" data-rv>Your next offer<br />starts here.</h2>
          <div className="ap-ctas" data-rv>
            <Link to={cta.to} className="ap-pill">{cta.label}</Link>
            <Link to="/walkthrough" className="ap-link">See how it works</Link>
          </div>
        </section>
      </main>

      {/* ---------- footer ---------- */}
      <footer className="ap-foot">
        <div className="ap-wrap">
          <p>Screenshots and recordings show the real app with a sample student we made up. Organisations are sample names and AI suggestions are examples.</p>
          <p>Career Coach isn’t professional career advice or mental-health support. In an emergency, call Rescue 1122.</p>
          <div className="ap-foot-row">
            <span>Career Coach, a student project made in Pakistan.</span>
            <nav aria-label="Footer">
              <Link to="/pricing">Pricing</Link>
              <Link to="/walkthrough">Walkthrough</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/">Current design</Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  )
}
