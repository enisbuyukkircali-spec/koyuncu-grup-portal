import type {NextConfig} from 'next';
const portalCsp="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com https://nominatim.openstreetmap.org; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
const trackingCsp=portalCsp+"; frame-src https://dengemobilai.dengemobil.com.tr";
const config:NextConfig={
 skipProxyUrlNormalize:true,
 images:{unoptimized:true},
 async redirects(){
   return [
     {source:'/index.html',destination:'/',permanent:false},
     {source:'/auth/login',destination:'/login',permanent:false},
     {source:'/auth/start',destination:'/login',permanent:false}
   ];
 },
 async headers(){return [{source:'/(.*)',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=(self)'},{key:'Strict-Transport-Security',value:'max-age=31536000; includeSubDomains'},{key:'Content-Security-Policy',value:portalCsp}]},
   ...(process.env.DENGEMOBIL_EMBED_ENABLED==='true'?[{source:'/operations/vehicle-tracking',headers:[{key:'Content-Security-Policy',value:trackingCsp}]}]:[])]}};
export default config;
