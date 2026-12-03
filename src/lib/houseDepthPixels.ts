// Depth Anything V2 Small uses ImageNet channel means and a 14-pixel patch size.
export function modelInputSize(width:number,height:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw Error('The photo has invalid dimensions.');
 const scale=518/Math.max(width,height);
 return {width:Math.max(14,14*Math.round(width*scale/14)),height:Math.max(14,14*Math.round(height*scale/14))};
}
export function normalizePhotoPixels(rgba:Uint8ClampedArray){
 const count=rgba.length/4,planes=new Float32Array(count*3);
 const mean=[.485,.456,.406],std=[.229,.224,.225];
 for(let i=0;i<count;i++)for(let c=0;c<3;c++)planes[c*count+i]=(rgba[i*4+c]/255-mean[c])/std[c];
 return planes;
}
export function compactRelativeDepth(values:Float32Array,width:number,height:number){
 if(width<2||height<2||values.length!==width*height)throw Error('Unexpected depth model output.');
 const scale=Math.min(1,192/Math.max(width,height));
 const w=Math.max(2,Math.round(width*scale)),h=Math.max(2,Math.round(height*scale));
 const reduced=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const value=values[Math.round(y*(height-1)/(h-1))*width+Math.round(x*(width-1)/(w-1))];
  if(!Number.isFinite(value))throw Error('The image produced invalid depth.');
  reduced[y*w+x]=value;
 }
 const sorted=reduced.slice().sort(),low=sorted[Math.floor(sorted.length*.01)],high=sorted[Math.floor(sorted.length*.99)];
 if(high-low<1e-6)throw Error('The model could not distinguish depth in this photo.');
 return {width:w,height:h,depth:Uint8Array.from(reduced,v=>Math.round(255*Math.min(1,Math.max(0,(v-low)/(high-low)))))};
}
