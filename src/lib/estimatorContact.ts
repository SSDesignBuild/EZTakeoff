import type { ConsultationClient } from './consultationProject';

export interface EstimatorContact extends ConsultationClient { id:string }

/** Accept the contact fields returned by the Estimator quick-fill RPC. */
export function estimatorContacts(raw:unknown):EstimatorContact[] {
  if(!Array.isArray(raw))throw Error('Estimator returned an invalid contact list.');
  const clean=(field:unknown)=>typeof field==='string'?field.trim():'';
  return raw.flatMap(row=>{
    if(!row||typeof row!=='object')return [];
    const id=clean(row.id)||clean(row.contact_id),name=clean(row.name);
    if(!id||!name)return [];
    const cityState=[clean(row.city),clean(row.state)].filter(Boolean).join(', ');
    const place=[cityState,clean(row.postal_code)||clean(row.postalCode)].filter(Boolean).join(' ');
    const country=clean(row.country);
    const address=[clean(row.address1)||clean(row.address),place,country.toUpperCase()==='US'?'':country].filter(Boolean).join(', ');
    return [{id,name,address,email:clean(row.email),phone:clean(row.phone)}];
  });
}
