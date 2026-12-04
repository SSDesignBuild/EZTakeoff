import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import {prepareHouseRepair,compositeHouseRepair,REPAIR_SIZE} from './houseRepairPixels';
import type {PhotoExclusion} from './housePhotoFacade';

// LaMa by Suvorov et al., g-ronimo's quantized ONNX export, both Apache-2.0.
const modelUrl='https://huggingface.co/g-ronimo/lama/resolve/386a67cedf9b8bb4fe76798c10c8d77abc0a5cc8/lama_512_int8.onnx';
const checksum='cab19978adc306622fe37ef60d4a52103b99c98141d499c2a2366a7ed1255dbe';
const worker=self as unknown as {onmessage:((e:MessageEvent<{pixels:ImageData;masks:PhotoExclusion[]}>)=>void)|null;postMessage:(m:unknown,t?:Transferable[])=>void};
worker.onmessage=async({data:{pixels,masks}})=>{
 let session:ort.InferenceSession|undefined;
 try{
  const {data,width,height}=pixels,plan=prepareHouseRepair(data,width,height,masks);
  if(!plan){worker.postMessage({result:data},[data.buffer]);return;}
  worker.postMessage({status:'Loading the object-removal model…'});
  const response=await fetch(modelUrl,{credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache'});
  if(!response.ok)throw Error('The object-removal model could not be downloaded.');
  const bytes=await response.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  if(bytes.byteLength!==62074990||hash!==checksum)throw Error('The object-removal model failed verification.');
  ort.env.wasm.numThreads=1;
  ort.env.wasm.wasmPaths={wasm:new URL(wasm,self.location.href).href};
  worker.postMessage({status:'Removing the selected object on this device…'});
  session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
  const tensor=new ort.Tensor('float32',plan.input,[1,4,REPAIR_SIZE,REPAIR_SIZE]);
  const {output}=await session.run({input:tensor});
  if(!(output.data instanceof Float32Array)||output.dims.join(',')!=='1,3,512,512')throw Error('Unexpected object-removal result.');
  const result=compositeHouseRepair(data,width,plan,output.data);
  worker.postMessage({result},[result.buffer]);
 }catch(e){worker.postMessage({error:e instanceof Error?e.message:'Object removal failed on this device.'});}
 finally{await session?.release();}
};
