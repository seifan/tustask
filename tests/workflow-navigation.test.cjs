const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../assets/js/projects-ui.js'),'utf8');
const index=fs.readFileSync(require.resolve('../index.html'),'utf8');
const extract=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
class Node {
 constructor(tag,attrs={},children=[]){this.tag=tag;this.attrs=attrs;this.children=children;this.dataset={};this.classList={add(){}};this.text=attrs.text||'';}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=v}
 removeAttribute(k){delete this.attrs[k]}
 find(fn){return [this,...this.children.flatMap(n=>n.find(fn))].filter(fn)}
}
function setup(saved=null){
 const project={id:1,title:'Project',kind:'project',role:'admin'},process={id:2,title:'Process',kind:'workflow',role:'admin'};
 const panel=new Node('main'),calls=[],shown=[],remembered=[];
 const ctx={panel,view:0,workspaceNames:{project:'Projects'},suspendedProjectDraft:false,roles:{admin:'Admin'},projectPriorities:{normal:'Normal'},projectButton:(text,action)=>Object.assign(new Node('button',{text}),{action}),el:(...args)=>new Node(...args),node:(tag,text)=>new Node(tag,{text}),priorityDot:()=>new Node('i'),shellIcon:()=>new Node('svg'),reset:()=>{panel.replaceChildren();return ++ctx.view},rememberWorkspace:(...args)=>remembered.push(args),call:async(action,data)=>{calls.push([action,data]);return action==='projects'?{projects:[project,process]}:{id:3}},showProject:async(...args)=>shown.push(args),prompt:()=> 'New process',invites:()=>{},savedWorkspace:()=>saved,linkToken:()=>null,token:'token',previewMode:false,TusTaskPreferences:{read:()=>({home:'dashboard'})},showDashboard:()=>{},newProject:()=>{},teamManagement:()=>{}};
 vm.createContext(ctx);
 vm.runInContext(extract('async function home(', 'function projectButton(')+'\n'+extract('async function projectHome(', 'function statusControl(')+'\n'+extract('function restorePreferenceRoute(', 'personal.onclick ='),ctx);
 return {ctx,panel,calls,shown,remembered};
}
test('global menu and legacy entry are removed; settings editor remains mounted',()=>{
 assert.ok(!index.includes('id="workflowOpen"'));assert.ok(!source.includes('workflowOpen'));
 assert.ok(source.includes('window.TusTaskSettings.mount'));assert.ok(source.includes('project_workflow_save'));
});
test('existing processes stay in Projects and can be opened or created',async()=>{
 const {ctx,panel,calls,shown}=setup();
 await ctx.home('workflow');
 const [section]=panel.find(n=>n.attrs.class==='project-processes');
 assert.equal(section.open,true);
 await section.find(n=>n.text==='Process · Admin')[0].action();assert.equal(shown[0][0].id,2);
 await section.find(n=>n.text==='فرایند جدید')[0].action();assert.equal(calls.at(-1)[0],'create_project');assert.equal(calls.at(-1)[1].kind,'workflow');assert.equal(shown.at(-1)[0].id,3);
});
test('legacy saved navigation restores in-page list and existing detail IDs remain restorable',async()=>{
 const {ctx,panel,shown}=setup({route:'workflow'});ctx.restorePreferenceRoute();await new Promise(r=>setImmediate(r));
 assert.equal(panel.find(n=>n.attrs.class==='project-processes')[0].open,true);
 await ctx.projectHome({projectId:2,tab:0});assert.equal(shown[0][0].kind,'workflow');
});
