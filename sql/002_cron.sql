-- Calls /api/cron/tick every minute. Run this after the scheduling code is live on Vercel.
-- Supabase dashboard > SQL Editor > New query > paste.
-- Replace the two PASTE values in the editor, then Run. Never save them in this file.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- The same value as CRON_SECRET in Vercel, kept encrypted in Supabase Vault.
delete from vault.secrets where name = 'ezfocus_cron_secret';
select vault.create_secret('PASTE_CRON_SECRET', 'ezfocus_cron_secret');

-- Running this again replaces the job with the same name.
select cron.schedule(
  'ezfocus-tick',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://PASTE_YOUR_SITE.vercel.app/api/cron/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets where name = 'ezfocus_cron_secret'
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- To check it, wait two minutes and run:
--   select status_code, content, created from net._http_response order by created desc limit 5;
-- To stop it:
--   select cron.unschedule('ezfocus-tick');
