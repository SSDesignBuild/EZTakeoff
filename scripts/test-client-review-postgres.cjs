/* Isolated WASM PostgreSQL authorization gate. No live DB, URL, token or external account. */
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..');
const sha=buf=>crypto.createHash('sha256').update(buf).digest('hex');
async function main(){
 const work=fs.mkdtempSync(path.join(os.tmpdir(),'eztakeoff-isolated-db-'));
 let db;try{
  const toolDir=path.join(ROOT,'qa/db-toolchain');
  for(const name of ['package.json','package-lock.json'])fs.copyFileSync(path.join(toolDir,name),path.join(work,name));
  const lock=JSON.parse(fs.readFileSync(path.join(work,'package-lock.json'),'utf8'));assert.deepEqual(Object.keys(lock.packages).sort(),['','node_modules/@electric-sql/pglite']);const entry=lock.packages['node_modules/@electric-sql/pglite'];assert.equal(entry.version,'0.3.14');assert.equal(entry.resolved,'https://registry.npmjs.org/@electric-sql/pglite/-/pglite-0.3.14.tgz');assert.match(entry.integrity,/^sha512-[A-Za-z0-9+/]+={0,2}$/);
  const npm=process.env.npm_execpath;assert.ok(npm&&fs.existsSync(npm),'Use npm run security:ci');
  const env={...process.env,npm_config_registry:'https://registry.npmjs.org'};
  const install=spawnSync(process.execPath,[npm,'ci','--ignore-scripts','--no-audit','--no-fund','--prefer-offline'],{cwd:work,env,stdio:'inherit',timeout:180000});assert.equal(install.status,0,'Pinned isolated Postgres QA install failed');
  const lockBytes=fs.readFileSync(path.join(work,'package-lock.json'));assert.equal(sha(lockBytes),sha(fs.readFileSync(path.join(toolDir,'package-lock.json'))),'QA lock was changed');
  const {PGlite}=require(path.join(work,'node_modules/@electric-sql/pglite'));db=new PGlite();await db.waitReady;
  const draft=path.join(ROOT,'backend/client-review/draft.sql');
  const python=process.platform==='win32'?'python':'python3';const generated=spawnSync(python,[path.join(ROOT,'backend/client-review/security-regression.py'),'--standalone'],{encoding:'utf8',timeout:15000,maxBuffer:1024*1024});assert.equal(generated.status,0,'Failed to generate isolated SQL test');assert.ok(generated.stdout.includes('rollback;'));
  const rows=await db.exec(generated.stdout);const final=rows.at(-1)?.rows?.[0]?.result;assert.ok(typeof final==='string'&&final.startsWith('PASS synthetic rollback-only SQL authorization cases'));
  await require('./test-client-review-snapshot.cjs')(db,generated.stdout);
  const after=await db.query("select to_regnamespace('sns_r7_isolated_qa') is null and to_regnamespace('sns_r7_isolated_qa_private') is null as rolled_back");assert.equal(after.rows[0].rolled_back,true);
  console.log('EZ_SECURITY_QA_PASSED '+JSON.stringify({draftSHA256:sha(fs.readFileSync(draft)),toolchainSHA256:sha(lockBytes),engine:'PGlite 0.3.14',synthetic:true,rolledBack:true,liveDataApiTested:false,portalEnabled:false}));
 }finally{if(db)await db.close();fs.rmSync(work,{recursive:true,force:true});}
}
main().catch(e=>{console.error('EZ_SECURITY_QA_FAILED: '+e.message);process.exitCode=1;});
