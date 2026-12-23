// Keep the editable text in the normal, audience-checked announcement record.
// If an editor changes its section layout the complete plain text still renders.
export const vehicleProcedureSlug='finansal-degerlendirme-proseduru';

function pair(line:string){
  const parts=line.split(/\s+[–—-]\s+/u);
  return parts.length===2&&parts[0]&&parts[1]?{label:parts[0],value:parts[1]}:null;
}

export function parseVehicleProcedure(body:unknown){
  if(typeof body!=='string')return null;
  const sections=body.trim().replace(/\r\n?/g,'\n').split(/\n[ \t]*\n+/).map(s=>s.split('\n').map(v=>v.trim()));
  if(sections.length!==10||sections.some(s=>s.some(v=>!v)))return null;
  const rules=sections.slice(0,3);
  if(rules.some(r=>r.length!==2)||[4,5,9].some(i=>sections[i].length!==1))return null;
  const [limitTitle,...lines]=sections[3];
  if(lines.length!==3)return null;
  const codes=new Set<string>();
  const groups=[];
  for(const [index,line] of lines.entries()){
    const limit=pair(line);
    const [group,...entries]=sections[index+6];
    if(!limit||limit.label!==group||!entries.length)return null;
    const cars=[];
    for(const entry of entries){
      const vehicle=pair(entry);
      if(!vehicle||!/^[A-Z0-9]{4}$/.test(vehicle.label)||codes.has(vehicle.label))return null;
      codes.add(vehicle.label);
      cars.push({code:vehicle.label,model:vehicle.value});
    }
    groups.push({name:group,limit:limit.value,cars});
  }
  return {rules,limitTitle,groups,limitNote:sections[4][0],warning:sections[5][0],privacy:sections[9][0]};
}
