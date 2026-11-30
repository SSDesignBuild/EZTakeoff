/** Owner-selected access-gate hardware. Catalog nominal sizes only; not verified hole spacing or rated attachment. */
export const SKIRT_GATE_HARDWARE={
 hinge:{model:'851947.0',name:'Hillman 3-1/2-in black heavy-duty T-hinge',url:'https://www.homedepot.com/p/203810655',lengthIn:3.5,pack:5},
 slide:{model:'33615',name:'Everbilt 5-in black heavy-duty gate slide bolt latch',url:'https://www.homedepot.com/p/327600817',lengthIn:5,pack:1},
 cane:{model:'30077',name:'Everbilt 18-in black cane bolt',url:'https://www.homedepot.com/p/326004711',lengthIn:18,pack:1},
} as const;
export const skirtGateProductSpec=(item:keyof typeof SKIRT_GATE_HARDWARE)=>{
 const p=SKIRT_GATE_HARDWARE[item];return `${p.name} · model ${p.model} · ${p.url}`;
};
