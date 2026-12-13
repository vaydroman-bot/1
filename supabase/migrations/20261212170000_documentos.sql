-- Gestión Compraventa · datos en la nube
--
-- Cada fila es un documento de la app (ajustes, una factura emitida, una recibida o un coche),
-- guardado tal cual en JSON. Cada usuario solo puede leer y escribir sus propias filas.
-- Al borrar en la app la fila no se elimina: se marca como borrada para que el resto de
-- dispositivos se enteren al sincronizar.

create table public.documentos (
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  lista       text        not null check (lista in ('ajustes', 'emitidas', 'recibidas', 'coches')),
  id          text        not null check (length(id) between 1 and 200),
  datos       jsonb,
  borrado     boolean     not null default false,
  actualizado timestamptz not null default now(),
  primary key (user_id, lista, id),
  check (borrado or datos is not null)
);

comment on table public.documentos is 'Documentos de la app Gestión Compraventa, uno por fila y por usuario.';

-- Para traer solo lo cambiado desde la última sincronización
create index documentos_cambios on public.documentos (user_id, actualizado);

-- La hora de cada cambio la pone el servidor, no el móvil (que puede tener la hora mal)
create function public.documentos_marcar_cambio() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado := clock_timestamp();
  new.user_id := auth.uid();
  return new;
end $$;

create trigger documentos_marcar_cambio
  before insert or update on public.documentos
  for each row execute function public.documentos_marcar_cambio();

-- Seguridad: cada usuario ve y cambia solo lo suyo
alter table public.documentos enable row level security;

create policy "leer lo propio" on public.documentos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "crear lo propio" on public.documentos
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "cambiar lo propio" on public.documentos
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Sin política de borrado: las filas no se eliminan desde la app (se marcan como borradas).
revoke all on public.documentos from anon;
grant select, insert, update on public.documentos to authenticated;
