import {accountStorageKey} from './workspaceAccount';
import { projectConstructionPreferences,type PreferenceValues } from './constructionPreferences';
import type { WallSectionChoice } from './enclosurePerimeter';
import { SERVICES } from '../data/services';
import { deckVisualProducts, coverVisualProducts, type CoverColor, type CoverFamily, type CoverRoofColor, type CoverCeilingFinish } from '../data/visualCatalog';
import type { PcaDoorModel,PcaPetDoor,ScreenDoorWall } from './pcaScreenDoorGeometry';
import type { EliteSunroomSettings } from './eliteSunroomStudio';

export type ProjectKind = 'deck' | 'covered-deck';
export type { CoverFamily, CoverColor, CoverRoofColor, CoverCeilingFinish } from '../data/visualCatalog';
export interface ConsultationClient {
  name: string; address: string; phone: string; email: string;
}
/** One measured PCA 3068 entry on one physical Dolce screen-wall run. */
export interface ScreenWallDoorChoice {
  enabled: boolean;
  kind?: 'single'|'french';
  additionalEntries?: Omit<ScreenWallDoorChoice,'additionalEntries'>[];
  /** Center station measured from this wall run's start, in inches. */
  positionInches?: number;
  /** Legacy saved projects can still retain percentage placement. */
  positionPercent?: number;
  model?: PcaDoorModel;
  finish?: 'match'|'White'|'Bronze'|'Black'|'Sandstone'|'Clay';
  hinge?: 'left'|'right';
  swing?: 'in'|'out';
  pet?: PcaPetDoor;
  kickPlateIn?: number;
}
export interface PhotoCalibration {
  scale: number; offsetX: number; offsetY: number; rotationDeg: number;
}
export interface ConsultationProject {
  schemaVersion: 1;
  id: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  title: string;
  kind: ProjectKind;
  client: ConsultationClient;
  ghlContactId?: string;
  /** Intended association until the first authenticated quote_designs save. */
  pendingEstimatorQuoteId?: string;
  values: Record<string,string|number|boolean>;
  coverFamily: CoverFamily;
  coverColor: CoverColor; // Legacy field, retained as the aluminum FRAME finish.
  coverScreenColor?: 'match' | CoverColor;
  coverRoofColor?: CoverRoofColor;
  coverCeilingFinish?: CoverCeilingFinish;
  coverRoofStyle?: 'studio'|'gable';
  /** Selected visual roof covering over Renaissance insulated panels. */
  coverRoofFinish?: 'panel'|'shingles'|'metal';
  /** Approximate color for visualization; confirm the actual supplier shingle. */
  coverShingleColor?: string;
  coverMetalStyle?: 'standing-seam'|'ribbed';
  coverMetalColor?: string;
  coverShadePercent?: number;
  coverLouverAngle?: number;
  coverFraming?: 'standard'|'hd'|'wide'|'wide-insert';
  coverMount?: 'wall-attached'|'freestanding';
  coverScreenStyle?: 'none'|'dolce-open-view'|'dolce-standard'|'lumino-sunroom'|'elite-add-a-room';
  /** Tuff screen is included in the screen-room LF service; Suntex is an upgrade. */
  coverScreenFabric?:'tuff'|'suntex-80'|'suntex-90';
  /** Sales Elite Add-A-Room: same Admin inputs, per-Renaissance-wall section JSON. */
  eliteSunroom?:EliteSunroomSettings;
  coverAccentEnd?: 'straight'|'curved'; // Truss/tail end finish on Fresco, Classico, Aria and Contempo.
  coverTrussMount?: 'flush'|'raised'; // Fresco/Aria manufacturer connection, not cover-to-house mount.
  coverWallSections?: Partial<Record<ScreenDoorWall,WallSectionChoice>>;
  coverScreenUprights?: Partial<Record<ScreenDoorWall,number>>; // Interior upright count per wall, excluding corner posts and doors.
  coverScreenRailTreatment?: 'integrated-kick'|'integrated-picket'|'inside'|'outside'|'screens-only';
  /** 2026 Renaissance privacy wall tube clear gap; 0 disables the chosen side. */
  coverPrivacyWallGaps?: Partial<Record<ScreenDoorWall,0|2|4|6>>;
  /** Locate the selected privacy assembly on the deck-interior or exterior face. */
  coverPrivacyMount?: Partial<Record<ScreenDoorWall,'center'|'inside'|'outside'>>;
  coverPrivacyMaterial?: Partial<Record<ScreenDoorWall,'aluminum'|'wood-1x6'|'tc-1x5'>>;
  coverPrivacyWoodPostSize?: Partial<Record<ScreenDoorWall,'4x4'|'6x6'>>;
  coverPrivacyWoodBayFt?: Partial<Record<ScreenDoorWall,number>>;
  /** Candidate guard transition reference, bound to exact panel dimensions. */
  coverPrivacyGuardProposal?: Partial<Record<ScreenDoorWall,{reference:string;geometryKey:string}>>;
  /** Concept privacy panel extent relative to its measured opening. */
  coverPrivacyWallExtents?: Partial<Record<ScreenDoorWall,{startPct?:number;endPct?:number;bottomFt?:number;topFt?:number}>>;
  /** Indices of selected actual front cover columns; absent defaults to both ends. */
  coverDownspoutPosts?:number[];
  coverDoorEnabled?:boolean;
  /** New saved projects can place one independently configured entry per wall run. */
  coverWallDoors?:Partial<Record<ScreenDoorWall,ScreenWallDoorChoice>>;
  coverDoorSide?:ScreenDoorWall;
  coverDoorPositionPercent?:number;
  coverDoorModel?:PcaDoorModel;
  coverDoorFinish?:'match'|'White'|'Bronze'|'Black'|'Sandstone'|'Clay';
  coverDoorHinge?:'left'|'right';
  coverDoorSwing?:'in'|'out';
  coverDoorPet?:PcaPetDoor;
  coverDoorKickPlateIn?:number;
  /** Project-specific span values, entered from an approved schedule; never a bundled span table. */
  coverSpanLimits?:{family:CoverFamily;variant:NonNullable<ConsultationProject['coverFraming']>;projectionFt:number;configurationKey:string;maxBeamBayFt:number;maxProjectionFt:number;reference:string};
  coverPostCount?: number;
  coverWidthFt?: number;
  coverProjectionFt?: number;
  coverHeightFt?: number;
  coverSideOverhangFt?: number;
  coverFlushFront?:boolean;
  coverLeftOverhangFt?:number;
  coverRightOverhangFt?:number;
  coverExtendLeftFt?:number;
  coverExtendRightFt?:number;
  coverExtendFrontFt?:number;
  roomLeftInsetFt?:number;
  roomRightInsetFt?:number;
  roomFrontInsetFt?:number;
  coverFrontOverhangFt?: number;
  photoPresent: boolean;
  calibration: PhotoCalibration;
  estimatingResponse: EstimateResponse | null;
}
export interface EstimateTier {
  id: string; name: string; price: number; financingPrice?: number; currency: 'USD';
  scope: string; includedOptions: string[];
}
export interface EstimateService {name:string;unit:string;quantity:number;unitPrice:number;total:number;}
export interface EstimateResponse {
  services?:EstimateService[];
  financingEnabled: boolean;
  schemaVersion: 1;
  projectId: string;
  requestRevision: number;
  externalEstimateId: string;
  quotedAt: string;
  tiers: EstimateTier[];
  selectedTierId: string | null;
}
const deckDefaults=SERVICES.find((s)=>s.slug==='decks')!.defaults;
const KEY='sns-consultation-projects-v1';
const iso=()=>new Date().toISOString();
export const makeConsultationProject = (id: string, preferences?:PreferenceValues): ConsultationProject => ({
  schemaVersion:1,id,revision:1,createdAt:iso(),updatedAt:iso(),title:'New outdoor living consultation',
  kind:'deck',client:{name:'',address:'',phone:'',email:''},
  values:{...deckDefaults,...projectConstructionPreferences(preferences),
    deckingMaterial:'TimberTech Vintage - Coastline',
    pictureFrameMaterial:'match',pictureFrameMaterial2:'match',pictureFrameMaterial3:'match',
    borderSameBoard:true,stairFasciaStyle:'profiled',
    breakerBoardMaterial:'match',breakerBoardMaterial2:'match',breakerBoardMaterial3:'match',
    fasciaMaterial:'match',stairFasciaMaterial:'match-fascia',fasciaHouseSide:true,
    deckingType:'composite',
    railingVisualId:'tt-ire-modern',
    railingType:'aluminum',railingSystem:'timbertech-ire',
    railingTopProfile:'modern',railingColor:'black',railingInfill:'aluminum'},
  coverFamily:'none',coverColor:'White',coverScreenColor:'match',coverRoofColor:'White',coverCeilingFinish:'White',coverRoofStyle:'studio',coverRoofFinish:'panel',coverShingleColor:'#4c4b49',coverMetalStyle:'standing-seam',coverMetalColor:'#57595b',coverShadePercent:65,coverLouverAngle:12,
  coverFraming:'standard',coverMount:'wall-attached',coverScreenStyle:'none',coverScreenFabric:'tuff',
  coverAccentEnd:'straight',coverTrussMount:'flush',coverScreenUprights:{front:2,left:1,right:1,rear:2},
  coverScreenRailTreatment:'integrated-kick',coverPrivacyWallGaps:{front:0,left:0,right:0,rear:0},
  coverPrivacyMount:{front:'center',left:'center',right:'center',rear:'center'},coverDoorEnabled:true,
  coverDoorSide:'front',coverDoorPositionPercent:50,coverDoorModel:'A-100',
  coverDoorFinish:'match',coverDoorHinge:'left',coverDoorSwing:'out',coverDoorPet:'none',
  coverDoorKickPlateIn:8,coverPostCount:0,
  coverWidthFt:0,coverProjectionFt:0,coverHeightFt:9,coverSideOverhangFt:1,coverFrontOverhangFt:1,
  photoPresent:false,
  calibration:{scale:1,offsetX:0,offsetY:0,rotationDeg:0},
  estimatingResponse:null,
});
const valid=(p:unknown):p is ConsultationProject=>
  !!p && typeof p==='object' && (p as ConsultationProject).schemaVersion===1 &&
  typeof (p as ConsultationProject).id==='string' && typeof (p as ConsultationProject).values==='object';
