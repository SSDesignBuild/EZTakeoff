// Storage for signed-in staff stays separate on shared devices.
let accountId = '';
export function setWorkspaceAccount(id:string) { accountId=id; }
export function accountStorageKey(key:string) { return accountId ? key+':'+accountId : key; }
