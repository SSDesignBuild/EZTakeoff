import {inchToFoot,RENAISSANCE_INSULATED_ROOF,RENAISSANCE_TRUSS,type RenaissanceFramePlan,type RenaissanceExtrusionProfile} from './renaissanceManufacturer';
type Point3=[number,number,number];
/** Shared proposal for ridge-to-eave Classico trusses. The supplied 2x6
 * envelope is measured; actual ridge/eave connection schedules remain
 * manufacturer review items. Roof centerline convention remains unchanged. */
export function planRenaissanceGableTrusses(plan:RenaissanceFramePlan,profile:RenaissanceExtrusionProfile,centerX:number,rearZ:number,frameLeft:number,frameRight:number){
 if(!plan.gable||plan.family!=='Classico')return [];
 const half=plan.roofWidthFt/2,rise=plan.ridgeTopFt-plan.backTopFt;
 const ridgeHalf=inchToFoot(profile.headerDepthIn)/2;
 const h=inchToFoot(RENAISSANCE_TRUSS.outsideHeightIn),panelHalf=inchToFoot(RENAISSANCE_INSULATED_ROOF.defaultThicknessIn)/2;
 if(half<=ridgeHalf||half<=0)return [];
 const slope=rise/half,under=(x:number)=>plan.frontTopFt+rise-Math.abs(x-centerX)*slope-panelHalf*Math.hypot(1,slope);
 return plan.gableTrussStationsFt.flatMap((station,index)=>[-1,1].map(side=>{
  const x0=centerX+side*ridgeHalf,x1=centerX+side*half,z=rearZ+station;
  const rear:Point3=[x0,under(x0)-h/2,z],nose:Point3=[x1,under(x1)-h/2,z];
  const eaveX=side<0?frameLeft:frameRight;
  const availableTailFt=Math.max(0,Math.abs(x1-centerX)-Math.abs(eaveX-centerX)-ridgeHalf);
  return {id:`GC-${index+1}-${side<0?'L':'R'}`,rear,nose,availableTailFt,lengthFt:Math.hypot(x1-x0,nose[1]-rear[1]),stationFt:station};
 }));
}
