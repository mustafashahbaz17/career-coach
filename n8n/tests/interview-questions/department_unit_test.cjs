// Department questions: unit tests for the two Code nodes that changed (Check inputs, Preset session).
// Runs the code exactly as it is in n8n/interview-questions.json, with mocked node inputs. No n8n needed.
//   node n8n/tests/interview-questions/department_unit_test.cjs
const fs = require('fs'), path = require('path');
const wf = JSON.parse(fs.readFileSync(path.join(__dirname, '../../interview-questions.json'), 'utf8'));
const codeOf = name => wf.nodes.find(n => n.name === name).parameters.jsCode;
const PRESET_CODE = codeOf('Preset session'), CHECK_CODE = codeOf('Check inputs');
const code=PRESET_CODE;
const f=new Function('$',code);
const FQ=[
 ['motivation','Why {function} and not another department at {company}? What draws you to it?'],
 ['knowledge','What do you think the {function} team at {company} does?'],
 ['knowledge','Pick one {company} brand you know. Who buys it?'],
 ['course','Your degree is in {major}. Which parts help you most in {function}?'],
 ['situational','A competitor launches a cheaper product. What do you do?'],
 ['competency','Tell me about a time you persuaded a group.'],
].map(([type,text])=>({type,text}));
function run({ci={},gp,pq,fn,fq=FQ,prof={is_admin:false,major:'Accounting and Finance'},recent=[]}){
  const map={'Check inputs':[ci],'Get preset':[gp],'Recent questions':recent.map(q=>({question:q})),'Get preset questions':pq,
    'Get function':fn?[fn]:[],'Get function questions':fn?fq:[],'Get admin':[prof]};
  const $=n=>({first:()=>({json:map[n][0]}),all:()=>map[n].map(j=>({json:j}))});
  return f($)[0].json;
}
const gpR={id:'g1',company:'Reckitt',programme:'RMT',question_count:4,seconds_per_answer:120};
const pqR=[{fixed:true,position:1,type:'motivation',text:'Why Reckitt, and why this function?'},
 {fixed:false,position:100,type:'competency',text:'Tell me about a time you made a decision without all the information.'},
 {fixed:false,position:100,type:'competency',text:'Tell me about a time you spotted an opportunity.'},
 {fixed:false,position:100,type:'competency',text:'Tell me about a time you gave direct feedback.'}];
