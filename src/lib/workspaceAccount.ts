// Storage for signed-in staff stays separate on shared devices.
let accountId = '';
export function setWorkspaceAccount(id:string) { accountId=id; }
export function accountStorageKey(key:string) { return accountId ? key+':'+accountId : key; }

export function legacyTakeoffKeys():string[]{
 try {
  const store=window.localStorage,names:string[]=[];
  for(let i=0;i<store.length;i++){
   const key=store.key(i);
   if(key&&/^sns-takeoff:[a-z0-9-]+$/.test(key))names.push(key);
  }
  return names;
 }catch{return [];}
}
