import {windyCarPreset,type BrandRow} from './brand-shared';
import png from './windycar-signature-images.json';

// Match the single table in the Word/Outlook original. Keep font runs explicit:
// a paste can discard styles inherited from a parent div or table cell.
// All inputs here are constants. Never interpolate profile or form values.
const columns = [94,64,66,33,29,32,133,32,182];
const font = 'font-family:Aptos,Calibri,Arial,sans-serif;letter-spacing:normal;';
const pt = (px:number) => px * .75 + 'pt';
function style(size:number,color:string,bold=false) {
  return font + `font-size:${size}pt;color:#${color};font-weight:${bold?'bold':'normal'};`;
}
function para(content:string,line:string,typography:string,center=false,top=0,height=0) {
  const fixed=height?'height:'+pt(height)+';':'';
  const align=center?'center':'left';
  const rule=line.endsWith('pt')?'mso-line-height-rule:exactly;':'';
  return `<p class="MsoNormal" align="${align}" style="margin:${top}pt 0 0 0;padding:0;${fixed}text-align:${align};${typography}line-height:${line};${rule}">${content}</p>`;
}
function run(text:string,css:string) {
  return `<span style="${css}">${text}</span>`;
}
function picture(id:keyof typeof png,alt:string,w=24,h=w) {
  return `<span style="${font}font-size:1pt;line-height:115%;mso-ligatures:none;text-decoration:none"><img width="${w}" height="${h}" border="0" style="width:${pt(w)};height:${pt(h)};border:0" src="${png[id]}" alt="${alt}" /></span>`;
}
function link(href:string,body:string,css:string) {
  return `<a href="${href}" style="${css}">${body}</a>`;
}
function cell(cls:string,w:number,h:number,body:string,span=1) {
  const border=cls==='divider'?'border-right:solid #232323 2.25pt;':'';
  const merge=span===1?'':` colspan="${span}"`;
  return `<td class="${cls}" width="${w}" height="${h}"${merge} valign="top" style="width:${pt(w)};height:${pt(h)};box-sizing:border-box;vertical-align:top;padding:0;${border}">${body}</td>`;
}
function row(cls:string,h:number,cells:string[]) {
  return `<tr class="${cls}" style="page-break-inside:avoid;height:${pt(h)}">${cells.join('')}</tr>`;
}
const tiny=style(1,'111111');
const blank=para('&nbsp;','115%',tiny);
function gutter(h:number) {
  return cell('divider',33,h,blank)+cell('space',29,h,blank);
}
const name=style(15,'111111',true);
const title=style(9,'191919',true);
const contact=style(10,'444444');
const addressLink=style(10,'111111',true)+'text-decoration:underline;';
const caption=style(7.5,'555555');
const captionLink=caption+'line-height:10.5pt;text-decoration:underline;';
const identity=row('identity',64,[
  cell('brand',224,64,para(picture('logo','WindyCar',220,60),'115%',tiny,true),3),
  gutter(64),
  cell('wc-person',379,64,
    para(run('Ad Soyad&nbsp;',name)+picture('car','WindyCar',30),'115%',name)+
    para(run('Ünvan ( Ortak Mail ise Departman )',title),'12.75pt',title,false,2.25),4)
]);

function social(w:number,key:'linkedin'|'instagram'|'facebook',label:string,iconUrl:string,textUrl=iconUrl) {
  const icon=link(iconUrl,picture(key,label),tiny+'line-height:115%;text-decoration:none;');
  const text=link(textUrl,run(label,captionLink),captionLink);
  return cell('network',w,104,para(icon,'115%',tiny,true,0,24)+para(text,'10.5pt',caption,true,3.75));
}
const web='windycar.com.tr';
const email='mailadresiniz@windycar.com.tr';
const details=row('details',104,[
  social(94,'linkedin','LinkedIn','https://www.linkedin.com/company/windycar-rental/','https://www.linkedin.com/company/windycar/'),
  social(64,'instagram','Instagram','https://www.instagram.com/windycar/'),
  social(66,'facebook','Facebook','https://www.facebook.com/WindyCar','https://www.facebook.com/windycar.turkiye'),
  gutter(104),
  cell('contacts',379,104,para(
    run('Adres belirtiniz<br />&nbsp;<br />Sabit Hat | Mobil<br />',contact)+
    link('https://www.windycar.com.tr/',run(web,addressLink),addressLink)+'<br />'+
    link('mailto:'+email,run(email,addressLink),addressLink),'13.1pt',contact),4)
]);

function prizes(h:number,left:string,right:string) {
  const medal=cell('medal',32,h,para(picture('award','Ödül'),'115%',tiny));
  const award=(w:number,text:string)=>cell('award',w,h,para(run(text,caption),'9.75pt',caption));
  return row('prizes',h,[cell('space',224,h,blank,3),gutter(h),medal,award(133,left),medal,award(182,right)]);
}

const html = [
  `<table class="windy-signature MsoNormalTable" role="presentation" width="665" cellpadding="0" cellspacing="0" border="0" style="width:498.75pt;border-collapse:collapse;border-spacing:0;mso-table-lspace:0pt;mso-table-rspace:0pt;text-align:left;${font}">`,
  '<colgroup>',...columns.map(w=>`<col width="${w}" style="width:${pt(w)}" />`),'</colgroup><tbody>',
  identity,details,
  prizes(35,'Rentalcars<br />Customer Favourite Award','Zuzuche<br />Golden Award for Excellent Service'),
  prizes(26,'Discover Cars<br />Excellent Service Award','EconomyBookings<br />#1 Best Rental Partner in TR'),
  '</tbody></table>'
].join('');

const plain = [
  'Ad Soyad',
  'Ünvan ( Ortak Mail ise Departman )',
  'Adres belirtiniz',
  'Sabit Hat | Mobil',
  'windycar.com.tr',
  'mailadresiniz@windycar.com.tr',
  '',
  'LinkedIn · https://www.linkedin.com/company/windycar/',
  'Instagram · https://www.instagram.com/windycar/',
  'Facebook · https://www.facebook.com/windycar.turkiye',
  '',
  'Rentalcars · Customer Favourite Award',
  'Zuzuche · Golden Award for Excellent Service',
  'Discover Cars · Excellent Service Award',
  'EconomyBookings · #1 Best Rental Partner in TR',
].join('\n');

export function windyCarSignature(): {layout:'windycar'; html:string; plain:string; profile:BrandRow} {
  return {
    layout: 'windycar' as const, html, plain,
    profile: {template_name: windyCarPreset.name, company: 'WindyCar'}
  };
}
