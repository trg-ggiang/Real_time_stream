const {test}=require('node:test');
const assert=require('node:assert/strict');
const {matchInterviews,validateWindow}=require('../dist/recruitment/interviews');
test('reassigns a flexible applicant to maximize placements, isolating departments',()=>{
 const rows=[['a','b'],['b','c'],['a','b'],[]].map((options,i)=>({options,applicant:String(i),department:'d'}));
 rows.push({options:['x'],applicant:'other',department:'e'});
 const matches=matchInterviews(rows,'d');
 assert.equal(matches.length,3);
 assert.equal(new Set(matches.map(m=>m.applicant)).size,3);
 for(const m of matches)assert.ok(rows[+m.applicant].options.includes(m.slot));
});
test('one slot cannot be shared, preserves submission order for ties',()=>{
 const rows=['first','second'].map(applicant=>({applicant,department:'d',options:['s']}));
 assert.deepEqual(matchInterviews(rows,'d'),[{slot:'s',applicant:'first'}]);
});
test('counts full slots from arbitrary minutes and leaves the remainder free',()=>{
 const window={start:'2099-01-01T09:05:00+07:00',end:'2099-01-01T10:15:00+07:00',duration:30};
 assert.equal(validateWindow(window),2);
 assert.equal(validateWindow({...window,duration:10}),7);
 for(const change of [{duration:0},{duration:17},{end:window.start},{end:'2099-01-01T09:20:00+07:00'},
 {end:'2099-01-02T00:10:00+07:00'},{end:'2099-01-01T23:00:00+07:00'},{start:'2020-01-01T09:00:00Z'}])
   assert.throws(()=>validateWindow({...window,...change}));
});
