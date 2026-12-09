// 404: Coach Capy has lost the page too.
import { Link } from 'react-router-dom'
import BaraPose from '../components/mascot/BaraPose'
import Doodle from '../components/Doodle'

export default function NotFound() {
  return (
    <div className="wrap notfound">
      <BaraPose pose="oops" size={170} label="Coach Capy, looking confused" motion="idle" />
      <h1>This page wandered off.</h1>
      <p className="muted">Coach Capy looked everywhere, but there’s nothing at this address. The link may be old, or mistyped.</p>
      <div className="row" style={{ gap: 12, justifyContent: 'center' }}>
        <Link className="btn pri" to="/">Back to the start</Link>
        <Link className="btn" to="/dashboard">Go to my dashboard</Link>
      </div>
      <Doodle text="try one of these" />
    </div>
  )
}
