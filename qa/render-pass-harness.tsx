import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ClientPresentation} from '../src/components/ClientPresentation';
import {makeConsultationProject} from '../src/lib/consultationProject';
import {photoHash} from '../src/lib/consultationPhoto';
import type {ClientRenderManifest} from '../src/lib/clientRenderManifest';
import type {ClientRenderPassArtifacts} from '../src/lib/clientRenderPasses';
import '../src/styles/global.css';
import '../src/styles/signature-workspace.css';
import '../src/styles/reference-workspace.css';

// Local manual browser QA only. The photograph is drawn here and never leaves
// this browser. This HTML is not a Vite production entry point.
async function synthetic(){
 const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=675;
 const ctx=canvas.getContext('2d')!;
 const sky=ctx.createLinearGradient(0,0,0,675);sky.addColorStop(0,'#93b5d2');sky.addColorStop(1,'#f0e6cb');
 ctx.fillStyle=sky;ctx.fillRect(0,0,1200,675);
 ctx.fillStyle='#47744b';ctx.fillRect(0,475,1200,200);
 ctx.fillStyle='#38434b';ctx.beginPath();ctx.moveTo(70,230);ctx.lineTo(600,100);ctx.lineTo(1130,230);ctx.closePath();ctx.fill();
 ctx.fillStyle='#d0d0cc';ctx.fillRect(120,230,960,260);
 ctx.fillStyle='#eae8de';ctx.fillRect(560,306,80,184);
 ctx.fillStyle='#6c94aa';ctx.fillRect(240,290,175,120);ctx.fillRect(770,290,175,120);
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Synthetic photo failed')),'image/png'));
 const url=URL.createObjectURL(blob),digest=await photoHash(blob);
 const project=makeConsultationProject('synthetic-render-pass-qa');
 const values={...project.values,deckShape:JSON.stringify([{x:0,y:0},{x:18,y:0},{x:18,y:12},{x:0,y:12}]),
  deckHeight:4,stairCount:0,housePhotoModel:JSON.stringify({version:1,photoDigest:digest,photoAspect:1200/675,
   edge:0,width:18,height:9,depth:12,peak:.5,rise:2,roof:'ridge-parallel',siding:'#d0d0cc',
   sections:[{end:1,keep:true}],openings:[],exclusions:[],
   quad:[{x:.1,y:.34},{x:.9,y:.34},{x:.9,y:.73},{x:.1,y:.73}]})};
 return {url,project:{...project,title:'Synthetic render-pass QA',photoPresent:true,values}};
}
function Harness({fixture}:{fixture:Awaited<ReturnType<typeof synthetic>>}){
 const [open,setOpen]=useState(true),[result,setResult]=useState<{manifest:ClientRenderManifest;passes:ClientRenderPassArtifacts|null;maskUrl:string;depthUrl:string}|null>(null);
 return <><h1>Local construction pass QA</h1>
  <p>Generated house photograph. Save the image in the presentation, then close it to inspect the pass previews.</p>
  {open&&<ClientPresentation project={fixture.project} photoUrl={fixture.url} onClose={()=>setOpen(false)}
   onRenderManifest={(manifest,_png,passes)=>{
    setResult({manifest,passes,maskUrl:passes?URL.createObjectURL(passes.constructionMask):'',
     depthUrl:passes?URL.createObjectURL(passes.constructionDepth):''});
   }}/>}
  <p id="pass-status" role="status">{result?`${result.manifest.renderPasses.segmentation.status} mask; ${result.manifest.renderPasses.depth.status} depth; mask ${result.passes?.constructionMask.size??0} bytes; depth ${result.passes?.constructionDepth.size??0} bytes`:'No capture yet'}</p>
  {result?.passes&&<div style={{display:'flex',gap:16,flexWrap:'wrap'}}>
   <figure><img id="pass-mask" src={result.maskUrl} style={{width:450,maxWidth:'95vw'}}/><figcaption>Construction mask</figcaption></figure>
   <figure><img id="pass-depth" src={result.depthUrl} style={{width:450,maxWidth:'95vw'}}/><figcaption>Packed camera depth</figcaption></figure>
  </div>}
 </>;
}
synthetic().then(fixture=>createRoot(document.getElementById('root')!).render(<Harness fixture={fixture}/>),error=>{
 document.getElementById('root')!.textContent=String(error);
});
