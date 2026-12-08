-- Bozza, non applicata in produzione. Da rivedere e lanciare solo dopo l'esportazione dello schema reale (vedi README)
--
-- Perché serve l'esportazione: in produzione `ua_social.dispatch` è stata riscritta più volte
-- (infra/avatar-wave.sql, avatar-model.sql, avatar-accessories.sql, avatar-studio.sql).
-- Questo file è scritto sullo schema di infra/social-schema.sql e va ricontrollato sul testo reale.
--
-- Tabelle di ua_social (tutte legate ad auth.users con on delete cascade, direttamente o via profiles/rooms):
--   profiles(user_id), rooms(owner_id), members(user_id -> profiles), messages(user_id -> profiles),
--   blocks(user_id, target_id), reports(user_id, target_id, room_id), limits(user_id)
-- Fuori da ua_social: public.gallery_admins(user_id) cascata da auth.users (un amministratore
-- non deve poter cancellare sé stesso per errore: vedi il controllo sotto).
begin;

-- 1. Cancellazione dell'account: solo l'utente autenticato, solo sé stesso.
create function ua_social.delete_account() returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
    raise exception 'ua_login_required';
  end if;
  if exists(select 1 from public.gallery_admins where user_id=uid) then
    raise exception 'ua_forbidden';  -- gli amministratori si rimuovono prima a mano
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,917));
  -- Cancellazioni esplicite: ridondanti con le cascate, ma restano corrette
  -- anche se nello schema reale qualche on delete cascade fosse diverso.
  delete from ua_social.messages where user_id=uid;
  delete from ua_social.members where user_id=uid;
  delete from ua_social.reports where user_id=uid or target_id=uid;
  delete from ua_social.blocks where user_id=uid or target_id=uid;
  delete from ua_social.rooms where owner_id=uid;      -- porta via anche messaggi e presenze degli altri in quella sala
  delete from ua_social.limits where user_id=uid;
  delete from ua_social.profiles where user_id=uid;
  -- Riga di accesso: dopo questa l'email e la password non esistono più.
  delete from auth.users where id=uid;
  return '{}'::jsonb;
end $$;
revoke all on function ua_social.delete_account() from public,anon,authenticated;
grant execute on function ua_social.delete_account() to authenticated;

-- Ingresso pubblico diretto (alternativa al ramo di dispatch qui sotto, stessa logica del gateway):
create function public.ua_delete_account() returns jsonb
language sql security invoker set search_path='' as $$ select ua_social.delete_account() $$;
revoke all on function public.ua_delete_account() from public,anon;
grant execute on function public.ua_delete_account() to authenticated;

-- 2. Ramo da aggiungere a ua_social.dispatch (NON riscritto qui). Nel testo reale della funzione:
--    a) nell'elenco  `if action not in ('profile','save_profile',...,'suspend')`  aggiungere  'delete_account';
--    b) subito dopo il blocco  `elsif action in ('moderation','suspend') then ... end if;`
--       e PRIMA di  `if not exists(select 1 from ua_social.profiles where user_id=uid) then raise ... ua_profile_required`
--       (così anche chi non ha mai salvato il profilo può cancellarsi) aggiungere un ramo:
--
--         elsif action='delete_account' then
--           return ua_social.delete_account();
--
--    Nota: dispatch rifiuta i profili sospesi (ua_suspended) prima di arrivare qui. Decidere con il legale se
--    una persona sospesa può cancellarsi (consigliato di sì: spostare il controllo di sospensione dopo
--    questo ramo oppure escludere 'delete_account' dal controllo).
--    Il limite di frequenza di dispatch scrive in ua_social.limits: la cancellazione lo elimina insieme al resto.

-- 3. Pulizia notturna. Colonne reali: messages.created_at, rooms.expires_at, reports.created_at.
--    Le segnalazioni NON hanno una colonna di stato «chiusa»: si usa l'età (90 giorni). [da decidere]
--    Attenzione: reports.room_id è on delete cascade, quindi cancellare una sala cancella le sue segnalazioni.
--    Per questo le sale scadute si tolgono solo se non hanno segnalazioni ancora da conservare.
create function ua_social.cleanup() returns jsonb
language plpgsql security definer set search_path='' as $$
declare m bigint; r bigint; s bigint; l bigint;
begin
  delete from ua_social.messages where created_at < now() - interval '48 hours'
    and not exists(select 1 from ua_social.reports rp where rp.room_id=ua_social.messages.room_id);  -- messaggi di sale segnalate restano con la segnalazione
  get diagnostics m = row_count;
  delete from ua_social.reports where created_at < now() - interval '90 days';
  get diagnostics s = row_count;
  delete from ua_social.rooms where expires_at < now() - interval '48 hours'
    and not exists(select 1 from ua_social.reports rp where rp.room_id=ua_social.rooms.id);
  get diagnostics r = row_count;
  delete from ua_social.limits where at < now() - interval '1 day';
  get diagnostics l = row_count;
  return jsonb_build_object('messages',m,'reports',s,'rooms',r,'limits',l);
end $$;
revoke all on function ua_social.cleanup() from public,anon,authenticated;

-- 4. Programmazione (richiede l'estensione pg_cron, da abilitare da Supabase: Database > Extensions).
--    Da lanciare a mano, una volta, dopo aver verificato che pg_cron sia attivo. Ogni notte alle 03:15 UTC.
-- select cron.schedule('ua-social-cleanup','15 3 * * *','select ua_social.cleanup()');
-- Per toglierla:  select cron.unschedule('ua-social-cleanup');
commit;
