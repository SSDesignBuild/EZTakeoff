import { skirtGateProductSpec } from './skirtingGateHardware';
import type { DeckEdgeSegment, MaterialItem } from './types';
import { planSkirtingGateFace } from './skirtingGateFace';
import { supportedFinishCoursePieces,MAX_FINISH_CUT_FT } from './finishStockGeometry';
import { physicalPerimeterSkirt,skirtFastenerSummary,SKIRT_FRAME_DEPTH_FT,type SkirtPhysicalMember,type SkirtCutPlacement } from './skirtingPhysicalLayout';
import { resolveBoardDimensions } from './deckProductDimensions';

export type SkirtCut = { id: string; edgeIndex: number; material: 'finish' | '2x4' | '2x6' | '2x8' | '2x10' | '2x12'; lengthFt: number; location: string;placement?:SkirtCutPlacement };
export type SkirtOpening = {
  edgeIndex: number; offset: number; width: number;
  kind: 'opening' | 'removable' | 'hinged-gate';
  /** Actual leaf height, measured from the bottom of the access opening. Legacy full-height gates omit this. */
  heightFt?: number;
};
export type SkirtGrade = { edgeIndex: number; startFt: number; endFt: number };
export type SkirtVertical = { station: number; heightFt: number; role: 'stud' | 'jamb' | 'finish' };
export type SkirtCourse = { row: number; start: number; end: number; depthFt: number };
export type SkirtSide = {
  kind?: 'deck' | 'stair'; label?: string;
  edgeIndex: number; lengthFt: number; startHeightFt: number; endHeightFt: number;
  openings: SkirtOpening[]; verticals: SkirtVertical[]; finish: SkirtVertical[];
  courses: SkirtCourse[]; topRails: { start: number; end: number }[];
  bottomRails: { start: number; end: number }[];
  finishCuts: SkirtCut[]; framingCuts: SkirtCut[];
  physicalMembers?:SkirtPhysicalMember[];
  frameStartFt?:number;frameEndFt?:number;
  frameCornerNeedsReview?:boolean;
};
export type CutStock = { stockLengthFt: number; cuts: SkirtCut[]; remainderIn: number };
export type SkirtPlan = {
  enabled: boolean; sides: SkirtSide[]; materials: MaterialItem[]; cuts: SkirtCut[];
  finishStock: CutStock[]; frameStock: CutStock[]; issues: string[]; notes: string[];
  frameScrews: number; finishNails: number; finishScrews: number;
  options: { material: string; finishColor: string; orientation: 'vertical' | 'horizontal'; revealIn: number; gapIn: number; faceIn: number; kerfIn: number; trimIn: number };
};

