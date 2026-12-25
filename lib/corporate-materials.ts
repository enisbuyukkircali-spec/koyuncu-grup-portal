import {brandPermit, brandVisibility, ownSignatureBrand} from './brand';
import {database} from './db';
import {foldText} from './directory-shared';
import {can, type Identity} from './permissions';

const brands = [
  {name:'Koyuncu Grup', aliases:[]},
  {name:'Hyundai Hunko (İstanbul)', aliases:['Hyundai Hunko Maltepe', 'Hyundai Hunko İstanbul']},
  {name:'Hyundai Hunko (İzmir)', aliases:['Hyundai Hunko İzmir']},
  {name:'Opel Global', aliases:[]},
  {name:'Hunko Sigorta', aliases:[]},
  {name:'WindyCar', aliases:[]},
];

const sections = [
  {id:'logolar', title:'Logolar', description:'Markaların kurumsal logoları.', categories:['Koyuncu Grup Logoları','Şirket Logoları']},
  {id:'sunum-konsepti', title:'Sunum Konsepti', description:'PowerPoint şablonları ve sunumlar.', categories:['PowerPoint Şablonları','Kurumsal Sunumlar']},
  {id:'e-posta-imzasi', title:'E-posta İmzası', description:'İmzanızı hazırlayın ve kopyalayın.', categories:['E-posta İmza Şablonları']},
  {id:'antetli-kagit', title:'Antetli Kağıt', description:'Yazışmalar için Word şablonları.', categories:['Antetli Kağıt & Doküman Şablonları']},
];

type MaterialLink = {href:string; title:string};
export type MaterialSection = {
  id:string;
  title:string;
  description:string;
  brands:{name:string; links:MaterialLink[]}[];
};
type Asset = {id:string; title:string; company:string|null; category:string};

const companyKey = (name:string) => foldText(name.normalize('NFC').trim()).replace(/\s+/g,' ');
const companyNames = new Map(brands.flatMap(({name, aliases}) =>
  [name, ...aliases].map(value => [companyKey(value), name] as const)
));

function companyLabel(company:string|null) {
  return company === null ? 'Koyuncu Grup' : companyNames.get(companyKey(company));
}

// Return only link metadata. The existing detail and download endpoints check permissions again.
async function visibleAssets(actor:Identity, categories:string[]) {
  if (!categories.length) return [];
  brandPermit(actor,'brand_center.view');
  const {rows} = await database().query<Asset>(`
    SELECT a.id,a.title,co.name AS company,c.name AS category
    FROM brand_assets a
    JOIN brand_asset_versions v ON v.asset_id=a.id
    JOIN brand_categories c ON c.id=a.category_id
    LEFT JOIN companies co ON co.id=a.company_id
    WHERE ${brandVisibility} AND c.active AND c.name=ANY($2::text[])
      AND (a.company_id IS NULL OR (co.active AND co.archived_at IS NULL))
    ORDER BY a.title,a.id`,[actor.id,categories]);
  return rows;
}

export async function corporateMaterials(actor:Identity):Promise<MaterialSection[]> {
  brandPermit(actor,'corporate_communications.view');
  const files = can(actor,'brand_center.view');
  const signature = can(actor,'email_signature.use');
  const allowed = sections.filter(section => section.id === 'e-posta-imzasi' ? signature : files);
  const [assets, templateCompany] = await Promise.all([
    visibleAssets(actor, files ? allowed.flatMap(section => section.categories) : []),
    signature ? ownSignatureBrand(actor) : undefined,
  ]);

  return allowed.map(({id,title,description,categories}) => {
    const rows = brands.map(({name}) => ({name, links:[] as MaterialLink[]}));
    if (id === 'e-posta-imzasi' && templateCompany !== undefined) {
      const row = rows.find(brand => brand.name === companyLabel(templateCompany));
      row?.links.push({href:'/brand-center/email-signature',title:'İmzayı aç'});
    }
    for (const asset of assets) {
      if (!categories.includes(asset.category)) continue;
      const row = rows.find(brand => brand.name === companyLabel(asset.company));
      row?.links.push({href:'/brand-center/'+asset.id,title:asset.title});
    }
    return {id,title,description,brands:rows};
  });
}
