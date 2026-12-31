import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {test} from "node:test";

const at=(file:string)=>new URL("../../"+file,import.meta.url);
const settings=readFileSync(at("vintage-kana/settings.js"),"utf8");
const block=/<section class="sister-apps"[\s\S]*?<\/section>/.exec(settings)?.[0]??"";

test("設定のいちばん下に、姉妹アプリを2つ載せる",()=>{
 const links=[...block.matchAll(/<a href="([^"]+)" target="_blank" rel="noreferrer"><img src="([^"]+)" alt=""[^>]*><span><strong>([^<]+)<\/strong><small>([^<]+)<\/small>/g)];
 assert.deepEqual(links.map(m=>[m[1],m[3],m[4]]),[
  ["https://yama-books.github.io/koten/100/","百人一首練習帳","暗記もかるた対戦もできます"],
  ["https://yama-books.github.io/koten/conj/","古典文法活用ノート","活用表と見分け問題で練習できます"],
 ]);
 for(const m of links)assert.ok(existsSync(at("vintage-kana/"+m[2])),m[2]);
 assert.ok(settings.indexOf('id="vintageRecordTransferStatus"')<settings.indexOf(block));
});

test("シンプル版と詳しい版が、同じ版の設定を読む",()=>{
 const version=(file:string)=>/settings\.js\?v=([\w-]+)/.exec(readFileSync(at(file),"utf8"))?.[1];
 assert.ok(version("vintage-kana/index.html"));
 assert.equal(version("vintage-kana/index.html"),version("vintage-kana/detail.html"));
});
