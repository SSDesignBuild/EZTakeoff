import type { P2 } from './Primitives';
import type { ScreenDoorWall } from '../../lib/pcaScreenDoorGeometry';
import { Block } from './Primitives';
import { RenaissanceShadeTube } from './RenaissanceExtrusions';
import {
  planRenaissancePrivacyInfill,planTcAluminumSlatPrivacy,planWoodSlatPrivacy,
  PRIVACY_RECEIVER_OUTSIDE_IN,PRIVACY_RECEIVER_DEPTH_IN,PRIVACY_RECEIVER_WALL_IN,
  PRIVACY_SPACER_HEIGHT_IN,PRIVACY_SPACER_DEPTH_IN,type PrivacyWallClearGapIn,
} from '../../lib/renaissancePrivacyWallGeometry';

/** Measured 2026 Renaissance privacy assembly, *not* a structural takeoff. */
export function RenaissancePrivacyWall3D({id,from,to,bottom,topFrom,topTo,gapIn,color}:{
  id:ScreenDoorWall;from:P2;to:P2;
  bottom:number;topFrom:number;topTo:number;
  gapIn:PrivacyWallClearGapIn;color:string;
}){
  const dx=to[0]-from[0],dz=to[1]-from[1];
  // Upper horizontal tube must remain below BOTH ends of a sloping soffit.
  // Do not fill an unapproved triangular roof-to-wall opening with fake tubes.
  const infill=planRenaissancePrivacyInfill({from,to,bottom,topFrom,topTo},gapIn);
  if(!infill)return null;
  const {length,height,courses:tubes,setback}=infill;
  const ux=dx/length,uz=dz/length;
  const angle=-Math.atan2(dz,dx);
  const receiverWidth=PRIVACY_RECEIVER_OUTSIDE_IN/12;
  const receiverDepth=PRIVACY_RECEIVER_DEPTH_IN/12;
  const wall=PRIVACY_RECEIVER_WALL_IN/12;
  const at=(distance:number):P2=>[from[0]+ux*distance,from[1]+uz*distance];
  const receivers=[{p:from,inward:1},{p:to,inward:-1}];
  return <group name={'renaissance-privacy-wall-'+id+'-'+gapIn+'in-clear-gap'}>
    {receivers.map(({p,inward},i)=><group key={'receiver-'+i}
      name="vertical-U-channel-with-two-lips"
      position={[p[0],bottom+height/2,p[1]]} rotation={[0,angle,0]}>
      {/* Receiver channel: 2.100-in outside around the 2-in tube; 1.500-in
          engagement and 0.045-in metal, not a solid blocking rectangle. */}
      <Block position={[0,0,0]} size={[wall,height,receiverWidth]}
        color={color} metalness={.46}/>
      {[-1,1].map(face=><Block key={'receiver-lip-'+face}
        position={[inward*(receiverDepth/2),0,face*(receiverWidth/2-wall/2)]}
        size={[receiverDepth,height,wall]} color={color} metalness={.46}/>)}
    </group>)}
    {tubes.map((course,i)=>{
      const y=bottom+course.centerAboveBaseFt;
      const left=at(setback),right=at(length-setback);
      const spacerLeft=at(setback+.045),spacerRight=at(length-setback-.045);
      return <group key={'shade-course-'+i}>
        <RenaissanceShadeTube from={[left[0],y,left[1]]}
          to={[right[0],y,right[1]]} color={color}/>
        {/* 2 x 4 x 5/16-in manufacturer spacer/receiver detail. Screws
            are manufacturer indicated, but no quantity/BOM is asserted. */}
        {[spacerLeft,spacerRight].map((point,index)=><group
          key={'shade-spacer-'+index}
          position={[point[0],y,point[1]]} rotation={[0,angle,0]}>
          <Block position={[0,0,0]}
            size={[PRIVACY_SPACER_DEPTH_IN/12,PRIVACY_SPACER_HEIGHT_IN/12,
              PRIVACY_RECEIVER_OUTSIDE_IN/12]}
            color={color} metalness={.4}/>
        </group>)}
      </group>;
    })}
  </group>;
}

export function WoodSlatPrivacy3D({run,deckY,gapIn,extent,postSize,bayFt}:{run:Parameters<typeof planWoodSlatPrivacy>[0];deckY:number;gapIn:PrivacyWallClearGapIn;extent?:Parameters<typeof planWoodSlatPrivacy>[3];postSize?:'4x4'|'6x6';bayFt?:number}){
 const p=planWoodSlatPrivacy(run,deckY,gapIn,extent,postSize,bayFt);if(!p)return null;const angle=-Math.atan2(run.to[1]-run.from[1],run.to[0]-run.from[0]);
 return <group name="wood-slat-privacy-dimensional-review">{p.posts.map(s=><group key={s.id} position={[s.point[0],deckY+s.heightFt/2,s.point[1]]} rotation={[0,angle,0]}><Block position={[0,0,0]} size={[p.widthFt,s.heightFt,p.widthFt]} color="#b39369"/></group>)}{p.slats.map(s=><group key={s.id} position={[(s.from[0]+s.to[0])/2,s.centerY,(s.from[1]+s.to[1])/2]} rotation={[0,angle,0]}><Block position={[0,0,0]} size={[s.lengthFt,p.faceFt,p.thicknessFt]} color="#ba9b76"/></group>)}</group>;
}

/** Distinct horizontal 1x5 slat silhouette; no unverified T&C stock or anchor BOM. */
export function TcAluminumSlatPrivacy3D({id,from,to,bottom,topFrom,topTo,gapIn,color}:{
 id:ScreenDoorWall;from:P2;to:P2;bottom:number;topFrom:number;topTo:number;
 gapIn:2|4|6;color:string;
}){
 const layout=planTcAluminumSlatPrivacy({from,to,bottom,topFrom,topTo},gapIn);
 if(!layout)return null;
 const angle=-Math.atan2(to[1]-from[1],to[0]-from[0]);
 return <group name={'tc-aluminum-1x5-privacy-'+id}>
  {layout.courses.map((y,index)=><group key={index}
    position={[(from[0]+to[0])/2,y,(from[1]+to[1])/2]} rotation={[0,angle,0]}>
    <Block position={[0,0,0]} size={[layout.length,layout.faceFt,layout.depthFt]}
      color={color} metalness={.18} roughness={.5}/>
  </group>)}
 </group>;
}
