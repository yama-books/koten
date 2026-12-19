import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { DAY_MS } from './admission-policy.mjs';

const hooks = registerHooks({ resolve(id, ctx, next) {
  if (id === 'cloudflare:workers') return {shortCircuit:true, url:'data:text/javascript,export class DurableObject {constructor(ctx,env){this.env=env}}'};
  return next(id, ctx);
}});
const cfg=JSON.parse((await import('node:fs')).readFileSync(new URL('./wrangler.m4b-trial.jsonc',import.meta.url),'utf8'));
const { AdmissionDO, default: ingress } = await import(new URL(cfg.main,import.meta.url));
hooks.deregister();
const origin = 'https://trial.invalid';

function fixture(t, trial = true) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const storage = {
    sql: {exec(query, ...args) {
      const rows = db.prepare(query).all(...args);
      return {one:()=>rows[0], toArray:()=>rows};
    }},
    transactionSync(run) {
      db.exec('BEGIN');
      try { const result=run(); db.exec('COMMIT'); return result; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    getAlarm:()=>null, setAlarm(){}, sync(){}
  };
  let now = DAY_MS;
  let instance;
  const restart = () => {
    instance = new AdmissionDO({storage}, {M4_B_TRIAL_ID:trial?'fixture':undefined,
      ROOM:{getByName:()=>({admissionStatus:async()=>null})}});
    instance.now=()=>now;
  };
  restart();
  return {restart, advance(){ now += DAY_MS; },
    create:(id)=>instance.dispatch('create',{createRequestId:id.repeat(32),requestProof:id.repeat(64),settings:{capacity:4}},origin),
    retire:id=>instance.retire(id), db};
}

test('trial serializes competing creates, preserves original retry and releases a slot', async t=>{
  const f=fixture(t);
  const [a,b]=await Promise.all([f.create('a'),f.create('b')]);
  assert.equal(a.status,200);
  assert.equal(b.status,503);
  assert.equal((await f.create('a')).body.roomId,a.body.roomId);
  await f.retire(a.body.roomId);
  assert.equal((await f.create('b')).status,200);
});
test('trial cap survives lease expiry, UTC rollover and object restart', async t=>{
  const f=fixture(t);
  for (const digit of ['a','b']) {
    assert.equal((await f.create(digit)).status,200);
    f.advance(); f.restart();
  }
  assert.equal((await f.create('c')).status,429);
  assert.equal(f.db.prepare('SELECT count(*) n FROM lease').get().n,0);
});
test('failed insert rolls back the trial count', async t=>{
  const f=fixture(t);
  f.db.exec("CREATE TRIGGER abort_insert BEFORE INSERT ON creation BEGIN SELECT RAISE(ABORT,'fixture'); END");
  await assert.rejects(f.create('a'), /fixture/);
  f.db.exec('DROP TRIGGER abort_insert');
  for (const digit of ['a','b']) {
    const r=await f.create(digit); assert.equal(r.status,200); await f.retire(r.body.roomId);
  }
  assert.equal((await f.create('c')).status,429);
});
test('non-trial admission still permits parallel rooms',async t=>{
  const f=fixture(t,false);
  for(const digit of ['a','b','c']) assert.equal((await f.create(digit)).status,200);
});

test('offline WSS handshake validates access and forwards only the internal upgrade', async()=>{
  const pair = await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
  const key = await crypto.subtle.exportKey('jwk',pair.publicKey);
  const iss='https://team.invalid', aud='unit', now=Math.floor(Date.now()/1000);
  const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  async function jwt(overrides={},kid='one'){
    const body=enc({alg:'RS256',kid})+'.'+enc({iss,aud:[aud],exp:now+300,...overrides});
    const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,Buffer.from(body));
    return body+'.'+Buffer.from(sig).toString('base64url');
  }
  let calls=0;
  const env={ASSETS:{fetch:()=>{throw new Error('unexpected');}},M4_B_TRIAL_ID:'fixture',M4_B_DIRECT_STOP:'1',M4_B_OPERATOR_ORIGIN:origin,M4_B_ORIGIN:origin,M4_B_ACCESS_ISSUER:iss,M4_B_ACCESS_AUDIENCE:aud,M4_B_ACCESS_JWKS:{keys:[{...key,kid:'one'}]},
    ADMISSION:{getByName:()=>({fetch:async req=>{
      calls++;
      assert.deepEqual([...req.headers.keys()].sort(),['upgrade','x-origin','x-ticket']);
      assert.equal(req.headers.get('X-Origin'),origin);
      return {status:101};
    }})}};
  const run=async (value,headers={},opts={})=>(await ingress.fetch(new Request(origin+'/v1/ws',{headers:{
    Host:'trial.invalid',Origin:origin,Upgrade:'websocket','Sec-WebSocket-Protocol':'karuta-v1, ticket.'+'a'.repeat(64),
    'Cf-Access-Jwt-Assertion':value,...headers}}),{...env,...opts})).status;
  const good=await jwt();
  for(const bad of ['',await jwt({aud:'other'}),await jwt({aud:['ops','other']}),await jwt({aud:[]}),await jwt({aud:[aud,7]}),
    await jwt({aud:Array(9).fill(aud)}),await jwt({aud:{0:aud}}),await jwt({iss:'other'}),await jwt({exp:now}),await jwt({nbf:now+120}),await jwt({},'unknown')])
    assert.equal(await run(bad),401);
  assert.equal(await run(good,{Origin:'https://else.invalid'}),403);
  assert.equal(await run(good,{Host:'else.invalid'}),404);
  assert.equal(await run(good,{'Sec-WebSocket-Protocol':'karuta-v1'}),400);
  const assets={fetch:()=>{ throw new Error('unexpected asset access'); }};
  for (const missing of [{M4_B_TRIAL_ID:''},{M4_B_DIRECT_STOP:''},{M4_B_DIRECT_STOP:'  '},{LOCAL_HYAKUNIN_DECK:'1'}])
    assert.equal(await run(good,{}, {ASSETS:assets,...missing}),503);
  assert.equal(await run(good,{}, {ASSETS:undefined,M4_B_TRIAL_ID:undefined,M4_B_STOP_QUEUE:undefined}),503);
  assert.equal(calls,0);
  assert.equal(await run(good,{}, {ASSETS:assets}),101);
  assert.equal(calls,1);
  // Real Access JWT shape: one token carries the operator and game AUDs of the same hostname.
  assert.equal(await run(await jwt({aud:['ops',aud]}),{}, {ASSETS:assets}),101);
  assert.equal(calls,2);
  const operatorToken=await jwt({aud:'ops',sub:'owner'});
  const endpoint = (optional, token = operatorToken) => ingress.fetch(new Request(origin+'/_trial/stop',{method:'POST', headers:{
    Host:'trial.invalid',Origin:origin,'Cf-Access-Jwt-Assertion':token
  }}),{...env,...optional});
  assert.equal((await endpoint({M4_B_OPERATOR_AUDIENCE:'ops'})).status,403);
  assert.equal((await endpoint({M4_B_OPERATOR_SUBJECT:'owner'})).status,403);
  assert.equal((await endpoint({M4_B_OPERATOR_AUDIENCE:aud,M4_B_OPERATOR_SUBJECT:'owner'})).status,403);
  const ops = { M4_B_OPERATOR_AUDIENCE: 'ops', M4_B_OPERATOR_SUBJECT: 'owner' };
  assert.equal((await endpoint(ops, await jwt({ aud: ['ops', aud], sub: 'different' }))).status, 403);
  assert.equal((await endpoint(ops, await jwt({ aud: [aud], sub: 'owner' }))).status, 403);
  assert.equal((await endpoint(ops, await jwt({ aud: [aud, 'other'], sub: 'owner' }))).status, 403);
  assert.equal((await endpoint({ ...ops, M4_B_ACCESS_AUDIENCE: undefined })).status, 403);
  assert.equal((await endpoint({ ...ops, M4_B_OPERATOR_SUBJECT: ' ' })).status, 403);
  assert.equal((await endpoint(ops, await jwt({ aud: 'ops', sub: 'different' }))).status, 403);
  assert.equal(calls,2);
  // The two-AUD token with the pinned sub passes operator auth and reaches admission (stub has no stopTrial: 503).
  const mixed = await endpoint(ops, await jwt({ aud: ['ops', aud], sub: 'owner' }));
  assert.deepEqual([mixed.status, (await mixed.json()).code], [503, 'OPERATION_NOT_CONFIRMED']);
});

