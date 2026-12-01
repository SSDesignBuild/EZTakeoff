/** Board-local mapping: miters do not reset UVs in world coordinates. */
export function longitudinalBoardUV(point:readonly [number,number],corners:readonly (readonly [number,number])[],offset=0):[number,number]{
 const [a,b,,d]=corners,dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)||1;
 const ux=dx/length,uy=dy/length,nx=-uy,ny=ux;
 const w=(d[0]-a[0])*nx+(d[1]-a[1])*ny||1;
 return [offset+((point[0]-a[0])*ux+(point[1]-a[1])*uy)/20,((point[0]-a[0])*nx+(point[1]-a[1])*ny)/w];
}
/** Deterministic source crop sequence. Alternating phases prevent a whole
 * square sample from repeating along a long mitered board. */
export function grainCropPhase(index:number):number{return ((index*0.61803398875+.173)%1+1)%1;}
