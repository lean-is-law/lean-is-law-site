import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

export class TestD1 {
  constructor(){
    this.db=new DatabaseSync(':memory:');
    for(const file of ['0001_live_checkout','0002_customer_email','0003_server_fulfilment','0004_coaching']){
      this.db.exec(readFileSync(new URL('../schema/'+file+'.sql',import.meta.url),'utf8'));
    }
  }
  prepare(sql){
    const statement=this.db.prepare(sql);
    function bind(...args){
      return {
        bind,
        first:()=>statement.get(...args)??null,
        all:()=>({results:statement.all(...args)}),
        run:()=>({meta:statement.run(...args)})
      };
    }
    return bind();
  }
  batch(statements){
    this.db.exec('BEGIN');
    try{
      const result=statements.map(s=>s.run());
      this.db.exec('COMMIT');
      return result;
    }catch(error){this.db.exec('ROLLBACK');throw error;}
  }
}
