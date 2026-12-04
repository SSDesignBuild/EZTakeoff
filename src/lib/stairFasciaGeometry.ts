/**
 * Clean straight side-fascia panel. The visible upper edge is one straight
 * stringer-parallel line, not a succession of tread/riser notches. This is
 * distinct from the structural notched stair stringer.
 * Quantity and cut scheduling remain with the takeoff, not the mesh.
 */
export interface StairSideFasciaPoint {runFt:number;riseFt:number;}
export function planStraightStairFascia(input:{
  treadDepthFt:number;treads:number;riseFt:number;heightFt:number;
  boardFaceFt?:number;destinationFt?:number;
}):StairSideFasciaPoint[] {
  const {treadDepthFt,treads,riseFt,heightFt}=input;
  const faceFt=input.boardFaceFt??1; // 12-inch manufacturer fascia stock face
  if([treadDepthFt,treads,riseFt,heightFt,faceFt].some(n=>!Number.isFinite(n))||
    treadDepthFt<=0||treads<=0||riseFt<=0||heightFt<=0||faceFt<=0)return [];
  const run=treads*treadDepthFt;
  const floorFt=input.destinationFt??0;
  // Continuous straight fascia edge sits above every tread nosing.
  // Previously it was one full rise below the corner at each step.
  const upperStart=Math.max(floorFt+.15,heightFt);
  const upperEnd=Math.max(floorFt+.15,heightFt-treads*riseFt);
  // A 12-in face is measured PERPENDICULAR to a diagonal board, not as
  // a 12-in vertical world-space box. An extra ripped lower strip may be
  // necessary to hide the structural stringer's underside (computed below).
  const slope=(upperEnd-upperStart)/run;
  const verticalDrop=faceFt*Math.sqrt(1+slope*slope);
  const lowerStart=Math.max(floorFt+.025,upperStart-verticalDrop);
  const lowerEnd=Math.max(floorFt+.025,upperEnd-verticalDrop);
  return [
    {runFt:0,riseFt:upperStart},
    {runFt:run,riseFt:upperEnd},
    {runFt:run,riseFt:lowerEnd},
    {runFt:0,riseFt:lowerStart},
  ];
}

/**
 * Actual FINISH side fascia, not a copy of the structural 2x12 stringer.
 * Top edge follows each individual tread seat and plumb riser cut, extending
 * to the selected nose. The continuous underside encloses the stringer's
 * exposed bottom line. The profile is mirrored unchanged on both stair sides.
 *
 * This is visual cut geometry; a supplier may require alternative fascia
 * joint/treatment based on board width, finished rise and board availability.
 */
export function planProfiledStairFascia(input:{
  treadDepthFt:number;treads:number;riseFt:number;heightFt:number;
  nosingFt?:number;boardFaceFt?:number;destinationFt?:number;
}):StairSideFasciaPoint[]{
 const {treadDepthFt,riseFt,heightFt}=input;
 const count=Math.round(input.treads);
 if(![treadDepthFt,riseFt,heightFt,input.treads].every(Number.isFinite)||
   treadDepthFt<=0||riseFt<=0||heightFt<=0||count<1)return [];
 const nose=Math.max(0,Math.min(.125,Number(input.nosingFt??0)));
 const floorFt=input.destinationFt??0;
 const outline:StairSideFasciaPoint[]=[];
 const upper=(step:number)=>heightFt-step*riseFt;
 outline.push({runFt:0,riseFt:upper(1)});
 for(let step=1;step<=count;step++){
  const z=step*treadDepthFt+nose;
  outline.push({runFt:z,riseFt:upper(step)});
  if(step<count)outline.push({runFt:z,riseFt:upper(step+1)});
 }
 // The finish must hide the diagonal stringer underside all the way
 // to the toe, with both sides sharing the exact same cut coordinates.
 const slope=riseFt/treadDepthFt;
 const lower0=heightFt+slope*nose-(input.boardFaceFt??1)*Math.sqrt(1+slope*slope);
 const end=Math.max(floorFt,lower0-slope*(count*treadDepthFt+nose));
 const start=Math.max(floorFt,lower0);
 outline.push({runFt:count*treadDepthFt+nose,riseFt:end});
 outline.push({runFt:0,riseFt:start});
 return outline;
}

export function planStairSideFascia(input:{
  treadDepthFt:number;treads:number;riseFt:number;heightFt:number;
  style:'profiled'|'straight';nosingFt?:number;boardFaceFt?:number;treadThicknessFt?:number;boardThicknessIn?:number;destinationFt?:number;
}):StairSideFasciaPoint[]{
 return input.style==='straight'?planStraightStairFascia(input):
  planProfiledStairFascia(input);
}

/**
 * Structural stringers share a finite 1 1/2-in thickness, and Three.js's
 * extruded/rotated 2x12 profiles project in the negative local X direction.
 * Keep BOTH outermost stringers wholly INSIDE the finished tread width;
 * finished fascia sits OUTSIDE either tread end and conceals both faces.
 * This corrects the formerly asymmetric left stringer outside the fascia.
 */
