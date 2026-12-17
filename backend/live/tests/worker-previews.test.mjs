import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const root=new URL('../../../',import.meta.url);

test('all three Workers built on pull requests opt in to previews with no payment bindings',()=>{
  for(const path of ['wrangler.jsonc','backend/wrangler.staging.jsonc','backend/live/wrangler.production.jsonc']){
    const config=JSON.parse(readFileSync(new URL(path,root),'utf8'));
    assert.deepEqual(config.previews,{},path);
  }
});

test('payment tests use a dedicated database separate from live sales and the original sandbox',()=>{
  const config=JSON.parse(readFileSync(new URL('backend/live/wrangler.payments-test.jsonc',root),'utf8'));
  assert.equal(config.vars.PAYMENT_MODE,'test');
  assert.equal(config.d1_databases.length,1);
  const [db]=config.d1_databases;
  assert.equal(db.binding,'PAYTEST_DB');
  assert.equal(db.database_name,'leanislaw-orders-paytest');
  assert.match(db.database_id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
  for(const path of ['backend/wrangler.staging.jsonc','backend/live/wrangler.production.jsonc']){
    const other=JSON.parse(readFileSync(new URL(path,root),'utf8'));
    for(const binding of other.d1_databases){
      assert.notEqual(db.database_id.toLowerCase(),binding.database_id.toLowerCase(),path);
      assert.notEqual(db.database_name,binding.database_name,path);
    }
  }
});
