import {readFile} from 'node:fs/promises';
import {DB,database,transaction,lock} from './db';
export async function applyFinanceMigration(db:DB,verifyAccounts=true){
 await db.query(await readFile(new URL('../db/018_finance.sql',import.meta.url),'utf8'));
 await db.query(await readFile(new URL('../db/019_finance_direct.sql',import.meta.url),'utf8'));
 if(verifyAccounts){
  const r=await db.query<{total:number}>(`SELECT count(*)::int AS total FROM finance_approval_accounts a JOIN users u ON u.id=a.user_id WHERE u.status IN('ACTIVE','ON_LEAVE') AND u.archived_at IS NULL`);
  if(r.rows[0]?.total!==4)throw Error('Finance approval account validation failed');
 }
}
export async function migrateFinanceProduction(){database();await transaction(async db=>{await lock(db);await applyFinanceMigration(db,true);});}