const live={key:'marketing',name:'Marketing',status:'live'};
let ok=0,bad=0; const t=(n,c,x)=>{ (c?ok++:bad++); console.log((c?'PASS ':'FAIL ')+n+(c?'':' :: '+JSON.stringify(x))) };
const clean=r=>r.questions.every(q=>!/[{}]|undefined/.test(q))&&new Set(r.questions).size===r.questions.length;
// 1
let r=run({ci:{function_key:'marketing'},gp:gpR,pq:pqR,fn:live});
t('1 live dept: 4 unique, first = Why Reckitt, and why Marketing?',r.questions.length===4&&clean(r)&&r.questions[0]==='Why Reckitt, and why Marketing?'&&r.function_key==='marketing',r);
t('1b course + knowledge picked (motivation skipped: preset already asks why this function)',r.questions.some(q=>q.startsWith('Your degree is in Accounting and Finance'))&&r.questions.some(q=>/team at Reckitt|Reckitt brand/.test(q))&&!r.questions.some(q=>q.startsWith('Why Marketing and not')),r.questions);
t('1c exactly one company question kept',r.questions.filter(q=>q.startsWith('Tell me about a time')).length===1,r.questions);
// 2 no major
for(let i=0;i<30;i++){ r=run({ci:{function_key:'marketing'},gp:gpR,pq:pqR,fn:live,prof:{is_admin:false,major:null}}); if(!clean(r)||r.questions.some(q=>/degree/.test(q))){t('2 no major: none of the degree questions, no placeholders',false,r.questions);break} if(i==29)t('2 no major (30 runs): no degree question, no placeholders',true) }
// 3 draft non-admin
r=run({ci:{function_key:'marketing'},gp:gpR,pq:pqR,fn:{...live,status:'draft'}});
t('3 draft + student: ignored (plain preset, function_key null, "this function" untouched)',r.function_key===null&&r.questions[0]==='Why Reckitt, and why this function?',r);
// 4 draft admin
r=run({ci:{function_key:'marketing'},gp:gpR,pq:pqR,fn:{...live,status:'draft'},prof:{is_admin:true,major:'BBA'}});
t('4 draft + admin: used',r.function_key==='marketing'&&r.questions[0]==='Why Reckitt, and why Marketing?',r);
// 5 case
r=run({ci:{function_key:'marketing'},gp:{...gpR,company:'McKinsey',rubric:'case',question_count:5},pq:[{fixed:true,position:1,type:'case',case_key:'a',exhibit:'E1',text:'Q1'},{fixed:true,position:2,type:'case',case_key:'a',text:'Q2'}],fn:live});
t('5 case preset: department ignored',r.function_key===null&&r.questions.length===2&&r.questions[0]==='E1\n\nQ1',r);
// 6 no function key
r=run({ci:{},gp:gpR,pq:pqR,fn:null});
t('6 no department: as before (4 questions, "this function" kept, function_key null)',r.questions.length===4&&r.questions[0]==='Why Reckitt, and why this function?'&&r.function_key===null&&clean(r),r);
// 7 Nestle: fixed question without "this function"
const gpN={id:'g2',company:'Nestlé',programme:'LEAD',question_count:6,seconds_per_answer:120};
const pqN=[{fixed:true,position:1,type:'motivation',text:'Why Nestlé, and why the LEAD programme?'},
 {fixed:false,position:100,type:'competency',text:'Tell me about a time you worked with very different people.'},
 {fixed:false,position:100,type:'company',text:'Which Nestlé product would you improve?'}];
r=run({ci:{function_key:'marketing'},gp:gpN,pq:pqN,fn:live});
t('7 preset does not ask about the function: department motivation question is asked, 6 unique',r.questions[1]==='Why Marketing and not another department at Nestlé? What draws you to it?'&&r.questions.length===6&&clean(r),r.questions);
// 8 seen course question rotates out
const seen=['Your degree is in Accounting and Finance. Which parts help you most in Marketing?'];
let rotated=true; for(let i=0;i<30;i++){ r=run({ci:{function_key:'marketing'},gp:gpN,pq:pqN,fn:live,recent:seen}); if(r.questions.includes(seen[0])&&FQ.length>3){ /* nFn=3 (slots 5 -> 3): pool has 6 so seen must lose to unseen */ rotated=false } }
t('8 a department question the student already had is not repeated while unseen ones remain',rotated);
// 9 no slots
r=run({ci:{function_key:'marketing'},gp:{...gpR,question_count:1},pq:pqR,fn:live});
t('9 question_count equals fixed count: no department question squeezed in',r.questions.length===1&&r.questions[0]==='Why Reckitt, and why Marketing?',r.questions);
// 10 wrong key mismatch
r=run({ci:{function_key:'finance'},gp:gpR,pq:pqR,fn:live});
t('10 department row does not match requested key: ignored',r.function_key===null,r);
// Check inputs
const ci=new Function('$',CHECK_CODE);
const chk=b=>ci(n=>({first:()=>({json:{body:b}})}))[0].json;
const base={role_title:'x',question_count:5,seconds_per_answer:120};
t('11 Check inputs: valid key passes',chk({...base,function_key:'supply_chain'}).problem===''&&chk({...base,function_key:'supply_chain'}).function_key==='supply_chain');
t('12 Check inputs: bad keys refused',['Marketing','a','x;drop','../x',5,'a'.repeat(31)].every(k=>/function_key/.test(chk({...base,function_key:k}).problem)));
t('13 Check inputs: absent key is fine',chk(base).problem===''&&chk(base).function_key===null);
console.log(ok+' passed, '+bad+' failed'); process.exit(bad?1:0);