export const loadConsultations = (legacy=false): ConsultationProject[] => {
  try {
    const stored=JSON.parse(window.localStorage.getItem(legacy?KEY:accountStorageKey(KEY))??'[]') as unknown;
    if(!Array.isArray(stored))return [];
    return stored.filter(valid).map((p)=>({
      ...p,coverScreenColor:p.coverScreenColor??'match',coverRoofColor:p.coverRoofColor??'White',coverCeilingFinish:p.coverCeilingFinish??'White',
      coverRoofStyle:p.coverRoofStyle??'studio',coverRoofFinish:p.coverRoofFinish==='shingles'||p.coverRoofFinish==='metal'?p.coverRoofFinish:'panel',coverShingleColor:p.coverShingleColor??'#4c4b49',
      coverMetalStyle:p.coverMetalStyle==='ribbed'?'ribbed':'standing-seam',coverMetalColor:/^#[0-9a-f]{6}$/i.test(p.coverMetalColor??'')?p.coverMetalColor:'#57595b',coverShadePercent:p.coverShadePercent??65,
      coverLouverAngle:p.coverLouverAngle??12,
      coverFraming:p.coverFraming??'standard',coverMount:p.coverMount??'wall-attached',
      coverScreenStyle:p.coverScreenStyle==='lumino-sunroom'?'none':(p.coverScreenStyle??'none'),
      coverScreenFabric:p.coverScreenFabric==='suntex-80'||p.coverScreenFabric==='suntex-90'?p.coverScreenFabric:'tuff',
      coverAccentEnd:p.coverAccentEnd??(['Contempo','Classico'].includes(p.coverFamily)?'curved':'straight'),
      coverTrussMount:p.coverTrussMount??'flush',
      coverScreenUprights:{front:2,left:1,right:1,rear:2,...p.coverScreenUprights},
      coverScreenRailTreatment:p.coverScreenRailTreatment??'integrated-kick',
      coverPrivacyWallGaps:{front:0,left:0,right:0,rear:0,...p.coverPrivacyWallGaps},
      coverPrivacyMount:{front:'center',left:'center',right:'center',rear:'center',...p.coverPrivacyMount},
      coverDoorEnabled:p.coverDoorEnabled??((p.coverScreenStyle??'none')!=='none'),
      coverDoorSide:p.coverDoorSide??'front',
      coverDoorPositionPercent:p.coverDoorPositionPercent??50,
      coverDoorModel:p.coverDoorModel??'A-100',
      coverDoorFinish:p.coverDoorFinish??'match',
      coverDoorHinge:p.coverDoorHinge??'left',
      coverDoorSwing:p.coverDoorSwing??'out',
      coverDoorPet:p.coverDoorPet??'none',
      coverDoorKickPlateIn:p.coverDoorKickPlateIn??8,coverPostCount:p.coverPostCount??0,
      coverWidthFt:p.coverWidthFt??0,coverProjectionFt:p.coverProjectionFt??0,
      coverHeightFt:p.coverHeightFt??9,coverSideOverhangFt:p.coverSideOverhangFt??1,
      coverFrontOverhangFt:p.coverFrontOverhangFt??1,
      client:{name:p.client?.name??'',address:p.client?.address??'',phone:p.client?.phone??'',email:p.client?.email??''},
      calibration:{scale:p.calibration?.scale??1,offsetX:p.calibration?.offsetX??0,offsetY:p.calibration?.offsetY??0,rotationDeg:p.calibration?.rotationDeg??0},
      values:{...deckDefaults,fasciaHouseSide:true,...p.values},
    }));
  }catch{return [];}
};
export const saveConsultations=(projects:ConsultationProject[])=>{
  const safe=projects.slice(0,100);
  window.localStorage.setItem(accountStorageKey(KEY),JSON.stringify(safe));
};
export const updateConsultation=(previous:ConsultationProject,changes:Partial<ConsultationProject>): ConsultationProject=>{
  const {estimatingResponse:_,...rest}=changes;
  const modified=Object.keys(rest).some((k)=>!['updatedAt','title','client','calibration','photoPresent'].includes(k));
  return {...previous,...rest,updatedAt:iso(),revision:previous.revision+(modified?1:0),
    // A design change invalidates any previously quoted tiers. Never show a
    // stale price or generate a scope for the wrong design revision.
    estimatingResponse:modified?null:changes.estimatingResponse===undefined?previous.estimatingResponse:changes.estimatingResponse};
};
export const isPricedRevision=(project:ConsultationProject)=>
  !!project.estimatingResponse && project.estimatingResponse.requestRevision===project.revision;
export const boardProducts=SERVICES.find((s)=>s.slug==='decks')?.fields.find((f)=>f.key==='deckingMaterial')?.options??[];
export const railingProducts=[
  {value:'wood',label:'Pressure-treated wood railing'},
  {value:'aluminum',label:'Aluminum railing'},
  {value:'vinyl',label:'Vinyl railing'},
] as const;
export const coverProducts:CoverFamily[]=coverVisualProducts.map((p)=>p.id);
export const verifiedDeckProducts=deckVisualProducts;
