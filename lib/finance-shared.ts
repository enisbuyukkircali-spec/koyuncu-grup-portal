export const financeCategories=['Hizmet Alımı','Malzeme Alımı','Personel Gideri','Kira','Diğer'] as const;
export const currencies=['TRY','EUR','USD','GBP'] as const;
export const paymentMethods=['Banka Havalesi / EFT','Kredi Kartı','Diğer'] as const;
export const paymentTypes=['Fatura Ödemesi','Avans','Kısmi Ödeme','Diğer'] as const;
export const priorities=['Normal','Öncelikli','Acil'] as const;
export const yesNo=['Evet','Hayır'] as const;
export const controlOptions=['Evet','Hayır','Kontrol Edilecek','Uygulanamaz'] as const;
export const docTypes=['Fatura','Sözleşme','Teklif','Satın Alma Onayı','Teslimat Belgesi','Cari Hesap Ekstresi','Diğer'] as const;
export const statuses={DRAFT:'Taslak',PENDING_FIRST:'İlk Onay Bekleniyor',PENDING_FINAL:'Nihai Onay Bekleniyor',APPROVED:'Onaylandı',REJECTED:'Reddedildi'} as const;
export type FinanceStatus=keyof typeof statuses;
export type Party={id:string;name:string};
export type ApprovalAccount={id:string;name:string;slot:string};
export type FormDataFields={paymentDate:string;category:string;subject:string;invoiceNo:string;invoiceDate:string;dueDate:string;currency:string;net:string;tax:string;requestAmount:string;method:string;paymentType:string;iban:string;budget:string;contract:string;received:string;recurring:string;priority:string;description:string;documents:string[];otherDocument:string};
export const emptyForm:FormDataFields={paymentDate:'',category:'',subject:'',invoiceNo:'',invoiceDate:'',dueDate:'',currency:'TRY',net:'',tax:'',requestAmount:'',method:'',paymentType:'',iban:'',budget:'',contract:'',received:'',recurring:'',priority:'Normal',description:'',documents:[],otherDocument:''};
export type FinanceConfig={requester:string;departmentBranch:string;firstApprovers:ApprovalAccount[];finalApprover:ApprovalAccount|null;isApprover:boolean;canCreate:boolean;directFinal:boolean};
export type RequestSummary={id:string;number:string;ownerName:string;partyName:string|null;subject:string;currency:string;requestAmount:string;status:FinanceStatus;createdAt:string;updatedAt:string;canDecide:boolean;firstName:string|null;finalName:string|null};
export type RequestDetails=RequestSummary & {ownerId:string;partyId:string|null;departmentBranch:string;firstId:string|null;finalId:string|null;form:FormDataFields;firstDecision:string|null;firstDecidedAt:string|null;firstReason:string;finalDecision:string|null;finalDecidedAt:string|null;finalReason:string;submittedAt:string|null;files:{id:string;name:string;mime:string;size:number}[];canEdit:boolean};
export const moneyCents=(v:string)=>{if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(v))return 0;const [whole,fraction='']=v.split('.');return Number(whole)*100+Number((fraction+'00').slice(0,2));};
export function moneyDisplay(v:string,currency:string){return new Intl.NumberFormat('tr-TR',{style:'currency',currency:currencies.includes(currency as typeof currencies[number])?currency:'TRY'}).format(moneyCents(v)/100);}
export function invoiceTotal(net:string,tax:string){return ((moneyCents(net)+moneyCents(tax))/100).toFixed(2);}
export function partyKey(s:string){return s.normalize('NFKC').trim().toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/gu,'').replace(/ı/g,'i').replace(/\s+/g,' ');}
export function excludedFinanceTitle(title:string|null,code:string|null){const name=partyKey(title??'');return ['KP-7F911CBF9A1F','KP-5682B50B0DD1'].includes(code??'')||['arac teslimat gorevlisi','teslimatci','satis danismani','satis temsilcisi','satis temsilcileri'].includes(name);}

