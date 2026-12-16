-- The admins hear about every return, not only returns with an incident (notify-gear 'returned').
-- Bookkeeping like notified_reserved_at / notified_incident_at: written only by the Edge Function
-- (service role), claimed atomically so each return is announced once.
alter table public.gear_reservations add column notified_returned_at timestamptz;
