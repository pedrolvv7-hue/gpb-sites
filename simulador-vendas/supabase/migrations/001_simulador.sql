-- Backend do simulador no Supabase: fila persistente + agendamento com pg_cron.
-- Tudo fica no schema "simulador", que não é exposto pela API pública (PostgREST).

create extension if not exists pg_cron;
create extension if not exists pg_net;
create schema if not exists simulador;
revoke all on schema simulador from anon, authenticated, public;

create table if not exists simulador.settings (
  key   text primary key,
  value text not null
);

create table if not exists simulador.subscriptions (
  id          uuid primary key default gen_random_uuid(),
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  token_hash  text not null,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Cada envio (até 50.000 notificações) é UMA linha. next_at é o próximo disparo.
create table if not exists simulador.jobs (
  id              uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references simulador.subscriptions(id) on delete cascade,
  status          text not null check (status in ('running','paused','done','cancelled','failed')),
  total           int  not null check (total between 1 and 50000),
  sent            int  not null default 0,
  interval_ms     int  not null check (interval_ms >= 0),
  amount_cents    int  not null check (amount_cents between 1 and 100000000),
  next_at         timestamptz,
  remaining_ms    int,
  failures        int  not null default 0,
  last_error      text,
  locked_until    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists jobs_due on simulador.jobs (next_at) where status = 'running';
-- No máximo um envio ativo por aparelho.
create unique index if not exists jobs_one_active on simulador.jobs (subscription_id) where status in ('running','paused');

create table if not exists simulador.events (
  job_id       uuid not null references simulador.jobs(id) on delete cascade,
  seq          int  not null,
  amount_cents int  not null,
  sent_at      timestamptz not null default now(),
  primary key (job_id, seq)
);

alter table simulador.settings      enable row level security;
alter table simulador.subscriptions enable row level security;
alter table simulador.jobs          enable row level security;
alter table simulador.events        enable row level security;

-- Chamado pelo pg_cron a cada 5 s. Só aciona a Edge Function quando existe algo para enviar
-- nos próximos 5 s, para não gastar invocações à toa.
create or replace function simulador.kick() returns void
language plpgsql security definer set search_path = simulador, public as $$
declare
  v_url    text := (select value from simulador.settings where key = 'dispatch_url');
  v_secret text := (select value from simulador.settings where key = 'dispatch_secret');
begin
  if v_url is null then return; end if;
  if exists (select 1 from simulador.jobs where status = 'running' and next_at <= now() + interval '5 seconds'
             and (locked_until is null or locked_until < now())) then
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-dispatch-secret', v_secret),
      body := '{}'::jsonb,
      timeout_milliseconds := 25000
    );
  end if;
  -- limpeza: envios encerrados há mais de 7 dias
  if extract(minute from now()) = 0 and extract(second from now()) < 5 then
    delete from simulador.jobs where status not in ('running','paused') and updated_at < now() - interval '7 days';
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname = 'simulador-dispatch';
select cron.schedule('simulador-dispatch', '5 seconds', 'select simulador.kick()');

-- Atualização para quem já tinha a versão anterior (intervalo mínimo de 5 s e sem lotes).
alter table simulador.jobs add column if not exists locked_until timestamptz;
alter table simulador.jobs drop constraint if exists jobs_interval_ms_check;
alter table simulador.jobs add constraint jobs_interval_ms_check check (interval_ms >= 0); -- 0 = instantâneo

-- Variação de valor: lista de valores e controle de repetição (no máximo 3 iguais seguidos).
alter table simulador.jobs add column if not exists amounts int[];
alter table simulador.jobs add column if not exists last_amount int;
alter table simulador.jobs add column if not exists repeat_count int not null default 0;
