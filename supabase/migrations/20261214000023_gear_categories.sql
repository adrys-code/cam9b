-- The club's own gear categories (its inventory groups): Escalada, Excursionisme, Neu, Samarretes,
-- Material per equipar, Altres. The old values (rope, hardware, protection, camping) stay valid so
-- existing rows and history keep working; the app no longer offers them.
-- Placed so the enum sort order (used by `order by category`) matches the app's order.
-- Only ADD VALUE here: a new value can't be used in the transaction that adds it.
alter type public.gear_category add value if not exists 'climbing' before 'snow';
alter type public.gear_category add value if not exists 'hiking' before 'snow';
alter type public.gear_category add value if not exists 'tshirts' before 'other';
alter type public.gear_category add value if not exists 'bolting' before 'other';
