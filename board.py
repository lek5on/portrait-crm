from typing import Literal
from pydantic import AwareDatetime
import json
from fastapi import APIRouter
from pydantic import BaseModel, Field
from database import db
from ai_config import configured
from workflow import lock, check, available

router = APIRouter()
Sort = Literal["manual", "new", "old", "high", "low", "name", "reverse", "deadline", "late"]


class BoardQuery(BaseModel):
    directory: bool = False
    client_sort: Literal["name", "reverse", "new", "old", "many", "few", "sum", "sumAsc"] = "name"
    frequency: str = ""
    channel: str = ""
    stage: str = ""
    search: str = ""
    amount: str = ""
    sorts: dict[int, Sort] = {}
    table: bool = False
    sort: Sort = "new"
    column: int | None = None
    offset: int = Field(default=0, ge=0)
    limits: dict[int, int] = {}


# Whitelisted SQL only. Client input is bound separately.
ordering = {
    "manual": ("coalesce(o.manual_rank,-o.id::bigint)", ""),
    "new": ("o.id", " desc"),
    "old": ("o.id", ""),
    "high": ("total", " desc nulls last"),
    "low": ("total", " nulls last"),
    "name": ("c.name", ""),
    "reverse": ("c.name", " desc"),
    "deadline": (
        """case when o.deadline ~ '^[0-9]{2}[.][0-9]{2}[.][0-9]{4}$' then substr(o.deadline,7,4)||substr(o.deadline,4,2)||left(o.deadline,2) end""",
        " nulls last",
    ),
}
ordering["late"] = (ordering["deadline"][0], " desc nulls last")
clients_sql = """select *,coalesce((select json_agg(i) from identities i where client=clients.id),'[]') identities from clients"""


PAGE_SIZE = 30
client_sorts = {
    "name": "name,id",
    "reverse": "name desc,id",
    "new": "id desc",
    "old": "id",
    "many": "order_count desc,name,id",
    "few": "order_count,name,id",
    "sum": "volume desc,name,id",
    "sumAsc": "volume,name,id",
}


def client_list(c, x):
    terms = ["c.deleted_at is null"]
    params = []
    if x.channel:
        terms.append(
            """(exists(select 1 from identities where client=c.id and channel::text=%s)
         or exists(select 1 from orders where client=c.id and deleted_at is null and channel::text=%s))"""
        )
        params.extend([x.channel, x.channel])
    if x.stage:
        terms.append(
            "exists(select 1 from orders o join stages s on s.id=o.status where o.client=c.id and o.deleted_at is null and s.name=%s)"
        )
        params.append(x.stage)
    if x.search.strip():
        terms.append(
            """strpos(lower(translate(concat_ws(' ',c.name,c.contact,'#'||c.id,
        (select string_agg(value,' ') from identities where client=c.id),
        (select string_agg('№'||id,' ') from orders where client=c.id and deleted_at is null)),
        'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ','абвгдеёжзийклмнопрстуфхцчшщъыьэюя')), %s)>0"""
        )
        params.append(x.search.strip().lower())
    terms.append(
        {
            "Повторные": "order_count>1",
            "Без заказов": "order_count=0",
            "С перепиской": "exists(select 1 from messages where client=c.id)",
        }.get(x.frequency, "true")
    )
    sort = client_sorts[x.client_sort]
    # Only sorting by volume requires computing amounts before pagination.
    volume = """(select coalesce(sum(i.price),0) from orders o
        join items i on i.parent=o.id where o.client=c.id and o.deleted_at is null) as volume,"""
    by_volume = x.client_sort in ("sum", "sumAsc")
    rows = c.execute(
        f"""with filtered as (
      select c.*,stats.order_count,{volume if by_volume else ""}count(*) over() as full_count
      from clients c cross join lateral (
        select count(*) as order_count
        from orders where client=c.id and deleted_at is null
      ) stats where {' and '.join(terms)}
      order by {sort} limit %s offset %s
    ) select c.*,{" " if by_volume else volume}coalesce((select json_agg(i) from identities i where client=c.id),'[]') identities
      from filtered c order by {sort}""",
        [*params, PAGE_SIZE, x.offset],
    ).fetchall()
    return dict(
        clients=rows,
        clientTotal=rows[0]["full_count"] if rows else 0,
        orders=[],
        messages=[],
        stages=(
            c.execute("select * from stages order by position,id").fetchall()
            if not x.offset
            else []
        ),
    )


