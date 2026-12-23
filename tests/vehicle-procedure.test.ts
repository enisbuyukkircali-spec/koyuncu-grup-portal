import test from 'node:test';
import assert from 'node:assert/strict';
import {parseVehicleProcedure} from '../lib/vehicle-procedure';

const sample=['Başlık A\nKoşul A','Başlık B\nKoşul B','Başlık C\nKoşul C',
  'Limitler\nBir – 10 TL\nİki – 20 TL\nÜç – 30 TL','Bilgi','Uyarı',
  'Bir\nAAAA – Araç A\nBBBB – Araç A','İki\nCCCC – Test-2','Üç\nDDDD – Model X 1.5','Not'].join('\n\n');

test('renders every code once, keeping distinct codes for the same car and the group limits',()=>{
  for(const input of [sample,sample.replaceAll('\n','\r\n')]){
    const d=parseVehicleProcedure(input);
    assert.ok(d);
    assert.deepEqual(d.groups.map(g=>g.cars.length),[2,1,1]);
    assert.equal(d.groups[2].limit,'30 TL');
    assert.equal(d.groups[2].cars[0].model,'Model X 1.5');
    assert.equal(d.groups[1].cars[0].model,'Test-2');
    assert.equal(d.privacy,'Not');
  }
});
test('unrecognized or inconsistent edits fall back to complete plain text',()=>{
  for(const bad of [null,undefined,'',sample+'\n\nYeni',sample.replace('CCCC','AAAA'),sample.replace('Bir –','Dört –'),sample.replace('BBBB –','')]){
    assert.equal(parseVehicleProcedure(bad),null);
  }
});
