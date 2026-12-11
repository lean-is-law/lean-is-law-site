import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

test('all three Workers built on pull requests opt in to previews with no payment bindings',()=>{
  const root=new URL('../../../',import.meta.url);
  for(const path of ['wrangler.jsonc','backend/wrangler.staging.jsonc','backend/live/wrangler.production.jsonc']){
    const config=JSON.parse(readFileSync(new URL(path,root),'utf8'));
    assert.deepEqual(config.previews,{},path);
  }
});
