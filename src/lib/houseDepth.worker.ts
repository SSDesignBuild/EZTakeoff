import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import {compactRelativeDepth,normalizePhotoPixels} from './houseDepthPixels';

const modelUrl='https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/f7421df0cc30f121782ab050d42f0a423291dcde/onnx/model_quantized.onnx';
const sha256='fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d';
const worker=self as unknown as {onmessage:((event:MessageEvent<ImageData>)=>void)|null;postMessage:(message:unknown,transfers?:Transferable[])=>void};
worker.onmessage=async ({data:image})=>{
 let session:ort.InferenceSession|undefined;
 try{
  worker.postMessage({status:'Loading the depth model…'});
  const response=await fetch(modelUrl,{credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache'});
  if(!response.ok)throw Error('The depth model could not be downloaded. Check your connection and retry.');
  const bytes=await response.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  if(bytes.byteLength!==27258801||hash!==sha256)throw Error('The model download did not pass verification.');
  ort.env.wasm.numThreads=1;
  ort.env.wasm.wasmPaths={wasm:new URL(wasm,self.location.href).href};
  session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
  worker.postMessage({status:'Estimating visible depth on this device…'});
  const input=new ort.Tensor('float32',normalizePhotoPixels(image.data),[1,3,image.height,image.width]);
  const output=await session.run({pixel_values:input});
  const prediction=output.predicted_depth;
  if(!(prediction.data instanceof Float32Array)||prediction.dims.length!==3)throw Error('Unexpected depth model response.');
  const result=compactRelativeDepth(prediction.data,prediction.dims[2],prediction.dims[1]);
  worker.postMessage({result},[result.depth.buffer]);
 }catch(e){worker.postMessage({error:e instanceof Error?e.message:'Local photo analysis failed.'});}
 finally{await session?.release();}
};
