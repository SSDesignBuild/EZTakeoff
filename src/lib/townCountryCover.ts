import { buildPatioPanelLayout } from './patioLayout';
type Values = Record<string,string|number|boolean>;

export function townCountryCover(v:Values) {
  const dimension=(value:Values[string]|undefined,fallback:number)=>Math.max(1,Number(value)||fallback);
  const width=dimension(v.width,21), projection=dimension(v.projection,10);
  const frontOverhang=Math.max(0, Math.min(width/2, Number(v.frontOverhang??1)));
  const projectionOverhang=Math.min(projection,2,Math.max(0,Number(v.projectionOverhang??2)));
  const screen=v.screenUnderneath===true||v.screenUnderneath==='true';
  const beamStyle=screen?'3x3':'atlas';
  const frontPostCount=Math.max(2,Math.round(Number(v.postCount)||0)||(
    screen?(width<=12?2:width<=18?3:width<=24?4:Math.max(4,Math.ceil((width-2)/6))):
    width<=16?2:width<=24?3:Math.max(4,Math.ceil((width-2)/8))
  ));
  const effectiveProjection=projection-projectionOverhang;
  const standard=Number(v.panelThickness??3)===3 && !(String(v.metalGauge??'.26')==='.32'&&Number(v.foamDensity??1)===2);
  const supportBeamCount=(standard&&effectiveProjection>13?Math.ceil(effectiveProjection/13)-1:0)+Math.max(0,Math.round(Number(v.extraBeamCount)||0));
  const supportPostCount=supportBeamCount?Math.max(2,Math.round(Number(v.supportBeamPostCount)||0)||frontPostCount):0;
  const attachmentHeight=Number(v.attachmentHeight??9),lowSideHeight=Number(v.lowSideHeight??8.25);
  const xs=(count:number)=>Array.from({length:count},(_,i)=>frontOverhang+(width-2*frontOverhang)*i/(count-1));
  const rows=[{station:effectiveProjection,xs:xs(frontPostCount)},
    ...Array.from({length:supportBeamCount},(_,i)=>({station:effectiveProjection*(i+1)/(supportBeamCount+1),xs:xs(supportPostCount)}))];
  return {width,projection,frontOverhang,projectionOverhang,attachmentHeight,lowSideHeight,beamStyle,
    frontPostCount,supportBeamCount,supportPostCount,rows,attached:(v.structureType??'attached')==='attached',
    layout:buildPatioPanelLayout(width,Number(v.panelWidth??4),Number(v.fanBeamCount??0),String(v.fanBeamSelections??''))};
}
