// Runs the workflow's Code nodes outside n8n with fake $() data, to check their logic.
const wf = require(require('path').join(__dirname, '../../interview-grading.json'));
const codeOf = n => wf.nodes.find(x => x.name === n).parameters.jsCode;
function run(name, ctx, input) {
  const $ = (node) => ({ first: () => ({ json: ctx[node] }), all: () => (ctx[node + '_all'] || [ctx[node]]).map(j => ({ json: j })) });
  const $input = { first: () => ({ json: input }) };
  return new Function('$', '$input', codeOf(name))($, $input)[0].json;
}
let pass = 0, fail = 0;
const check = (label, cond, extra) => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + label + (cond ? '' : '  ' + JSON.stringify(extra))); };
const S = 'f3c1a2b4-1111-4222-8333-444455556666';
// ---- Check inputs
let r = run('Check inputs', { Webhook: { body: { action: 'answer', session_id: S, question_index: 0, question: 'Tell me about yourself.', answer_text: '  I study economics.  ', seconds_taken: 87.4 } } });
check('inputs: good answer', r.valid && r.answer_text === 'I study economics.' && r.seconds_taken === 87, r);
r = run('Check inputs', { Webhook: { body: { action: 'answer', session_id: S, question_index: 1, question: 'Why us?', answer_text: null, seconds_taken: 120 } } });
check('inputs: empty answer allowed (time ran out)', r.valid && r.answer_text === null, r);
r = run('Check inputs', { Webhook: { body: { action: 'answer', session_id: 'nope', question_index: 99, question: '', answer_text: 'x'.repeat(5000) } } });
check('inputs: bad fields rejected with reasons', !r.valid && /uuid/.test(r.problem) && /0 to 14/.test(r.problem) && /question/.test(r.problem) && /4000/.test(r.problem), r);
r = run('Check inputs', { Webhook: { body: {} } });
check('inputs: empty body rejected', !r.valid && /action/.test(r.problem), r);
r = run('Check inputs', { Webhook: { body: { action: 'abandon', session_id: S } } });
check('inputs: abandon', r.valid && r.action === 'abandon', r);
// ---- Check session
const inp = { valid: true, action: 'answer', session_id: S, question_index: 1, question: 'Why this role?', answer_text: 'Because I led our society marketing.', seconds_taken: 60 };
const sess = { id: S, role_title: 'Marketing MT', status: 'in_progress', question_count: 3, summary: null };
const prev0 = { question_index: 0, question: 'Tell me about yourself.', score: 6.5, feedback: 'Good start.', rubric_scores: { structure: 3 } };
r = run('Check session', { 'Check inputs': inp, 'Get session': sess, 'Get answers_all': [prev0] });
check('session: grade, not last', r.valid && r.mode === 'grade' && r.is_last === false && /Question 2 of 3/.test(r.prompt) && /not the last/.test(r.prompt), r);
check('session: prompt has no personal fields', !/gender|nationality|birth|university|city|name:/i.test(r.prompt), r.prompt);
r = run('Check session', { 'Check inputs': { ...inp, question_index: 2 }, 'Get session': sess, 'Get answers_all': [prev0, { ...prev0, question_index: 1, score: 7 }] });
check('session: last question includes earlier answers', r.mode === 'grade' && r.is_last && /LAST/.test(r.prompt) && /Q1: Tell me about yourself/.test(r.prompt) && r.prev_scores.join() === '6.5,7', r);
r = run('Check session', { 'Check inputs': { ...inp, question_index: 0 }, 'Get session': sess, 'Get answers_all': [prev0] });
check('session: repeat returns saved grade', r.mode === 'already' && r.score === 6.5 && r.feedback === 'Good start.', r);
r = run('Check session', { 'Check inputs': inp, 'Get session': {}, 'Get answers_all': [{}] });
check('session: not found (other student) refused', !r.valid && /not found/.test(r.problem), r);
r = run('Check session', { 'Check inputs': inp, 'Get session': { ...sess, status: 'completed' }, 'Get answers_all': [prev0] });
check('session: completed session refused', !r.valid && /completed/.test(r.problem), r);
r = run('Check session', { 'Check inputs': { ...inp, question_index: 5 }, 'Get session': sess, 'Get answers_all': [prev0] });
check('session: index beyond count refused', !r.valid && /beyond/.test(r.problem), r);
r = run('Check session', { 'Check inputs': { action: 'abandon', session_id: S }, 'Get session': sess, 'Get answers_all': [{}] });
check('session: abandon', r.valid && r.mode === 'abandon', r);
// ---- Check answer
const settings = { usd_per_m_input: 0.15, usd_per_m_output: 0.6, pkr_per_usd: 280 };
const modelReply = (obj, usage = { input_tokens: 900, output_tokens: 200 }) => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] }], usage });
const cs = { answer_text: 'Because I led our society marketing and grew sign-ups by 40%.', is_last: false, prev_scores: [6.5] };
const good = { structure: 4, relevance: 5, evidence: 4, communication: 4, quote: 'grew sign-ups by 40%', feedback: 'You gave a clear result when you said you grew sign-ups by 40%. Next time explain what you did first.', summary: null };
r = run('Check answer', { 'Check session': cs, 'AI settings': settings }, modelReply(good));
check('answer: valid grade, 17/20 → 8.5, strong', r.valid && r.total === 17 && r.score === 8.5 && r.band === 'strong' && r.overall_score === 7.5, r);
check('answer: tokens + cost', r.input_tokens === 900 && r.output_tokens === 200 && r.cost_usd === 0.000255 && r.cost_pkr === 0.07, r);
r = run('Check answer', { 'Check session': cs, 'AI settings': settings }, modelReply({ ...good, quote: 'I managed a team of 50 people' }));
check('answer: invented quote rejected', !r.valid && /not in the student answer/.test(r.problem), r);
r = run('Check answer', { 'Check session': cs, 'AI settings': settings }, modelReply({ ...good, evidence: 7 }));
check('answer: score out of range rejected', !r.valid && /evidence/.test(r.problem), r);
r = run('Check answer', { 'Check session': cs, 'AI settings': settings }, modelReply('Sorry, I cannot help'));
check('answer: non-JSON rejected', !r.valid && /not JSON/.test(r.problem), r);
r = run('Check answer', { 'Check session': { ...cs, answer_text: null }, 'AI settings': settings }, modelReply({ ...good, structure: 4, quote: '', feedback: 'No answer was given. Next time start with one sentence about the situation.' }));
check('answer: empty answer forced to 1s (4/20 → 2, weak)', r.valid && r.total === 4 && r.score === 2 && r.band === 'weak', r);
r = run('Check answer', { 'Check session': { ...cs, is_last: true }, 'AI settings': settings }, modelReply(good));
check('answer: last question without summary rejected', !r.valid && /summary/.test(r.problem), r);
r = run('Check answer', { 'Check session': { ...cs, is_last: true }, 'AI settings': settings }, modelReply({ ...good, summary: { strengths: ['Clear results'], improve: ['More structure'], next_steps: ['Practise STAR'] } }));
check('answer: last question with summary + overall', r.valid && r.summary.overall_score === 7.5 && r.summary.next_steps[0] === 'Practise STAR', r);
r = run('Check answer (retry)', { 'Check session': cs, 'AI settings': settings, 'Check answer': { input_tokens: 900, output_tokens: 200 } }, modelReply(good, { input_tokens: 1000, output_tokens: 250 }));
check('retry: tokens from both attempts added', r.valid && r.input_tokens === 1900 && r.output_tokens === 450, r);
r = run('Check answer', { 'Check session': { ...cs, answer_text: 'I think it’s  important to   listen.' }, 'AI settings': settings }, modelReply({ ...good, quote: "it's important to listen" }));
check('answer: quote matching ignores curly quotes, case and spacing', r.valid, r);
console.log(`${pass} / ${pass + fail}`);
