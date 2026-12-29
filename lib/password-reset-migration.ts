import {readFile} from 'node:fs/promises';
import {transaction,lock} from './db';
export async function migratePasswordReset(){
 const sql=await readFile(new URL('../db/020_password_reset.sql',import.meta.url),'utf8');
 await transaction(async db=>{await lock(db);await db.query(sql);});
}
