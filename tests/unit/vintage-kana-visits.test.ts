import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import vm from "node:vm";

const read=(file:string)=>readFileSync(new URL("../../vintage-kana/"+file,import.meta.url),"utf8");
const source=read("visits.js");
const store=()=>{const map=new Map<string,string>();return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v);}};};
type Options={hostname?:string;webdriver?:boolean;local?:ReturnType<typeof store>;session?:ReturnType<typeof store>;fetch?:()=>Promise<unknown>};
function open({hostname="yama-books.github.io",webdriver=false,local=store(),session=store(),fetch=()=>Promise.resolve()}:Options={}){
 const sent:unknown[]=[];let hide=()=>{};
 const document={visibilityState:"visible",addEventListener:(_:string,run:()=>void)=>{hide=()=>{document.visibilityState="hidden";run();document.visibilityState="visible";};}};
 const window:Record<string,any>={location:{hostname},navigator:{webdriver},localStorage:local,sessionStorage:session,document,
  fetch:(_url:string,init:{body:string})=>{sent.push(JSON.parse(init.body));return fetch();}};
 vm.runInNewContext(source,{window,Date,JSON});
 return {sent,visits:window.VintageKanaVisits,hide:()=>hide(),answered:()=>window.VintageKanaVisits.answered()};
}
const app="vintage-kana";

test("開いた回数は1回の利用で1つ、端末は1日に1つだけ数える",()=>{
 const local=store(),session=store();
 assert.deepEqual(open({local,session}).sent,[{app,event:"open",first:true}]);
 assert.deepEqual(open({local,session}).sent,[],"2つの版を行き来しても増えない");
 assert.deepEqual(open({local}).sent,[{app,event:"open",first:false}]);
});

test("答えた数は5問ごとと、画面を離れたときに送る",()=>{
 const page=open();page.sent.length=0;
 for(let i=0;i<7;i++)page.answered();
 page.hide();page.hide();
 assert.deepEqual(page.sent,[{app,event:"answer",count:5},{app,event:"answer",count:2}]);
});

test("変換と画像の書き出しは、1回ごとに回数だけを送る",()=>{
 const page=open();page.sent.length=0;
 page.visits.converted();page.visits.converted();page.visits.exported();
 assert.deepEqual(page.sent,[{app,event:"convert"},{app,event:"convert"},{app,event:"image"}]);
 assert.equal(read("index.html").split("VintageKanaVisits?.converted()").length-1,1);
 assert.equal(read("detail.html").split("VintageKanaVisits?.exported()").length-1,3);
});

test("公開ページのほかと自動検査では送らず、送れなくても止まらない",()=>{
 for(const options of [{hostname:"127.0.0.1"},{webdriver:true}]){const page=open(options);for(let i=0;i<5;i++)page.answered();page.visits.converted();page.visits.exported();assert.deepEqual(page.sent,[]);}
 const broken=open({fetch:()=>{throw new Error("x");}});for(let i=0;i<5;i++)broken.answered();
 broken.visits.converted();
 const denied={getItem:()=>{throw new Error("denied");},setItem:()=>{}};
 assert.deepEqual(open({session:denied as never}).sent,[]);
});

test("2つの版が読み込み、読みと字母と解読の答えを数え、設定に説明がある",()=>{
 for(const file of ["index.html","detail.html"])assert.match(read(file),/<script src="\.\/visits\.js\?v=2"><\/script>/);
 assert.equal(read("detail.html").split("quizSet.answered+=1").length-1,2);
 assert.equal(read("detail.html").split("VintageKanaVisits?.answered()").length-1,2);
 assert.match(read("settings.js"),/使った端末の数、開いた回数、変換した回数、画像を書き出した回数、答えた問題の数を集計しています。入力した言葉や名前は集めません/);
});
