import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import vm from "node:vm";

const read=(file:string)=>readFileSync(new URL("../../conj/"+file,import.meta.url),"utf8");
const source=read("visits.js");
const store=()=>{const map=new Map<string,string>();return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v);}};};
type Options={hostname?:string;webdriver?:boolean;local?:ReturnType<typeof store>;session?:ReturnType<typeof store>;fetch?:()=>Promise<unknown>};
function open({hostname="yama-books.github.io",webdriver=false,local=store(),session=store(),fetch=()=>Promise.resolve()}:Options={}){
 const sent:unknown[]=[];let hide=()=>{};
 const document={visibilityState:"visible",addEventListener:(_:string,run:()=>void)=>{hide=()=>{document.visibilityState="hidden";run();document.visibilityState="visible";};}};
 const window:Record<string,any>={location:{hostname},navigator:{webdriver},localStorage:local,sessionStorage:session,document,
  fetch:(_url:string,init:{body:string})=>{sent.push(JSON.parse(init.body));return fetch();}};
 vm.runInNewContext(source,{window,Date,JSON});
 return {sent,hide:()=>hide(),answered:()=>window.ConjVisits.answered()};
}
const app="conj";

test("開いた回数は1回の利用で1つ、端末は1日に1つだけ数える",()=>{
 const local=store(),session=store();
 assert.deepEqual(open({local,session}).sent,[{app,event:"open",first:true}]);
 assert.deepEqual(open({local,session}).sent,[],"読み込み直しても増えない");
 assert.deepEqual(open({local}).sent,[{app,event:"open",first:false}]);
});

test("答えた数は5問ごとと、画面を離れたときに送る",()=>{
 const page=open();page.sent.length=0;
 for(let i=0;i<7;i++)page.answered();
 page.hide();page.hide();
 assert.deepEqual(page.sent,[{app,event:"answer",count:5},{app,event:"answer",count:2}]);
});

test("公開ページのほかと自動検査では送らず、送れなくても止まらない",()=>{
 for(const options of [{hostname:"127.0.0.1"},{webdriver:true}]){const page=open(options);for(let i=0;i<5;i++)page.answered();assert.deepEqual(page.sent,[]);}
 const broken=open({fetch:()=>{throw new Error("x");}});for(let i=0;i<5;i++)broken.answered();
 const denied={getItem:()=>{throw new Error("denied");},setItem:()=>{}};
 assert.deepEqual(open({session:denied as never}).sent,[]);
});

test("活用表と活用判別の答えを1か所ずつで数え、設定に説明がある",()=>{
 const html=read("index.html"),quiz=read("conj-quiz-ui.js");
 assert.ok(html.indexOf("./visits.js?v=1")>0&&html.indexOf("./visits.js?v=1")<html.indexOf("./conj-quiz-ui.js?v="));
 for(const file of [html,quiz])assert.equal(file.split("ConjVisits?.answered()").length-1,1);
 assert.match(html,/if\(!revealOnly\)\{\s*window\.ConjVisits\?\.answered\(\);/,"答えを見ただけの問題は数えない");
 assert.match(html,/使った端末の数、開いた回数、答えた問題の数を集計しています/);
});
