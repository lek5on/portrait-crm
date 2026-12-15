-- Месяц первой оплаты по Москве и сумма на момент оплаты.
with payments as (
    select parent, min(at) as paid_at from history where stage = 4 group by parent
)
select to_char(paid_at at time zone 'Europe/Moscow', 'YYYY-MM') as month,
       sum(paid) as revenue, count(*) as payments
from orders join payments on parent = id
group by 1 order by 1;

-- В каждом этапе один заказ учитывается один раз, даже при возврате.
select s.id as stage, s.name, s.archived, count(distinct h.parent) as total
from stages s left join history h on h.stage = s.id
where s.id <> 0
group by s.id
having not s.archived or count(h.parent) > 0
order by s.archived, s.position, s.id;

with reached as (
    select parent, bool_or(stage not in (0, 8)) active, bool_or(stage = 4) converted
    from history group by parent
)
select channel, count(*) as orders, count(*) filter (where converted) as payments,
       round(100.0 * count(*) filter (where converted) / count(*), 2) as conversion,
       round(avg(paid) filter (where converted), 2) as ticket
from orders join reached on parent = id
where active
group by channel order by orders desc, channel;

with payments as (
    select parent, min(at) as moment from history where stage = 4 group by parent
)
select round(avg(extract(epoch from (sent - moment)) / 86400), 2) as days,
       count(sent) as shipped
from payments p join lateral (
    select min(at) sent from history where parent = p.parent and stage = 6 and at > moment
) s on true;

-- Только рабочие заказы. Срок считается от последнего входа в текущий этап.
select o.id, o.client, c.name, o.channel, o.status, s.name as stage_name,
       max(h.at) as since, floor(extract(epoch from (now() - max(h.at))) / 86400)::int as days
from orders o join history h on h.parent = o.id and h.stage = o.status
join clients c on c.id = o.client join stages s on s.id = o.status
where o.deleted_at is null and o.status not in (0, 7, 8)
group by o.id, c.id, s.id
having max(h.at) < now() - interval '5 days'
order by since, o.id;
