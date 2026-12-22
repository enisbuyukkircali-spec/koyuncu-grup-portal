import {NextResponse,type NextRequest} from 'next/server';
import {acceptsPortalRequest} from './lib/koyuncu-entry';

export function proxy(req:NextRequest){
  if(!acceptsPortalRequest(req))return new NextResponse(null,{
    status:403,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'}
  });
  return NextResponse.next();
}
// Apply to login, page requests including RSC, all APIs, and reports.
export const config={matcher:'/:path*'};
