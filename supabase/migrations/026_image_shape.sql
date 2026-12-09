-- 026: portrait images.
--
-- An event image or venue cover is cropped on upload to one of two shapes,
-- chosen by whoever uploads it: landscape (16:9, as before) or portrait (4:5,
-- the Instagram portrait size, for posters). Pages lay themselves out by it.
-- Everything uploaded before this is landscape.

alter table events add column if not exists image_shape text not null default 'landscape';
alter table venues add column if not exists cover_shape text not null default 'landscape';

alter table events drop constraint if exists events_image_shape_check;
alter table events add constraint events_image_shape_check check (image_shape in ('landscape','portrait'));

alter table venues drop constraint if exists venues_cover_shape_check;
alter table venues add constraint venues_cover_shape_check check (cover_shape in ('landscape','portrait'));
