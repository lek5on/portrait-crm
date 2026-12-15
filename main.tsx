import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Sun,
  Moon,
  Plus,
  Sparkles,
  Search,
  Columns3,
  Table2,
  X,
  CalendarDays,
  Send,
  Globe,
  Phone,
  MessageCircle,
  ChevronDown,
  Users,
  ChartNoAxesColumn,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import "./style.css";
import {
  GripVertical,
  Pin,
  Lock,
  LockOpen,
  SlidersHorizontal,
  Settings2,
  Pencil,
  RotateCcw,
} from "lucide-react";
type Stage = {
  id: number;
  name: string;
  color: string;
  position: number;
  archived: boolean;
};
const channels = ["Telegram", "WhatsApp", "Сайт", "VK"];
type Item = {
  size: string | null;
  people: number | null;
  price: number | null;
};
type Client = {
  id: number;
  name: string;
  contact: string;
  identities: { channel: string; kind: string; value: string }[];
};
type Order = {
  deleted_at: string | null;
  id: number;
  client: number;
  channel: string;
  status: number;
  items: Item[];
  history: { at: string; stage: number }[];
  total: string | null;
  deadline: string;
  notes: string;
  budget: string;
  version: number;
};
type Data = {
  stages: Stage[];
  orders: Order[];
  clients: Client[];
  configured: boolean;
  messages: {
    client: number;
    body: string;
    channel: string;
    parent: number;
    at: string;
  }[];
};
const money = (n: any) =>
  n == null
    ? "Без цены"
    : Number(n).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + " ₽";
