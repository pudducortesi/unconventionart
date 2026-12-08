import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {DEFAULT_AVATAR} from '../js/museum/social-model.js';

test('Un utente cancella sé stesso e i suoi messaggi spariscono; la pulizia notturna funziona',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;
    grant usage on schema auth,public to anon,authenticated;
    create table public.gallery_admins(user_id uuid primary key references auth.users(id) on delete cascade);
    grant select on public.gallery_admins to authenticated;`);
  const [a,b,admin]=[1,2,3].map(n=>`10000000-0000-4000-8000-00000000000${n}`);
  for(const id of [a,b,admin])await db.query('insert into auth.users(id) values($1)',[id]);
  await db.query('insert into public.gallery_admins values($1)',[admin]);
  await db.exec(await readFile('infra/social-schema.sql','utf8'));
  await db.exec(await readFile('infra/delete-account.sql','utf8'));
  const identity=async id=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role authenticated');};
  const rpc=async(action,payload={})=>(await db.query('select public.ua_social($1,$2::jsonb) as result',[action,JSON.stringify(payload)])).rows[0].result;
  const count=async(sql,args=[])=>{await db.exec('reset role');return Number((await db.query(sql,args)).rows[0].n);};
  const clear=async()=>{await db.exec('reset role');await db.exec('delete from ua_social.limits');};

  for(const [i,id] of [a,b].entries()){await identity(id);await rpc('save_profile',{name:'Visitor '+i,avatar:DEFAULT_AVATAR});}
  await identity(a);const room=await rpc('create',{name:'Sala di prova'});
  await identity(b);await rpc('join',{invite:room.invite});
  await clear();await identity(a);await rpc('chat',{room:room.id,body:'messaggio di A'});
  await clear();await identity(b);await rpc('chat',{room:room.id,body:'messaggio di B'});
  await clear();await identity(b);await rpc('block',{room:room.id,target:a}).catch(()=>{});
  assert.equal(await count('select count(*) n from ua_social.messages'),2);

  // Utente anonimo (nessuna identità) rifiutato.
  await clear();await identity(null);
  await assert.rejects(db.query('select public.ua_delete_account()'),/ua_login_required/);
  // Un amministratore non si cancella per errore.
  await identity(admin);await assert.rejects(db.query('select public.ua_delete_account()'),/ua_forbidden/);

  // B cancella sé stesso: sparisce B ma non A.
  await identity(b);await db.query('select public.ua_delete_account()');
  assert.equal(await count('select count(*) n from auth.users where id=$1',[b]),0);
  assert.equal(await count('select count(*) n from ua_social.profiles where user_id=$1',[b]),0);
  assert.equal(await count('select count(*) n from ua_social.messages where user_id=$1',[b]),0);
  assert.equal(await count('select count(*) n from ua_social.members where user_id=$1',[b]),0);
  assert.equal(await count('select count(*) n from ua_social.messages where user_id=$1',[a]),1);
  assert.equal(await count('select count(*) n from auth.users where id=$1',[a]),1);

  // A cancella sé stesso: la sua sala sparisce con tutto il contenuto.
  await identity(a);await db.query('select public.ua_delete_account()');
  for(const tab of ['profiles','rooms','members','messages','blocks','reports','limits'])
    assert.equal(await count(`select count(*) n from ua_social.${tab}`),0,tab);

  // Pulizia notturna: nuovi dati, poi invecchiati.
  await db.exec('reset role');
  const [c,d]=['4','5'].map(n=>`10000000-0000-4000-8000-00000000000${n}`);
  for(const id of [c,d])await db.query('insert into auth.users(id) values($1)',[id]);
  for(const id of [c,d])await db.query("insert into ua_social.profiles(user_id,name,avatar) values($1,'Nome prova',$2)",[id,JSON.stringify(DEFAULT_AVATAR)]);
  const old=(await db.query("insert into ua_social.rooms(owner_id,name,expires_at) values($1,'Vecchia',now()-interval '3 days') returning id",[c])).rows[0].id;
  const live=(await db.query("insert into ua_social.rooms(owner_id,name) values($1,'Attiva') returning id",[c])).rows[0].id;
  await db.query("insert into ua_social.members(room_id,user_id) values($1,$2),($3,$2)",[old,c,live]);
  await db.query("insert into ua_social.messages(room_id,user_id,body,created_at) values($1,$2,'vecchio',now()-interval '3 days'),($3,$2,'vecchio ma attiva',now()-interval '3 days'),($3,$2,'recente',now())",[old,c,live]);
  await db.query("insert into ua_social.reports(user_id,target_id,room_id,reason,created_at) values($1,$2,$3,'prova',now()-interval '100 days')",[d,c,old]);
  const out=(await db.query('select ua_social.cleanup() r')).rows[0].r;
  assert.equal(out.reports,1);
  assert.equal(await count('select count(*) n from ua_social.messages'),1); // resta solo il recente
  assert.equal(await count('select count(*) n from ua_social.rooms where id=$1',[old]),0);
  assert.equal(await count('select count(*) n from ua_social.rooms where id=$1',[live]),1);
});
