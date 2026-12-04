// TimberTech 2025 Product Guide, printed pp. 36–41 and 48–49. Units are installed pieces
// unless the supplier pack is explicitly identified. Dealer inventory is independent.
export const TIMBERTECH_ORDER_GUIDE = 'https://assets.timbertech.com/content/dam/wp-content/TimberTech-2025-Product-Guide-2025.pdf';
const colors: Record<string,string> = { white:'W', black:'B', 'dark-bronze':'BR' };
const matte: Record<string,string> = { 'matte-white':'MW', 'matte-black':'MB', 'matte-espresso':'ME' };

export function irePanelSku(kind: string, height: number, feet: number, color: string, infill: string) {
  if (!colors[color] || ![36,42].includes(height) || ![6,8].includes(feet) || !['level','stair'].includes(kind)) return '';
  if (infill !== 'aluminum') return '';
  return 'AZTIX' + height + (kind === 'level' ? 'UNLP' : 'UNSP') + feet + colors[color];
}
export function ireTopRailSku(profile: string, feet: number, color: string) {
  const bases:Record<string,string> = {classic:'AZTIXCSTR',modern:'AZTIXMDTR',drink:'AZTBULKIXBR'};
  return Object.hasOwn(bases,profile) && [6,8].includes(feet) && Object.hasOwn(colors,color) ? bases[profile]+feet+colors[color] : '';
}
export function ireDrinkClipPack(color: string) { return Object.hasOwn(colors,color) ? 'AZTIXDRCKIT'+colors[color] : ''; }

export function lightingOrder(id: string, finish: string, postIn?: number) {
  const one = (sku: string) => ({sku, perPack:1});
  if (id === 'tt-small-accent' && Object.hasOwn(colors,finish)) return one('AZTIXLEDACC'+colors[finish]);
  if (id === 'tt-reversible-accent' && Object.hasOwn(matte,finish)) return one('AZTDLREVACC'+matte[finish]);
  if (id === 'tt-ire-post-cap' && postIn === 3) return one('AZTDL3X3LEDCAP');
  if (id === 'tt-lantern') {
    if (postIn === 3 && Object.hasOwn(colors,finish)) return one('AZTDL3X3LANCAP'+colors[finish]);
    if (postIn && [4,5,5.5].includes(postIn) && Object.hasOwn(matte,finish)) return one((postIn === 4 ? 'AZTDL4X4LANCAP':'AZTDL5X55LANCAP')+matte[finish]);
  }
  if (id === 'tt-recessed-riser' && Object.hasOwn(matte,finish)) return one('AZTDLRECRISER'+matte[finish]);
  if (id === 'tt-in-deck' && finish === 'architectural-bronze') return {sku:'AZTDLLEDINDECKG2',perPack:4};
  if (id === 'tt-accent' || id === 'tt-riser') {
    const finishCode = finish==='white'?'W':finish==='architectural-bronze'?'B':id==='tt-accent'&&finish==='matte-white'?'MW':'';
    if (finishCode) return one((id==='tt-accent'?'AZTDLLEDACC':'AZTDLLEDRISER')+finishCode);
  }
  return null;
}
