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
  FilePenLine,
  Inbox,
  Image,
  Layers,
  CheckCircle,
  Factory,
  Truck,
  PackageCheck,
  Ban,
  Users,
  ChartNoAxesColumn,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import "./style.css";
const stages = [
    "Черновик",
    "Новая заявка",
    "Ждём фото",
    "Макет на согласовании",
    "Оплачен",
    "В производстве",
    "Отправлен",
    "Получен",
    "Отменён",
  ],
  channels = ["Telegram", "WhatsApp", "Сайт", "VK"],
  icons = [
    FilePenLine,
    Inbox,
    Image,
    Layers,
    CheckCircle,
    Factory,
    Truck,
    PackageCheck,
    Ban,
  ];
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
function App() {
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
  const board = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const clients = data?.clients || [],
    orders = data?.orders || [],
    byId = new Map(clients.map((c) => [c.id, c]));
  const matches = (s: string) =>
    s.toLowerCase().includes(q.trim().toLowerCase());
  const list = orders.filter(
    (o) =>
      (stage === "Все статусы" || stages[o.status] === stage) &&
      (channel === "Все каналы" || channel === o.channel) &&
      matches("№" + o.id + " " + byId.get(o.client)?.name + " " + o.notes),
  );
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
      status: 0,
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
      const { history, total, analysis, paid, ...payload } = f;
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
    D(-1);
    const o = orders.find((o) => o.id === id);
    if (!o || o.status === s || busy) return;
    const f = { ...fields(o), status: s };
    if (o.status === 0 && ![1, 8].includes(s)) {
      error("Сначала переведите черновик в новую заявку.");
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
        placeholder={page ? "Найти клиента" : "Поиск по заказам"}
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
        <div className="row title">
          <h1>
            {["Заказы", "Клиенты", "Аналитика"][page]}{" "}
            <small>
              {data &&
                (page === 0 ? list.length : page === 1 ? clients.length : "")}
            </small>
          </h1>
          {!page && (
            <div className="line">
              <button
                className="border"
                onClick={() => open("ai", { channel: "Telegram", body: "" })}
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
          {page === 1 && find}
        </div>
        {!modal && warning}
        {!data ? (
          <button onClick={() => run(load)}>
            {busy ? "Загрузка…" : "Обновить"}
          </button>
        ) : !page ? (
          <>
            <div className="row toolbar">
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
              <div className="line filters">
                {find}
                <Select
                  label="Каналы"
                  options={["Все каналы", ...channels]}
                  value={channel}
                  change={filter}
                />
                <Select
                  label="Статусы"
                  options={["Все статусы", ...stages]}
                  value={stage}
                  change={status}
                />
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
                                16),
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
              </div>
            </div>
            {!list.length ? (
              <p>
                Заказов нет.{" "}
                <button
                  onClick={() => {
                    search("");
                    filter("Все каналы");
                    status("Все статусы");
                  }}
                >
                  Сбросить фильтры
                </button>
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
                        <td>{stages[o.status]}</td>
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
              <div className="board" ref={board}>
                {stages.map((s, i) => {
                  if (stage !== "Все статусы" && stage !== s) return null;
                  const group = list.filter((o) => o.status === i),
                    I = icons[i];
                  return (
                    <article
                      key={i}
                      className={drag === i ? "over" : ""}
                      onDragOver={(e) => {
                        e.preventDefault();
                        D(i);
                      }}
                      onDrop={(e) =>
                        drop(+e.dataTransfer.getData("text/plain"), i)
                      }
                    >
                      <h3>
                        <I />
                        {s}
                        <small>{group.length}</small>
                      </h3>
                      <div className="stack">
                        {group.map((o) => (
                          <button
                            className="card"
                            key={o.id}
                            draggable
                            onDragStart={(e) =>
                              e.dataTransfer.setData("text/plain", String(o.id))
                            }
                            onDragEnd={() => D(-1)}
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
            {clients
              .filter((c) =>
                matches(
                  c.name +
                    " " +
                    c.contact +
                    " " +
                    c.identities.map((x) => x.value).join(" "),
                ),
              )
              .map((c) => (
                <button
                  key={c.id}
                  className="row entry"
                  onClick={() => client(c)}
                >
                  {c.name}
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
                          {i ? stages[r.stage] : r.month}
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
      <dialog ref={dialog} onCancel={() => show("")}>
        <div className="row">
          <h2>
            {modal === "ai"
              ? "Разбор переписки"
              : modal === "client"
                ? "Клиент"
                : form.id
                  ? "Заказ №" + form.id
                  : "Новый заказ"}
          </h2>
          <button aria-label="Закрыть" onClick={() => show("")}>
            <X />
          </button>
        </div>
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
                      {m.parent && (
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
                      options={
                        !form.id ||
                        orders.find((o) => o.id === form.id)?.status === 0
                          ? [stages[0], stages[1], stages[8]]
                          : stages
                      }
                      value={stages[form.status]}
                      change={(s) => update({ status: stages.indexOf(s) })}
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
                  </p>
                ))}
                <button
                  className="primary"
                  disabled={busy}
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
        {warning}
      </dialog>
      {toast && <aside role="status">{toast}</aside>}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
