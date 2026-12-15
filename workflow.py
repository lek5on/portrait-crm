from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from database import db

router = APIRouter()


class Edit(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=48)
    color: str = Field(pattern="^#[0-9a-fA-F]{6}$")
    id: int | None = None
    position: int = Field(ge=0)


class Removal(BaseModel):
    id: int
    count: int = Field(ge=0)
    target: int | None = None
    trash: bool = False


class Card(BaseModel):
    id: int
    version: int
    restore: bool = False


def check(ok, msg):
    if not ok:
        raise HTTPException(409, msg)


def lock(c, exclusive=False):
    c.execute(
        "select pg_advisory_xact_lock(10944)"
        if exclusive
        else "select pg_advisory_xact_lock_shared(10944)"
    )


def available(c, s):
    check(
        c.execute("select 1 from stages where id=%s and not archived", (s,)).fetchone(),
        "Этап удалён. Обновите список статусов.",
    )


@router.post("/api/stage")
def edit_stage(x: Edit):
    with db() as c:
        lock(c, True)
        check(
            x.name.casefold() != "все статусы"
            and not any(
                r["name"].casefold() == x.name.casefold()
                for r in c.execute(
                    "select name from stages where id is distinct from %s and not archived",
                    (x.id,),
                )
            ),
            "Выберите другое название статуса",
        )
        ids = [
            r["id"]
            for r in c.execute(
                "select id from stages where not archived order by position,id"
            )
            if r["id"] != x.id
        ]
        if x.id is None:
            sid = c.execute(
                "insert into stages(name,color,position) values(%s,%s,0) returning id",
                (x.name, x.color),
            ).fetchone()["id"]
        else:
            sid = x.id
            check(
                c.execute(
                    "update stages set name=%s,color=%s,archived=false where id=%s",
                    (x.name, x.color, sid),
                ).rowcount,
                "Статус не найден",
            )
        ids.insert(0 if sid == 0 else max(int(0 in ids), x.position), sid)
        c.execute(
            "update stages set position=n-1 from unnest(%s::int[]) with ordinality a(s,n) where id=s",
            (ids,),
        )
        return sid


@router.post("/api/remove-stage")
def remove_stage(x: Removal):
    with db() as c:
        lock(c, True)
        available(c, x.id)
        check(
            c.execute(
                "select 1 from stages where id in (0,1) and id<>%s and not archived",
                (x.id,),
            ).fetchone(),
            "Оставьте хотя бы один начальный этап или восстановите его из архива",
        )
        rows = c.execute(
            "select id from orders where status=%s and deleted_at is null for update",
            (x.id,),
        ).fetchall()
        check(
            len(rows) == x.count,
            "Количество заказов изменилось. Откройте настройки заново.",
        )
        if rows and x.trash:
            check(x.target is None, "Выберите одно действие")
            c.execute(
                "update orders set deleted_at=now(),version=version+1 where status=%s and deleted_at is null",
                (x.id,),
            )
        elif rows:
            check(x.target is not None and x.id != x.target, "Выберите другой статус")
            available(c, x.target)
            check(
                x.id != 0 or x.target in (1, 8),
                "Из черновика можно перейти только в заявку или отмену",
            )
            if x.target not in (0, 8):
                check(
                    not c.execute(
                        "select o.id from orders o left join items i on i.parent=o.id where status=%s and deleted_at is null and i.price is null limit 1",
                        (x.id,),
                    ).fetchone(),
                    "Есть заказы без цены. Заполните их или выберите другой этап.",
                )
            c.execute(
                "insert into history(parent,prev,stage) select id,status,%s from orders where status=%s and deleted_at is null",
                (x.target, x.id),
            )
            c.execute(
                """update orders o set status=%s,version=version+1,
            paid=case when %s=4 and paid is null then (select sum(price) from items where parent=o.id) else paid end
            where status=%s and deleted_at is null""",
                (x.target, x.target, x.id),
            )
        c.execute("update stages set archived=true where id=%s", (x.id,))


@router.post("/api/trash")
def trash(x: Card):
    with db() as c:
        lock(c)
        o = c.execute("select * from orders where id=%s for update", (x.id,)).fetchone()
        check(
            o
            and o["cleared_at"] is None
            and o["version"] == x.version
            and (o["deleted_at"] is not None) == x.restore,
            "Заказ изменился. Обновите список.",
        )
        if x.restore:
            available(c, o["status"])
        c.execute(
            "update orders set deleted_at=case when %s then null else now() end,version=version+1 where id=%s",
            (x.restore, x.id),
        )
