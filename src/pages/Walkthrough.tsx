// /walkthrough — public, step-by-step guide to using Career Coach. Each step: what to do (button names in
// bold), what you'll see, and a short silent recording of the real app (src/components/DemoVideo.tsx).
// The recordings use a sample student and sample organisations; the text covers everything the clips show.
// Anchors (#matches, #tracker, …) are linked from the landing page's feature sections.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import DemoVideo, { type DemoClip } from '../components/DemoVideo'
import ToolCarousel, { type Tool } from '../components/ToolCarousel'
import BaraPeek from '../components/mascot/BaraPeek'

const ADDR = 'careercoach-pk.vercel.app'
const SAMPLE = 'Sample student and organisations; AI replies are examples.'
const SAMPLE_NO_AI = 'Sample student and organisations.'

type Step = { id: string; clip: DemoClip; path: string; title: string; premium?: boolean; doIt: ReactNode; see: ReactNode; note?: ReactNode; caption: string }

const STEPS: Step[] = [
  {
    id: 'signup', clip: 'signup', path: '/signup', title: 'Create your account',
    doIt: <>Press <b>Get started free</b>. Enter your <b>Full name</b>, <b>Email</b> and a <b>Password</b> (8 or more characters, with letters and numbers), then press <b>Create account</b>.</>,
    see: <>You land on the first setup step, <b>About you</b>.</>,
    caption: 'Creating an account with a sample student.',
  },
  {
    id: 'profile', clip: 'profile', path: '/onboarding', title: 'Fill in your profile',
    doIt: <>Under <b>Fill this in faster</b>, choose <b>Upload your CV</b> and pick your CV as a PDF. Or paste your LinkedIn link and press <b>Import from LinkedIn</b>. You can also skip both and type your details.</>,
    see: <>Empty fields fill themselves and are tagged <b>from your CV</b>. Check them, add anything missing (your CGPA helps with matching), and press <b>Continue to the quiz</b>.</>,
    note: <>Your CV file isn’t uploaded: its text is read in your browser and kept on your account as your Base CV.</>,
    caption: `Uploading a CV and checking the fields it filled. ${SAMPLE}`,
  },
  {
    id: 'quiz', clip: 'quiz', path: '/onboarding', title: 'Take the interest quiz',
    doIt: <>Answer the questions (there are no right answers) and press <b>Next</b> after each one. On the last question, press <b>See my tracks</b>.</>,
    see: <>Your top three <b>career tracks</b>, each with a reason in plain words. Press <b>Go to my dashboard</b> to continue.</>,
    note: <>Tracks come from your quiz answers and details, never from gender, city or background.</>,
    caption: `Answering the quiz and seeing career tracks. ${SAMPLE}`,
  },
  {
    id: 'matches', clip: 'matches', path: '/matches', title: 'Find what you’re eligible for',
    doIt: <>Open <b>Matches</b> and press <b>Find my matches</b>. Later, press <b>Refresh my matches</b> to check again.</>,
    see: <>Openings you qualify for, ranked, each with a fit score, <b>Why you qualify</b>, <b>What you’re missing</b> and the deadline. Press <b>Save to tracker</b> on the ones you want to apply for, or <b>Apply</b> to open the application page.</>,
    note: <>Openings our team hasn’t checked by hand yet say <b>Not yet verified</b>. The Free plan shows your top 7.</>,
    caption: `Finding matches and saving one to the tracker. ${SAMPLE}`,
  },
  {
    id: 'tracker', clip: 'tracker', path: '/tracker', title: 'Track every application',
    doIt: <>Open <b>Tracker</b>. Press <b>+ Add an application</b> for openings you found yourself. When something changes, use a card’s menu to move it (or drag it on a computer).</>,
    see: <>A board with <b>Saved</b>, <b>Applied</b>, <b>Interview</b>, <b>Offer</b>, <b>Rejected</b> and <b>Withdrawn</b>. Each card shows the days left. A card still in Saved turns red three days before its deadline. Turn on <b>Email reminders</b> at the top to get an email 3 days and 1 day before a deadline, for cards still in Saved.</>,
    caption: `Adding an application, moving a card and setting a reminder. ${SAMPLE_NO_AI}`,
  },
  {
    id: 'cv', clip: 'cv', path: '/cv', title: 'Tailor your CV to a role',
    doIt: <>Open <b>CV studio</b>. Your CV from setup is already there. Under <b>Tailor it for</b>, pick an application from your tracker (or type a role), paste the job ad if you have it, and press <b>Review my CV</b>.</>,
    see: <>Suggestions line by line, each with the reason. Press <b>Accept</b>, <b>Edit</b> or <b>Reject</b> on each, then <b>Save tailored version</b> and copy or download it.</>,
    note: <>The AI only rewords what’s in your CV. It never adds experience you don’t have.</>,
    caption: `Reviewing a CV for a role and accepting two suggestions. ${SAMPLE}`,
  },
  {
    id: 'coach', clip: 'coach', path: '/coach', title: 'Ask the coach',
    doIt: <>Open <b>Coach</b>, type your question and press <b>Send</b> (or Enter).</>,
    see: <>An answer that uses your profile, tracks and tracker, with follow-up questions you can tap. Your chat is saved for next time; <b>Clear chat</b> deletes it.</>,
    caption: `Asking the coach what to focus on this week. ${SAMPLE}`,
  },
  {
    id: 'interview', clip: 'interview', path: '/interview', title: 'Practise the interview', premium: true,
    doIt: <>Open <b>More › Interview practice</b>. Pick a company and round, or <b>Any role</b> and type the role, and press <b>Start interview</b>. Allow the microphone when your browser asks.</>,
    see: <>Coach Capy reads each question aloud and the timer starts when he finishes. Answer out loud, press <b>Done answering</b>, check the words we heard, then <b>Submit answer</b> for a score and feedback. At the end you get a report you can download as a PDF.</>,
    note: <>When the timer runs out, what we heard so far is sent.</>,
    caption: `Answering a timed question and getting feedback. ${SAMPLE}`,
  },
  {
    id: 'negotiate', clip: 'negotiate', path: '/negotiate', title: 'Negotiate an offer', premium: true,
    doIt: <>Open <b>More › Negotiation help</b>. Fill in the role, company and salary offered, then what you’d like, and press <b>Draft my email</b>.</>,
    see: <>An editable email to HR with a subject line, talking points if they call you instead, and what not to say. Press <b>Copy email</b> or <b>Open in email app</b>; you send it yourself.</>,
    caption: `Drafting a salary email from an offer. ${SAMPLE}`,
  },
  {
    id: 'vent', clip: 'vent', path: '/vent', title: 'Use the Vent space',
    doIt: <>Open <b>More › Vent space</b>, write what’s on your mind and press <b>Send</b>.</>,
    see: <>A reply from Coach Capy that only you can see. Helplines are always on the page, and appear above the reply if a message sounds serious. <b>Delete my history</b> removes everything.</>,
    note: <>Coach Capy is an AI, not a counsellor. If you or someone else is in danger, call 1122.</>,
    caption: `Talking through a rejection in the Vent space. ${SAMPLE}`,
  },
  {
    id: 'plans', clip: 'plans', path: '/pricing/upgrade', title: 'Choose a plan',
    doIt: <>Open <b>Pricing</b> and press <b>Upgrade to Pro</b> or <b>Upgrade to Premium</b>, then <b>Switch to …</b>.</>,
    see: <>Your plan changes straight away, and Premium adds Interview practice and Negotiation help.</>,
    note: <>This is a student project: no payment is taken and prices are estimates.</>,
    caption: 'Switching from Free to Premium (demo, no payment) with a sample student.',
  },
]

