// This map contains report location keys only, never user grants. Exact
// organization labels after case / spacing normalization. No city fallback.
const locations = new Map<string,string>();
function normalize(value:string){
 return value.normalize('NFC').trim().toLocaleLowerCase('tr').replaceAll('ı','i').replace(/\s+/g,' ').replace(/\s*-\s*/g,'-');
}
const branches:Record<string,string[]>={
 ESB:['Ankara Esenboğa Havalimanı'],
 'ANK-YHT':['Ankara Yüksek Hızlı Tren Garı Şubesi'],
 AYT:['Antalya Havalimanı'], ASR:['Kayseri Erkilet Havalimanı'],
 COV:['Mersin Çukurova Havalimanı','Çukurova Havalimanı'],
 BJV:['Muğla Bodrum Havalimanı'], DLM:['Muğla Dalaman Havalimanı'],
 RZV:['Rize Artvin Havalimanı','Rize Havalimanı'], TZX:['Trabzon Havalimanı'],
 'IST-BOS':['İstanbul Bostancı İDO','Bostancı-İDO'],
 'IST-HAR':['İstanbul Harem İDO','Harem-İDO'],
 IST:['İstanbul Havalimanı'], 'IST-MAL':['İstanbul Maltepe Şubesi'],
 SAW:['İstanbul Sabiha Gökçen Havalimanı'],
 'IST-VAD':['İstanbul Vadi İstanbul Avm','Vadi İstanbul'],
 'IST-YEN':['İstanbul Yenibosna Airport AVM Şubesi'],
 'IST-YKP':['İstanbul Yenikapı İDO','Yenikapı-İDO'],
 'IST-USK':['İstanbul Üsküdar Zeynep Kamil Şubesi'],
 ADB:['İzmir Adnan Menderes Havalimanı'], CES:['İzmir Çeşme'],
};
for(const [key,names] of Object.entries(branches))for(const name of names){
 const label=normalize(name);
 if(locations.has(label))throw Error('Duplicate office label');
 locations.set(label,key);
}
export function mappedOffice(company:string|null,location:string|null){
 if(!company||!location||normalize(company)!=='windycar')return null;
 return locations.get(normalize(location))??null;
}
export function isOfficeKey(value:unknown):value is string{
 return typeof value==='string'&&Object.hasOwn(branches,value);
}
export function officeMatches(code:string,label:unknown){
 return isOfficeKey(code)&&branches[code][0]===label;
}