const date = (v: string) =>
  new Date(v).toLocaleString("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  });
const summary = (o: Order) =>
  o.items
    .map((i) =>
      [
        i.size
          ? i.size + (/\d$/.test(i.size) ? " см" : "")
          : "Размер не указан",
        i.people && i.people + " чел.",
      ]
        .filter(Boolean)
        .join(" · "),
    )
    .join(", ") || "Нет изделий";
function Channel({ value }: { value: string }) {
  const I = [Send, Phone, Globe, MessageCircle][channels.indexOf(value)];
  return (
    <span>
      <I />
      {value}
    </span>
  );
}
async function api(path: string, body?: unknown) {
  const r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok)
    throw Error(
      typeof result.detail === "string"
        ? result.detail
        : "Проверьте значения полей, количество людей и цены.",
    );
  return result;
}
function Select({
  value,
  options,
  change,
  label,
}: {
  value: string;
  options: string[];
  change: (v: string) => void;
  label: string;
}) {
  return (
    <div className="select">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <ChevronDown />
    </div>
  );
}
function StageRows({
  stages,
  unlocked,
  busy,
  edit,
  remove,
  reorder,
}: {
  stages: Stage[];
  unlocked: boolean;
  busy: boolean;
  edit: (a: Stage) => void;
  remove: (a: Stage) => void;
  reorder: (a: Stage, index: number) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{
    from: number;
    to: number;
    offset: number;
    height: number;
  } | null>(null);
  const pointer = useRef<{
    id: number;
    from: number;
    start: number;
    y: number;
    x: number;
    scroll: number;
  } | null>(null);
  const first = stages[0]?.id === 0 ? 1 : 0;
  function measure() {
    const p = pointer.current,
      root = list.current;
    if (!p || !root) return;
    const rows = Array.from(root.children) as HTMLElement[];
    const row = rows[p.from],
      box = root.getBoundingClientRect();
    const last = rows[rows.length - 1];
    const offset = Math.max(
      rows[first].offsetTop - row.offsetTop,
      Math.min(
        last.offsetTop + last.offsetHeight - row.offsetTop - row.offsetHeight,
        p.y - p.start + root.scrollTop - p.scroll,
      ),
    );
    const center = row.offsetTop + row.offsetHeight / 2 + offset;
    let to = first;
    for (let i = first; i < rows.length; i++) {
      if (
        i !== p.from &&
        center >
          rows[i].offsetTop + rows[i].offsetHeight * (i < p.from ? 0.75 : 0.25)
      )
        to++;
    }
    if (
      p.x < box.left ||
      p.x > box.right ||
      p.y < box.top - 10 ||
      p.y > box.bottom + 10
    )
      to = p.from;
    return { from: p.from, to, offset, height: row.offsetHeight };
  }
  const active = !!drag;
  useEffect(() => {
    if (!active) return;
    let frame: number;
    function tick() {
      const root = list.current,
        p = pointer.current;
      if (!root || !p) return;
      const box = root.getBoundingClientRect(),
        before = root.scrollTop;
      if (p.y < box.top + 30) root.scrollTop -= 8;
      else if (p.y > box.bottom - 30) root.scrollTop += 8;
      if (before !== root.scrollTop) setDrag(measure() ?? null);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);
  function cancel() {
    pointer.current = null;
    setDrag(null);
  }
  return (
    <div ref={list} className="stageList">
      {stages.map((a, i) => {
        const shift = !drag
          ? 0
          : i === drag.from
            ? drag.offset
            : i > drag.from && i <= drag.to
              ? -drag.height
              : i < drag.from && i >= drag.to
                ? drag.height
                : 0;
        const disabled = !unlocked || busy || a.id === 0;
        return (
          <div
            key={a.id}
            className={"sortRow" + (drag?.from === i ? " lifted" : "")}
            style={{ transform: "translateY(" + shift + "px)" }}
          >
            <button
              className="grip"
              aria-label={"Переместить " + a.name}
              title={
                a.id === 0
                  ? "Черновик закреплён первым"
                  : unlocked
                    ? "Перетащите или используйте стрелки ↑ ↓"
                    : "Сначала откройте замок"
              }
              disabled={disabled}
              onKeyDown={(e) => {
                if (!["ArrowUp", "ArrowDown"].includes(e.key) || active) return;
                e.preventDefault();
                const to = i + (e.key === "ArrowUp" ? -1 : 1);
                if (to >= first && to < stages.length) reorder(a, to);
              }}
              onPointerDown={(e) => {
                if (
                  disabled ||
                  !e.isPrimary ||
                  e.button !== 0 ||
                  pointer.current
                )
                  return;
                e.currentTarget.setPointerCapture(e.pointerId);
                pointer.current = {
                  id: e.pointerId,
                  from: i,
                  x: e.clientX,
                  y: e.clientY,
                  start: e.clientY,
                  scroll: list.current!.scrollTop,
                };
                setDrag(measure() ?? null);
              }}
              onPointerMove={(e) => {
                const p = pointer.current;
                if (p?.id !== e.pointerId) return;
                p.x = e.clientX;
                p.y = e.clientY;
                setDrag(measure() ?? null);
              }}
              onPointerUp={(e) => {
                if (pointer.current?.id !== e.pointerId) return;
                const d = measure();
                cancel();
                if (d && d.from !== d.to) reorder(a, d.to);
              }}
              onLostPointerCapture={cancel}
              onPointerCancel={cancel}
            >
              {a.id === 0 ? <Pin /> : <GripVertical />}
            </button>
            <button className="stageName" onClick={() => edit(a)}>
              <i className="dot" style={{ background: a.color }} />
              {a.name}
              <Pencil />
            </button>
            <button
              aria-label={"Удалить статус " + a.name}
              onClick={() => remove(a)}
            >
              <Trash2 />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function App() {
  const [unlocked, unlock] = useState(false);

  const [dark, theme] = useState(localStorage.theme === "dark"),
    [page, go] = useState(0),
    [table, view] = useState(false),
    [channel, filter] = useState("Все каналы"),
    [stage, status] = useState("Все статусы"),
    [q, search] = useState(""),
    [data, set] = useState<Data>(),
    [err, error] = useState(""),
    [busy, wait] = useState(false),
    [toast, tell] = useState(""),
    [modal, show] = useState(""),
    [form, F] = useState<any>({}),
    [tab, T] = useState(0),
    [reports, R] = useState<any[][]>(),
    [drag, D] = useState(-1);
  useEffect(() => {
    if (modal !== "settings") unlock(false);
  }, [modal]);
  const board = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null);

  const [moving, move] = useState<number | null>(null),
    [extra, refine] = useState("Любая сумма"),
    [clientChannel, setCC] = useState("Все каналы"),
    [frequency, setFreq] = useState("Все клиенты"),
    [clientStage, setCS] = useState("Все статусы");
  const all = data?.stages || [],
    active = all.filter((a) => !a.archived),
    stages = Object.fromEntries(all.map((a) => [a.id, a.name])) as Record<
      number,
      string
    >;
  const clients = data?.clients || [],
    orders = (data?.orders || []).filter((o) => !o.deleted_at),
    bin = (data?.orders || []).filter((o) => o.deleted_at),
    byId = new Map(clients.map((c) => [c.id, c]));
  const matches = (s: string) =>
    s.toLowerCase().includes(q.trim().toLowerCase());
  const info = (c: Client) =>
    [c.name, c.contact, "#" + c.id, ...c.identities.map((i) => i.value)].join(
      " ",
    );
  const visibleClients =
    page !== 1
      ? []
      : clients.filter((c) => {
          const own = orders.filter((o) => o.client === c.id);
          return (
            matches(info(c) + " " + own.map((o) => "№" + o.id).join(" ")) &&
            (clientChannel === "Все каналы" ||
              c.identities.some((i) => i.channel === clientChannel) ||
              own.some((o) => o.channel === clientChannel)) &&
            (clientStage === "Все статусы" ||
              own.some((o) => stages[o.status] === clientStage)) &&
            (frequency === "Все клиенты" ||
              (frequency === "Повторные"
                ? own.length > 1
                : frequency === "С перепиской"
                  ? data?.messages.some((m) => m.client === c.id)
                  : own.length === 0))
          );
        });
  const list = orders.filter((o) => {
    const priced = o.items.length > 0 && o.items.every((i) => i.price != null);
    return (
      (stage === "Все статусы" || stages[o.status] === stage) &&
      (channel === "Все каналы" || channel === o.channel) &&
      matches(
        [
          "№" + o.id,
          info(byId.get(o.client)!),
          o.notes,
          o.deadline,
          summary(o),
        ].join(" "),
      ) &&
      (extra === "Любая сумма" ||
        (extra === "Без цены"
          ? !priced
          : priced &&
            (extra === "До 10 000 ₽"
              ? Number(o.total) < 10000
              : Number(o.total) >= 10000)))
    );
  });
  function reset() {
    search("");
    if (page) {
      setCC("Все каналы");
      setFreq("Все клиенты");
      setCS("Все статусы");
    } else {
      filter("Все каналы");
      status("Все статусы");
      refine("Любая сумма");
    }
  }
  const count = (
    page ? [clientChannel, clientStage, frequency] : [channel, stage, extra]
  ).filter(
    (v) =>
      !["Все каналы", "Все статусы", "Все клиенты", "Любая сумма"].includes(v),
  ).length;
  function manage(path: string, payload: unknown, msg: string, next = "") {
    run(async () => {
      try {
        await api(path, payload);
        if (path.includes("stage")) {
          status("Все статусы");
          setCS("Все статусы");
        }
        open(next, {});
        tell(msg);
      } finally {
        await load();
      }
    });
  }
  function discard(o: Order, restore = false) {
    manage(
      "trash",
      { id: o.id, version: o.version, restore },
      restore ? "Заказ восстановлен" : "Заказ №" + o.id + " в корзине",
      restore ? "bin" : "",
    );
  }
  function stageEdit(a?: Stage) {
    open(
      "edit",
      a
        ? {
            id: a.id,
            name: a.name,
            color: a.color,
            position: a.archived ? active.length : active.indexOf(a),
          }
        : { name: "", color: "#888888", position: active.length },
    );
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    error("");
    try {
      await fn();
    } catch (e) {
      error(
        e instanceof TypeError
          ? "Нет связи с сервером. Повторите попытку."
          : (e as Error).message,
      );
    } finally {
      wait(false);
    }
  }
  async function load() {
    set(await api("data"));
    if (page === 2) R(await api("reports"));
  }
  useEffect(() => {
    run(load);
  }, [page]);
  useEffect(() => {
    if (modal) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => tell(""), 3000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  function open(m: string, f: any) {
    error("");
    show(m);
    F(f);
    T(0);
  }
  const update = (patch: any) => F({ ...form, ...patch });
  function fields(o?: Order) {
    const c = o && byId.get(o.client);
    return {
      client: c?.id || null,
      name: c?.name || "",
      contact: c?.contact || "",
      channel:
        o?.channel || (channels.includes(channel) && channel) || channels[0],
      items: [],
      status: active.some((a) => a.id === 0) ? 0 : 1,
      ...o,
    };
  }
  function client(c: Client) {
    open("client", {
      client: c.id,
      name: c.name,
      contact: c.contact,
      channel: "Telegram",
    });
  }
  function order(o?: Order) {
    open("order", fields(o));
  }
  function save(f: any, kind = "order") {
    run(async () => {
      const { history, total, analysis, paid, deleted_at, ...payload } = f;
      if (payload.items)
        payload.items = payload.items.map(({ size, people, price }: Item) => ({
          size,
          people,
          price,
        }));
      try {
        const id = await api(kind, payload);
        show("");
        tell(kind === "order" ? "Заказ №" + id + " сохранён" : "Сохранено");
        await load();
      } catch (e) {
        await load();
        throw e;
      }
    });
  }
  function drop(id: number, s: number) {
    move(null);
    D(-1);
    const o = orders.find((o) => o.id === id);
    if (!o || o.status === s || busy) return;
    const f = { ...fields(o), status: s };
    if (o.status === 0 && ![1, 8].includes(s)) {
      error("Сначала переведите заказ в начальную заявку.");
      return;
    }
    if (
      s !== 8 &&
      s !== 0 &&
      (!o.items.length || o.items.some((i) => i.price == null))
    ) {
      open("order", f);
      error("Добавьте изделие и укажите цену каждой позиции.");
      return;
    }
    save(f);
  }
  const input = (key: string, label: string, placeholder = "") => (
    <label>
      {label}
      <input
        placeholder={placeholder}
        value={form[key] ?? ""}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </label>
  );
  const selectClient = (
    <label>
      Клиент
      <select
        value={form.client || ""}
        onChange={(e) => {
          const c = byId.get(+e.target.value);
          update({
            client: c?.id || null,
            name: c?.name || "",
            contact: c?.contact || "",
          });
        }}
      >
        <option value="">Новый клиент</option>
        {clients.map((c) => (
          <option value={c.id} key={c.id}>
            {c.name} #{c.id}
          </option>
        ))}
      </select>
    </label>
  );
  const source = (
    <label>
      Канал
      <Select
        label="Канал"
        options={channels}
        value={form.channel}
        change={(channel) => update({ channel, identifier: "", username: "" })}
      />
    </label>
  );
  const contacts = (
    <>
      <div className="pair">
        {input("name", "Имя")}
        {input("contact", "Контакты")}
      </div>
      {input(
        "identifier",
        form.channel === "WhatsApp" ? "Номер WhatsApp" : "ID в " + form.channel,
        form.channel === "Telegram" ? "user_id или @username" : "",
      )}
      {form.channel === "Telegram" &&
        input("username", "Дополнительный @username")}
    </>
  );
  const warning = err && <p role="alert">{err}</p>;
  const result = form.analysis;
  const find = (
    <div className="find">
      <Search />
      <input
        aria-label="Поиск"
        placeholder={page ? "Имя, контакт или заказ" : "Поиск по заказам"}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
    </div>
  );
  return (
    <main className={dark ? "dark" : ""}>
      <header>
        <strong>
          <svg viewBox="0 0 34 32" className="logo" fill="currentColor">
            <path d="M1 30V12L13 2v18zm10 0V12L23 2v18zm10 0V12L33 2v18z" />
          </svg>
          Форма
        </strong>
        <nav>
          {["Заказы", "Клиенты", "Аналитика"].map((n, i) => {
            const I = [Columns3, Users, ChartNoAxesColumn][i];
            return (
              <button
                key={i}
                className={page === i ? "on" : ""}
                onClick={() => {
                  go(i);
                  search("");
                }}
              >
                <I />
                {n}
              </button>
            );
          })}
        </nav>
        <div className="switch">
          {[Sun, Moon].map((I, i) => (
            <button
              key={i}
              aria-label={i ? "Тёмная тема" : "Светлая тема"}
              aria-pressed={dark === !!i}
              onClick={() => {
                theme(!!i);
                localStorage.theme = i ? "dark" : "light";
              }}
            >
              <I />
            </button>
          ))}
        </div>
      </header>
      <section>
        <div className="tools">
          <h1>
            {["Заказы", "Клиенты", "Аналитика"][page]}{" "}
            {page !== 2 && (
              <small>{page ? visibleClients.length : list.length}</small>
            )}
          </h1>
          {!page && (
            <>
              {" "}
              <div className="switch">
                {["Канбан", "Таблица"].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={table === !!i}
                    onClick={() => view(!!i)}
                  >
                    {i ? <Table2 /> : <Columns3 />}
                    {v}
                  </button>
                ))}
              </div>
            </>
          )}
          {page !== 2 && (
            <div className="line searchGroup">
              {find}
              <button className="border" onClick={() => open("filters", {})}>
                <SlidersHorizontal />
                Фильтры{count > 0 && <small>{count}</small>}
              </button>
              {(count > 0 || q) && (
                <button aria-label="Сбросить фильтры" onClick={reset}>
                  <X />
                </button>
              )}
            </div>
          )}
          {!page && (
            <div className="line actions">
              <div className="arrows">
                <button
                  title="Настроить статусы"
                  aria-label="Настроить статусы"
                  onClick={() => open("settings", {})}
                >
                  <Settings2 />
                </button>
                <button
                  title="Корзина"
                  aria-label="Корзина"
                  onClick={() => open("bin", {})}
                >
                  <Trash2 />
                  {bin.length > 0 && <small>{bin.length}</small>}
                </button>
              </div>{" "}
              {!table && stage === "Все статусы" && (
                <div className="arrows">
                  {[ChevronLeft, ChevronRight].map((I, i) => (
                    <button
                      aria-label={i ? "Вправо" : "Влево"}
                      key={i}
                      onClick={() =>
                        board.current?.scrollBy({
                          left:
                            (i ? 1 : -1) *
                            ((board.current.firstElementChild?.clientWidth ||
                              300) +
                              1),
                          behavior: matchMedia(
                            "(prefers-reduced-motion: reduce)",
                          ).matches
                            ? "instant"
                            : "smooth",
                        })
                      }
                    >
                      <I />
                    </button>
                  ))}
                </div>
              )}
              {!page && (
                <div className="line">
                  <button
                    className="border"
                    onClick={() =>
                      open("ai", { channel: "Telegram", body: "" })
                    }
                  >
                    <Sparkles />
                    Разбор ИИ
                  </button>
                  <button className="primary" onClick={() => order()}>
                    <Plus />
                    Новый заказ
                  </button>
                </div>
              )}
            </div>
          )}
        </div>{" "}
        {!modal && warning}
        {!data ? (
          <button onClick={() => run(load)}>
            {busy ? "Загрузка…" : "Обновить"}
          </button>
        ) : !page ? (
          <>
            {!list.length ? (
              <p>
                Заказов нет. <button onClick={reset}>Сбросить фильтры</button>
              </p>
            ) : table ? (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Заказ",
                        "Клиент",
                        "Канал",
                        "Статус",
                        "Изделия",
                        "Срок",
                        "Сумма",
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((o) => (
                      <tr key={o.id} onClick={() => order(o)}>
                        <td>
                          <button>№{o.id}</button>
                        </td>
                        <td>{byId.get(o.client)?.name}</td>
                        <td>
                          <Channel value={o.channel} />
                        </td>
                        <td>
                          <span>
                            <i
                              className="dot"
                              style={{
                                background: active.find(
                                  (a) => a.id === o.status,
                                )?.color,
                              }}
                            />
                            {stages[o.status]}
                          </span>
                        </td>
                        <td>{summary(o)}</td>
                        <td>{o.deadline}</td>
                        <td>
                          {money(
                            o.items.some((i) => i.price == null)
                              ? null
                              : o.total,
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div
                className="board"
                ref={board}
                onDragOver={(e) => {
                  if (moving === null) return;
                  const b = e.currentTarget,
                    rect = b.getBoundingClientRect();
                  if (e.clientX < rect.left + 42) b.scrollLeft -= 28;
                  if (e.clientX > rect.right - 42) b.scrollLeft += 28;
                }}
              >
                {active.map(({ name: s, id: i, color }) => {
                  if (stage !== "Все статусы" && stage !== s) return null;
                  const group = list.filter((o) => o.status === i);
                  return (
                    <article
                      key={i}
                      className={drag === i ? "over" : ""}
                      onDragOver={(e) => {
                        e.preventDefault();
                        D(i);
                      }}
                      onDrop={(e) => moving !== null && drop(moving, i)}
                    >
                      <h3>
                        <i className="dot" style={{ background: color }} />
                        <button
                          className="columnTitle"
                          title={s}
                          onClick={() =>
                            stageEdit(active.find((a) => a.id === i))
                          }
                        >
                          {s}
                        </button>
                        <small>{group.length}</small>
                      </h3>
                      <div className="stack">
                        {group.map((o) => (
                          <button
                            className="card"
                            key={o.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                "text/plain",
                                String(o.id),
                              );
                              move(o.id);
                            }}
                            onDragEnd={() => {
                              move(null);
                              D(-1);
                            }}
                            onClick={() => order(o)}
                          >
                            <div className="row meta">
                              №{o.id}
                              <Channel value={o.channel} />
                            </div>
                            <b>{byId.get(o.client)?.name}</b>
                            <div className="desc">{summary(o)}</div>
                            <div className="row foot">
                              <span>
                                <CalendarDays />
                                {o.deadline || "Без срока"}
                              </span>
                              <strong>
                                {money(
                                  o.items.some((i) => i.price == null)
                                    ? null
                                    : o.total,
                                )}
                              </strong>
                            </div>
                          </button>
                        ))}
                        {!group.length && <p>Нет заказов</p>}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : page === 1 ? (
          <div className="scroll">
            {!visibleClients.length && (
              <p>
                Клиентов не найдено.{" "}
                <button onClick={reset}>Сбросить фильтры</button>
              </p>
            )}
            {visibleClients.map((c) => (
              <button
                key={c.id}
                className="row entry"
                onClick={() => client(c)}
              >
                <b>{c.name}</b>
                <span>
                  {[...new Set(c.identities.map((x) => x.channel))].join(", ")}
                </span>
                <span>
                  Заказов: {orders.filter((o) => o.client === c.id).length}
                </span>
                <span>
                  {c.contact || c.identities[0]?.value} <ChevronRight />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="scroll">
            {reports ? (
              <div className="charts">
                {["Выручка по месяцам", "Воронка заказов"].map((h, i) => (
                  <div key={i}>
                    <h2>{h}</h2>
                    {reports[i].map((r, j) => (
                      <div key={j} className="bar">
                        <div className="row">
                          {i
                            ? stages[r.stage] +
                              (all.find((a) => a.id === r.stage)?.archived
                                ? " (архив)"
                                : "")
                            : r.month}
                          <b>{i ? r.total : money(r.revenue)}</b>
                        </div>
                        <div>
                          <div
                            style={{
                              width:
                                (100 * (r.total ?? r.revenue)) /
                                  Math.max(
                                    1,
                                    ...reports[i].map(
                                      (a) => a.total ?? a.revenue,
                                    ),
                                  ) +
                                "%",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                    {!reports[i].length && "Пока нет оплат"}
                  </div>
                ))}
              </div>
            ) : (
              "Загрузка…"
            )}
          </div>
        )}
      </section>
      <dialog
        className={
          modal === "settings"
            ? "settingsDialog"
            : modal === "edit"
              ? "stageEdit"
              : ""
        }
        ref={dialog}
        onCancel={() => show("")}
      >
        <div className="row">
          <h2>
            {(
              {
                settings: "Статусы",
                edit: form.id == null ? "Новый статус" : "Изменить статус",
                remove: "Удалить статус?",
                bin: "Корзина",
                filters: "Фильтры",
                delete: "Удалить заказ?",
              } as Record<string, string>
            )[modal] ??
              (modal === "ai"
                ? "Разбор переписки"
                : modal === "client"
                  ? "Клиент"
                  : form.id
                    ? "Заказ №" + form.id
                    : "Новый заказ")}
          </h2>
          {modal === "settings" && (
            <>
              <button
                className="addStage"
                aria-label="Добавить статус"
                onClick={() => stageEdit()}
              >
                <Plus />
                Добавить
              </button>
              <button
                className="lockStage"
                title={
                  unlocked
                    ? "Заблокировать порядок"
                    : "Разрешить перетаскивание"
                }
                aria-label={
                  unlocked
                    ? "Заблокировать порядок"
                    : "Разрешить перетаскивание"
                }
                aria-pressed={unlocked}
                onClick={() => unlock(!unlocked)}
              >
                {unlocked ? <LockOpen /> : <Lock />}
              </button>
            </>
          )}
          <button aria-label="Закрыть" onClick={() => show("")}>
            <X />
          </button>
        </div>
        {modal === "filters" && (
          <>
            <label>
              Канал
              <Select
                label="Каналы"
                options={["Все каналы", ...channels]}
                value={page ? clientChannel : channel}
                change={page ? setCC : filter}
              />
            </label>
            <label>
              Статус заказа
              <Select
                label="Статусы"
                options={["Все статусы", ...active.map((a) => a.name)]}
                value={page ? clientStage : stage}
                change={page ? setCS : status}
              />
            </label>
            {page ? (
              <label>
                Клиенты
                <Select
                  label="Группа клиентов"
                  options={[
                    "Все клиенты",
                    "Повторные",
                    "С перепиской",
                    "Без заказов",
                  ]}
                  value={frequency}
                  change={setFreq}
                />
              </label>
            ) : (
              <label>
                Сумма
                <Select
                  label="Сумма"
                  options={[
                    "Любая сумма",
                    "Без цены",
                    "До 10 000 ₽",
                    "От 10 000 ₽",
                  ]}
                  value={extra}
                  change={refine}
                />
              </label>
            )}
            <button className="primary" onClick={() => show("")}>
              Показать · {page ? visibleClients.length : list.length}
            </button>
            <button className="removeCard" onClick={reset}>
              Сбросить фильтры
            </button>
          </>
        )}
        {modal === "settings" && (
          <>
            <p className="sortHint" aria-live="polite">
              {unlocked
                ? "Перетащите статус за точки слева. Порядок сохранится сразу."
                : "Откройте замок, чтобы изменить порядок статусов."}
            </p>
            <StageRows
              stages={active}
              unlocked={unlocked}
              busy={busy}
              edit={stageEdit}
              remove={(a) =>
                open("remove", {
                  ...a,
                  count: orders.filter((o) => o.status === a.id).length,
                  action: "",
                })
              }
              reorder={(a, position) =>
                run(async () => {
                  await api("stage", {
                    id: a.id,
                    name: a.name,
                    color: a.color,
                    position,
                  });
                  await load();
                })
              }
            />
            {all.some((a) => a.archived) && (
              <details className="archive">
                <summary>
                  Архив статусов ({all.filter((a) => a.archived).length})
                </summary>
                {all
                  .filter((a) => a.archived)
                  .map((a) => (
                    <button
                      key={a.id}
                      className="stageName"
                      onClick={() => stageEdit(a)}
                    >
                      <i className="dot" style={{ background: a.color }} />
                      {a.name}
                      <RotateCcw />
                    </button>
                  ))}
              </details>
            )}
          </>
        )}
        {modal === "edit" && (
          <>
            {input("name", "Название статуса")}
            <label>
              Цвет статуса
              <input
                type="color"
                value={form.color}
                onChange={(e) => update({ color: e.target.value })}
              />
            </label>
            <div className="swatches">
              {[
                "#888888",
                "#242424",
                "#ac5849",
                "#c38720",
                "#328768",
                "#3273bc",
                "#7455bc",
                "#bd5388",
              ].map((color) => (
                <button
                  key={color}
                  aria-label={color}
                  aria-pressed={form.color === color}
                  style={{ background: color }}
                  onClick={() => update({ color })}
                />
              ))}
            </div>
            {form.id != null && form.id <= 8 && (
              <p>
                Назначение этапа сохраняется ·{" "}
                {
                  [
                    "Черновик",
                    "Новая заявка",
                    "Ждём фото",
                    "Согласование",
                    "Оплата",
                    "Производство",
                    "Отправка",
                    "Получение",
                    "Отмена",
                  ][form.id]
                }
              </p>
            )}
            <button
              className="primary"
              disabled={busy || !form.name.trim() || form.name.length > 48}
              onClick={() =>
                manage("stage", form, "Статус сохранён", "settings")
              }
            >
              {all.find((a) => a.id === form.id)?.archived
                ? "Восстановить статус"
                : "Сохранить статус"}
            </button>
            <button className="removeCard" onClick={() => open("settings", {})}>
              Назад
            </button>
          </>
        )}
        {modal === "remove" && (
          <>
            <p>
              «{form.name}» · заказов: {form.count}. История сохранится. Статус
              можно восстановить из архива.
            </p>
            {form.id === 0 && (
              <p>
                Для создания черновиков из переписки потребуется восстановить
                этот этап.
              </p>
            )}
            {form.id === 1 && (
              <p>
                Чтобы переводить черновики в заявки, потребуется восстановить
                этот этап.
              </p>
            )}
            {[4, 6].includes(form.id) && (
              <p>
                Новые события этого этапа перестанут попадать в отчёты до его
                восстановления.
              </p>
            )}
            {form.count > 0 && (
              <label>
                Что сделать с заказами?
                <select
                  value={form.action}
                  onChange={(e) => update({ action: e.target.value })}
                >
                  <option value="">Выберите действие</option>
                  {active
                    .filter(
                      (a) =>
                        a.id !== form.id &&
                        (form.id !== 0 || [1, 8].includes(a.id)),
                    )
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        Перенести в «{a.name}»
                      </option>
                    ))}
                  <option value="trash">Отправить в корзину</option>
                </select>
              </label>
            )}
            {form.action === "4" && (
              <p>
                Перенос зафиксирует оплату для всех ещё не оплаченных заказов.
              </p>
            )}
            <button
              className="primary"
              disabled={busy || (!!form.count && !form.action)}
              onClick={() =>
                manage(
                  "remove-stage",
                  {
                    id: form.id,
                    count: form.count,
                    trash: form.action === "trash",
                    target:
                      form.action && form.action !== "trash"
                        ? +form.action
                        : null,
                  },
                  "Статус удалён",
                  "settings",
                )
              }
            >
              Удалить статус
            </button>
            <button className="removeCard" onClick={() => open("settings", {})}>
              Отмена
            </button>
          </>
        )}
        {modal === "delete" && (
          <>
            <p>Заказ №{form.id} можно будет восстановить из корзины.</p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => discard(form)}
            >
              В корзину
            </button>
          </>
        )}
        {modal === "bin" && (
          <>
            {!bin.length ? (
              <p>Корзина пуста</p>
            ) : (
              bin.map((o) => (
                <div className="row stageRow" key={o.id}>
                  <div>
                    №{o.id} · {byId.get(o.client)?.name}
                    <p>{stages[o.status]}</p>
                  </div>
                  {active.some((a) => a.id === o.status) ? (
                    <button disabled={busy} onClick={() => discard(o, true)}>
                      <RotateCcw />
                      Восстановить
                    </button>
                  ) : (
                    <button
                      onClick={() =>
                        stageEdit(all.find((a) => a.id === o.status))
                      }
                    >
                      Вернуть статус
                    </button>
                  )}
                </div>
              ))
            )}
          </>
        )}

        {modal === "ai" && (
          <>
            {source}
            <label>
              Переписка
              <textarea
                rows={9}
                value={form.body}
                onChange={(e) => update({ body: e.target.value })}
              />
            </label>
            {!data?.configured && (
              <p>Провайдер ИИ ещё не настроен. Можно создать заказ вручную.</p>
            )}
            <button
              className="primary"
              disabled={!data?.configured || busy || !form.body.trim()}
              onClick={() =>
                run(async () => {
                  const a = await api("analyze", form);
                  const c = orders.find((o) => o.id === a.existing)?.client;
                  open("order", {
                    ...fields(),
                    ...form,
                    analysis: a,
                    name: a.name || "",
                    contact: a.contact || "",
                    items: a.items,
                    notes: a.notes,
                    budget: a.budget,
                    deadline: a.deadline,
                    client: c || null,
                  });
                })
              }
            >
              {busy ? "Разбираем…" : "Разобрать"}
            </button>
          </>
        )}
        {modal === "client" && (
          <>
            <h3>{form.name}</h3>
            {byId.get(form.client)?.identities.map((x) => (
              <p key={x.channel + x.value}>
                {x.channel} · {x.kind} {x.value}
              </p>
            ))}
            <div className="switch">
              {["Заказы", "Переписка", "Данные"].map((x, i) => (
                <button key={i} aria-pressed={tab === i} onClick={() => T(i)}>
                  {x}
                </button>
              ))}
            </div>
            {tab === 0 ? (
              orders
                .filter((o) => o.client === form.client)
                .map((o) => (
                  <button
                    className="entry row"
                    key={o.id}
                    onClick={() => order(o)}
                  >
                    №{o.id} {stages[o.status]}
                    <ChevronRight />
                  </button>
                ))
            ) : tab === 1 ? (
              <>
                {!data?.messages.some((m) => m.client === form.client) && (
                  <p>Переписки пока нет</p>
                )}
                {data?.messages
                  .filter((m) => m.client === form.client)
                  .map((m, i) => (
                    <div key={i}>
                      <p>
                        {m.channel} · {date(m.at)}
                      </p>
                      <p>{m.body}</p>
                      {m.parent && orders.some((o) => o.id === m.parent) && (
                        <button
                          className="border"
                          onClick={() =>
                            order(orders.find((o) => o.id === m.parent))
                          }
                        >
                          Заказ №{m.parent}
                        </button>
                      )}
                    </div>
                  ))}
              </>
            ) : (
              <>
                {source}
                {contacts}
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => save(form, "client")}
                >
                  Сохранить
                </button>
              </>
            )}
          </>
        )}
        {modal === "order" && (
          <>
            {result && (
              <>
                <h3>
                  {result.intent} {result.existing && "№" + result.existing}
                </h3>
                <p>{form.body}</p>
                <p>{result.notes}</p>
                <p>Не хватает данных — {result.missing.join(", ") || "нет"}</p>
                <p>{result.questions.join("\n")}</p>
              </>
            )}
            {result && result.intent !== "Новая заявка" ? (
              <>
                {selectClient}
                <button
                  className="primary"
                  disabled={!form.client || busy}
                  onClick={() =>
                    save(
                      {
                        channel: form.channel,
                        body: form.body,
                        client: form.client,
                      },
                      "message",
                    )
                  }
                >
                  Сохранить переписку
                </button>
              </>
            ) : (
              <>
                {selectClient}
                {form.client && (
                  <button
                    className="link"
                    onClick={() => client(byId.get(form.client)!)}
                  >
                    Карточка клиента <ChevronRight />
                  </button>
                )}
                {form.id || result ? <p>Канал · {form.channel}</p> : source}
                {contacts}
                {!result && (
                  <label>
                    Статус
                    <Select
                      label="Статус заказа"
                      options={active
                        .filter(
                          (a) =>
                            (form.id &&
                              orders.find((o) => o.id === form.id)?.status !==
                                0) ||
                            [0, 1, 8].includes(a.id),
                        )
                        .map((a) => a.name)}
                      value={stages[form.status]}
                      change={(s) =>
                        update({ status: active.find((a) => a.name === s)?.id })
                      }
                    />
                  </label>
                )}
                <div className="pair">
                  {input("deadline", "Срок")}
                  {input("budget", "Бюджет")}
                </div>
                {input("notes", "Описание")}
                <div className="row">
                  <h3>Изделия</h3>
                  <button
                    onClick={() =>
                      update({
                        items: [
                          ...form.items,
                          { size: null, people: null, price: null },
                        ],
                      })
                    }
                  >
                    <Plus />
                    Добавить
                  </button>
                </div>
                {form.items.map((it: Item, i: number) => (
                  <div className="item" key={i}>
                    {(["size", "people", "price"] as const).map((k, j) => (
                      <label key={k}>
                        {["Размер, см", "Людей", "Цена, ₽"][j]}
                        <input
                          type={j ? "number" : "text"}
                          min={j === 1 ? 1 : 0}
                          step={j === 2 ? "0.01" : "1"}
                          value={it[k] ?? ""}
                          onChange={(e) =>
                            update({
                              items: form.items.map((v: Item, n: number) =>
                                n === i
                                  ? {
                                      ...v,
                                      [k]:
                                        e.target.value === ""
                                          ? null
                                          : j
                                            ? +e.target.value
                                            : e.target.value,
                                    }
                                  : v,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                    <button
                      aria-label="Удалить изделие"
                      onClick={() =>
                        update({
                          items: form.items.filter(
                            (_: Item, n: number) => n !== i,
                          ),
                        })
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
                <h3>
                  Итого{" "}
                  {money(
                    form.items.length &&
                      form.items.every((i: Item) => i.price != null)
                      ? form.items.reduce(
                          (s: number, i: Item) =>
                            s + Math.round(Number(i.price) * 100),
                          0,
                        ) / 100
                      : null,
                  )}
                </h3>
                {form.history?.map((h: any, i: number) => (
                  <p key={i}>
                    {date(h.at)} · {stages[h.stage]}
                    {all.find((a) => a.id === h.stage)?.archived
                      ? " (архив)"
                      : ""}
                  </p>
                ))}
                {result && !active.some((a) => a.id === 0) && (
                  <p role="alert">
                    Сначала восстановите этап «{stages[0]}» в настройках
                    статусов.
                  </p>
                )}
                <button
                  className="primary"
                  disabled={
                    busy || (!!result && !active.some((a) => a.id === 0))
                  }
                  onClick={() => save(form)}
                >
                  {busy
                    ? "Сохранение…"
                    : result
                      ? "Создать черновик"
                      : "Сохранить"}
                </button>
              </>
            )}
          </>
        )}
        {modal === "order" && form.id && (
          <button className="removeCard" onClick={() => open("delete", form)}>
            <Trash2 />
            Удалить заказ
          </button>
        )}
        {warning}
      </dialog>
      {moving !== null && (
        <footer
          className={drag === -2 ? "hot" : ""}
          onDragOver={(e) => {
            e.preventDefault();
            D(-2);
          }}
          onDragLeave={() => D(-1)}
          onDrop={(e) => {
            e.preventDefault();
            move(null);
            D(-1);
            const o = orders.find((o) => o.id === moving);
            if (o) discard(o);
          }}
          aria-label="Перетащите в корзину"
        >
          <Trash2 />
        </footer>
      )}
      {toast && <aside role="status">{toast}</aside>}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
