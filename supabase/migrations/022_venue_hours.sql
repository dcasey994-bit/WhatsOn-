-- 022: A venue's standard opening times and kitchen times.
--
-- One jsonb per week, a key per day: { "mon": {"open":"12:00","close":"23:00"},
-- "tue": null, ... } — null is closed that day; the whole column null means
-- not set (kitchen: or no kitchen to show). A close at or before the open
-- time runs past midnight. Shaped and read by src/data/openingHours.js.
--
-- The old free-text opening_hours stays as a fallback for venues that have
-- not set the new times yet.

alter table venues add column if not exists hours         jsonb;
alter table venues add column if not exists kitchen_hours jsonb;

alter table venues drop constraint if exists venues_hours_shape;
alter table venues add  constraint venues_hours_shape check (
  hours is null or (jsonb_typeof(hours) = 'object' and pg_column_size(hours) < 2000)
);
alter table venues drop constraint if exists venues_kitchen_hours_shape;
alter table venues add  constraint venues_kitchen_hours_shape check (
  kitchen_hours is null or (jsonb_typeof(kitchen_hours) = 'object' and pg_column_size(kitchen_hours) < 2000)
);
