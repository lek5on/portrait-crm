import os, random, psycopg
from pathlib import Path
from psycopg.rows import dict_row
from datetime import timedelta

channels = ["Telegram", "WhatsApp", "Сайт", "VK"]


def db():
    return psycopg.connect(
        os.getenv("DATABASE_URL", "postgresql://localhost:55439/postgres"),
        row_factory=dict_row,
    )


def migrate(c):
    c.execute("select pg_advisory_xact_lock(10943)")
    c.execute("create table if not exists migrations(name text primary key)")
    for f in sorted(Path("migrations").glob("*.sql")):
        if not c.execute(
            "select * from migrations where name=%s", (f.name,)
        ).fetchone():
            c.execute(f.read_text())
            c.execute("insert into migrations values(%s)", (f.name,))
    if (
        os.getenv("SEED", "1") == "1"
        and not c.execute("select id from orders limit 1").fetchone()
    ):
        seed(c)


def seed(c):
    r = random.Random(44)
    now = c.execute("select now() as t").fetchone()["t"]
    names = "Анна Мария София Алиса Вера Полина Елена Марина Юлия Ирина Ксения Виктория Дарья Ольга Наталья Антон Илья Роман Максим Денис Артём Павел Михаил Сергей Алексей Виктор Андрей Иван Матвей Пётр".split()
    last = "Орлов Соколов Власов Миронов Смирнов Волков Новиков Кузнецов Белов Морозов Петров Крылов Лебедев Титов Жуков Громов Зайцев Фролов Быков Ларин".split()
    pool = [
        n + " " + l + ("а" if i < 15 else "") for i, n in enumerate(names) for l in last
    ]
    r.shuffle(pool)
    ids = []
    for n in pool[:380]:
        ids.append(
            c.execute(
                "insert into clients(name) values(%s) returning id", (n,)
            ).fetchone()["id"]
        )
    for i in range(500):
        client = ids[i % 380]
        ch = r.choice(channels)
        kind, value = (
            ("phone", "+7000" + str(client).zfill(7))
            if ch == "WhatsApp"
            else ("user_id", str(10000 + client))
        )
        c.execute(
            "insert into identities values(%s,%s,%s,%s) on conflict do nothing",
            (client, ch, kind, value),
        )
        stage = i % 9
        end = r.randrange(0, 5) if stage == 8 else stage
        age = int((499 - i) * 0.32) + r.randint(0, 4)
        t = now - timedelta(days=age, minutes=r.randrange(600))
        route = list(range(1, end + 1)) or [0]
        if stage == 8:
            route.append(8)
        items = (
            [
                (
                    r.choice(["20 × 30", "30 × 40", "40 × 60", "50 × 70"]),
                    r.randint(1, 4),
                    r.randrange(7, 32) * 500,
                )
                for _ in range(1 + (i % 5 == 1))
            ]
            if end or i % 2
            else []
        )
        oid = c.execute(
            "insert into orders(client,channel,status,deadline,paid,notes) values(%s,%s,%s,%s,%s,%s) returning id",
            (
                client,
                ch,
                stage,
                (t.date() + timedelta(days=12)).strftime("%d.%m.%Y"),
                sum(x[2] for x in items) if end >= 4 else None,
                r.choice(
                    [
                        "Портрет родителей",
                        "Подарок к юбилею",
                        "Семейный портрет",
                        "Портрет на металле",
                    ]
                ),
            ),
        ).fetchone()["id"]
        for x in items:
            c.execute(
                "insert into items(parent,size,people,price) values(%s,%s,%s,%s)",
                (oid, *x),
            )
        for j, s in enumerate(route):
            c.execute(
                "insert into history(parent,prev,stage,at) values(%s,%s,%s,%s)",
                (
                    oid,
                    route[j - 1] if j else None,
                    s,
                    t - timedelta(days=len(route) - 1 - j),
                ),
            )
