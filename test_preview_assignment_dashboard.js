'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const core=require('./api/src/functions/shared/previewNotesCore'),calendar=require('./api/src/functions/shared/classCalendarCore');
const doc=new JSDOM('<select id="filterTeacher"><option value="">All</option><option>Val</option><option>Other</option></select><select id="bulkContentClass"><option value="">None</option><option>Sun 13:10</option></select><select id="bulkBook"><option>PU3</option></select><select id="bulkUnit"><option>9</option></select><div id="bulkPreviewAssignments"></div>');
const writes=[],s={window:{PreviewNotesState:core},document:doc.window.document,Option:doc.window.Option,ClassCalendarCore:calendar,API_BASE:'',allStudents:[
 {id:'a',fullName:'Fixture A',teacher:'Val',classTime:'Sun 13:10',page:'107',role:'student',previewAssignments:['pu3-u9-p111']},
 {id:'b',fullName:'Fixture B',teacher:'Other',classTime:'Sun 13:10',page:'107',role:'student',previewAssignments:[]},
 {id:'c',fullName:'Fixture C',teacher:'Val',classTime:'Sun 13:10',page:'107',role:'student',previewAssignments:[]}],apiFetch:async(_u,o)=>{writes.push(JSON.parse(o.body));return {ok:true}}};
vm.createContext(s);
const src=fs.readFileSync('admin_dashboard.js','utf8'),at=src.indexOf('function mountPreviewAssignments(');vm.runInContext(src.slice(at),s);
const el=id=>s.document.getElementById(id),host=el('bulkPreviewAssignments');
function mount(){s.mountPreviewAssignments('bulkPreviewAssignments',null,true);return host.querySelector('button.primary')}
function choose(){const cb=host.querySelector('[data-preview-id="pu3-u9-p109"]');assert.ok(cb);cb.checked=true;cb.onchange();}
(async()=>{
 let action=mount();choose();await action.onclick();assert.equal(writes.length,0);assert.match(host.textContent,/Choose a class first/);
 el('bulkContentClass').value='Sun 13:10';await action.onclick();assert.equal(writes.length,0);assert.match(host.textContent,/Choose a teacher/);
 el('filterTeacher').value='Val';action=mount();await action.onclick();assert.equal(writes.length,0);assert.match(host.textContent,/Choose at least one preview/);
 choose();await action.onclick();assert.equal(writes.length,2);assert.deepEqual(writes.map(w=>w.studentId),['a','c']);assert.deepEqual(writes[0].fields,{previewAssignments:['pu3-u9-p111','pu3-u9-p109']});assert.deepEqual(writes[1].fields,{previewAssignments:['pu3-u9-p109']});assert.equal(s.allStudents[0].page,'107');assert.deepEqual(s.allStudents[1].previewAssignments,[]);
 writes.length=0;s.allStudents[0].previewAssignments=[];s.allStudents[2].previewAssignments=core.catalog.filter(core.assignable).map(n=>n.id).filter(id=>id!=='pu3-u9-p109').slice(0,20);
 action=mount();choose();await action.onclick();assert.equal(writes.length,0);assert.match(host.textContent,/Maximum 20 previews/);
 console.log('Bulk preview editor: missing class, ambiguous teacher, empty selection and capacity block all writes; precise additive class save passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
