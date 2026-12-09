// Offline tests for the outfit-check Code nodes. Run: node run_tests.js ../out/outfit-check.json
const fs = require('fs');
const w = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const js = n => w.nodes.find(x => x.name === n).parameters.jsCode;
const run = (code, data, input) => new Function('$', '$input', code)(
  name => ({ first: () => data[name] }), { first: () => ({ json: input }) });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const img = 'data:image/jpeg;base64,' + 'A'.repeat(20000);

// ---- Check request
const req = body => run(js('Check request'), { Webhook: { json: { body } } })[0].json;
let r = req({ mode: 'outfit', image: img, consent: true, target: { role_title: 'Analyst', interview_type: 'video' } });
ok(r.valid && r.interview_type === 'video', 'valid outfit request');
ok(!req({ mode: 'outfit', image: img, consent: false, target: { role_title: 'x' } }).valid, 'consent required');
ok(!req({ mode: 'outfit', image: img, consent: true, target: {} }).valid, 'role or industry required');
ok(req({ mode: 'linkedin_photo', image: img, consent: true }).valid, 'linkedin needs no target');
ok(!req({ mode: 'x', image: img, consent: true }).valid, 'bad mode');
ok(!req({ mode: 'linkedin_photo', image: 'http://evil/x.jpg', consent: true }).valid, 'url not accepted');
ok(!req({ mode: 'linkedin_photo', image: 'data:image/jpeg;base64,' + 'A'.repeat(950000), consent: true }).valid, 'too large');
ok(!req({ mode: 'linkedin_photo', image: 'data:image/svg+xml;base64,AAAA', consent: true }).valid, 'svg refused');
ok(!/AAAA/.test(req({ mode: 'x', image: img, consent: true }).problem), 'photo never in problem text');

// ---- Rubric
const rub = q => run(js('Rubric and prompt'), { 'Check request': { json: q } })[0].json;
const ro = rub({ mode: 'outfit', role_title: 'Analyst', interview_type: 'in_person' });
ok(ro.criteria.length === 7 && !ro.criteria.find(c => c.id === 'video_setup'), 'video criterion only for video');
ok(rub({ mode: 'outfit', role_title: 'A', interview_type: 'video' }).criteria.length === 8, 'video criterion present');
ok(ro.user_text.includes('ONE LEVEL HIGHER'), 'level rule in prompt');
const rl = rub({ mode: 'linkedin_photo' });
ok(rl.criteria.length === 7, 'linkedin 7 criteria');

// ---- Check answer
const S = { json: { model_name: 'm', usd_per_m_input: 0.15, usd_per_m_output: 0.6, pkr_per_usd: 280 } };
const wrap = obj => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: '```json\n' + JSON.stringify(obj) + '\n```' }] }], usage: { input_tokens: 2000, output_tokens: 800 } });
const check = (mode, ans, q2 = {}) => {
  const R = { json: mode === 'outfit' ? ro : rl };
  return run(js('Check answer'), { 'AI settings': S, 'Rubric and prompt': R, 'Check request': { json: { mode, ...q2 } } }, wrap(ans))[0].json;
};
const oc = (st, fix = 'Press the shirt.') => ro.criteria.map(c => ({ id: c.id, status: st, observation: 'Looks tidy.', fix: st === 'meets' || st === 'cannot_see' ? null : fix }));
let a = check('outfit', { image_ok: true, summary: 'Neat outfit. Press the shirt.', criteria: oc('meets') }, { mode: 'outfit' });
ok(a.valid && a.result.overall_score === 100 && a.result.band === 'strong', 'all meets = 100');
ok(a.input_tokens === 2000 && a.cost_usd === 0.00078, 'cost math ' + a.cost_usd);
a = check('outfit', { image_ok: true, summary: 'Ok.', criteria: oc('partly') });
ok(a.result.overall_score === 50 && a.result.band === 'needs_work' && a.result.top_fixes.length === 3, 'all partly = 50');
ok(a.result.top_fixes[0].id === 'formality_match', 'top fix is heaviest');
a = check('outfit', { image_ok: true, summary: 'Ok.', criteria: oc('cannot_see') });
ok(a.valid && a.result.overall_score === null && a.result.band === 'not_enough_visible', 'nothing visible = no score');
let cs = oc('meets'); cs.find(c => c.id === 'footwear').status = 'cannot_see'; cs.find(c => c.id === 'neckline_hemline').status = 'cannot_see';
a = check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs });
ok(a.result.overall_score === 100 && a.result.coverage_percent === 78, 'cannot_see excluded from score, coverage ' + a.result.coverage_percent);
cs = oc('meets'); cs[0].observation = 'She looks attractive in this colour.';
ok(!check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs }).valid, 'attractive rejected');
cs = oc('meets'); cs[1].observation = 'Seems like a Muslim candidate.';
ok(!check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs }).valid, 'religion rejected');
cs = oc('meets'); cs[2].status = 'not_met'; cs[2].fix = 'Remove the hijab.';
ok(!check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs }).valid, 'hijab fix rejected');
cs = oc('meets'); cs[2].observation = 'Trousers are 3 inches too long.';
ok(!check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs }).valid, 'measurement rejected');
cs = oc('meets'); cs[1].status = 'not_met'; cs[1].fix = null;
ok(!check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs }).valid, 'not_met needs fix');
ok(!check('outfit', { image_ok: true, summary: 'Ok.', criteria: oc('meets').slice(0, 5) }).valid, 'missing criteria rejected');
ok(!check('outfit', null).valid, 'non-JSON rejected');
cs = oc('meets'); cs[0].status = 'great';
ok(!check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs }).valid, 'unknown status rejected');
a = check('outfit', { image_ok: false, image_problem: 'no_person' });
ok(a.valid && a.kind === 'bad_image' && a.image_problem === 'no_person', 'bad image path');
cs = oc('meets'); cs[0].source_ids = ['FAKE']; cs[0].sources = [{ url: 'http://made.up' }];
a = check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs });
ok(a.valid && !JSON.stringify(a.result).includes('made.up') && a.result.sources.every(s => s.url.startsWith('https://')), 'sources come from the rubric only');

