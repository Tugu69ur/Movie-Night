update public.categories
   set name = 'Драм',
       description = 'Дүрийн сэтгэл, хүний түүхийг өгүүлэх намуухан кинонууд.'
 where slug = 'drama';

update public.categories
   set name = 'Инээдэм',
       description = 'Богино, хөгжилтэй — эхлэхэд нэмэлт зүйл хэрэггүй.'
 where slug = 'comedy';

update public.categories
   set name = 'Баримтат кино',
       description = 'Бодит хүмүүс, бодит газар, арван хоёр минут.'
 where slug = 'documentary';

update public.categories
   set name = 'Анимэйшн',
       description = 'Гараар зурсан, зогсоосон хөдөлгөөнт болон бусад төрлийн кино.'
 where slug = 'animation';

update public.categories
   set name = 'Триллер',
       description = 'Богино хугацаанд улам нэмэгдэх түгшүүр.'
 where slug = 'thriller';

update public.categories
   set name = 'Туршилтын кино',
       description = 'Хэлбэр, илэрхийллийг урьтал болгосон кинонууд.'
 where slug = 'experimental';

update public.films
   set title = case slug
         when 'the-last-tram' then 'Сүүлчийн трамвай'
         when 'salt-flats' then 'Давст тал'
         when 'proofreader' then 'Эх хянагч'
         when 'ninety-seconds-of-silence' then 'Ерэн секунд чимээгүй'
         when 'the-understudy-waits' then 'Орлон тоглогч хүлээсээр'
         when 'return-policy' then 'Буцаалтын журам'
         when 'low-tide-every-day' then 'Өдөр бүрийн татралт'
         when 'the-night-shift-choir' then 'Шөнийн ээлжийн найрал'
         when 'paper-weather' then 'Цаасан цаг агаар'
         when 'grandmother-machine' then 'Эмээгийн машин'
         when 'do-not-disturb-4b' then 'Бүү саад бол: 4B'
         when 'thirteen-frames' then 'Арван гурван кадр'
         when 'unfinished-business' then 'Дуусаагүй ажил'
         when 'working-title-two' then 'Түр нэр: хоёр'
       end,
       synopsis = case slug
         when 'the-last-tram' then 'Хаагдсан шугамын сүүлчийн аялалд гарсан шөнийн жолооч нэг зорчигч илүү суулгажээ.'
         when 'salt-flats' then 'Хөндийрсөн хоёр эгч дүү үнс цацахаар дөрвөн цаг явсан ч хаана цацахаа тохирч чадахгүй.'
         when 'proofreader' then 'Эх хянагч эмэгтэй номын захад өөрийн амьдралын алдааг зассан тэмдэглэлүүд олж эхэлнэ.'
         when 'ninety-seconds-of-silence' then 'Радиогийн хөтлөгч шууд нэвтрүүлгийн үеэр дуугаа алдахад станц цацалтаа үргэлжлүүлнэ.'
         when 'the-understudy-waits' then 'Нээлтийн үдэш болж, гол дүрийн жүжигчин ирсэнгүй. Нэг хувцас солих өрөөнд өрнөх инээдэм.'
         when 'return-policy' then 'Нэгэн эр аль хэдийн хангалттай хэрэглэсэн нь илт бэлгээ буцаахыг оролдоно.'
         when 'low-tide-every-day' then 'Нарийссаар буй голын адагт үлдсэн сүүлчийн хясаа түүгч ажлаа яагаад орхиогүйгээ ярьж өгнө.'
         when 'the-night-shift-choir' then 'Эмнэлгийн цэвэрлэгчид өглөөний дөрөв, таван цагийн хооронд дуулна.'
         when 'paper-weather' then 'Өглөө бүр цаг агаарын мэдээг гараар нугалж хийдэг зогсоосон хөдөлгөөнт хот.'
         when 'grandmother-machine' then 'Үе дамжсан жор болон тэдгээрийг санадаг төхөөрөмжийн тухай гараар зурсан богино кино.'
         when 'do-not-disturb-4b' then 'Зочид буудлын шөнийн менежер нэг зочныг ганц орой гурван удаа бүртгүүлэхийг харна.'
         when 'thirteen-frames' then 'Киноны оператор үзүүлж буй кино бүрд хулгайлсан нэг секундийг нэмж эвлүүлнэ.'
         when 'unfinished-business' then 'Эвлүүлгийн хувилбар түгжээтэй. Дууны найруулга хийгдээгүй.'
         when 'working-title-two' then 'Түр эвлүүлэг. Нийтэд гаргах болоогүй.'
       end
 where slug in (
   'the-last-tram',
   'salt-flats',
   'proofreader',
   'ninety-seconds-of-silence',
   'the-understudy-waits',
   'return-policy',
   'low-tide-every-day',
   'the-night-shift-choir',
   'paper-weather',
   'grandmother-machine',
   'do-not-disturb-4b',
   'thirteen-frames',
   'unfinished-business',
   'working-title-two'
 );

drop index public.films_search_idx;
alter table public.films drop column search_vector;

alter table public.films
  add column search_vector tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(director, '')), 'B') ||
    setweight(to_tsvector('simple',
      coalesce(public.immutable_join(cast_members, ' '), '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(synopsis, '')), 'C')
  ) stored;

create index films_search_idx on public.films using gin (search_vector);

create or replace function public.search_film_ids(
  p_query text,
  p_limit int default 500
)
returns uuid[]
language plpgsql
security invoker
set search_path = public
as $fn$
declare
  v_ids uuid[];
begin
  if p_query is null or btrim(p_query) = '' then
    return array[]::uuid[];
  end if;

  perform public.enforce_rate_limit('search', public.rate_limit_searches_per_minute(), 60);

  select array_agg(matches.id order by matches.rank desc, matches.id asc)
    into v_ids
  from (
    select f.id as id,
           ts_rank_cd(f.search_vector, to_tsquery('simple', p_query)) as rank
    from public.films f
    where f.search_vector @@ to_tsquery('simple', p_query)
    order by rank desc, f.id asc
    limit greatest(coalesce(p_limit, 500), 1)
  ) as matches;

  return coalesce(v_ids, array[]::uuid[]);
end;
$fn$;
