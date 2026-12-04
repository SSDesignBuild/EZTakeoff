import type { DeckPoint } from './types';

export type FirstDeckDirection='east'|'south'|'west'|'north';
export type DeckTurn='right'|'left'|'straight';

/** Dimensions are in whole inches because the deck editor's drawing grid is 1 in.
 * Bare decimals are feet: 0.5 = 6 in, while 1.5 = 1 ft 6 in. */
export function parseDeckLengthFt(input:string):number|null {
  const value=input.trim().toLowerCase();
  if(!value)return null;
  let feet=0,inches=0;
  const feetAndInches=value.match(/^(\d+(?:\.\d+)?)\s*(?:ft|feet|')\s*(?:(\d+(?:\.\d+)?)\s*(?:in|inches|"))?$/);
  const inchesOnly=value.match(/^(\d+(?:\.\d+)?)\s*(?:in|inches|")$/);
  const bareFeet=value.match(/^(\d+(?:\.\d+)?)$/);
  if(feetAndInches){feet=Number(feetAndInches[1]);inches=Number(feetAndInches[2]??0);if(inches>=12)return null;}
  else if(inchesOnly)inches=Number(inchesOnly[1]);
  else if(bareFeet)feet=Number(bareFeet[1]);
  else return null;
  const length=feet+inches/12,totalInches=length*12;
  if(!Number.isFinite(length)||length<=0||length>1000||
    Math.abs(totalInches-Math.round(totalInches))>1e-5)return null;
  return Math.round(totalInches)/12;
}

export function parseDeckCoordinateFt(input:string):number|null {
  const value=input.trim();
  if(value==='0'||value==='0.0'||value==='0 ft'||value==='0 in')return 0;
  const negative=value.startsWith('-'),positive=value.startsWith('+');
  const length=parseDeckLengthFt(negative||positive?value.slice(1):value);
  return length===null?null:(negative?-length:length);
}

export function exactDeckNextPoint(points:readonly DeckPoint[],lengthFt:number,
  first:FirstDeckDirection,turn:DeckTurn):DeckPoint|null {
  if(!points.length||!Number.isFinite(lengthFt)||lengthFt<=0)return null;
  const anchor=points[points.length-1];
  let direction:DeckPoint;
  if(points.length===1)direction={east:{x:1,y:0},south:{x:0,y:1},west:{x:-1,y:0},north:{x:0,y:-1}}[first];
  else{
    const previous=points[points.length-2],dx=anchor.x-previous.x,dy=anchor.y-previous.y;
    const span=Math.hypot(dx,dy);
    if(span<1e-7)return null;
    direction=turn==='right'?{x:-dy/span,y:dx/span}:
      turn==='left'?{x:dy/span,y:-dx/span}:{x:dx/span,y:dy/span};
  }
  return {x:anchor.x+direction.x*lengthFt,y:anchor.y+direction.y*lengthFt};
}

/** Complete a rectangle only when the last two sides are truly orthogonal.
 * The fourth point follows exact vector setout; other polygons close as drawn. */
export function exactDeckRectangleFourth(points:readonly DeckPoint[]):DeckPoint|null {
  if(points.length!==3)return null;
  const [a,b,c]=points,ab={x:b.x-a.x,y:b.y-a.y},bc={x:c.x-b.x,y:c.y-b.y};
  const first=Math.hypot(ab.x,ab.y),second=Math.hypot(bc.x,bc.y);
  if(first<1/12-1e-6||second<1/12-1e-6||
    Math.abs(ab.x*bc.x+ab.y*bc.y)>first*second*1e-5)return null;
  return {x:a.x+bc.x,y:a.y+bc.y};
}
