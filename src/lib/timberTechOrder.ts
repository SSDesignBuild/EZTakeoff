// TimberTech 2025 Product Guide, printed pp. 36–41 and 48–49. Units are installed pieces
// unless the supplier pack is explicitly identified. Dealer inventory is independent.
export const TIMBERTECH_ORDER_GUIDE = 'https://assets.timbertech.com/content/dam/wp-content/TimberTech-2025-Product-Guide-2025.pdf';
const colors: Record<string,string> = { white:'W', black:'B', 'dark-bronze':'BR' };
const matte: Record<string,string> = { 'matte-white':'MW', 'matte-black':'MB', 'matte-espresso':'ME' };

export function irePanelSku(kind: string, height: number, feet: number, color: string, infill: string) {
  if (!Object.prototype.hasOwnProperty.call(colors,color) || ![36,42].includes(height) || ![6,8].includes(feet) || !['level','stair'].includes(kind)) return '';
  if (infill !== 'aluminum') return '';
  return 'AZTIX' + height + (kind === 'level' ? 'UNLP' : 'UNSP') + feet + colors[color];
}
export function ireSpecialSection(kind: string, height: number, feet: number, color: string, infill: string) {
  if (!Object.prototype.hasOwnProperty.call(colors,color) || ![36,42].includes(height) || ![6,8].includes(feet) || !['level','stair'].includes(kind)) return null;
  const finish = colors[color];
  if (infill === 'glass' && kind === 'level' && feet === 6) {
    return {sku:'AZTIXUGLASSP6'+finish, detail:'Glass channel kit only. Size and source the ¼ in tempered glass separately.'};
  }
  if (!['horizontal-cable','vertical-cable'].includes(infill) || (kind === 'stair' && feet !== 6)) return null;
  const section = kind === 'stair' ? 'SP' : 'LP';
  if (infill === 'horizontal-cable') {
    return {sku:'AZTIXHC'+section+feet+finish, detail:'Section support and bracket kit. Confirm the cable path, individual cables, end fittings and drilled post types.'};
  }
  // The printed 42 in, 8 ft white entry omits the length digit. Require dealer identification.
  if (height === 42 && feet === 8 && color === 'white') return null;
  return {sku:'AZTIX'+height+'VC'+section+feet+finish,
    detail:'Vertical cable panel with hardware. '+(height === 42 ? '42 in is residential only. ' : '')+'Confirm the installation detail for this bay.'};
}
export function ireTopRailSku(profile: string, feet: number, color: string) {
  const bases:Record<string,string> = {classic:'AZTIXCSTR',modern:'AZTIXMDTR',drink:'AZTBULKIXBR'};
  return Object.prototype.hasOwnProperty.call(bases,profile) && [6,8].includes(feet) && Object.prototype.hasOwnProperty.call(colors,color) ? bases[profile]+feet+colors[color] : '';
}
export function ireDrinkClipPack(color: string) { return Object.prototype.hasOwnProperty.call(colors,color) ? 'AZTIXDRCKIT'+colors[color] : ''; }

export function lightingOrder(id: string, finish: string, postIn?: number) {
  const one = (sku: string) => ({sku, perPack:1});
  if (id === 'tt-small-accent' && Object.prototype.hasOwnProperty.call(colors,finish)) return one('AZTIXLEDACC'+colors[finish]);
  if (id === 'tt-reversible-accent' && Object.prototype.hasOwnProperty.call(matte,finish)) return one('AZTDLREVACC'+matte[finish]);
  if (id === 'tt-ire-post-cap' && postIn === 3) return one('AZTDL3X3LEDCAP');
  if (id === 'tt-lantern') {
    if (postIn === 3 && Object.prototype.hasOwnProperty.call(colors,finish)) return one('AZTDL3X3LANCAP'+colors[finish]);
    if (postIn && [4,5,5.5].includes(postIn) && Object.prototype.hasOwnProperty.call(matte,finish)) return one((postIn === 4 ? 'AZTDL4X4LANCAP':'AZTDL5X55LANCAP')+matte[finish]);
  }
  if (id === 'tt-recessed-riser' && Object.prototype.hasOwnProperty.call(matte,finish)) return one('AZTDLRECRISER'+matte[finish]);
  if (id === 'tt-in-deck' && finish === 'architectural-bronze') return {sku:'AZTDLLEDINDECKG2',perPack:4};
  if (id === 'tt-accent' || id === 'tt-riser') {
    const finishCode = finish==='white'?'W':finish==='architectural-bronze'?'B':id==='tt-accent'&&finish==='matte-white'?'MW':'';
    if (finishCode) return one((id==='tt-accent'?'AZTDLLEDACC':'AZTDLLEDRISER')+finishCode);
  }
  return null;
}

export function ireStandardPostSku(height: number, atStair: boolean, color: string) {
  if (![36,42].includes(height) || !Object.prototype.hasOwnProperty.call(colors,color)) return '';
  const length = height === 36 ? (atStair ? 43 : 38) : (atStair ? 48 : 43);
  return 'AZTIX3X3PK'+length+colors[color];
}
export function ireCapSku(style: string, color: string) {
  const models:Record<string,string>={'perimeter-light':'AZTIXLIGPC','indirect-light':'AZTIXLIGDC','lantern-led':'AZTDL3X3LANCAP'};
  return Object.prototype.hasOwnProperty.call(models,style) && Object.prototype.hasOwnProperty.call(colors,color) ? models[style]+colors[color] : '';
}
