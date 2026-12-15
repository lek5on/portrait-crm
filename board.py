from typing import Literal
import json
from fastapi import APIRouter
from pydantic import BaseModel, Field
from database import db, os
from workflow import lock, check, available

router = APIRouter()
Sort = Literal["manual", "new", "old", "high", "low", "name", "reverse", "deadline"]


class BoardQuery(BaseModel):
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
clients_sql = """select *,coalesce((select json_agg(i) from identities i where client=clients.id),'[]') identities from clients order by name"""


@router.post("/api/data")
def board(x: BoardQuery):
    with db() as c:
        c.execute("set transaction isolation level repeatable read, read only")
        result = {"orders": [], "counts": {}}
        if x.column is None:
            result.update(
                stages=c.execute(
                    "select s.*, (select count(*) from orders where status=s.id and deleted_at is null) as quantity from stages s order by position,id"
                ).fetchall(),
                clients=c.execute(clients_sql).fetchall(),
                configured=bool(os.getenv("OPENAI_API_KEY")),
                messages=[],
            )
            result["orders"] = c.execute(
                "select id,client,status,version,deleted_at from orders where deleted_at is not null order by deleted_at desc"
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
          select o.id,o.status,price.total,row_number() over ({partition} order by {order_by}) as rn,
          count(*) over (partition by o.status) as quantity
          from orders o join clients c on c.id=o.client join stages s on s.id=o.status
          cross join lateral (select case when count(*)=count(price) then sum(price) end total from items where parent=o.id) price
          where {' and '.join(conditions)}
        )
        select o.id,o.status,o.client,o.channel,o.version,o.deadline,o.notes,o.budget,o.deleted_at,r.total,r.quantity,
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
        for row in c.execute(query, sort_params + params):
            result["counts"][row["status"]] = row.pop("quantity")
            result["orders"].append(row)
        return result


@router.get("/api/order/{oid}")
def detail(oid: int):
    with db() as c:
        return c.execute(
            """select client,(select json_agg(h order by at,h.id) from history h where parent=o.id) history from orders o where id=%s and deleted_at is null""",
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
        check(
            c.execute(
                "update clients set deleted_at=case when %s then null else now() end where id=%s and (deleted_at is not null)=%s",
                (x.restore, x.id, x.restore),
            ).rowcount,
            "Карточка клиента уже изменена",
        )