@router.post("/api/data")
def board(x: BoardQuery):
    with db() as c:
        c.execute("set transaction isolation level repeatable read, read only")
        if x.directory:
            return client_list(c, x)
        result = {"orders": [], "counts": {}, "table": x.table}
        if x.column is None and not x.offset:
            result.update(
                stages=c.execute(
                    "select s.*, (select count(*) from orders where status=s.id and deleted_at is null) as quantity from stages s order by position,id"
                ).fetchall(),
                configured=configured(),
                messages=[],
            )
            result["orders"] = c.execute(
                "select id,client,status,version,deleted_at from orders where deleted_at is not null and cleared_at is null order by deleted_at desc"
            ).fetchall()
        conditions = ["o.deleted_at is null"]
        params = []
        if x.channel:
            conditions.append("o.channel::text=%s")
            params.append(x.channel)
        if x.stage:
            conditions.append("s.name=%s")
            params.append(x.stage)
        if x.column is not None:
            conditions.append("o.status=%s")
            params.append(x.column)
        if x.search.strip():
            # C locale PostgreSQL has no Cyrillic case folding.
            conditions.append(
                """strpos(lower(translate(concat_ws(' ','№'||o.id,c.name,c.contact,'#'||c.id,o.notes,o.deadline,
            (select string_agg(value,' ') from identities where client=c.id),
            (select string_agg(concat_ws(' ',size,people||' чел.'),' ') from items where parent=o.id)),
            'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ','абвгдеёжзийклмнопрстуфхцчшщъыьэюя')), %s)>0"""
            )
            params.append(x.search.strip().lower())
        conditions.append(
            {
                "low": "total<10000",
                "high": "total>=10000",
                "missing": "total is null",
            }.get(x.amount, "true")
        )
        # Rank lightweight rows before retrieving item details.
        sort_parts = []
        sort_params = []
        if not x.table:
            for sid, mode in x.sorts.items():
                if mode == "manual":
                    continue
                field, direction = ordering[mode]
                sort_parts.append(
                    "case when o.status=%s then " + field + " end" + direction
                )
                sort_params.append(sid)
        sort_parts.append("".join(ordering[x.sort if x.table else "manual"]))
        order_by = ", ".join(sort_parts) + ",o.id desc"
        partition = "" if x.table else "partition by o.status"
        query = f"""with ranked as (
          select o.id,o.status,price.total,count(*) over() as full_count,row_number() over ({partition} order by {order_by}) as rn,
          count(*) over (partition by o.status) as quantity
          from orders o join clients c on c.id=o.client join stages s on s.id=o.status
          cross join lateral (select case when count(*)=count(price) then sum(price) end total from items where parent=o.id) price
          where {' and '.join(conditions)}
        )
        select o.id,o.status,o.client,o.channel,o.version,o.deadline,o.notes,o.budget,o.deleted_at,r.total,r.quantity,r.full_count,
        coalesce((select json_agg(i order by i.id) from items i where i.parent=o.id),'[]') items
        from ranked r join orders o on o.id=r.id"""
        if not x.table:
            query += " where r.rn>%s and r.rn<=%s+coalesce((%s::jsonb->>r.status::text)::int,12)"
            params.extend(
                [
                    x.offset,
                    x.offset,
                    json.dumps(
                        {k: max(12, min(v, 100000)) for k, v in x.limits.items()}
                        if x.column is None
                        else {}
                    ),
                ]
            )
        query += " order by r.rn"
        if x.table:
            query += " limit %s offset %s"
            params.extend([PAGE_SIZE, x.offset])
        for row in c.execute(query, sort_params + params):
            result["total"] = row.pop("full_count")
            result["counts"][row["status"]] = row.pop("quantity")
            result["orders"].append(row)
        ids = list({o["client"] for o in result["orders"]})
        result["clients"] = (
            c.execute(clients_sql + " where id=any(%s)", (ids,)).fetchall()
            if ids
            else []
        )
        return result


@router.get("/api/deleted-clients")
def deleted_clients():
    with db() as c:
        return c.execute(
            "select id,name,contact,deleted_at from clients where deleted_at is not null and cleared_at is null order by deleted_at desc"
        ).fetchall()