// linkedin
const lc = (st) => rl.criteria.filter(c => !c.derived).map(c => ({ id: c.id, status: st, observation: 'Fine.', fix: st === 'meets' ? null : 'Retake in window light.' }));
a = check('linkedin_photo', { image_ok: true, face_share_band: '60_plus', people_count: 1, summary: 'Good.', criteria: lc('meets') });
ok(a.valid && a.result.overall_score === 100, 'linkedin perfect');
a = check('linkedin_photo', { image_ok: true, face_share_band: 'under_40', people_count: 2, summary: 'Hm.', criteria: lc('meets') });
ok(a.valid && a.result.overall_score === 65 && a.result.criteria.find(c => c.id === 'solo_photo').status === 'not_met', 'derived statuses ' + a.result.overall_score);
ok(!check('linkedin_photo', { image_ok: true, people_count: 1, summary: 'x', criteria: lc('meets') }).valid, 'band required');
a = check('linkedin_photo', { image_ok: true, face_share_band: '60_plus', people_count: 0, summary: 'x', criteria: lc('meets') });
ok(a.kind === 'bad_image' && a.image_problem === 'no_person', 'zero people = bad image');

// ---- tone: strengths, closing note, harsh wording
cs = oc('meets'); cs[1].status = 'partly'; cs[1].fix = 'You could try a size down.';
a = check('outfit', { image_ok: true, summary: 'A polished look. You could try one small tweak.', criteria: cs });
ok(a.valid && a.result.strengths.length === 4 && a.result.strengths[0].id === 'formality_match', 'strengths listed, heaviest first');
ok(a.result.top_fixes.length === 1 && /^You could/.test(a.result.top_fixes[0].fix), 'only one fix where needed');
ok(typeof a.result.closing_note === 'string' && a.result.closing_note.length > 20, 'closing note present');
a = check('outfit', { image_ok: true, summary: 'Great.', criteria: oc('meets') });
ok(a.result.top_fixes.length === 0, 'no advice invented when everything meets');
cs = oc('meets'); cs[3].observation = 'The shirt looks sloppy.';
ok(!check('outfit', { image_ok: true, summary: 'Ok.', criteria: cs }).valid, 'harsh word rejected');
ok(!check('outfit', { image_ok: true, summary: 'This is a bad look.', criteria: oc('meets') }).valid, 'harsh summary rejected');
a = check('linkedin_photo', { image_ok: true, face_share_band: 'under_40', people_count: 2, summary: 'Nice.', criteria: lc('meets') });
ok(a.result.top_fixes.every(f => /^You could/.test(f.fix)), 'derived fixes are gentle');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
