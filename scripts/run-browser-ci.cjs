/* Fail-closed Cypress gate. Runs ONLY on an authorized build host or an explicitly
 * invoked local development machine. No browser policy changes, no private fixtures. */
'use strict';
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),os=require('node:os'),http=require('node:http'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const contract=require('../qa/contract.cjs');
const ROOT=path.resolve(__dirname,'..'),DIST=path.join(ROOT,'dist');
const insist=(condition,message)=>{if(!condition)throw Error(message);};
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function walk(root){return fs.readdirSync(root,{withFileTypes:true}).flatMap(e=>{const p=path.join(root,e.name);insist(!e.isSymbolicLink(),'Unexpected symlink: '+e.name);return e.isDirectory()?walk(p):[p];}).sort();}
function manifest(root){return Object.fromEntries(walk(root).map(p=>[path.relative(root,p).split(path.sep).join('/'),sha(fs.readFileSync(p))]));}
const digestManifest=m=>sha(JSON.stringify(Object.entries(m).sort(([a],[b])=>a<b?-1:a>b?1:0)));
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.glb':'model/gltf-binary'};
async function serve(root){
 root=fs.realpathSync(root);insist(fs.existsSync(path.join(root,'index.html')),'Missing compiled app');
 const server=http.createServer((req,res)=>{try{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  let raw=decodeURIComponent((req.url||'/').split('?')[0]);
  if(raw.includes('\\')||raw.includes('\0')||raw.split('/').includes('..')){res.writeHead(400).end();return;}
  let f=path.resolve(root,'.'+raw);if(f!==root&&!f.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
  if(!fs.existsSync(f)&&!path.extname(raw)&&String(req.headers.accept||'').includes('text/html'))f=path.join(root,'index.html');
  if(!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}
  f=fs.realpathSync(f);if(!f.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  res.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  if(req.method==='HEAD')res.end();else fs.createReadStream(f).pipe(res);
 }catch{res.writeHead(400).end();}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {url:`http://127.0.0.1:${server.address().port}`,close:()=>new Promise(r=>server.close(r))};
}
function validateResult(result,screenshots){
 insist(result&&result.cypressVersion===contract.cypressVersion&&typeof result.browserVersion==='string'&&result.browserName==='electron','Unexpected/missing Cypress browser version');
 for(const key of ['totalFailed','totalPending','totalSkipped'])insist(result[key]===0,'Browser run has failures, pending or skipped cases: '+key);
 insist(result.totalTests===contract.cases.length&&result.totalPassed===contract.cases.length,'Incomplete browser run');
 insist(Array.isArray(result.tests)&&result.tests.length===contract.cases.length,'Missing exact test results');
 insist(new Set(result.tests.map(t=>t.name)).size===contract.cases.length&&contract.cases.every(name=>result.tests.some(t=>t.name===name&&t.state==='passed')),'Required browser cases were not all passed');
 const files=walk(screenshots);return contract.screenshots.map(name=>{const matches=files.filter(p=>path.basename(p)===name+'.png');insist(matches.length===1,'Missing/duplicate screenshot '+name);const b=fs.readFileSync(matches[0]);insist(b.length>100&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.readUInt32BE(16)>100&&b.readUInt32BE(20)>100,'Invalid screenshot '+name);return {name:name+'.png',path:matches[0],sha256:sha(b),width:b.readUInt32BE(16),height:b.readUInt32BE(20)};});
}
function execute(command,args,{cwd,env,timeout,label}){return new Promise((resolve,reject)=>{console.log('[browser-ci] '+label);const child=spawn(command,args,{cwd,env,stdio:'inherit',shell:false,detached:process.platform!=='win32'});let done=false;const timer=setTimeout(()=>{if(done)return;done=true;try{if(process.platform!=='win32')process.kill(-child.pid,'SIGTERM');else child.kill();}catch{}reject(Error(label+' timed out'));},timeout);child.once('error',e=>{clearTimeout(timer);if(!done){done=true;reject(e);}});child.once('exit',(code,signal)=>{clearTimeout(timer);if(!done){done=true;code===0?resolve():reject(Error(label+' failed (exit '+code+', signal '+signal+')'));}});});}
function publicLock(lock){
 insist(lock?.packages?.['node_modules/cypress']?.version===contract.cypressVersion,'Toolchain lock does not match Cypress pin');
 for(const item of Object.values(lock.packages)){if(item.resolved){let u=new URL(item.resolved);insist(u.protocol==='https:'&&u.hostname==='registry.npmjs.org'&&!u.username&&!u.password&&!u.search&&!u.hash,'Unexpected tool dependency source');}}
 return lock;
}
function writePreviewGallery(dir,report){
 insist(report.context==='deploy-preview'&&/^[a-f0-9]{40}$/.test(report.commit),'Invalid preview gallery context');
 insist(report.screenshots.length===contract.screenshots.length,'Incomplete gallery evidence');
 for(const [i,item] of report.screenshots.entries()){
  insist(item.name===contract.screenshots[i]+'.png'&&/^[a-f0-9]{64}$/.test(item.sha256),'Unexpected gallery image');
  insist(sha(fs.readFileSync(path.join(dir,item.name)))===item.sha256,'Copied screenshot hash mismatch: '+item.name);
 }
 const data=JSON.stringify({commit:report.commit,screenshots:report.screenshots}).replace(/</g,'\\u003c');
 const cards=report.screenshots.map((s,i)=>`<figure><h2>${s.name}</h2><p id="status-${i}" role="status">Awaiting integrity check</p><img id="image-${i}" alt="${s.name}" width="${s.width}" height="${s.height}"><a href="./${s.name}">Original PNG</a></figure>`).join('\n');
 fs.writeFileSync(path.join(dir,'review.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EZTakeoff preview QA evidence</title><style>body{font:16px system-ui,sans-serif;background:#f2f5f8;color:#172435;margin:24px}main{max-width:1480px;margin:auto}figure{margin:20px 0;padding:16px;background:white;border:1px solid #ced5dd;border-radius:8px}h2{font-size:20px}img{display:block;max-width:100%;height:auto;margin:12px 0}p{overflow-wrap:anywhere}a{color:#1656a5}</style></head><body><main><h1>EZTakeoff synthetic browser QA evidence</h1><p>Commit: ${report.commit}</p><p id="summary" role="status">Verifying original PNG bytes; independent visual review still required.</p><p><a href="./report.json">QA report</a> · <a href="./build-manifest.json">Build manifest</a> · <a href="./toolchain-lock.json">Toolchain lock</a></p>${cards}</main><script>
'use strict';
const expected=${data};
const status=document.getElementById('summary');
(async()=>{
 let passed=0;
 for(const [i,s] of expected.screenshots.entries()){
  const label=document.getElementById('status-'+i),img=document.getElementById('image-'+i);
  try{
   const url=new URL('./'+s.name,location.href),r=await fetch(url,{cache:'no-store',redirect:'error'});
   if(!r.ok||!/^image\\/png(?:;|$)/i.test(r.headers.get('content-type')||''))throw Error('Expected PNG response');
   const bytes=await r.arrayBuffer(),b=new Uint8Array(bytes),v=new DataView(bytes);
   if(b.length<24||![137,80,78,71,13,10,26,10].every((n,j)=>b[j]===n)||v.getUint32(16)!==s.width||v.getUint32(20)!==s.height)throw Error('PNG signature or dimensions mismatch');
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
   if(hash!==s.sha256)throw Error('SHA-256 mismatch');
   img.src=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));await img.decode();
   if(img.naturalWidth!==s.width||img.naturalHeight!==s.height)throw Error('Decoded dimensions mismatch');
   label.textContent='VERIFIED '+s.width+' x '+s.height+' SHA-256 '+hash;passed++;
  }catch(e){img.removeAttribute('src');label.textContent='FAILED: '+e.message;}
 }
 status.textContent='PNG integrity: '+passed+'/'+expected.screenshots.length+' verified. Independent visual review still required.';
 status.dataset.result=passed===expected.screenshots.length?'verified':'failed';
})();
</script></body></html>\n`);
}
function browserCacheRoot(root,home,configured){
 const requested=path.resolve(root,configured||path.join(home,'.cache','Cypress'));
 const dist=path.join(root,'dist');
 insist(path.isAbsolute(requested)&&requested!==root&&requested!==dist&&!requested.startsWith(dist+path.sep),'Unsafe Cypress cache location');
 return requested;
}
async function main(){
 insist(process.platform==='linux','Browser CI is designed for the authorized Linux Netlify build host.');
 insist(process.env.NETLIFY==='true'&&['deploy-preview','branch-deploy','production'].includes(process.env.CONTEXT),'Use Netlify Git-built CI for this gate.');
 const commit=process.env.COMMIT_REF||'';insist(/^[a-f0-9]{40}$/.test(commit),'Missing exact Git commit');
 const artifactDir=path.join(DIST,'__qa');insist(!fs.existsSync(artifactDir),'Unexpected stale QA artifacts in compiled app');
 const build=manifest(DIST),buildDigest=digestManifest(build);
 const work=await fsp.mkdtemp(path.join(os.tmpdir(),'eztakeoff-cypress-'));
 const resultDir=path.join(work,'results');fs.mkdirSync(resultDir);
 let server;try{
  const toolDir=path.join(work,'toolchain');fs.mkdirSync(toolDir);
  fs.copyFileSync(path.join(ROOT,'qa/toolchain/package.json'),path.join(toolDir,'package.json'));
  const committedLock=path.join(ROOT,'qa/toolchain/package-lock.json');const lockFile=path.join(toolDir,'package-lock.json');
  insist(fs.existsSync(committedLock),'Missing frozen Cypress dependency lock');
  publicLock(JSON.parse(fs.readFileSync(committedLock,'utf8')));fs.copyFileSync(committedLock,lockFile);
  // App lock is untouched. The first preview bootstraps a separate exact top-level
  // Cypress pin and returns its resolved lock for committing after review.
  // Netlify may supply a relative Cypress cache path. npm installs from toolDir,
  // but verify/run execute from ROOT. Bind all stages to one absolute private cache.
  const cacheDir=browserCacheRoot(ROOT,os.homedir(),process.env.CYPRESS_CACHE_FOLDER);
  fs.mkdirSync(cacheDir,{recursive:true});
  const env={...process.env,CYPRESS_CACHE_FOLDER:cacheDir,npm_config_cypress_cache_folder:cacheDir,CYPRESS_INSTALL_BINARY:contract.cypressVersion,npm_config_registry:'https://registry.npmjs.org',ELECTRON_EXTRA_LAUNCH_ARGS:'--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader'};
  console.log('[browser-ci] Absolute Cypress binary cache: '+cacheDir);
  // Do not record to an external Cypress Cloud account or expose project secrets.
  delete env.CYPRESS_RECORD_KEY;delete env.CYPRESS_PROJECT_ID;
  const npm=process.env.npm_execpath;insist(npm&&fs.existsSync(npm),'Use npm run browser:ci');
  await execute(process.execPath,[npm,'ci','--prefer-offline','--no-audit','--no-fund','--foreground-scripts'],{cwd:toolDir,env,timeout:600000,label:'Install isolated pinned Cypress toolchain'});
  const lock=publicLock(JSON.parse(fs.readFileSync(lockFile,'utf8'))),lockHash=sha(fs.readFileSync(lockFile));
  const bin=path.join(toolDir,'node_modules/cypress/bin/cypress');
  await execute(process.execPath,[bin,'verify'],{cwd:ROOT,env,timeout:120000,label:'Verify Cypress binary'});
  server=await serve(DIST);Object.assign(env,{EZ_QA_RESULT_DIR:resultDir,EZ_QA_BASE_URL:server.url});
  await execute(process.execPath,[bin,'run','--browser','electron','--headless','--posix-exit-codes','--config-file','qa/cypress.config.cjs'],{cwd:ROOT,env,timeout:480000,label:'Real browser tests against compiled app'});
  const results=JSON.parse(fs.readFileSync(path.join(resultDir,'cypress-result.json'),'utf8'));
  const images=validateResult(results,path.join(resultDir,'screenshots'));
  insist(digestManifest(manifest(DIST))===buildDigest,'Compiled app changed during browser run');
  const report={status:'BROWSER_GATE_PASSED_VISUAL_REVIEW_REQUIRED',commit,context:process.env.CONTEXT,buildManifestSha256:buildDigest,buildFileCount:Object.keys(build).length,cypress:results,toolchainLockSha256:lockHash,screenshots:images.map(({path,...p})=>p),limitations:['Synthetic project only.','Software GPU may differ from client hardware.','Viewport emulation and synthetic touch are not a native phone test.','Canvas change and screenshots do not certify manufacturer color fidelity or structural design.']};
  // Only successful non-production previews expose synthetic evidence. No test
  // fixture, driver, credentials, local paths or full environment is published.
  if(process.env.CONTEXT==='deploy-preview'){
   fs.mkdirSync(artifactDir);for(const image of images)fs.copyFileSync(image.path,path.join(artifactDir,image.name));
   fs.writeFileSync(path.join(artifactDir,'report.json'),JSON.stringify(report,null,2)+'\n');
   fs.writeFileSync(path.join(artifactDir,'build-manifest.json'),JSON.stringify(build,null,2)+'\n');
   fs.copyFileSync(lockFile,path.join(artifactDir,'toolchain-lock.json'));
   writePreviewGallery(artifactDir,report);
   console.log('[browser-ci] Preview evidence: /__qa/review.html, report.json and '+contract.screenshots.length+' PNG screenshots');
  }
  console.log('EZ_QA_GATE_PASSED '+JSON.stringify({commit,tests:results.totalPassed,buildDigest,cypress:results.cypressVersion}));
 }finally{if(server)await server.close();await fsp.rm(work,{recursive:true,force:true});}
}
if(require.main===module)main().catch(e=>{console.error('EZ_QA_GATE_FAILED: '+e.message);process.exitCode=1;});
module.exports={serve,validateResult,manifest,digestManifest,publicLock,contract,writePreviewGallery,browserCacheRoot};