@router.get("/api/order/{oid}")
def detail(oid: int):
    with db() as c:
        return c.execute(
            """select o.id,o.client,o.status,o.channel,o.deadline,o.notes,o.budget,s.name as stage_name,
               (select json_agg(h order by at,h.id) from history h where parent=o.id) history,
               coalesce((select json_agg(i order by i.id) from items i where parent=o.id),'[]') items,
               (select sum(price) from items where parent=o.id) total,
               json_build_object('id',c.id,'name',c.name,'contact',c.contact,'deleted_at',c.deleted_at,
                 'identities',coalesce((select json_agg(i) from identities i where i.client=c.id),'[]')) owner
               from orders o join stages s on s.id=o.status join clients c on c.id=o.client
               where o.id=%s and o.deleted_at is null and o.cleared_at is null""",
            (oid,),
        ).fetchone()


class Move(BaseModel):
    id: int
    version: int
    status: int
    before: int | None = None
    after: int | None = None


def place(c, oid, status, before=None, after=None):
    ids = [
        r["id"]
        for r in c.execute(
            "select id from orders where status=%s and id<>%s order by coalesce(manual_rank,-id::bigint),id desc",
            (status, oid),
        )
    ]
    anchor = before if before is not None else after
    check(anchor is None or anchor in ids, "Порядок изменился. Повторите перенос.")
    at = 0 if anchor is None else ids.index(anchor) + int(before is None)
    ids.insert(at, oid)
    c.execute(
        """update orders set manual_rank=n from unnest(%s::int[]) with ordinality as a(oid,n)
    where id=oid and manual_rank is distinct from n""",
        (ids,),
    )


@router.post("/api/move")
def move(x: Move):
    with db() as c:
        lock(c, True)
        available(c, x.status)
        old = c.execute(
            "select * from orders where id=%s and deleted_at is null for update",
            (x.id,),
        ).fetchone()
        check(
            old and old["version"] == x.version, "Заказ изменился. Повторите перенос."
        )
        prev = old["status"]
        if prev != x.status:
            check(
                prev != 0 or x.status in (1, 8), "Сначала переведите черновик в заявку"
            )
            total = c.execute(
                "select case when count(*)=count(price) then sum(price) end total from items where parent=%s",
                (x.id,),
            ).fetchone()["total"]
            check(x.status in (0, 8) or total is not None, "Укажите цены всех изделий")
            c.execute(
                "insert into history(parent,prev,stage) values(%s,%s,%s)",
                (x.id, prev, x.status),
            )
            if x.status == 4:
                c.execute(
                    "update orders set paid=coalesce(paid,%s) where id=%s",
                    (total, x.id),
                )
        c.execute(
            "update orders set status=%s,version=version+1 where id=%s",
            (x.status, x.id),
        )
        place(c, x.id, x.status, x.before, x.after)


class ClientAction(BaseModel):
    id: int
    restore: bool = False


@router.post("/api/client-trash")
def archive_client(x: ClientAction):
    with db() as c:
        lock(c)
        check(
            c.execute(
                "update clients set deleted_at=case when %s then null else now() end where id=%s and cleared_at is null and (deleted_at is not null)=%s",
                (x.restore, x.id, x.restore),
            ).rowcount,
            "Карточка клиента уже изменена",
        )


class EmptyTrash(BaseModel):
    kind: Literal["orders", "clients"]
    entries: dict[int, AwareDatetime] = Field(min_length=1)


@router.post("/api/empty-trash")
def empty_trash(x: EmptyTrash):
    with db() as c:
        lock(c, True)
        # Compare the exact deletion events shown in the confirmation dialog.
        table = "orders" if x.kind == "orders" else "clients"
        current = c.execute(
            f"""select id,deleted_at from {table}
                where deleted_at is not null and cleared_at is null for update"""
        ).fetchall()
        check(
            {r["id"]: r["deleted_at"] for r in current} == x.entries,
            "Содержимое корзины изменилось. Откройте её заново и проверьте список.",
        )
        ids = list(x.entries)
        if x.kind == "orders":
            c.execute("update messages set parent=null where parent=any(%s)", (ids,))
            c.execute("delete from items where parent=any(%s)", (ids,))
            # Keep channel, payment snapshot and history for analytics.
            c.execute(
                """update orders set cleared_at=now(),version=version+1,
                   notes=null,budget=null,deadline=null,manual_rank=null
                   where id=any(%s) and deleted_at is not null""",
                (ids,),
            )
        else:
            c.execute("delete from identities where client=any(%s)", (ids,))
            c.execute(
                """update clients set cleared_at=now()
                   where id=any(%s) and deleted_at is not null""",
                (ids,),
            )
        return {"cleared": len(ids)}
