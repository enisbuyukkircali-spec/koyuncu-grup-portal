// A standalone, recipient-free Outlook alternative for editors which strip
// rich clipboard data. Only called with the static WindyCar signature.
export function windyCarOutlook(html:string) {
  const boundary='=_WindyCar_signature_related';
  const wrap=(data:string)=>data.match(/.{1,76}/g)!.join('\r\n');
  const images=new Map<string,string>();
  const body=html.replace(/src="data:image\/png;base64,([A-Za-z0-9+/=]+)"/g,(_,data:string)=>{
    const cid=images.get(data) || `windycar-${images.size+1}@windycar.com.tr`;
    images.set(data,cid);
    return `src="cid:${cid}"`;
  });
  const doc='<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"></head><body style="margin:0;background:white">'+body+'</body></html>';
  const bytes=new TextEncoder().encode(doc);
  let binary='';
  for(const value of bytes)binary+=String.fromCharCode(value);
  const lines=[
    'X-Unsent: 1','Subject: WindyCar - E-posta imza sablonu','MIME-Version: 1.0',
    `Content-Type: multipart/related; type="text/html"; boundary="${boundary}"`,'',
    '--'+boundary,'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: base64','',wrap(btoa(binary))
  ];
  for(const [data,cid] of images){
    const file=cid.split('@')[0]+'.png';
    lines.push('--'+boundary,`Content-Type: image/png; name="${file}"`,
      'Content-Transfer-Encoding: base64',`Content-ID: <${cid}>`,
      `Content-Disposition: inline; filename="${file}"`,'',wrap(data));
  }
  return [...lines,'--'+boundary+'--',''].join('\r\n');
}
