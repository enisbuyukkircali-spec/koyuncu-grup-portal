import {canManageWindyHub, permissionCatalog, WINDYHUB_VIEW, OPERATIONS_TRACKING_VIEW, type Identity} from './permissions';
import {portalMenu} from './portal-menu';

export type PermissionChoice = {id:string; name:string};

const portalChoices:PermissionChoice[] = [{id:'portal.home.view',name:'Ana Sayfa'}, ...portalMenu.filter(p=>p.id!==OPERATIONS_TRACKING_VIEW)];
const portalIds = new Set(portalChoices.map(p=>p.id));

export function portalChoicesFor(actor:Identity, individual:boolean) {
  const includeReports = individual && canManageWindyHub(actor);
  return portalChoices.filter(p=>p.id!==WINDYHUB_VIEW || includeReports);
}

// Publishing rights govern separate administration pages. Keep them distinct
// from employee navigation, including for content still on the dashboard.
const management = permissionCatalog.filter(p=>p.group==='Yönetim' && !portalIds.has(p.id));
const secondaryContent = (p:PermissionChoice)=>/^(documents|events)\./.test(p.id);
export const managementChoices = management.filter(p=>!secondaryContent(p));
export const otherContentChoices = management.filter(secondaryContent);
const editable = new Map([...portalChoices, ...management].map(p=>[p.id,p.name]));
export function editorLabel(id:string) {
  return editable.get(id);
}

// A role change or reset must not discard an unseen allow/deny or an
// individually approved WindyHub grant.
export function retainedOverrides(overrides:Record<string,boolean>) {
  return Object.fromEntries(Object.entries(overrides).filter(([id])=>
    id===WINDYHUB_VIEW || !editable.has(id)
  ));
}
