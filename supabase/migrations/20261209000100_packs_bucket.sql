-- Paquetes de contenido publicados (roadmap P46). El contenido del curso es público: cualquiera lo lee por
-- /storage/v1/object/public/packs/... sin sesión. Solo el pipeline lo escribe, con la clave de servicio, que
-- se salta RLS; no hay políticas para anon ni authenticated sobre este bucket, así que no pueden subir,
-- cambiar ni borrar nada.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('packs', 'packs', true, 10485760, array['application/json'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