type Inputs = Record<string, string | number | boolean>;
const num = (v: unknown, fallback: number) => v === '' || v === undefined ? fallback : Number(v);
const p3 = (n: number) => Math.round(n * 1000) / 1000;
const parseJson = (v: unknown): unknown => { try { return JSON.parse(String(v)); } catch { return null; } };
const uniq = (v: number[]) => Array.from(new Set(v.map((x) => Math.round(x * 1200) / 1200))).sort((a,b)=>a-b);
const subtractIntervals = (end: number, openings: { offset: number; width: number }[]) => {
  let result: {start:number;end:number}[] = [{start:0,end}];
  for (const cut of openings) result = result.flatMap((r) => {
    const low=Math.max(r.start,cut.offset), high=Math.min(r.end,cut.offset+cut.width);
    return high<=low ? [r] : [{start:r.start,end:low},{start:high,end:r.end}].filter((item)=>item.end-item.start>0.001);
  });
  return result;
};
export function packSkirtCuts(cuts: SkirtCut[], lengthsFt: number[], kerfIn = 0.125, trimIn = 0.25) {
  const issues: string[] = [];
  const valid=[...new Set(lengthsFt)].filter((length)=>Number.isFinite(length)&&length>0).sort((a,b)=>a-b);
  const sorted=[...cuts].sort((a,b)=>b.lengthFt-a.lengthFt);
  for(const cut of sorted){
    if(!(cut.lengthFt>0)||!Number.isFinite(cut.lengthFt))issues.push('Invalid cut length: '+cut.id);
    else if(!valid.some((length)=>length*12-trimIn+0.000001 >= cut.lengthFt*12+kerfIn))
      issues.push('No available continuous stock length for '+cut.id+' ('+p3(cut.lengthFt)+' ft)');
  }
  if(issues.length)return {stock:[] as CutStock[],issues};
  if(!sorted.length)return {stock:[] as CutStock[],issues};
  const consume=(bin:CutStock,cut:SkirtCut)=>{
    bin.cuts.push(cut);
    bin.remainderIn=bin.remainderIn-cut.lengthFt*12-kerfIn;
  };
  const plans: CutStock[][]=[];
  // Evaluate every available single-length purchasing option. This prevents
  // local greedy choices from buying 2 x 8 ft when a single 10 ft satisfies 3 x 3 ft cuts.
  for(const length of valid){
    if(sorted.some((cut)=>cut.lengthFt*12+kerfIn>length*12-trimIn+0.000001))continue;
    const plan:CutStock[]=[];
    for(const cut of sorted){
      let bin=plan.filter((candidate)=>candidate.remainderIn+0.000001>=cut.lengthFt*12+kerfIn)
        .sort((a,b)=>a.remainderIn-b.remainderIn)[0];
      if(!bin){bin={stockLengthFt:length,cuts:[],remainderIn:length*12-trimIn};plan.push(bin);}
      consume(bin,cut);
    }
    plans.push(plan);
  }
  // Also evaluate a mixed-length first-fit baseline. Uniform stock isn't
  // always optimal; compatible cuts can share longer offcuts.
  const mixed:CutStock[]=[];
  for(const cut of sorted){
    const needed=cut.lengthFt*12+kerfIn;
    let bin=mixed.filter((candidate)=>candidate.remainderIn+0.000001>=needed)
      .sort((a,b)=>a.remainderIn-b.remainderIn)[0];
    if(!bin){
      const length=valid.find((l)=>l*12-trimIn+0.000001>=needed)!;
      bin={stockLengthFt:length,cuts:[],remainderIn:length*12-trimIn};
      mixed.push(bin);
    }
    consume(bin,cut);
  }
  plans.push(mixed);
  // Objective: minimum total purchased linear length, then fewest stock pieces,
  // then least wasted offcut. This is deterministic; full global bin-packing
  // optimality for arbitrary large mixed lengths is not claimed.
  plans.sort((left,right)=>{
    const footage=(items:CutStock[])=>items.reduce((sum,item)=>sum+item.stockLengthFt,0);
    const diff=footage(left)-footage(right);
    return Math.abs(diff)>0.0001?diff:left.length-right.length ||
      left.reduce((sum,item)=>sum+item.remainderIn,0)-right.reduce((sum,item)=>sum+item.remainderIn,0);
  });
  return {stock:plans[0],issues};
}