export function planStairStringerFaceStations(
  treadWidthFt:number,stringerCount:number,stringerThicknessFt=1.5/12,
):number[]{
 if(!Number.isFinite(treadWidthFt)||treadWidthFt<=stringerThicknessFt||
   !Number.isFinite(stringerCount)||stringerCount<2||
   !Number.isFinite(stringerThicknessFt)||stringerThicknessFt<=0)return [];
 const count=Math.max(2,Math.floor(stringerCount));
 const start=-treadWidthFt/2+stringerThicknessFt;
 const end=treadWidthFt/2;
 return Array.from({length:count},(_,i)=>start+(end-start)*i/(count-1));
}

export interface StairFasciaCoverage {
 main:StairSideFasciaPoint[];
 lowerRip:StairSideFasciaPoint[];
 ripMaxWidthIn:number;
 ripRunFt:number;
 boardThicknessIn:number;
 boardFaceIn:number;
 stockLengthFt:12;
}
/**
 * Source of truth for ALL stair fascia 3D and ordering. We use actual
 * 3/4 x 12 x 12-ft finish stock. A straight 12-in fascia along the nosings
 * can sit too HIGH to hide a notched 2x12 lower chord; fill the missing
 * wedge with a second, ripped strip of matching stock, rather than leave
 * structural lumber visible under the finish.
 *
 * This calculation uses the SAME structural stringer lower centerline as
 * DeckStairAssembly3D.makeStringer (with .02-ft concealment allowance).
 * Coordinates and returns are local stair run/rise feet.
 */
export function planStairFasciaCoverage(input:{
 treadDepthFt:number;treads:number;riseFt:number;heightFt:number;
 style:'profiled'|'straight';nosingFt?:number;boardFaceFt?:number;treadThicknessFt?:number;boardThicknessIn?:number;destinationFt?:number;
}):StairFasciaCoverage{
 const main=planStairSideFascia(input);
 const empty:StairFasciaCoverage={
  main,lowerRip:[],ripMaxWidthIn:0,ripRunFt:0,
  boardThicknessIn:input.boardThicknessIn??.75,boardFaceIn:(input.boardFaceFt??1)*12,stockLengthFt:12,
 };
 if(!main.length)return empty;
 const {treadDepthFt,riseFt,heightFt}=input;
 const floorFt=input.destinationFt??0;
 const slope=riseFt/treadDepthFt;
 const run=input.treads*treadDepthFt;
 const boardEnd=main[main.length-2].runFt;
 const boardLowerStart=main[main.length-1].riseFt,boardLowerEnd=main[main.length-2].riseFt;
 if(boardEnd<=0)return empty;
 // The stringer is a diagonal chord clipped at grade, not the chord
 // between its already clipped end elevations. Include the grade crossing
 // and the actual end of structural stock (the profiled nose can extend).
 const structuralStart=heightFt-(input.treadThicknessFt??1/12)-(11.25/12)*Math.hypot(1,slope);
 const desiredStart=structuralStart-.03;
 const topAt=(x:number)=>boardLowerStart+(boardLowerEnd-boardLowerStart)*x/boardEnd;
 const bottomAt=(x:number)=>Math.max(floorFt,desiredStart-slope*Math.min(x,run));
 const diff=(x:number)=>topAt(x)-bottomAt(x);
 const stations=[0,Math.max(0,Math.min(boardEnd,(desiredStart-floorFt)/slope)),Math.min(run,boardEnd),boardEnd]
  .sort((a,b)=>a-b).filter((x,i,all)=>i===0||x-all[i-1]>1e-9);
 const breaks:number[]=[stations[0]];
 for(let i=1;i<stations.length;i++){
  const a=stations[i-1],b=stations[i],da=diff(a),db=diff(b);
  if(da*db<0)breaks.push(a+(b-a)*da/(da-db));
  breaks.push(b);
 }
 const active=breaks.filter((x,i)=>diff(x)>1e-9||
  (i>0&&diff((x+breaks[i-1])/2)>1e-9)||
  (i<breaks.length-1&&diff((x+breaks[i+1])/2)>1e-9));
 if(active.length<2)return empty;
 const maxDiff=Math.max(...active.map(diff));
 if(maxDiff<=1e-8)return empty;
 const from=active[0],to=active[active.length-1];
 const corners=[...active.map(x=>({runFt:x,riseFt:topAt(x)})),
  ...active.slice().reverse().map(x=>({runFt:x,riseFt:Math.min(topAt(x),bottomAt(x))}))]
  .filter((point,i,all)=>i===0||Math.hypot(point.runFt-all[i-1].runFt,point.riseFt-all[i-1].riseFt)>1e-9);
 if(corners.length>2&&Math.hypot(corners[0].runFt-corners[corners.length-1].runFt,corners[0].riseFt-corners[corners.length-1].riseFt)<1e-9)corners.pop();
 return {...empty,lowerRip:corners,ripRunFt:to-from,ripMaxWidthIn:maxDiff*12};
}
