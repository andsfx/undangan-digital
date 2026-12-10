-- 20261210000000_security_hardening
-- Isolasi multi-tenant pada tabel `vendors` dan `vendor_contacts`.
--
-- Katalog vendor bawaan hasil seed (`created_by is null`) bersifat read-only
-- bagi seluruh pengguna terautentikasi. Vendor buatan pengguna hanya bisa
-- dibaca, diubah, dan dihapus oleh pembuatnya (`created_by = auth.uid()`).
-- Catatan kontak CRM (`vendor_contacts`) bersifat privat per pengguna.

create index if not exists vendors_created_by_idx
  on vendors (created_by) where deleted_at is null;

create index if not exists vendor_contacts_created_by_vendor_idx
  on vendor_contacts (created_by, vendor_id);

-- ---------- vendors ----------

drop policy if exists vendors_select_authenticated on vendors;
create policy vendors_select_authenticated on vendors
  for select to authenticated
  using (created_by is null or created_by = auth.uid());

drop policy if exists vendors_insert_authenticated on vendors;
create policy vendors_insert_authenticated on vendors
  for insert to authenticated
  with check (created_by = auth.uid());

drop policy if exists vendors_update_authenticated on vendors;
create policy vendors_update_authenticated on vendors
  for update to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

drop policy if exists vendors_delete_authenticated on vendors;
create policy vendors_delete_authenticated on vendors
  for delete to authenticated
  using (created_by = auth.uid());

-- ---------- vendor_contacts ----------

drop policy if exists vendor_contacts_select_authenticated on vendor_contacts;
create policy vendor_contacts_select_authenticated on vendor_contacts
  for select to authenticated
  using (created_by = auth.uid());

drop policy if exists vendor_contacts_insert_authenticated on vendor_contacts;
create policy vendor_contacts_insert_authenticated on vendor_contacts
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (
      select 1 from public.vendors v
      where v.id = vendor_contacts.vendor_id
        and v.deleted_at is null
        and (v.created_by is null or v.created_by = auth.uid())
    )
  );

drop policy if exists vendor_contacts_delete_authenticated on vendor_contacts;
create policy vendor_contacts_delete_authenticated on vendor_contacts
  for delete to authenticated
  using (created_by = auth.uid());
