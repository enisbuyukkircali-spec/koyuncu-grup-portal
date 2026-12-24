import type {ContentRow} from './content-shared';

type Pair = [string,string];
type Entry = {code:string;name:string;department:string;freq:string;owner:string;content:string;share:string};
export type OperationRegister = Record<string,{p:Entry;r:Entry}>;
export type OperationSummary = Pick<ContentRow,'id'|'slug'|'title'|'summary'|'category_name'|'publish_at'> & {
  cover?:string|null; thumbnail?:string|null; cat?:string; ref?:string; text?:string; operation?:boolean;
};
export type OperationDoc = {
  cat:string; category?:string; ref:string; rev:boolean; icons:string[];
  leadTitle:string; lead:Pair[];
  check:{heading:string;items:string[];note:string};
  warning:string; sections:{title:string;items:Pair[]}[]; note:string;
  related:string[]; register:OperationRegister;
};

function section(block:string) {
  const [heading,...lines]=block.split('\n');
  if (!heading.startsWith('## ') || !lines.length) return null;
  const items:Pair[]=[];
  for (const line of lines) {
    const [name,...text]=line.split(' • ');
    if (!name || !text.length) return null;
    items.push([name,text.join(' • ')]);
  }
  return {title:heading.slice(3),items};
}

function parseRegister(block?:string):OperationRegister {
  const rows:Record<string,Partial<{p:Entry;r:Entry}>>={};
  for (const line of block?.split('\n').slice(1)??[]) {
    const [code,name,department,freq,owner,content,share]=line.split(' | ');
    const match=/^OP-([PR])(\d\d)$/.exec(code);
    if(!match || !name || !share) continue;
    const key=match[2];
    const row:Partial<{p:Entry;r:Entry}>=rows[key]??(rows[key]={});
    row[match[1]==='P'?'p':'r']={code,name,department,freq,owner,content,share};
  }
  const result:OperationRegister={};
  for(const [key,entry] of Object.entries(rows)){
    if(entry.p && entry.r) result[key]={p:entry.p,r:entry.r};
  }
  return result;
}

// Editable plain text stays in the audience-checked CMS record. Never interpret HTML.
export function parseOperation(body:unknown):OperationDoc|null {
  if(typeof body!=='string'||!body.startsWith('Operasyon | '))return null;
  const blocks=body.trim().replace(/\r\n?/g,'\n').split(/\n[ \t]*\n+/);
  if(blocks.length<7)return null;
  const [,cat,category,code,version]=blocks[0].split(' | ');
  if(!cat || !category || !/^(?:OP-P\d{2}|—)$/.test(code))return null;
  const lead=section(blocks[1]);
  const [title,...checks]=blocks[2].split('\n');
  if(!lead||!title.startsWith('## ')||!checks.length||!blocks[3].startsWith('! '))return null;
  const note=checks[checks.length-1].startsWith('[ ] ')?'':checks.pop()!;
  if(!checks.length||checks.some(line=>!line.startsWith('[ ] ')))return null;
  const register=blocks.at(-1)?.startsWith('## Operasyon rapor ve prosedür listesi\n')?parseRegister(blocks.pop()):{};
  const related=blocks.pop(),icons=blocks.pop(),foot=blocks.pop();
  if(!related?.startsWith('İlgili duyurular • ')||!icons?.startsWith('Simgeler • ')||!foot?.startsWith('Not • '))return null;
  const sections:OperationDoc['sections']=[];
  for(const block of blocks.slice(4)){
    const s=section(block);
    if(!s)return null;
    sections.push(s);
  }
  return {cat,category,ref:code==='—'?'':code.slice(-2),rev:version==='30.10.2026 Rev. 00',
    leadTitle:lead.title,lead:lead.items,icons:icons.slice('Simgeler • '.length).split(', '),
    check:{heading:title.slice(3),items:checks.map(line=>line.slice(4)),note},
    warning:blocks[3].slice(2),sections,note:foot.slice('Not • '.length),
    related:related.slice('İlgili duyurular • '.length).split(', '),register};
}
