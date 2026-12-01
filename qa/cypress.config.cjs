'use strict';
const fs=require('node:fs'),path=require('node:path');
const contract=require('./contract.cjs');
const resultDir=process.env.EZ_QA_RESULT_DIR;
if(!resultDir || !path.isAbsolute(resultDir) || !/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.EZ_QA_BASE_URL||'')) throw Error('Run the isolated browser gate, not an arbitrary website.');
module.exports={
  video:false,screenshotOnRunFailure:true,trashAssetsBeforeRuns:true,
  screenshotsFolder:path.join(resultDir,'screenshots'),downloadsFolder:path.join(resultDir,'downloads'),
  viewportWidth:1440,viewportHeight:950,defaultCommandTimeout:20000,pageLoadTimeout:45000,requestTimeout:15000,retries:0,
  e2e:{baseUrl:process.env.EZ_QA_BASE_URL,specPattern:'qa/e2e/*.cy.cjs',supportFile:false,testIsolation:true,
    setupNodeEvents(on,config){
      on('before:browser:launch',(browser,opts)=>{
        // Actual browser on Netlify, not the managed ChatGPT browser. Software GPU for CI.
        if(browser.name==='electron'&&browser.isHeadless){opts.preferences.width=1920;opts.preferences.height=1200;}
        if(browser.family==='chromium'&&browser.name!=='electron') opts.args.push('--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader');
        return opts;
      });
      on('after:run',r=>{
        const tests=(r?.runs||[]).flatMap(run=>(run.tests||[]).map(t=>({name:t.title?.at(-1),state:t.state})));
        // Intentionally do not serialize Cypress config, env, command lines or credentials.
        const clean={cypressVersion:r?.cypressVersion,browserName:r?.browserName,browserVersion:r?.browserVersion,totalTests:r?.totalTests,totalPassed:r?.totalPassed,totalFailed:r?.totalFailed,totalPending:r?.totalPending,totalSkipped:r?.totalSkipped,tests};
        fs.writeFileSync(path.join(resultDir,'cypress-result.json'),JSON.stringify(clean,null,2)+'\n');
        console.log('EZ_QA_TEST_RESULT '+JSON.stringify(clean));
      });
      return config;
    }
  }
};
