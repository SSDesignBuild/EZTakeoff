// Simpson Strong-Tie C-C-2026, single solid-sawn 2x face-mount hangers and LRUZ ridge detail.
// Published dimensions in inches. Selection still requires the project design loads,
// lumber species, finish/exposure and the actual header and fastening schedule.
export const SIMPSON_CONNECTOR_CATALOG = 'https://www.strongtie.com/resources/literature/wood-construction-connectors-catalog';
export const LUS_INSTALL = 'https://www.strongtie.com/resources/product-installers-guide/lus-installation';
export const LRU_INSTALL = 'https://www.strongtie.com/facemounthangersssl_solidsawnlumberconnector/lruz_hanger/p/lruz';
export const LSC_INSTALL = 'https://www.strongtie.com/decks_decksandfences/lsc_connect/p/lsc';
export const LSC_SCREW_SCHEDULE = 'https://www.strongtie.com/products/fastening-systems/technical-notes/sd-connector-screw-approved-connectors';
export const LSC_CONNECTOR_MODEL = 'LSCZ';
export const LSC_SCREW_MODEL = 'SD9112R100';
export const LSC_SCREWS_PER_CONNECTOR = 17;
const lus = {
  '2x6': { sku: 'LUS26Z', heightIn: 4.75, headerNails: 4 },
  '2x8': { sku: 'LUS28Z', heightIn: 6.625, headerNails: 6 },
  '2x10': { sku: 'LUS210Z', heightIn: 7.8125, headerNails: 8 },
  '2x12': { sku: 'LUS210Z', heightIn: 7.8125, headerNails: 8 },
} as const;

export function straightHanger(size: string) {
  if (!Object.prototype.hasOwnProperty.call(lus, size)) return null;
  const entry = lus[size as keyof typeof lus];
  return { ...entry, widthIn: 1.5625, seatIn: 1.75, gauge: 18, joistNails: 4 };
}

export function straightHangerStock(size: string) {
  const hanger = straightHanger(size);
  return hanger ? `${hanger.sku} · ${size} straight 2x face-mount candidate · W ${hanger.widthIn} × H ${hanger.heightIn} × seat ${hanger.seatIn} in` : 'Confirm hanger for ' + size;
}

export function straightHangerNote(size: string) {
  const hanger = straightHanger(size);
  return hanger ? `Simpson standard nail schedule for ${hanger.sku}: ${hanger.headerNails} header + ${hanger.joistNails} angled double-shear joist nails, each 0.148 × 3 in. Confirm sufficient header thickness, penetration, loads and corrosion finish. A single 2x ledger or screw substitution needs its published alternate schedule. ${LUS_INSTALL}` : 'Verify connector and fastener schedule.';
}

// Only verify the unadjusted nail schedule here. Reduced-load single-header
// tables and screw substitutions are separate manufacturer details.
export function reviewedLusIssue(model: string, size: string, header: string, headerCount: number, joist: string, joistCount: number) {
  const code = model.trim().toUpperCase();
  if (!/^(?:SIMPSON(?: STRONG-TIE)? )?LUS(?:26|28|210)Z?$/.test(code)) return '';
  const selection = straightHanger(size);
  if (!selection || !code.endsWith(selection.sku) && !code.endsWith(selection.sku.slice(0,-1)))
    return 'The selected LUS model and joist combination needs its own published application detail.';
  const full = (label: string) => {
    const text=label.toLowerCase().replace(/[″"]/g,'').trim();
    return /^(?:10d common(?: nails?)?)$/.test(text)
      || /(?:^|[^0-9.])0?\.148\s*[x×]\s*3(?:\s*(?:inches|in\.?|inch))?(?:\s+(?:connector |common )?nails?)?$/.test(text);
  };
  if (headerCount!==selection.headerNails || joistCount!==selection.joistNails || !full(header) || !full(joist))
    return `${selection.sku} standard double-shear schedule requires ${selection.headerNails} header and ${selection.joistNails} joist nails, 0.148 × 3 in. Verify any alternate against its published installation and load table before purchasing.`;
  return '';
}

// Minimum ridge depth for matching nominal rafter and model at integer pitches 2:12–14:12.
// Other published combinations require a separate detail. No extrapolation or interpolation.
const ridgeSeats = {
  LRU26Z: { size: '2x6', depths: [4.125,4.25,4.375,4.5,4.625,4.875,5.125,5.375,5.625,6,6.25,6.625,7] },
  LRU28Z: { size: '2x8', depths: [5,5.125,5.25,5.5,5.75,6,6.375,6.75,7.125,7.5,7.875,8.375,8.75] },
  LRU210Z: { size: '2x10', depths: [7.875,8,8.25,8.5,8.875,9.25,9.625,10.125,10.625,11.125,11.625,12.125,12.75] },
  LRU212Z: { size: '2x12', depths: [8.125,8.375,8.625,9,9.375,9.75,10.25,10.875,11.375,12,12.625,13.375,14] },
} as const;

export function roofHangerIssue(sku: string, rafter: string, pitch: number, connection: 'top-bearing'|'flush-ridge-face', beamDepthIn: number, beamWidthIn: number) {
  const key = sku.trim().toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(ridgeSeats, key)) return '';
  const row = ridgeSeats[key as keyof typeof ridgeSeats];
  if (connection !== 'flush-ridge-face') {
    const minimum = rafter === row.size && Number.isInteger(pitch) ? row.depths[pitch-2] : undefined;
    const reference = minimum ? ` For a new flush-top ridge-face detail at ${pitch}:12 with ${rafter}, the tabulated minimum ridge depth is ${minimum} in.` : '';
    return `${key} requires a sloped-down face mount at a flush-top structural ridge. The modeled rafter sits on its support. Select a reviewed top-bearing connection or revise the framing detail.${reference} ${LRU_INSTALL}`;
  }
  if (rafter !== row.size || !Number.isInteger(pitch) || pitch < 2 || pitch > 14) return `${key}: confirm the manufacturer table for ${rafter} at ${pitch}:12; no verified matching size/pitch row in this plan.`;
  const minimum = row.depths[pitch - 2];
  if (!Number.isFinite(beamDepthIn) || !Number.isFinite(beamWidthIn) || beamDepthIn < minimum || beamWidthIn < 3)
    return `${key} at ${pitch}:12 requires a ridge at least ${minimum} in deep for this rafter and a 3 in thick carrying member for the tabulated attachment.`;
  if (pitch > 12) return `${key} above 12:12 is rated for download only. Specify the uplift connection separately.`;
  return '';
}