export function buildDeckSkirting(
  edges: DeckEdgeSegment[], exposed: DeckEdgeSegment[], deckHeightFt: number,
  rimDepthIn: number, inputs: Inputs, prefix = ''
): SkirtPlan {
  const key=(name:string)=>prefix ? prefix+name.charAt(0).toUpperCase()+name.slice(1) : name;
  const tierId=prefix?'L':'M';
  const category=prefix?'Lower deck skirting':'Deck skirting';
  const enabled=inputs[key('skirtingEnabled')]===true || String(inputs[key('skirtingEnabled')])==='true';
  const material=String(inputs[key('skirtingMaterial')] ?? 'kdat');
  const orientation: 'horizontal' | 'vertical'=inputs[key('skirtingOrientation')]==='horizontal' ? 'horizontal' : 'vertical';
  const finishColor=String(inputs[key('skirtingColor')] ?? 'Natural / stain-ready');
  const faceIn=num(inputs[key('skirtingFaceIn')],material==='kdat'?4.5:5.5);
  const revealIn=num(inputs[key('skirtingRevealIn')],1);
  const gapIn=num(inputs[key('skirtingGapIn')],0.25);
  const kerfIn=num(inputs[key('skirtingKerfIn')],0.125);
  const trimIn=num(inputs[key('skirtingTrimIn')],0.25);
  const opts={material,orientation,finishColor,revealIn,gapIn,faceIn,kerfIn,trimIn};
  const empty:SkirtPlan={enabled,sides:[],materials:[],cuts:[],finishStock:[],frameStock:[],issues:[],notes:[],frameScrews:0,finishNails:0,finishScrews:0,options:opts};
  if(!enabled) return empty;
  const issues:string[]=[],notes:string[]=[];
  if(!['kdat','composite','pvc','lattice-wood','lattice-vinyl'].includes(material)) issues.push('Choose a supported skirting material.');
  if(!material.startsWith('lattice-')&&(![faceIn,gapIn,revealIn,kerfIn,trimIn].every(Number.isFinite) || faceIn<=0 || gapIn<0 || gapIn>2 || revealIn<0 || kerfIn<0 || trimIn<0)) {
    issues.push('Invalid skirting board face, spacing, kerf or trimming allowance.'); return {...empty,issues};
  }
  const selections=parseJson(inputs[key('skirtingEdges')]);
  const selected=Array.isArray(selections)?selections.map(Number).filter(Number.isInteger):[];
  if(selected.length===0) issues.push('Select at least one side to receive skirting.');
  const groundRaw=parseJson(inputs[key('skirtingGrades')]);
  const gradeValues=Array.isArray(groundRaw)?groundRaw as SkirtGrade[]:[];
  const openingRaw=parseJson(inputs[key('skirtingOpenings')]);
  const openValues=Array.isArray(openingRaw)?openingRaw as SkirtOpening[]:[];
  const allowed=new Set(exposed.map((edge)=>edge.index));
  const customLower=prefix&&(inputs.lowerUseCustomSettings===true||inputs.lowerUseCustomSettings==='true');
  const boardKey=(name:string)=>customLower?key(name):name;
  const board=resolveBoardDimensions(inputs[boardKey('deckingMaterial')]??inputs.deckingMaterial,{
    faceIn:Number(inputs[boardKey('deckBoardFaceIn')]??inputs.deckBoardFaceIn),
    thicknessIn:Number(inputs[boardKey('deckBoardThicknessIn')]??inputs.deckBoardThicknessIn)});
  const topElevation=deckHeightFt-(rimDepthIn+board.thicknessIn)/12;
  const defaultHeight=Math.max(0,topElevation);
  // Lattice is a measured installed finish, not a board-and-2x4 cut schedule.
  // Keep its real side/grade/opening geometry for the 3D view and Estimator
  // quantity, while leaving manufacturer panel stock and supports unasserted.
  if(material==='lattice-wood'||material==='lattice-vinyl'){
    const latticeSides:SkirtSide[]=[];
    for(const edgeIndex of [...new Set(selected)]){
      const edge=edges.find(item=>item.index===edgeIndex);
      if(!edge||!allowed.has(edgeIndex)){issues.push('Skirting edge '+(edgeIndex+1)+' is unavailable or touches the house.');continue;}
      const length=edge.length;
      if(!(length>0)){issues.push('Skirting side has zero length.');continue;}
      const grade=gradeValues.find(item=>Number(item.edgeIndex)===edgeIndex);
      const startHeightFt=grade?num(grade.startFt,NaN):defaultHeight;
      const endHeightFt=grade?num(grade.endFt,NaN):defaultHeight;
      if(!Number.isFinite(startHeightFt)||!Number.isFinite(endHeightFt)||startHeightFt<=0||endHeightFt<=0||startHeightFt>30||endHeightFt>30){
        issues.push('Side '+(edgeIndex+1)+': enter positive, measured grade heights under the rim.');continue;
      }
      const openings=openValues.filter(item=>Number(item.edgeIndex)===edgeIndex).map(item=>({
        edgeIndex,offset:Number(item.offset),width:Number(item.width),
        kind:item.kind==='removable'?'removable' as const:item.kind==='hinged-gate'?'hinged-gate' as const:'opening' as const,
        heightFt:item.heightFt===undefined?undefined:Number(item.heightFt),
      })).sort((a,b)=>a.offset-b.offset);
      for(let i=0;i<openings.length;i++){
        const opening=openings[i];
        if(!Number.isFinite(opening.offset)||!Number.isFinite(opening.width)||opening.width<=0||opening.offset<0||opening.offset+opening.width>length+.00001||i>0&&opening.offset<openings[i-1].offset+openings[i-1].width-.00001)
          issues.push('Side '+(edgeIndex+1)+': lattice access openings overlap or leave the side.');
        if(opening.kind!=='opening')issues.push('Side '+(edgeIndex+1)+': lattice gate or removable panel requires a separately approved assembly; use an open access opening for measured pricing.');
      }
      latticeSides.push({edgeIndex,lengthFt:length,startHeightFt,endHeightFt,openings,
        verticals:[],finish:[],courses:[],topRails:[],bottomRails:[],finishCuts:[],framingCuts:[]});
    }
    if(inputs[key('skirtingStairsEnabled')]===true||String(inputs[key('skirtingStairsEnabled')])==='true')
      issues.push('Lattice stair skirting requires a separately approved layout and installed service.');
    if(inputs[key('skirtingGradeConfirmed')]!==true&&inputs[key('skirtingGradeConfirmed')]!=='true')
      notes.push('Confirm grade heights and lattice panel/support specifications before supplier ordering.');
    return {...empty,sides:latticeSides,issues,notes};
  }
  const sides:SkirtSide[]=[];
  for(const edgeIndex of [...new Set(selected)]) {
    const edge=edges.find((e)=>e.index===edgeIndex);
    if(!edge || !allowed.has(edgeIndex)){issues.push('Skirting edge '+(edgeIndex+1)+' is unavailable or touches the house.');continue;}
    const length=edge.length;
    if(!(length>0)){issues.push('Skirting side has zero length.');continue;}
    const grade=gradeValues.find((item)=>Number(item.edgeIndex)===edgeIndex);
    const startHeightFt=grade?num(grade.startFt,NaN):defaultHeight;
    const endHeightFt=grade?num(grade.endFt,NaN):defaultHeight;
    if(!Number.isFinite(startHeightFt)||!Number.isFinite(endHeightFt)||startHeightFt<=0||endHeightFt<=0||startHeightFt>30||endHeightFt>30){
      issues.push('Side '+(edgeIndex+1)+': enter positive, measured grade heights under the rim.');continue;
    }
    const at=(station:number)=>startHeightFt+(endHeightFt-startHeightFt)*(station/length);
    const openings=openValues.filter((item)=>Number(item.edgeIndex)===edgeIndex)
      .map((item)=>({edgeIndex,offset:Number(item.offset),width:Number(item.width),
        kind:item.kind==='removable'?'removable' as const:
          item.kind==='hinged-gate'?'hinged-gate' as const:'opening' as const,
        heightFt:item.heightFt===undefined||item.heightFt===null?undefined:Number(item.heightFt)}))
      .sort((a,b)=>a.offset-b.offset);
    for(let i=0;i<openings.length;i++){
      const o=openings[i];
      if(!Number.isFinite(o.offset)||!Number.isFinite(o.width)||o.width<=0||o.offset<0||o.offset+o.width>length+0.00001 || (i>0&&o.offset<openings[i-1].offset+openings[i-1].width-0.00001))
        issues.push('Side '+(edgeIndex+1)+': access openings overlap or leave the side.');
      if(o.kind==='removable') issues.push('Side '+(edgeIndex+1)+': legacy removable panel requires conversion to a hinged gate or open access before ordering.');
      if(o.kind==='hinged-gate'&&o.heightFt!==undefined){
        const maxHeight=Math.min(at(o.offset),at(o.offset+o.width))-.18;
        if(!Number.isFinite(o.heightFt)||o.heightFt<.5||o.heightFt>maxHeight+.00001)
          issues.push('Side '+(edgeIndex+1)+': skirting gate height must be at least 0.5 ft and fit the measured grade envelope ('+p3(maxHeight)+' ft max).');
      }
    }
    const clippedOpenings=openings.filter((o)=>Number.isFinite(o.offset)&&Number.isFinite(o.width)&&o.width>0&&o.offset>=0&&o.offset+o.width<=length+0.00001);
    const exclude=clippedOpenings; // Both access openings and removable doors have separate finish/framing assemblies.
    const spans=subtractIntervals(length,exclude);
    const topRails=[{start:0,end:length}];
    const bottomRails=spans;
    // Maintain S&S standard: vertical 2x4 framing at 24 inches on center plus every jamb/corner.
    const rawStuds=uniq([...Array.from({length:Math.floor(length/2)+1},(_,i)=>i*2),length,
      ...exclude.flatMap((o)=>[o.offset,o.offset+o.width])]);
    const verticals:SkirtVertical[]=rawStuds.filter((x)=>!exclude.some((o)=>
      (x>o.offset+0.001&&x<o.offset+o.width-0.001)||
      [o.offset,o.offset+o.width].some(jamb=>Math.abs(x-jamb)>.001&&Math.abs(x-jamb)<1.5/12+.001)))
      .map((station)=>({station,heightFt:p3(at(station)),role:exclude.some((o)=>Math.abs(station-o.offset)<0.001||Math.abs(station-o.offset-o.width)<0.001)?'jamb' as const:'stud' as const}));
    const finish:SkirtVertical[]=[], courses:SkirtCourse[]=[];
    const finishCuts:SkirtCut[]=[],framingCuts:SkirtCut[]=[];
    const addCut=(material:'finish'|'2x4',lengthFt:number,location:string,placement?:SkirtCutPlacement)=>{
      if(lengthFt<=0.001)return;
      const arr=material==='finish'?finishCuts:framingCuts;
      arr.push({id:tierId+'SK'+(edgeIndex+1)+'-'+material.toUpperCase()+'-'+(arr.length+1),edgeIndex,material,lengthFt:p3(lengthFt),location,placement});
    };
    // Split long continuous framing over 24-inch stud stations. A framing
    // joint is supported by a stud; a finish board is never silently spliced.
    const cutContinuousRail=(start:number,end:number,label:string)=>{
      let from=start;
      while(end-from>0.001){
        const maxLength=16; // leave room for trimming and saw kerf from 20 ft stock
        if(end-from<=maxLength){ addCut('2x4',end-from,label+' from '+p3(from)+' to '+p3(end)+' ft',
          {role:label.includes('top rail')?'top-rail':'bottom-rail',startFt:from,endFt:end});break; }
        const stud=rawStuds.filter((x)=>x>from+1&&x<=Math.min(end,from+maxLength)).sort((a,b)=>b-a)[0];
        if(stud===undefined){issues.push('Side '+(edgeIndex+1)+': no stud supports a long horizontal 2x4 joint.');break;}
        addCut('2x4',stud-from,label+' from '+p3(from)+' to '+p3(stud)+' ft (splice over stud)',
          {role:label.includes('top rail')?'top-rail':'bottom-rail',startFt:from,endFt:stud});
        from=stud;
      }
    };
    topRails.forEach((r)=>cutContinuousRail(r.start,r.end,'side '+(edgeIndex+1)+' top rail'));
    bottomRails.forEach((r)=>cutContinuousRail(r.start,r.end,'side '+(edgeIndex+1)+' ground-contact bottom rail'));
    verticals.forEach((p)=>addCut('2x4',p.heightFt,'side '+(edgeIndex+1)+' vertical '+p.role+' at '+p3(p.station)+' ft',
      {role:'stud',stationFt:p.station}));
    // A hinged skirting gate needs its own complete leaf framing and finish;
    // the opening-only schedule previously omitted the gate panel entirely.
    clippedOpenings.filter(o=>o.kind==='hinged-gate').forEach(o=>{
      const openingIndex=clippedOpenings.indexOf(o);
      const maxLeaf=Math.max(.3,Math.min(at(o.offset),at(o.offset+o.width))-.18);
      const leafHeight=Math.max(.3,Math.min(maxLeaf,o.heightFt??maxLeaf));
      // Use the smallest measured grade at either jamb, consistently with the
      // 3D bottom clearance. A sloped side must not produce phantom upper boards.
      const upperInfill=Math.max(0,maxLeaf-leafHeight);
      const leafWidth=Math.max(.2,o.width-.08);
      addCut('2x4',leafWidth,'hinged access leaf upper rail',{role:'gate-top',openingIndex});
      addCut('2x4',leafWidth,'hinged access leaf lower rail',{role:'gate-bottom',openingIndex});
      addCut('2x4',leafHeight,'hinged access leaf left stile',{role:'gate-left',openingIndex});
      addCut('2x4',leafHeight,'hinged access leaf right stile',{role:'gate-right',openingIndex});
      if(upperInfill>.12)
        addCut('2x4',leafWidth,'fixed skirting header above short access gate',{role:'gate-header',openingIndex});
      const leafBoards=planSkirtingGateFace(leafWidth,leafHeight,orientation,faceIn,gapIn);
      leafBoards.forEach((board,i)=>addCut('finish',board.cutLengthFt,
        'hinged access gate finish board '+(i+1)+
        ' (rip face '+p3(board.faceFt*12)+' in)',{role:'gate-finish',openingIndex,boardIndex:i,faceFt:board.faceFt}));
      if(upperInfill>.12 && orientation==='vertical'){
        // Upper pieces follow the surrounding wall's original board stations,
        // not a separately centered decorative infill patch.
        const pitch=(faceIn+gapIn)/12;
        for(let x=0;x<length-0.00001;x+=pitch){
          const cutStart=Math.max(o.offset,x),cutEnd=Math.min(o.offset+o.width,x+faceIn/12);
          if(cutEnd-cutStart>.001)
            addCut('finish',upperInfill,
              'upper continuous-wall aligned vertical skirting at '+p3(cutStart)+
              ' ft (rip face '+p3((cutEnd-cutStart)*12)+' in)',
              {role:'upper-finish',openingIndex,startFt:cutStart,endFt:cutEnd,faceFt:cutEnd-cutStart});
        }
      }
      // Horizontal upper rows are counted once as the full-wall courses.
      notes.push('Access gate side '+(edgeIndex+1)+': leaf '+p3(leafWidth)+' x '+p3(leafHeight)+' ft, bottom access with fixed upper infill where needed; confirm onsite gate clearance and slope.');
    });
    if(orientation==='vertical'){
      for(const span of spans){
        const increment=(faceIn+gapIn)/12;
        const count=Math.max(1,Math.ceil((span.end-span.start+gapIn/12)/increment));
        for(let n=0;n<count;n++){
          const x=span.start+n*increment, next=Math.min(span.end,x+faceIn/12);
          if(next<=x+0.00001)continue;
          const height=Math.max(at(x),at(next)); // Cut sufficient length to rip the sloped bottom edge.
          finish.push({station:p3(x),heightFt:p3(height),role:'finish'});
          addCut('finish',height,'side '+(edgeIndex+1)+' board at '+p3(x)+' ft (finish width '+p3((next-x)*12)+' in)',
            {role:'vertical-finish',startFt:x,endFt:next,faceFt:next-x});
        }
      }
    } else {
      const step=(faceIn+gapIn)/12;
      const rowCount=Math.ceil((Math.max(startHeightFt,endHeightFt)+gapIn/12)/step);
      for(let row=0;row<rowCount;row++){
        const y=row*step;
        // Where a sloped grade crosses this row, only the portion above grade receives a finish board.
        let low=0,high=length;
        if(Math.abs(endHeightFt-startHeightFt)<1e-8){
          if(startHeightFt<=y+0.00001)continue;
        } else {
          const xIntersect=(y-startHeightFt)/(endHeightFt-startHeightFt)*length;
          if(endHeightFt>startHeightFt)low=Math.max(0,xIntersect);
          else high=Math.min(length,xIntersect);
        }
        if(high-low<=0.001)continue;
        // A short hinged gate removes the lower leaf only. The upper
        // horizontal courses retain their full wall-wide installed lengths.
        const blockedAtCourse=clippedOpenings.filter(o=>{
          if(o.kind!=='hinged-gate')return true;
          const maxLeaf=Math.max(.3,Math.min(at(o.offset),at(o.offset+o.width))-.18);
          const leafHeight=Math.max(.3,Math.min(maxLeaf,o.heightFt??maxLeaf));
          const upperInfill=Math.max(0,maxLeaf-leafHeight);
          // Keep a full-length row when its top is above the gate head.
          // The final row is ripped across the entire wall; no patch seams.
          return y>=upperInfill-.005;
        });
        const courseSpans=subtractIntervals(length,blockedAtCourse);
        for(const span of courseSpans){
          const s=Math.max(span.start,low),e=Math.min(span.end,high);
          if(e-s<=0.001)continue;
          // The continuous 25+ ft course is an INSTALLED RUN, not a demand
          // for a mythical 25-ft supplier board. Break only at actual
          // 2x4 upright stations; kerf/trim fit existing 8/12/16/20-ft or
          // 16/20-ft catalog. The 3D consumes these same course pieces.
          const supportedStations=rawStuds.filter(station=>
            !clippedOpenings.some(o=>o.kind==='hinged-gate'&&
              station>o.offset+.005&&station<o.offset+o.width-.005));
          const segmentPlan=supportedFinishCoursePieces(s,e,supportedStations,MAX_FINISH_CUT_FT);
          issues.push(...segmentPlan.issues.map(issue=>'Side '+(edgeIndex+1)+' course '+(row+1)+': '+issue));
          segmentPlan.pieces.forEach((piece,part)=>{
            const a=piece.start,b=piece.end;
            // Preserve the full face on both sides of a short gate. A course
            // intersecting the gate head receives a local notch in its physical
            // profile, not a full-length rip that leaves a stripe across the wall.
            const depth=p3(Math.min(faceIn/12,Math.max(0,Math.max(at(a),at(b))-y)));
            if(depth<=0.001)return;
            courses.push({row,start:a,end:b,depthFt:depth});
            addCut('finish',b-a,
              'side '+(edgeIndex+1)+' horizontal course '+(row+1)+
              ' piece '+(part+1)+' from '+p3(a)+' to '+p3(b)+' ft'+
              (piece.jointAtFt!==undefined?' (supported seam at '+piece.jointAtFt+' ft)':''),
              {role:'horizontal-finish',startFt:a,endFt:b,row,faceFt:depth});
          });
        }
      }
    }
    const side:SkirtSide={edgeIndex,lengthFt:length,startHeightFt,endHeightFt,openings:clippedOpenings,verticals,finish,courses,topRails,bottomRails,finishCuts,framingCuts};
    const tangent=[(edge.end.x-edge.start.x)/length,(edge.end.y-edge.start.y)/length];
    const parallel=(other:DeckEdgeSegment)=>Math.abs(tangent[0]*(other.end.x-other.start.x)/other.length+
      tangent[1]*(other.end.y-other.start.y)/other.length);
    const endTrim=(point:typeof edge.start)=>edges.some(other=>other.index<edge.index&&selected.includes(other.index)&&
      [other.start,other.end].some(p=>Math.hypot(p.x-point.x,p.y-point.y)<.001)&&
      parallel(other)<.001)?SKIRT_FRAME_DEPTH_FT:0;
    side.frameStartFt=endTrim(edge.start);side.frameEndFt=length-endTrim(edge.end);
    side.frameCornerNeedsReview=edges.some(other=>other.index!==edge.index&&selected.includes(other.index)&&
      [edge.start,edge.end].some(p=>[other.start,other.end].some(q=>Math.hypot(p.x-q.x,p.y-q.y)<.001))&&
      parallel(other)>.001&&parallel(other)<.999);
    if(side.frameCornerNeedsReview)issues.push('Side '+(edgeIndex+1)+
      ': angled skirting-support corner needs a field-confirmed miter/return; straight-stock support envelopes are representative.');
    side.physicalMembers=physicalPerimeterSkirt(side,opts,topElevation);
    const installed=new Map(side.physicalMembers.map(member=>[member.cutId,member]));
    side.finishCuts=finishCuts.filter(cut=>installed.has(cut.id));
    side.framingCuts=framingCuts.filter(cut=>installed.has(cut.id));
    for(const cut of [...side.finishCuts,...side.framingCuts])cut.lengthFt=installed.get(cut.id)!.cutLengthFt;
    side.courses=side.finishCuts.filter(cut=>cut.placement?.role==='horizontal-finish').map(cut=>{
      const member=installed.get(cut.id)!;
      return {row:cut.placement!.row!,start:Math.min(...member.profile.map(p=>p[0])),
        end:Math.max(...member.profile.map(p=>p[0])),depthFt:member.faceFt};
    });
    side.finish=side.physicalMembers.filter(member=>member.role==='vertical-finish').map(member=>({
      station:Math.min(...member.profile.map(p=>p[0])),heightFt:member.cutLengthFt,role:'finish' as const}));
    side.verticals=side.physicalMembers.filter(member=>member.role==='stud').map(member=>{
      const cut=side.framingCuts.find(c=>c.id===member.cutId);
      const role=verticals.find(v=>Math.abs(v.station-(cut?.placement?.stationFt??NaN))<.001)?.role??'stud';
      return {station:member.axis[0][0],heightFt:member.cutLengthFt,role};
    });
    sides.push(side);
  }
  const finishCuts=sides.flatMap((side)=>side.finishCuts);
  const frameCuts=sides.flatMap((side)=>side.framingCuts);
  const finishLengths=material==='kdat'?[8,12,16,20]:[16,20];
  const finishPack=packSkirtCuts(finishCuts,finishLengths,kerfIn,trimIn);
  const framePack=packSkirtCuts(frameCuts,[8,10,12,16,20],kerfIn,trimIn);
  issues.push(...finishPack.issues,...framePack.issues);
  if(inputs[key('skirtingGradeConfirmed')]!==true&&String(inputs[key('skirtingGradeConfirmed')])!=='true')
    issues.push('Confirm actual grade heights and 2x4 ground-contact installation before issuing a supplier order.');
  if(orientation==='horizontal' && sides.some((side)=>Math.abs(side.startHeightFt-side.endHeightFt)>0.01))
    notes.push('Sloping grade: horizontal bottom courses need field scribing; confirm finished reveal and rip allowances.');
  notes.push('S&S skirting support: continuous top 2x4 below rim, bottom 2x4 at ground (except clear openings), and 2x4 verticals every 24 in O.C. with jambs.');
  notes.push('Short hinged-gate upper skirting follows the regular whole-wall horizontal courses; do not splice visible boards above the gate unless backed by an actual supporting stud or header.');
  notes.push('Ground-contact treated material, airflow and minimum clearances must be approved for this site; finish stock is not a structural footing.');
  const materials:MaterialItem[]=[];
  const groups=[
    {kind:'finish' as const, stock:finishPack.stock, name:material==='kdat'?'1x5 KDAT pressure-treated skirting':material==='pvc'?'PVC skirting board':'Composite skirting board', color:finishColor},
    {kind:'2x4' as const, stock:framePack.stock, name:'2x4 ground-contact-rated pressure-treated skirting support',color:'Ground-contact treatment - confirm grade'},
  ];
  for(const group of groups){
    for(const length of [...new Set(group.stock.map((item)=>item.stockLengthFt))]){
      const rows=group.stock.filter((item)=>item.stockLengthFt===length);
      const refs=rows.flatMap((r)=>r.cuts.map((cut)=>cut.id));
      materials.push({name:group.name,category,quantity:rows.length,unit:'boards',stockRecommendation:length+' ft stock',color:group.color,
        notes:group.kind==='finish' ? orientation+' · '+faceIn+' in face · '+gapIn+' in gap · '+refs.length+' cuts, '+kerfIn+' in saw kerf · '+trimIn+' in trim per stock'
          : 'Top/bottom/24 in O.C. framing and access jambs · '+refs.length+' cuts · verify ground contact',
        layoutLabel:refs.length<=12?refs.join(', '):refs.slice(0,12).join(', ')+', +'+(refs.length-12)+' more'});
    }
  }
  const accessGates=sides.flatMap(s=>s.openings.filter(o=>o.kind==='hinged-gate'));
  if(accessGates.length){
    const tallGates=sides.reduce((total,side)=>total+side.openings.filter(g=>{
    if(g.kind!=='hinged-gate')return false;
    const gradeAt=(station:number)=>side.startHeightFt+
      (side.endHeightFt-side.startHeightFt)*station/side.lengthFt;
    const fullHeight=Math.max(.3,Math.min(gradeAt(g.offset),gradeAt(g.offset+g.width))-.18);
    return Math.min(fullHeight,g.heightFt??fullHeight)>4;
  }).length,0);
    materials.push({name:'Skirting access gate exterior hinges',category,
      quantity:accessGates.length*2+tallGates,unit:'ea',
      stockRecommendation:skirtGateProductSpec('hinge'),
      notes:`Two per gate, three above 4 ft; ${Math.ceil((accessGates.length*2+tallGates)/5)} retail 5-pack(s) for this count. Not a self-closing hinge; verify capacity and suitability. Access gates only.`});
    materials.push({name:'Skirting access gate latch',category,
      quantity:accessGates.length,unit:'ea',stockRecommendation:skirtGateProductSpec('slide'),
      notes:'One latch per skirting access gate, sized for available panel height.'});
    if(tallGates)materials.push({name:'Skirting access gate cane bolt',category,
      quantity:tallGates,unit:'ea',stockRecommendation:skirtGateProductSpec('cane'),
      notes:'One cane bolt per tall skirting gate. Confirm actual securing surface.'});
  }
  const physicalFasteners=skirtFastenerSummary(sides,orientation);
  // Two exterior 3-inch structural framing screws per 2x4 connection.
  // The estimator combines this with the main framing screw box order,
  // rather than treating a connection location as a purchasable product.
  const frameScrews=physicalFasteners.frameScrews;
  // An installed vertical board needs two attachments at each horizontal rail.
  // For horizontal courses, count two attachments at every intersecting 24in stud.
  const faceFasteners=physicalFasteners.finishFasteners;
  // 1x5 KDAT finish gets exterior 2-inch finish nails. Synthetic skirting
  // remains on manufacturer-approved screws instead of an unsuitable nail.
  const finishNails=material==='kdat'?faceFasteners:0;
  const finishScrews=material==='kdat'?0:faceFasteners;
  return {enabled,sides,materials,cuts:[...finishCuts,...frameCuts],finishStock:finishPack.stock,frameStock:framePack.stock,issues,notes,frameScrews,finishNails,finishScrews,options:opts};
}