test('expired stop, wrong queue and wrong trial never reach admission; RPC failure propagates', async()=>{
  const {consumeTrialStop}=await import('./m4b-stop.mjs');
  let calls=0;
  const env={M4_B_TRIAL_ID:'trial',M4_B_STOP_QUEUE:'admin',ADMISSION:{getByName:()=>({
    async stopTrial(){ calls++; throw new Error('unavailable'); }
  })}};
  const stop=(queue, extra)=>consumeTrialStop({queue,messages:[{body:{
    trialId:'trial',operationId:'a'.repeat(32),mode:'emergency',expiresAt:Date.now()+60_000,...extra
  }}]},env);
  await stop('other',{});
  await stop('admin',{expiresAt:Date.now()-1});
  await stop('admin',{trialId:'old'});
  await stop('admin',{mode:'open'});
  assert.equal(calls,0);
  await assert.rejects(stop('admin',{}), /unavailable/);
  assert.equal(calls,1);

});

test('missing asset binding blocks both API and Upgrade even when all trial variables disappear', async()=>{
  assert.equal(cfg.assets.run_worker_first,true);
  assert.equal(cfg.preview_urls,false);
  assert.equal(cfg.workers_dev,false);
  assert.deepEqual(cfg.routes,[]);
  assert.equal(cfg.queues,undefined);
  for (const vars of [{M4_B_TRIAL_ID:'x',M4_B_STOP_QUEUE:'x'},{}]) {
    for (const path of ['/v1/rooms','/v1/ws','/']) {
      const req=new Request(origin+path,{method:path==='/v1/rooms'?'POST':'GET',
        headers:{Host:'trial.invalid',Origin:origin,...(path==='/v1/ws'?{Upgrade:'websocket'}:{})}});
      const res=await ingress.fetch(req,{M4_B_ORIGIN:origin,...vars});
      assert.equal(res.status,503);
      assert.equal(res.headers.get('Cache-Control'),'no-store');
    }
  }
});