const BLURB: Record<string, string> = {
  signup: 'Create a free account with your name, email and a password. No card needed.',
  profile: 'Upload your CV or paste a LinkedIn link and the fields fill themselves. Check them and continue.',
  quiz: 'A short quiz with no right answers gives you your top three career tracks, each with a reason.',
  matches: 'See the openings you qualify for, ranked, with why you qualify and what you are missing.',
  tracker: 'Every application on one board, with days left to each deadline and email reminders.',
  cv: 'Paste a job ad and get line-by-line rewordings. You accept, edit or reject each one.',
  coach: 'Ask what to focus on this week. Answers use your profile, tracks and tracker.',
  interview: 'Answer timed questions out loud and get scores and feedback that quote your own words.',
  negotiate: 'Turn an offer into an editable email to HR, with talking points for a call.',
  vent: 'A private place to talk through rejection and doubt. Helplines are always on the page.',
  plans: 'Free, Pro and Premium. Prices are early estimates and no payment is taken.',
}

export default function Walkthrough() {
  const tools: Tool[] = STEPS.map((s) => ({ clip: s.clip, title: s.title, text: BLURB[s.id] ?? '', premium: s.premium, address: `${ADDR}${s.path}` }))
  return (
    <div className="wrap wt" style={{ paddingTop: 'clamp(16px,3vw,30px)', paddingBottom: 48 }}>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 'clamp(28px,3.6vw,42px)' }}>How to use Career Coach</h1>
          <p className="muted" style={{ maxWidth: 640 }}>
            Eleven steps, from creating an account to drafting a salary email. Each has a silent recording of the real app with a sample student.
            The text says the same thing, so the videos are optional.
          </p>
        </div>
        <BaraPeek pose="hello" />
      </div>

      <ToolCarousel tools={tools} />

      <div className="wt-grid">
        <nav className="wt-toc card flat" aria-label="Steps">
          <b className="small">Steps</b>
          <ol>
            {STEPS.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}
          </ol>
          <Link className="btn pri sm" to="/signup" style={{ marginTop: 6 }}>Get started free</Link>
        </nav>

        <div className="wt-steps">
          {STEPS.map((s, i) => (
            <section key={s.id} id={s.id} className="wt-step card" aria-labelledby={`${s.id}-h`}>
              <div className="wt-step-head">
                <span className="mk-n" aria-hidden="true">{i + 1}</span>
                <h2 id={`${s.id}-h`}><span className="sr-only">Step {i + 1}: </span>{s.title}</h2>
                {s.premium && <span className="chip gold">Premium</span>}
              </div>
              <div className="wt-body">
                <p><span className="wt-label">Do this</span>{s.doIt}</p>
                <p><span className="wt-label">You’ll see</span>{s.see}</p>
                {s.note && <p className="wt-note small">{s.note}</p>}
              </div>
              <DemoVideo clip={s.clip} address={`${ADDR}${s.path}`} title={s.title} caption={s.caption} />
            </section>
          ))}

          <section className="mk-close" aria-labelledby="wt-close-h">
            <div className="stack-s">
              <h2 id="wt-close-h">Ready to try it?</h2>
              <p className="muted" style={{ margin: 0 }}>The Free plan includes setup, career tracks, your top matches, the tracker and CV reviews.</p>
            </div>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <Link className="btn pri" to="/signup">Get started free</Link>
              <Link className="btn" to="/pricing">Compare plans</Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
