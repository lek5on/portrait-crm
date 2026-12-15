select to_char(at at time zone 'Europe/Moscow','YYYY-MM') as month,sum(paid) as revenue
from orders join (select parent,min(at) as at from history where stage=4 group by parent) p on p.parent=orders.id group by 1 order by 1;
select stage,count(distinct parent) as total from (select id as stage,position,archived from stages where id<>0) s left join history using(stage) group by stage,position,archived having not archived or count(parent)>0 order by archived,position,stage;
with reached as (select parent,bool_or(stage not in (0,8)) active,bool_or(stage=4) converted from history group by parent)
select channel,round(100.0*count(*) filter(where converted)/count(*),2) conversion,round(avg(paid),2) ticket from orders join reached on parent=id where active group by channel;
with payments as (select parent,min(at) as moment from history where stage=4 group by parent)
select round(avg(extract(epoch from (sent-moment))/86400),2) as days from payments p join lateral (select min(at) sent from history where parent=p.parent and stage=6 and at>moment) s on true;
select o.id,status,max(at) as since from orders o join history h on h.parent=o.id and h.stage=status where deleted_at is null and status not in (0,7,8) group by o.id having max(at)<now()-interval '5 days' order by since;
