import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import config from '../next.config';

test('only the vehicle tracking page admits the exact Denge Mobil frame origin',async()=>{
 const previous=process.env.DENGEMOBIL_EMBED_ENABLED;
 delete process.env.DENGEMOBIL_EMBED_ENABLED;
 try{
 assert.ok(!(await config.headers!()).some(rule=>rule.source==='/operations/vehicle-tracking'));
 process.env.DENGEMOBIL_EMBED_ENABLED='true';
 const headers=await config.headers!();
 const global=headers.find(rule=>rule.source==='/(.*)')!;
 const tracking=headers.find(rule=>rule.source==='/operations/vehicle-tracking')!;
 const csp=global.headers.find(h=>h.key==='Content-Security-Policy')!.value;
 assert.equal(tracking.headers.length,1);
 assert.equal(tracking.headers[0].key,'Content-Security-Policy');
 assert.equal(tracking.headers[0].value,csp+'; frame-src https://dengemobilai.dengemobil.com.tr');
 assert.match(csp,/frame-ancestors 'none'/);
 assert.match(global.headers.find(h=>h.key==='X-Frame-Options')!.value,/DENY/);
 }finally{if(previous===undefined)delete process.env.DENGEMOBIL_EMBED_ENABLED;else process.env.DENGEMOBIL_EMBED_ENABLED=previous;}
});

test('tracking embedding remains behind the existing authorization and does not allow top-level navigation',()=>{
 const page=readFileSync(new URL('../app/operations/vehicle-tracking/page.tsx',import.meta.url),'utf8');
 assert.match(page,/DENGEMOBIL_EMBED_ENABLED/);
 assert.match(page,/await requireIdentity\(OPERATIONS_TRACKING_VIEW\)/);
 assert.match(page,/sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"/);
 assert.doesNotMatch(page,/allow-top-navigation|credential_handle|password=/);
 assert.match(page,/target="_blank" rel="noopener noreferrer"/);
 const sidebar=readFileSync(new URL('../components/PortalSidebar.tsx',import.meta.url),'utf8');
 assert.match(sidebar,/<a href=\{portalMenuPaths\.Operasyon\}/);
});
