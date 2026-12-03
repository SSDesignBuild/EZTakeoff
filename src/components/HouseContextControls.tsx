import {ExistingSiteItems} from './ExistingSiteItems';
import {RoomSettingsCarousel,RoomSettingsGroup} from './RoomConfiguration';
import {HousePhotoFacade} from './HousePhotoFacade';
import type {DeckModel} from '../lib/deckModel';
import {HOUSE_SIDINGS,readHouseSettings,readHouseOpeningMap,readHouseExtensionMap,planHouseWalls,type HouseOpening} from '../lib/houseContext';
type Values=Record<string,string|number|boolean>;
const title=(s:string)=>s.replace(/-/g,' ').replace(/^./,c=>c.toUpperCase());
export function HouseContextControls({model,values,onChange,photoUrl=null}:{model:DeckModel;values:Values;onChange:(v:Values)=>void;photoUrl?:string|null}){
 const s=readHouseSettings(values),map=readHouseOpeningMap(values),extensions=readHouseExtensionMap(values),walls=planHouseWalls(model,values);
 const set=(key:string,value:string|number|boolean)=>onChange({...values,[key]:value});
 const edit=(edge:number,list:Partial<HouseOpening>[])=>set('houseOpenings',JSON.stringify({...map,[String(edge)]:list}));
 return <section className="house-context-settings" aria-label="House context · exterior and openings">
 <RoomSettingsCarousel label="House settings"><RoomSettingsGroup title="Exterior" icon="enclosure">
 <div className="consultation-quick-inputs"><label><input type="checkbox" checked={s.enabled} onChange={e=>set('houseContextEnabled',e.target.checked)}/> Show house in 3D</label>
 {s.enabled&&<><label>Siding<select value={s.siding} onChange={e=>set('houseSiding',e.target.value)}>{HOUSE_SIDINGS.map(v=><option key={v} value={v}>{title(v)}</option>)}</select></label>
 <label>Siding color<input type="color" value={s.sidingColor} onChange={e=>set('houseSidingColor',e.target.value)}/></label>
 <label>Wall height from grade (ft)<input type="number" min={8} max={35} step={.5} value={s.wallHeightFt} onChange={e=>set('houseWallHeightFt',Number(e.target.value))}/></label>
 </>}</div></RoomSettingsGroup><RoomSettingsGroup title="Roof & trim" icon="layers"><div className="consultation-quick-inputs">{s.enabled?<>
 <label>Soffit overhang (ft)<input type="number" min={0} max={4} step={.25} value={s.soffitFt} onChange={e=>set('houseSoffitFt',Number(e.target.value))}/></label>
 <label>Fascia height (in)<input type="number" min={3} max={12} step={1} value={s.fasciaIn} onChange={e=>set('houseFasciaIn',Number(e.target.value))}/></label>
 <label>Soffit color<input type="color" value={s.soffitColor} onChange={e=>set('houseSoffitColor',e.target.value)}/></label>
 <label>Roof covering<select value={s.roofMaterial} onChange={e=>set('houseRoofMaterial',e.target.value)}><option value="shingle">Shingle</option><option value="metal">Metal</option></select></label>
 <label>Roof color<input type="color" value={s.roofColor} onChange={e=>set('houseRoofColor',e.target.value)}/></label>
 <label>Roof pitch (rise / 12)<input type="number" min={0} max={12} step={.5} value={s.roofPitch} onChange={e=>set('houseRoofPitch',Number(e.target.value))}/></label>
 <label>Roof context depth (ft)<input type="number" min={2} max={20} step={1} value={s.roofDepthFt} onChange={e=>set('houseRoofDepthFt',Number(e.target.value))}/></label></>:<p>Turn on the house in Exterior to configure its roof and trim.</p>}
 </div></RoomSettingsGroup><RoomSettingsGroup title="Walls & openings" icon="door">{s.enabled?<><p className="muted">Use the House Edge tool to select adjoining walls. These measured facade segments provide visual context; house materials are excluded from the order.</p>
 {walls.map(w=>{const list=Array.isArray(map[String(w.edgeIndex)])?map[String(w.edgeIndex)]:[];return <details key={w.edgeIndex}><summary>House edge {w.edgeIndex+1} · {w.lengthFt.toFixed(2)} ft · {w.openings.length} openings{w.rejected?` (${w.rejected} invalid)` : ''}</summary>
 <div className="consultation-quick-inputs">{(['startFt','endFt'] as const).map(key=><label key={key}>Extend {key==='startFt'?'start':'end'} (ft)<input type="number" min={0} max={40} step={.25} value={extensions[String(w.edgeIndex)]?.[key]??0} onChange={e=>set('houseExtensions',JSON.stringify({...extensions,[String(w.edgeIndex)]:{startFt:w.extensionStartFt,endFt:w.extensionEndFt,[key]:Number(e.target.value)}}))}/></label>)}</div>
 {list.map((o,i)=><div key={i} className="consultation-quick-inputs">{o.measurement&&<label><input type="checkbox" checked={o.measurement==='field-verified'} onChange={e=>edit(w.edgeIndex,list.map((a,j)=>j===i?{...a,measurement:e.target.checked?'field-verified':'photo-inferred'}:a))}/> Dimensions verified on site</label>}<label>Opening {i+1}<select value={o.kind} onChange={e=>edit(w.edgeIndex,list.map((a,j)=>j===i?{...a,kind:e.target.value as HouseOpening['kind']}:a))}><option value="door">Door</option><option value="window">Window</option></select></label>
 {([['stationFt','Center from edge start (ft)'],['widthFt','Width (ft)'],['bottomFt','Bottom from grade (ft)'],['heightFt','Height (ft)']] as const).map(([key,label])=><label key={key}>{label}<input type="number" step={.25} min={key==='stationFt'?-w.extensionStartFt:0} value={o[key]??0} onChange={e=>edit(w.edgeIndex,list.map((a,j)=>j===i?{...a,[key]:Number(e.target.value),...(a.measurement?{measurement:'photo-inferred' as const}:{})}:a))}/></label>)}
 <button type="button" className="ghost-btn small-btn" onClick={()=>edit(w.edgeIndex,list.filter((_,j)=>j!==i))}>Remove opening</button></div>)}
 <button type="button" className="ghost-btn small-btn" disabled={list.length>=12} onClick={()=>edit(w.edgeIndex,[...list,{kind:'door',stationFt:w.originalLengthFt/2,widthFt:3,bottomFt:Number(values.deckHeight||0),heightFt:6.67}])}>Add door</button> <button type="button" className="ghost-btn small-btn" disabled={list.length>=12} onClick={()=>edit(w.edgeIndex,[...list,{kind:'window',stationFt:w.originalLengthFt/2,widthFt:4,bottomFt:Math.min(s.wallHeightFt-4,Number(values.deckHeight||0)+3),heightFt:3}])}>Add window</button></details>;})}
 {!walls.length&&<p>Select a house edge on the drawing to add doors and windows.</p>}</>:<p>Turn on the house in Exterior to configure its openings.</p>}</RoomSettingsGroup></RoomSettingsCarousel>
 {s.enabled&&photoUrl&&<HousePhotoFacade photoUrl={photoUrl} walls={walls} values={values} onChange={onChange}/>}
 <ExistingSiteItems values={values} onChange={onChange}/></section>;
}
