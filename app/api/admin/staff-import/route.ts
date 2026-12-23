import {currentIdentity} from '@/lib/auth';
import {canManageWindyHub} from '@/lib/permissions';
import {identityFor} from '@/lib/auth-core';
import {AppError,digest,readJSON} from '@/lib/security';
import {fail,json} from '@/lib/http';
import {transaction,lock} from '@/lib/db';
import {importRoster} from './roster';

export const dynamic='force-dynamic';
// This one-time operation is bound to one reviewed input and one operator.
// The approved file stays out of source control and the browser bundle.
const approved='250ba0e4e6f014551b1f1240bd87eedb00c643b51c1581bc4bea887c3f31abbd';
export async function POST(request:Request){
  try{
    const actor=await currentIdentity();
    if(!actor || actor.must_change_password || actor.username!=='ebuyukkircali' ||
       !actor.roles.includes('SUPER_ADMIN'))throw new AppError(403,'Yetkiniz bulunmuyor.');
    const {source,apply,renew}=await readJSON(request);
    if(typeof source!=='string'||digest(source)!==approved||typeof apply!=='boolean'||
       typeof renew!=='boolean'||(!apply&&renew))throw new AppError(400,'Onaylı aktarım dosyasını seçin.');
    const result=await transaction(async db=>{
      await lock(db);
      const live=await identityFor(db,actor.id);
      if(!live||live.must_change_password||live.username!==actor.username||
         !canManageWindyHub(live))throw new AppError(403,'Oturum yetkisi değişti.');
      return importRoster(db,live.id,JSON.parse(source),apply,renew,approved);
    });
    return json(result);
  }catch(error){return fail(error);}
}
