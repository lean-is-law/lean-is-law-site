import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {TestD1} from './sqlite-d1.mjs';

const sql=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replaceAll('\r\n','\n');
test('manual upgrade keeps orders and matches a fresh checkout database',()=>{
  const db=new DatabaseSync(':memory:'),fresh=new TestD1().db;
  const email=sql('schema/0002_customer_email.sql'),indexes=sql('manual/email-indexes.sql');
  const split=email.indexOf('CREATE INDEX');
  assert.equal(indexes.slice(indexes.indexOf('CREATE INDEX')).trim(),email.slice(split).trim());
  db.exec(sql('schema/0001_live_checkout.sql'));
  db.exec(email.slice(0,split));
  db.exec("INSERT INTO live_orders(order_id,receipt,amount_paise,currency,profile_digest,created_at,customer_email) "+
    "VALUES('sample','receipt',9900,'INR','digest',1,'buyer@example.com')");
  db.exec(indexes);db.exec(indexes);
  db.exec(sql('schema/0003_server_fulfilment.sql'));
  db.exec(sql('schema/0004_coaching.sql'));
  db.exec(sql('schema/0004_coaching.sql'));
  const row=db.prepare('SELECT * FROM live_orders').get();
  assert.equal(row.customer_email,'buyer@example.com');
  assert.equal(row.email_generation,0);assert.equal(row.pending_plan_json,null);
  for(const {name} of fresh.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()){
    for(const check of ['table_info','index_list','foreign_key_list']){
      const query='PRAGMA '+check+'('+name+')';
      assert.deepEqual(db.prepare(query).all(),fresh.prepare(query).all());
    }
  }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  db.close();fresh.close();
});
