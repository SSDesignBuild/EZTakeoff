export interface MaterialItem {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  stockRecommendation: string;
  color?: string;
  notes?: string;
  layoutLabel?: string;
  /** Full optimizer output, separate from concise supplier notes. Layout labels
   * stay unchanged because existing saved order edits use them in row keys. */
  cutPlan?: MaterialCutPlan;
}

export interface MaterialCutPlan {
  label: string;
  kerfIn: number;
  trimIn: number;
  boards: {
    stockLengthFt: number;
    remainderIn: number;
    /** Per-board values preserve independently configured tier cut plans
     * when compatible purchasing rows are merged in Stock order view. */
    kerfIn?: number;
    trimIn?: number;
    cuts: { id: string; lengthFt: number; location: string }[];
  }[];
}

export interface EstimateResult {
  summary: { label: string; value: string }[];
  materials: MaterialItem[];
  orderNotes: string[];
  validationIssues?: string[];
}

export interface DeckPoint {
  x: number;
  y: number;
}

export interface DeckEdgeSegment {
  start: DeckPoint;
  end: DeckPoint;
  length: number;
  orientation: 'horizontal' | 'vertical' | 'angled';
  index: number;
}

export interface LockedPostPoint {
  beamIndex: number;
  x: number;
}

export interface DeckRailCoverage {
  edgeIndex: number;
  start: number;
  end: number;
  kind: "level" | "angled";
}

export interface SectionConfig {
  id: string;
  label: string;
  width: number;
  height: number;
  uprights: number;
  uprightOffsets: number[];
  chairRail: boolean;
  chairRailCount: number;
  chairRailHeight: number;
  pickets: boolean;
  kickPanel: 'none' | 'trim-coil' | 'insulated';
  kickPanelHeight: number;
  doorType: 'none' | 'single' | 'french';
  doorPlacement: 'left' | 'center' | 'right' | 'custom';
  doorOffsetInches: number;
  doorWidth: number;
  doorHeight: number;
  doorSwing: 'inswing' | 'outswing';
  dogDoor: 'none' | 'small' | 'medium' | 'large';
  floorMount: 'concrete' | 'wood' | 'metal';
  wallMount: 'concrete' | 'wood' | 'metal';
}

export interface GableSectionConfig {
  id: string;
  label: string;
  width: number;
  height: number;
  style: 'none' | 'king-post' | 'tied-king-post' | 'braced-king-post' | 'queen-king-post';
  uprights: number;
  mountingSurface: 'concrete' | 'wood' | 'metal';
  sideMount: 'concrete' | 'wood' | 'metal';
}

export type SunroomUprightMode = 'main-only' | 'main-kick' | 'main-transom' | 'all';
export type SunroomSectionKind = 'horizontal-sliders' | 'double-horizontal-sliders' | 'vertical-sliders' | 'casement' | 'panel' | 'picture-window' | 'window' | 'insulated' | 'none';

export interface SunroomSectionConfig {
  id: string;
  label: string;
  width: number;
  /** Studio Elite openings follow measured posts unless the width was explicitly edited. */
  widthSource?: 'measured' | 'custom';
  height: number;
  uprights: number;
  uprightMode: SunroomUprightMode;
  electricChase: boolean;
  mainSection: 'horizontal-sliders' | 'double-horizontal-sliders' | 'vertical-sliders' | 'casement' | 'panel' | 'picture-window';
  kickSection: 'panel' | 'window' | 'picture-window' | 'horizontal-sliders' | 'double-horizontal-sliders' | 'vertical-sliders' | 'casement' | 'insulated' | 'none';
  kickHeight: number;
  transomType: 'none' | 'panel' | 'picture-window' | 'horizontal-sliders' | 'double-horizontal-sliders' | 'vertical-sliders' | 'casement' | 'auto';
  leftTransomHeight: number;
  rightTransomHeight: number;
  doorType: 'none' | 'single' | 'slider';
  doorWidthIn?: 32 | 36; // Elite Prime Full View single entry (legacy 36in default)
  doorHinge?: 'left' | 'right'; // Viewed from outside, outswing
  doorAboveSection: 'panel' | 'window' | 'none';
  doorPlacement: 'left' | 'center' | 'right' | 'custom';
  doorOffsetInches: number;
  bottomAttach: 'wood' | 'metal' | 'concrete' | 'unverified';
  topAttach: 'wood' | 'metal' | 'concrete' | 'unverified';
  leftAttach: 'wood' | 'metal' | 'concrete' | 'unverified';
  rightAttach: 'wood' | 'metal' | 'concrete' | 'unverified';
}
