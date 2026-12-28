import {portalContentPermission} from './content-shared';
import {WINDYHUB_VIEW,FINANCE_VIEW,OPERATIONS_TRACKING_VIEW} from './permissions';

// Both the sidebar and the permission editors use the actual page access keys.
export const portalMenu = [
  {name:'Duyurular', id:portalContentPermission.announcements},
  {name:'Haberler', id:portalContentPermission.news},
  {name:'Zimmetlerim', id:'portal.assets.view'},
  {name:'Koyuncu Akademi', id:'academy.view'},
  {name:'Anketler', id:'surveys.view_own'},
  {name:'WindyHub', id:WINDYHUB_VIEW},
  {name:'Finans', id:FINANCE_VIEW},
  {name:'Operasyon', id:OPERATIONS_TRACKING_VIEW},
  {name:'Ajandam', id:'calendar.view_own'},
  {name:'Kurumsal İletişim', id:'corporate_communications.view'},
  {name:'Ayarlar', id:'admin.view'},
] as const;

// Shared by the React sidebar and the authenticated report shell.
export const portalMenuPaths:Record<(typeof portalMenu)[number]['name'],string>={
  'Duyurular':'/announcements', 'Haberler':'/news', 'Zimmetlerim':'/my-assets',
  'Koyuncu Akademi':'/academy', 'Anketler':'/surveys', 'WindyHub':'/windyhub',
  'Finans':'/finance/payment-request', 'Operasyon':'/operations/vehicle-tracking', 'Ajandam':'/calendar', 'Kurumsal İletişim':'/corporate-communications', 'Ayarlar':'/admin',
};
