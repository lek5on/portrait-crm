import Analytics, { type Reports, type Waiting } from "./Analytics";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Check,
  ArrowUpDown,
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
  RotateCcw,
} from "lucide-react";
type Stage = {
  quantity?: number;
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
  cleared_at?: string | null;
  order_count?: number;
  volume?: number;
  deleted_at: string | null;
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
  clientTotal?: number;
  total?: number;
  counts?: Record<number, number>;
  stages: Stage[];
  orders: Order[];
  clients: Client[];
  configured: boolean;
  messages: {
    client: number;
    body: string;
    channel: string;
    parent: number | null;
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
        : path === "analyze"
          ? "Выберите канал и введите текст переписки до 30 000 символов."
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
const orderSorts: Record<string, string> = {
  manual: "Ручной порядок",
  new: "Сначала новые",
  old: "Сначала старые",
  high: "Сначала дорогие",
  low: "Сначала недорогие",
  name: "Клиент от А до Я",
  reverse: "Клиент от Я до А",
  deadline: "Ближайший срок",
};
const clientSorts: Record<string, string> = {
  name: "Имя от А до Я",
  reverse: "Имя от Я до А",
  new: "Сначала новые",
  old: "Сначала старые",
  many: "Больше заказов",
  few: "Меньше заказов",
  sum: "По сумме заказов ↓",
  sumAsc: "По сумме заказов ↑",
};
const tableSorts = {
  ...orderSorts,
  late: "Поздний срок",
};
const orderColumns = [
  ["Заказ", "old", "new"],
  ["Клиент", "name", "reverse"],
  ["Канал"],
  ["Статус"],
  ["Изделия"],
  ["Срок", "deadline", "late"],
  ["Сумма", "low", "high"],
];
const clientColumns = [
  ["Клиент", "name", "reverse"],
  ["Каналы"],
  ["Заказы", "few", "many"],
  ["Сумма заказов", "sumAsc", "sum"],
  ["Контакт"],
];
function sortHeading([label, asc, desc]: string[], mode: string, change: (s: string) => void, table = false) {
  if (!asc || !desc) {
    return table ? <th key={label}>{label}</th> : <span key={label}>{label}</span>;
  }
  const up = mode === asc, down = mode === desc;
  const direction = up ? "ascending" : down ? "descending" : "none";
  const action = up ? "По убыванию" : down ? "Сбросить сортировку" : "По возрастанию";
  const button = (
    <button className="sortHeading" title={action}
      aria-label={label + ". " + action}
      data-active={up || down}
      onClick={() => change(up ? desc : down ? "" : asc)}>
      {label}
      {up || down ? <ChevronDown className={up ? "ascending" : ""} /> : <ArrowUpDown />}
    </button>
  );
  return table ? <th key={label} aria-sort={direction}>{button}</th>
    : <span key={label}>{button}</span>;
}
function Menu({
  label,
  icon,
  children,
  compact = false,
  selected = false,
}: {
  label: string;
  icon: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  compact?: boolean;
  selected?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const [shown, toggle] = useState(false);
  const close = () => ref.current?.hidePopover();
  const wasOpen = useRef(false);
  useEffect(() => {
    const el = ref.current!;
    const sync = () => toggle(el.matches(":popover-open"));
    el.addEventListener("toggle", sync);
    window.addEventListener("resize", close);
    return () => {
      el.removeEventListener("toggle", sync);
      window.removeEventListener("resize", close);
    };
  }, []);
  return (
    <>
      <button
        ref={trigger}
        className={
          (compact ? "miniSort" : "border menuTrigger") +
          (selected ? " selected" : "")
        }
        title={label}
        aria-label={label}
        aria-expanded={shown}
        onPointerDown={() => {
          wasOpen.current = !!ref.current?.matches(":popover-open");
        }}
        onClick={(event) => {
          if (event.detail && wasOpen.current) {
            wasOpen.current = false;
            close();
            return;
          }
          const el = ref.current!,
            r = trigger.current!.getBoundingClientRect();
          if (el.matches(":popover-open")) {
            close();
            return;
          }
          el.showPopover();
          el.style.left =
            Math.max(
              8,
              Math.min(
                innerWidth - el.offsetWidth - 8,
                r.right - el.offsetWidth,
              ),
            ) + "px";
          el.style.top =
            Math.max(
              8,
              Math.min(innerHeight - el.offsetHeight - 8, r.bottom + 6),
            ) + "px";
        }}
      >
        {icon}
      </button>
      <div
        ref={ref}
        {...{ popover: "auto" }}
        className="menuPanel"
        onKeyDown={(e) => {
          if (e.key === "Escape") trigger.current?.focus();
        }}
      >
        {children(close)}
      </div>
    </>
  );
}
const periods = [
  "За всё время",
  "За неделю",
  "За месяц",
  "За квартал",
  "За год",
];
type Period = { label: string; start: string; end: string };
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const todayMoscow = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Moscow" }).format(
    new Date(),
  );
const displayDay = (s: string) => s.split("-").reverse().join(".");
function preset(index: number): Period {
  if (!index) return { label: periods[0], start: "", end: "" };
  const end = todayMoscow();
  const first = new Date(end);
  if (index === 1) first.setUTCDate(first.getUTCDate() - 6);
  else {
    const day = first.getUTCDate();
    first.setUTCMonth(first.getUTCMonth() - [0, 0, 1, 3, 12][index], 1);
    const last = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    ).getUTCDate();
    first.setUTCDate(Math.min(day, last) + 1);
  }
  return { label: periods[index], start: isoDay(first), end };
}
function PeriodPicker({
  value,
  change,
}: {
  value: Period;
  change: (p: Period) => void;
}) {
  const [start, from] = useState(value.start);
  const [end, to] = useState(value.end);
  const custom = "Произвольный период";
  const range = value.start
    ? displayDay(value.start) + " – " + displayDay(value.end)
    : "";
  const reversed = !!start && !!end && start > end;
  return (
    <Menu
      label={"Период · " + (range || value.label)}
      icon={
        <>
          <CalendarDays />
          {value.label === custom ? (
            <><span className="rangeCaption">{range}</span><span className="compactRange">Диапазон</span></>
          ) : value.label}
          <ChevronDown />
        </>
      }
    >
      {(close) => (
        <div className="periodOptions">
          <div className="sortOptions">
            {periods.map((label, i) => (
              <button
                key={label}
                aria-pressed={value.label === label}
                onClick={() => {
                  const next = preset(i);
                  from(next.start);
                  to(next.end);
                  change(next);
                  close();
                }}
              >
                {label}
                {value.label === label && <Check />}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!start || !end || reversed) return;
              change({ label: custom, start, end });
              close();
            }}
          >
            <div className="row">
              {custom}
              {value.label === custom && <Check />}
            </div>
            <div className="periodDates">
              <label>
                С
                <input
                  type="date"
                  required
                  min="0001-01-01"
                  max={todayMoscow()}
                  value={start}
                  onChange={(e) => from(e.target.value)}
                />
              </label>
              <label>
                По
                <input
                  type="date"
                  required
                  min="0001-01-01"
                  max={todayMoscow()}
                  value={end}
                  onChange={(e) => to(e.target.value)}
                />
              </label>
            </div>
            {reversed && <p>Начало периода должно быть не позже окончания.</p>}
            <button className="primary" disabled={!start || !end || reversed}>
              Применить
            </button>
          </form>
        </div>
      )}
    </Menu>
  );
}

function SortMenu({
  mode,
  change,
  column,
  client = false,
}: {
  mode: string;
  change: (m: string) => void;
  column?: string;
  client?: boolean;
}) {
  const choices = column ? orderSorts : {
    "": "По умолчанию",
    ...(client ? clientSorts : tableSorts),
  };
  const def = column ? "manual" : "";
  return (
    <Menu
      compact={!!column}
      label={column ? "Сортировка · " + column : "Сортировка"}
      selected={mode !== def}
      icon={
        <>
          <ArrowUpDown />
          {!column && <span>Сортировка</span>}
        </>
      }
    >
      {(close) => (
        <div className="sortOptions">
          {Object.entries(choices)
            .filter(([id]) => column || id !== "manual")
            .map(([id, label]) => (
              <button
                key={id}
                aria-pressed={id === mode}
                onClick={() => {
                  change(id);
                  close();
                }}
              >
                {label}
                {id === mode && <Check />}
              </button>
            ))}
        </div>
      )}
    </Menu>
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

function ClientSearch({ choose }: { choose: (c: Client) => void }) {
  const [value, setValue] = useState(""),
    [results, setResults] = useState<Client[]>([]),
    [loading, setLoading] = useState(true),
    [failed, fail] = useState(false),
    [cursor, highlight] = useState(0),
    [total, setTotal] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let current = true;
    setLoading(true);
    fail(false);
    highlight(0);
    const timer = setTimeout(
      async () => {
        try {
          const r = await api("data", { directory: true, search: value });
          if (current) {
            setResults(r.clients);
            setTotal(r.clientTotal);
            list.current?.scrollTo(0, 0);
          }
        } catch {
          if (current) fail(true);
        } finally {
          if (current) setLoading(false);
        }
      },
      value ? 150 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [value]);
  function key(e: React.KeyboardEvent<HTMLInputElement>) {
    if (loading || failed || !results.length) return;
    if (e.key === "Enter") {
      e.preventDefault();
      choose(results[cursor]);
      return;
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const n = Math.max(
      0,
      Math.min(results.length - 1, cursor + (e.key === "ArrowUp" ? -1 : 1)),
    );
    highlight(n);
    list.current?.children[n]?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div className="picker">
      <div className="find">
        <Search />
        <input
          autoFocus
          aria-label="Поиск клиента по имени"
          role="combobox"
          aria-expanded="true"
          aria-controls="matches"
          aria-activedescendant={
            results[cursor] ? "candidate" + results[cursor].id : undefined
          }
          value={value}
          onKeyDown={key}
          placeholder="Имя, телефон или номер клиента"
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
      <div
        role="listbox"
        aria-label="Найденные клиенты"
        id="matches"
        ref={list}
      >
        {!loading &&
          !failed &&
          results.map((c, i) => (
            <button
              id={"candidate" + c.id}
              key={c.id}
              role="option"
              aria-selected={i === cursor}
              onClick={() => choose(c)}
            >
              <div>
                {c.name}
                <span>
                  {c.contact || c.identities[0]?.value || "Нет контактов"}
                </span>
              </div>
              <span>
                №{c.id}
                <ChevronRight />
              </span>
            </button>
          ))}
      </div>
      <p role="status">
        {loading
          ? "Ищем клиентов…"
          : failed
            ? "Не удалось загрузить список. Повторите поиск."
            : !results.length
              ? "Клиент не найден. Уточните имя или выберите «Новый клиент»."
              : total > results.length
                ? "Показаны первые 30 из " + total + ". Уточните поиск."
                : "Найдено: " + total}
      </p>
    </div>
  );
}

function App() {
  const [searching, setSearching] = useState(false),
    [chosen, selectExisting] = useState<Client>(),
    [removed, setRemoved] = useState<Client[]>([]);
  const listRoot = useRef<HTMLDivElement>(null);
  const draftContact = useRef({
    name: "",
    contact: "",
    identifier: "",
    username: "",
  });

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
    [modal, setModal] = useState(""),
    [form, F] = useState<any>({}),
    [tab, T] = useState(0),
    [reports, R] = useState<Reports>(),
    [period, setPeriod] = useState(() => preset(0)),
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
  const [sorts, setSorts] = useState<Record<number, string>>({});
  const [tableSort, setTableSort] = useState(""),
    [clientSort, setClientSort] = useState("");
  const [related, relate] = useState<Data>(),
    [pending, mark] = useState<number[]>([]);
  const generation = useRef(0),
    limits = useRef<Record<number, number>>({}),
    inflight = useRef(new Set<number>());
  const [loadedTable, setLoadedTable] = useState(false);
  const query = {
    stage: stage === "Все статусы" ? "" : stage,
    channel: channel === "Все каналы" ? "" : channel,
    search: q,
    amount:
      extra === "Любая сумма"
        ? ""
        : extra === "Без цены"
          ? "missing"
          : extra === "До 10 000 ₽"
            ? "low"
            : "high",
    sorts,
    sort: tableSort || "new",
    table,
  };
  const directory = {
    directory: true,
    search: q,
    channel: clientChannel === "Все каналы" ? "" : clientChannel,
    stage: clientStage === "Все статусы" ? "" : clientStage,
    frequency,
    client_sort: clientSort || "name",
  };
  const previousSorts = useRef(sorts);
  const queryKey =
    page === 1
      ? JSON.stringify(directory)
      : page === 2
        ? "reports" + (period.start ? "?start=" + period.start + "&end=" + period.end : "")
        : JSON.stringify(query);
  const latest = useRef(queryKey);
  latest.current = queryKey;
  const total = (page === 1 ? data?.clientTotal : data?.total) ?? 0;
  async function load() {
    if (latest.current !== queryKey) return;
    const request = ++generation.current;
    inflight.current.clear();
    mark([]);
    if (page === 2) {
      const result = await api(queryKey);
      if (request === generation.current && latest.current === queryKey) R(result);
      return;
    }
    const next = await api(
      "data",
      page === 1
        ? directory
        : { ...query, limits: limits.current },
    );
    if (request !== generation.current || latest.current !== queryKey) return;
    listRoot.current?.scrollTo(0, 0);
    setLoadedTable(table);
    set(next);

  }
  useEffect(() => {
    generation.current++;
    const oldSorts = previousSorts.current;
    previousSorts.current = sorts;
    if (oldSorts === sorts) limits.current = {};
    board.current?.querySelectorAll<HTMLElement>(".stack").forEach((el) => {
      const id = Number(el.dataset.stage);
      if (oldSorts === sorts || oldSorts[id] !== sorts[id]) {
        delete limits.current[id];
        el.scrollTop = 0;
      }
    });
    const timer = setTimeout(() => run(load), q ? 160 : 0);
    return () => clearTimeout(timer);
  }, [queryKey]);
  async function more(column: number, offset: number) {
    if (
      busy ||
      inflight.current.has(column) ||
      offset >= (column === -1 ? total : data?.counts?.[column] || 0)
    )
      return;
    const request = generation.current;
    inflight.current.add(column);
    mark([...inflight.current]);
    try {
      const chunk = await api(
        "data",
        column === -1
          ? { ...(page === 1 ? directory : query), offset }
          : { ...query, column, offset },
      );
      if (request !== generation.current || latest.current !== queryKey) return;
      limits.current[column] = offset + chunk.orders.length;
      set((prev) => {
        if (!prev) return prev;
        const seen = new Set(prev.orders.map((o) => o.id));
        const ids = new Set(prev.clients.map((c) => c.id));
        return {
          ...prev,
          clients: [
            ...prev.clients,
            ...chunk.clients.filter((c: Client) => !ids.has(c.id)),
          ],
          ...(column === -1
            ? page === 1
              ? { clientTotal: chunk.clientTotal || offset }
              : { total: chunk.total || offset }
            : {}),
          orders: [
            ...prev.orders,
            ...chunk.orders.filter((o: Order) => !seen.has(o.id)),
          ],
          counts:
            column === -1
              ? prev.counts
              : { ...prev.counts, [column]: chunk.counts[column] ?? offset },
        };
      });
    } catch {
      error("Не удалось загрузить список. Повторите попытку.");
    } finally {
      if (request === generation.current) {
        inflight.current.delete(column);
        mark([...inflight.current]);
      }
    }
  }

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
  if (chosen && !byId.has(chosen.id)) byId.set(chosen.id, chosen);
  const visibleClients = page === 1 && data?.clientTotal != null ? clients : [];
  const loaded = page === 1 ? visibleClients.length : orders.length;
  const nextRows = loaded < total && (
    <button
      className="more"
      disabled={pending.includes(-1)}
      onClick={() => more(-1, loaded)}
    >
      {pending.includes(-1) ? "Загрузка…" : "Загрузить ещё"}
    </button>
  );
  function scrollRows(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 320)
      more(-1, loaded);
  }
  const list = page === 0 && data?.counts ? orders : [];
  const profile =
    related?.orders.filter((o) => !o.deleted_at && o.client === form.client) ||
    [];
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
  function confirmEmpty() {
    const clients = modal === "clientBin";
    const rows = clients ? removed : bin;
    open("emptyTrash", {
      kind: clients ? "clients" : "orders",
      entries: Object.fromEntries(rows.map(row => [row.id, row.deleted_at])),
      count: rows.length,
    });
  }
  function emptyTrash() {
    run(async () => {
      await api("empty-trash", {kind: form.kind, entries: form.entries});
      if (form.kind === "clients") setRemoved([]);
      else set(prev => prev && ({
        ...prev, orders: prev.orders.filter(row => !row.deleted_at),
      }));
      show("");
      tell("Корзина очищена");
      await load();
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
  React.useLayoutEffect(() => {
    if (modal) {
      dialog.current?.showModal();
      dialog.current?.scrollTo(0, 0);
    } else {
      dialog.current?.close();
      dialog.current?.classList.remove("leaving");
    }
  }, [modal]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => tell(""), 3000);
      return () => clearTimeout(t);
    }
  }, [toast]);
  function show(m: string) {
    const d = dialog.current;
    if (
      !m &&
      d?.open &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      if (d.classList.contains("leaving")) return;
      d.classList.add("leaving");
      setTimeout(() => setModal(""), 140);
    } else setModal(m);
  }
  function open(m: string, f: any) {
    if (!m) {
      show("");
      return;
    }
    if (m === "order") {
      setSearching(
        f.analysis?.intent === "По заказу" && !f.client,
      );
      selectExisting(f.client ? byId.get(f.client) : undefined);
      draftContact.current = f.client
        ? { name: "", contact: "", identifier: "", username: "" }
        : {
            name: f.name || "",
            contact: f.contact || "",
            identifier: "",
            username: "",
          };
    }
    if (m === "clientBin") {
      setRemoved([]);
      run(async () => setRemoved(await api("deleted-clients")));
    }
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
    relate(undefined);
    run(async () => relate(await api("data?client=" + c.id)));
    open("client", {
      client: c.id,
      name: c.name,
      contact: c.contact,
      channel: "Telegram",
    });
  }
  function order(o?: Order) {
    if (o && !o.history) {
      run(async () => {
        const detail = await api("order/" + o.id);
        if (!detail) throw Error("Заказ больше не доступен");
        open("order", { ...fields(o), history: detail.history });
      });
    } else open("order", fields(o));
  }
  function reportOrder(row: Waiting) {
    run(async () => {
      const profile: Data = await api("data?client=" + row.client);
      if (latest.current !== queryKey) return;
      const item = profile.orders.find(o => o.id === row.id && !o.deleted_at);
      const owner = profile.clients[0];
      if (!item || !owner) {
        await load();
        throw Error("Заказ больше не доступен. Отчёт обновлён.");
      }
      set(profile);
      open("order", { ...fields(item), name: owner.name, contact: owner.contact });
      selectExisting(owner);
    });
  }
  function save(f: any, kind = "order") {
    run(async () => {
      const {
        history,
        total,
        analysis,
        paid,
        deleted_at,
        cleared_at,
        asDraft,
        manual_rank,
        ...payload
      } = f;
      if (payload.items)
        payload.items = payload.items.map(({ size, people, price }: Item) => ({
          size,
          people,
          price,
        }));
      try {
        const id = await api(kind, payload);
        show("");
        tell(kind === "order" ? "Заказ №" + id + " сохранён" :
          kind === "message" ? (payload.parent
            ? "Переписка сохранена в заказе №" + payload.parent
            : "Переписка сохранена у клиента №" + id) : "Сохранено");
        await load();
      } catch (e) {
        await load();
        throw e;
      }
    });
  }
  const [slot, setSlot] = useState<{
    column: number;
    index: number;
    height: number;
  } | null>(null);
  const [land, landAt] = useState<number | null>(null);
  const gap = useRef(0);
  function clearDrag() {
    move(null);
    D(-1);
    setSlot(null);
  }
  function locate(e: React.DragEvent<HTMLElement>, s: number) {
    const root = e.currentTarget.querySelector(".stack")!;
    const box = root.getBoundingClientRect();
    const rows = [...root.querySelectorAll<HTMLElement>(".card")].filter(
      (r) => Number(r.dataset.id) !== moving,
    );
    if (e.clientY < box.top + 25) root.scrollTop -= 16;
    if (e.clientY > box.bottom - 40) root.scrollTop += 16;
    const source = root.querySelector<HTMLElement>(".dragging");
    let index = rows.findIndex((r) => {
      const b = r.getBoundingClientRect();
      const delta = new DOMMatrixReadOnly(getComputedStyle(r).transform).m42;
      const collapsed =
        source && source.offsetTop < r.offsetTop ? gap.current : 0;
      return e.clientY < b.top - delta - collapsed + b.height / 2;
    });
    if (index < 0) index = rows.length;
    return { column: s, index, height: gap.current };
  }
  function drop(id: number, s: number, index: number, group: Order[]) {
    clearDrag();
    const o = orders.find((o) => o.id === id);
    if (!o || busy) return;
    const sorted = !!sorts[s] && sorts[s] !== "manual";
    if (o.status === s && sorted) {
      tell("Для перемещения выберите ручной порядок");
      return;
    }
    const rest = group.filter((r) => r.id !== id);
    if (o.status === s && group.indexOf(o) === index) return;
    const anchor = sorted
      ? {}
      : rest[index]
        ? { before: rest[index].id }
        : rest.length
          ? { after: rest[rest.length - 1].id }
          : {};
    if (o.status === 0 && ![0, 1, 8].includes(s)) {
      error("Сначала переведите заказ в начальную заявку.");
      return;
    }
    if (
      s !== 8 &&
      s !== 0 &&
      (!o.items.length || o.items.some((i) => i.price == null))
    ) {
      open("order", { ...fields(o), status: s, ...anchor });
      error("Добавьте изделие и укажите цену каждой позиции.");
      return;
    }
    run(async () => {
      try {
        await api("move", { id, status: s, version: o.version, ...anchor });
        landAt(id);
      } finally {
        await load();
        setTimeout(() => landAt(null), 480);
      }
    });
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
  const inquiry = form.analysis?.intent === "Общий вопрос";
  const existingOrder = form.analysis?.intent === "По заказу";
  const matched: (Order & { stage_name: string }) | undefined = form.analysis?.matched;
  const lastChange = matched?.history?.at(-1);
  const linked = matched && matched.client === form.client;
  const onlyMessage = existingOrder || (inquiry && !form.asDraft);
  const hasClientData = [form.name, form.contact, form.identifier, form.username]
    .some(value => value?.trim());
  const selectClient = (
    <div className="clientChoice">
      <div className="row">
        <h3>Клиент</h3>
        {!existingOrder && (
          <div className="switch">
            <button
              aria-pressed={!searching && !form.client}
              onClick={() => {
                if (form.client)
                  update({ ...draftContact.current, client: null });
                selectExisting(undefined);
                setSearching(false);
              }}
            >
              <Plus />
              Новый клиент
            </button>
            <button
              aria-pressed={searching || !!form.client}
              onClick={() => setSearching(true)}
            >
              <Search />
              Найти клиента
            </button>
          </div>
        )}
      </div>
      {searching ? (
        <>
          <ClientSearch
            choose={(c) => {
              if (!form.client)
                draftContact.current = {
                  name: form.name || "",
                  contact: form.contact || "",
                  identifier: form.identifier || "",
                  username: form.username || "",
                };
              selectExisting(c);
              update({
                client: c.id,
                name: c.name,
                contact: c.contact,
                identifier: "",
                username: "",
              });
              setSearching(false);
            }}
          />
          {form.client && (
            <button onClick={() => setSearching(false)}>Отмена</button>
          )}
        </>
      ) : form.client ? (
        <div className="chosen row">
          <div>
            <b>
              {form.name || byId.get(form.client)?.name || "Клиент"} · №
              {form.client}
            </b>
            <p>
              {form.contact ||
                byId.get(form.client)?.identities[0]?.value ||
                "Нет контактов"}
            </p>
          </div>
          <button className="border" onClick={() => setSearching(true)}>
            Сменить
          </button>
        </div>
      ) : null}
    </div>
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
        {input("name", "Имя", "Имя и фамилия")}
        {input("contact", "Контакты")}
      </div>
      <div className="pair contactIds">
        {input(
          "identifier",
          form.channel === "WhatsApp"
            ? "Номер WhatsApp"
            : "ID в " + form.channel,
          form.channel === "Telegram" ? "user_id или @username" : "",
        )}
        {form.channel === "Telegram" &&
          input("username", "Имя в Telegram", "@username")}
      </div>
    </>
  );
  const warning = err && <p role="alert">{err}</p>;
  const result = form.analysis;
  const find = (
    <div className="find">
      <Search />
      <input
        aria-label="Поиск"
        placeholder={page ? "Поиск клиентов" : "Поиск по заказам"}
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
                  if (i !== page) R(undefined);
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
        <div className={page === 1 ? "tools clientsTools" : "tools"}>
          <h1>
            {["Заказы", "Клиенты", "Аналитика"][page]}{" "}
            {page !== 2 && <small>{total}</small>}
          </h1>
          {page === 2 && <div className="reportTools">
            {period.start && period.label !== "Произвольный период" &&
              <span className="rangeCaption">{displayDay(period.start)} – {displayDay(period.end)}</span>}
            <PeriodPicker value={period} change={next => {
              if (next.start !== period.start || next.end !== period.end) R(undefined);
              setPeriod(next);
            }}/>
            <button className="border reportRefresh" aria-label="Обновить" disabled={busy} onClick={() => {
              const index = periods.indexOf(period.label);
              const next = index > 0 ? preset(index) : period;
              if (next.end !== period.end) {
                R(undefined);
                setPeriod(next);
              } else run(load);
            }}>
              <RotateCcw/> <span>Обновить</span>
            </button>
          </div>}
          {!page && (
            <>
              {" "}
              <div className="switch">
                {["Воронка", "Таблица"].map((v, i) => (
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
              <Menu
                label="Фильтры"
                selected={count > 0}
                icon={
                  <>
                    <SlidersHorizontal />
                    Фильтры{count > 0 && <small>{count}</small>}
                  </>
                }
              >
                {(close) => (
                  <div className="filterOptions">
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
                    <button className="primary" onClick={close}>
                      Показать · {total}
                    </button>
                    <button className="removeCard" onClick={reset}>
                      Сбросить фильтры
                    </button>
                  </div>
                )}
              </Menu>
              {page === 1 ? (
                <>
                  <SortMenu mode={clientSort} change={setClientSort} client />
                  <button
                    className="border"
                    aria-label="Удалённые клиенты"
                    title="Удалённые клиенты"
                    onClick={() => open("clientBin", {})}
                  >
                    <Trash2 />
                  </button>
                </>
              ) : (
                table && <SortMenu mode={tableSort} change={setTableSort} />
              )}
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
        {!data && page !== 2 ? (
          <button onClick={() => run(load)}>
            {busy ? "Загрузка…" : "Обновить"}
          </button>
        ) : !page ? (
          <>
            {table !== loadedTable || (!list.length && busy) ? (
              <p>Загрузка заказов…</p>
            ) : !list.length ? (
              <p>
                Заказов нет. <button onClick={reset}>Сбросить фильтры</button>
              </p>
            ) : table ? (
              <div
                ref={listRoot}
                className="scroll orderTable"
                onScroll={scrollRows}
              >
                <table>
                  <thead>
                    <tr>
                      {orderColumns.map((col) => sortHeading(col, tableSort, setTableSort, true))}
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
                {nextRows}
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
                  const sourceIndex = group.findIndex((r) => r.id === moving);
                  return (
                    <article
                      key={i}
                      className={drag === i ? "over" : ""}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (moving === null) return;
                        D(i);
                        const next = locate(e, i);
                        setSlot((old) =>
                          old?.column === i && old.index === next.index
                            ? old
                            : next,
                        );
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (moving !== null)
                          drop(
                            moving,
                            i,
                            slot?.column === i
                              ? slot.index
                              : locate(e, i).index,
                            group,
                          );
                      }}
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
                        <small>{data?.counts?.[i] ?? 0}</small>
                        <SortMenu
                          column={s}
                          mode={sorts[i] || "manual"}
                          change={(mode) => setSorts({ ...sorts, [i]: mode })}
                        />
                      </h3>
                      <div
                        className="stack"
                        data-stage={i}
                        onScroll={(e) => {
                          const el = e.currentTarget;
                          if (
                            el.scrollHeight - el.scrollTop - el.clientHeight <
                            280
                          )
                            more(i, group.length);
                        }}
                      >
                        {group.map((o, n) => {
                          const destination =
                            slot?.column === i &&
                            drag === i &&
                            (!sorts[i] || sorts[i] === "manual");
                          const index =
                            n - (sourceIndex >= 0 && n > sourceIndex ? 1 : 0);
                          const offset =
                            moving === null || o.id === moving
                              ? 0
                              : (sourceIndex >= 0 && n > sourceIndex
                                  ? -gap.current
                                  : 0) +
                                (destination && index >= slot.index
                                  ? slot.height
                                  : 0);
                          return (
                            <button
                              data-id={o.id}
                              style={{
                                transform: "translateY(" + offset + "px)",
                              }}
                              className={
                                "card" +
                                (moving === o.id ? " dragging" : "") +
                                (land === o.id ? " landed" : "")
                              }
                              key={o.id}
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.setData(
                                  "text/plain",
                                  String(o.id),
                                );
                                gap.current = e.currentTarget.offsetHeight + 10;
                                move(o.id);
                              }}
                              onDragEnd={clearDrag}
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
                          );
                        })}
                        {group.length < (data?.counts?.[i] ?? 0) && (
                          <button
                            className="more"
                            disabled={pending.includes(i)}
                            onClick={() => more(i, group.length)}
                          >
                            {pending.includes(i)
                              ? "Загрузка…"
                              : "Загрузить ещё"}
                          </button>
                        )}
                        {!group.length && <p>Нет заказов</p>}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        ) : page === 1 ? (
          <div
            className="scroll directory"
            ref={listRoot}
            onScroll={scrollRows}
          >
            <div className="row directoryHead">
              {clientColumns.map((col) => sortHeading(col, clientSort, setClientSort))}
            </div>
            {!visibleClients.length && !busy && (
              <p>
                Клиентов не найдено.{" "}
                <button onClick={reset}>Сбросить фильтры</button>
              </p>
            )}
            {busy && !visibleClients.length && <p>Загрузка…</p>}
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
                <span aria-label={`Заказов: ${c.order_count}`}>
                  <span className="countLabel">Заказов:</span> {c.order_count}
                </span>
                <span>
                  <span className="countLabel">Сумма:</span> {money(c.volume)}
                </span>
                <span>
                  {c.contact || c.identities[0]?.value} <ChevronRight />
                </span>
              </button>
            ))}
            {nextRows}
          </div>
        ) : (
          <div className="scroll reportScroll">
            {reports ? <Analytics reports={reports} openOrder={reportOrder} start={period.start} end={period.end} />
              : !err && <p>Загрузка отчётов…</p>}
          </div>
        )}
      </section>
      <dialog
        className={
          modal === "order"
            ? "orderDialog"
            : modal === "client"
              ? "clientProfile"
              : modal === "settings"
                ? "settingsDialog"
                : modal === "edit"
                  ? "stageEdit"
                  : ""
        }
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          show("");
        }}
      >
        <div className="row">
          <h2>
            {(
              {
                settings: "Статусы",
                edit: form.id == null ? "Новый статус" : "Изменить статус",
                remove: "Удалить статус?",
                bin: "Корзина",
                clientBin: "Удалённые клиенты",
                emptyTrash: form.kind === "clients"
                  ? "Очистить корзину клиентов?"
                  : "Очистить корзину заказов?",
                deleteClient: "Удалить клиента?",
                delete: "Удалить заказ?",
              } as Record<string, string>
            )[modal] ??
              (modal === "ai"
                ? "Разбор переписки"
                : modal === "client"
                  ? "Клиент"
                  : modal === "order"
                    ? result ? "Разбор обращения" : form.id ? "Заказ №" + form.id : "Новый заказ"
                    : null)}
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
                  count:
                    a.quantity ??
                    orders.filter((o) => o.status === a.id).length,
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
        {((modal === "bin" && bin.length > 0) ||
          (modal === "clientBin" && removed.length > 0)) && (
          <div className="row binTools">
            <span>{modal === "bin" ? "Заказов" : "Клиентов"} · {modal === "bin" ? bin.length : removed.length}</span>
            <button className="border" disabled={busy} onClick={confirmEmpty}>
              <Trash2 /> Очистить корзину
            </button>
          </div>
        )}
        {modal === "emptyTrash" && (
          <>
            <p className="emptyNotice">
              {form.kind === "clients"
                ? `Клиентов в корзине: ${form.count}. Их идентификаторы освободятся. Заказы, имена, контакты и переписка сохранятся.`
                : `Заказов в корзине: ${form.count}. Состав заказов и заметки будут удалены. Клиенты, переписка и история продаж сохранятся.`}
            </p>
            <p>Восстановить эти карточки после очистки нельзя.</p>
            <div className="emptyActions">
              <button className="border" disabled={busy} onClick={() =>
                open(form.kind === "clients" ? "clientBin" : "bin", {})
              }>Отмена</button>
              <button className="primary" disabled={busy} onClick={emptyTrash}>
                {busy ? "Очистка…" : "Очистить навсегда"}
              </button>
            </div>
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
                  const sourceText = { channel: form.channel, body: form.body };
                  const a = await api("analyze", sourceText);
                  const matched = a.intent === "По заказу" && a.existing
                    ? await api("order/" + a.existing)
                    : null;
                  const owner: Client | undefined = matched?.owner;
                  open("order", {
                    ...fields(),
                    ...sourceText,
                    analysis: { ...a, matched },
                    name: owner?.name || a.name || "",
                    contact: owner?.contact || a.contact || "",
                    items: a.items,
                    notes: a.notes,
                    budget: a.budget,
                    deadline: a.deadline,
                    client: owner?.deleted_at ? null : owner?.id ?? null,
                  });
                  if (owner && !owner.deleted_at) selectExisting(owner);
                })
              }
            >
              {busy ? "Разбираем…" : "Разобрать"}
            </button>
          </>
        )}
        {modal === "deleteClient" && (
          <>
            <p>
              Удалить «{form.name}» из списка клиентов? Заказы и переписка
              сохранятся. Карточку можно вернуть в разделе «Удалённые клиенты».
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                manage("client-trash", { id: form.client }, "Клиент удалён")
              }
            >
              Подтвердить удаление
            </button>
            <button className="removeCard" onClick={() => open("client", form)}>
              Отмена
            </button>
          </>
        )}
        {modal === "clientBin" && (
          <>
            {!removed.length && !err && <p>{busy ? "Загрузка…" : "Удалённых клиентов нет"}</p>}
            {removed.map((c) => (
              <div key={c.id} className="row stageRow">
                <div>
                  {c.name}
                  <p>
                    №{c.id} {c.contact}
                  </p>
                </div>
                <button
                  disabled={busy}
                  onClick={() =>
                    manage(
                      "client-trash",
                      { id: c.id, restore: true },
                      "Клиент восстановлен",
                      "clientBin",
                    )
                  }
                >
                  <RotateCcw />
                  Восстановить
                </button>
              </div>
            ))}
          </>
        )}
        {modal === "client" && (
          <>
            <div className="identity">
              <div className="monogram">
                {form.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w: string) => w[0])
                  .join("")
                  .toUpperCase() || "?"}
              </div>
              <div>
                <h2>{form.name || "Без имени"}</h2>
                <p>
                  Клиент №{form.client}
                  {form.contact && " · " + form.contact}
                </p>
              </div>
              {byId.get(form.client)?.cleared_at ? null : byId.get(form.client)?.deleted_at ? (
                <button
                  aria-label="Восстановить клиента"
                  onClick={() =>
                    manage(
                      "client-trash",
                      { id: form.client, restore: true },
                      "Клиент восстановлен",
                    )
                  }
                >
                  <RotateCcw />
                </button>
              ) : (
                <button
                  aria-label="Удалить клиента"
                  title="Удалить клиента"
                  onClick={() => open("deleteClient", form)}
                >
                  <Trash2 />
                </button>
              )}
            </div>
            <div className="contactRows">
              {byId.get(form.client)?.identities.map((x) => (
                <div key={x.channel + x.kind + x.value} className="row">
                  <Channel value={x.channel} />
                  <span>{x.value}</span>
                </div>
              ))}
            </div>
            <div className="switch">
              {["Заказы", "Переписка", "Данные"].map((x, i) => (
                <button key={i} aria-pressed={tab === i} onClick={() => T(i)}>
                  {x}
                </button>
              ))}
            </div>
            <div key={tab} className="profileTab">
              {!related ? (
                <p>Загрузка…</p>
              ) : tab === 0 ? (
                <>
                  {!profile.length && <p>Заказов пока нет</p>}
                  {profile.map((o) => (
                    <button
                      className="entry row"
                      key={o.id}
                      onClick={() => order(o)}
                    >
                      <div>
                        <b>№{o.id}</b> · {stages[o.status]}
                        <p>{summary(o)}</p>
                      </div>
                      <span>
                        {money(
                          o.items.some((i) => i.price == null) ? null : o.total,
                        )}
                        <ChevronRight />
                      </span>
                    </button>
                  ))}
                </>
              ) : tab === 1 ? (
                <>
                  {!related.messages.some((m) => m.client === form.client) && (
                    <p>Переписки пока нет</p>
                  )}
                  {related.messages
                    .filter((m) => m.client === form.client)
                    .map((m, i) => (
                      <div className="note" key={i}>
                        <div className="row">
                          <Channel value={m.channel} />
                          <time>{date(m.at)}</time>
                        </div>
                        <p>{m.body}</p>
                        {m.parent && profile.some((o) => o.id === m.parent) && (
                          <button
                            className="border"
                            onClick={() =>
                              order(profile.find((o) => o.id === m.parent))
                            }
                          >
                            Заказ №{m.parent}
                            <ChevronRight />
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
            </div>
          </>
        )}
        {modal === "order" && (
          <>
            {result && (
              <>
                <h3>
                  {result.intent} {result.existing && "№" + result.existing}
                </h3>
                <div className="analysisReview">
                  {matched ? (
                    <section className="matchedOrder">
                      <div className="row">
                        <strong>{matched.stage_name}</strong>
                        {lastChange && <span>В этом статусе с {date(lastChange.at)}</span>}
                      </div>
                      <details>
                        <summary>Открыть заказ №{matched.id}</summary>
                        <p>{matched.channel} · {summary(matched)}</p>
                        <p>Итого · {money(matched.total)}</p>
                        {matched.deadline && <p>Срок · {matched.deadline}</p>}
                        {matched.budget && <p>Бюджет · {matched.budget}</p>}
                        {matched.notes && <p>{matched.notes}</p>}
                        <h4>История статусов</h4>
                        {matched.history?.map((h, i) => (
                          <p key={i}>{date(h.at)} · {stages[h.stage]}</p>
                        ))}
                      </details>
                    </section>
                  ) : existingOrder && result.existing ? (
                    <b>Заказ №{result.existing} не найден или удалён.</b>
                  ) : null}
                  {result.notes && <p>{result.notes}</p>}
                  <details open={!result.notes}>
                    <summary>Исходное сообщение</summary>
                    <p>{form.body}</p>
                  </details>
                  {result.missing.length > 0 && (
                    <div><b>Не хватает данных</b><p>{result.missing.join(", ")}</p></div>
                  )}
                  {result.questions.length > 0 && (
                    <div>
                      <b>Что спросить у клиента</b>
                      <ul>{result.questions.map((question: string, index: number) => (
                        <li key={index}>{question}</li>
                      ))}</ul>
                    </div>
                  )}
                </div>
              </>
            )}
            {inquiry && (
              <div className="inquiryMode">
                <div className="switch" role="group" aria-label="Действие с обращением">
                  <button aria-pressed={!form.asDraft} onClick={() => update({ asDraft: false })}>
                    Только переписка
                  </button>
                  <button aria-pressed={!!form.asDraft} onClick={() => update({ asDraft: true })}>
                    Оформить заявку
                  </button>
                </div>
                <p>{form.asDraft
                  ? "Проверьте данные и добавьте изделия, если они уже известны."
                  : "Сообщение сохранится в карточке клиента без создания заказа."}</p>
              </div>
            )}
            {onlyMessage ? (
              <>
                {selectClient}
                {existingOrder && !searching && form.client && (
                  <p role="status">{linked
                    ? `Проверьте отправителя. Сообщение сохранится у клиента и в заказе №${matched.id}.`
                    : (matched ? "Выбран другой клиент. " : "") + "Сообщение сохранится только у клиента, без привязки к заказу."}</p>
                )}
                {!searching && !form.client && inquiry && (
                  <>
                    {contacts}
                    {!hasClientData && <p>Укажите имя, контакт или идентификатор клиента.</p>}
                  </>
                )}
                <button
                  className="primary"
                  disabled={searching || busy || (!form.client && (!inquiry || !hasClientData))}
                  onClick={() =>
                    save({
                      channel: form.channel,
                      body: form.body,
                      ...(linked ? { parent: matched.id } : {}),
                      ...(form.client
                        ? { client: form.client }
                        : { new_client: {
                            channel: form.channel,
                            name: form.name || "",
                            contact: form.contact || "",
                            identifier: form.identifier || "",
                            username: form.username || "",
                          } }),
                    }, "message")
                  }
                >
                  {form.client || existingOrder ? "Сохранить переписку" : "Создать клиента и сохранить переписку"}
                </button>
              </>
            ) : (
              <>
                {selectClient}
                {!searching &&
                  (!form.client ? (
                    <>{contacts}</>
                  ) : (
                    <details className="clientExtra">
                      <summary>Контакты и данные клиента</summary>
                      {contacts}
                      {byId.has(form.client) && (
                        <button
                          className="link"
                          onClick={() => client(byId.get(form.client)!)}
                        >
                          Карточка клиента
                          <ChevronRight />
                        </button>
                      )}
                    </details>
                  ))}
                <div className="orderDetails">
                  <h3>Параметры заказа</h3>
                  <div className="pair">
                    {form.id || result ? (
                      <label>
                        Канал
                        <span className="fixedChannel">
                          <Channel value={form.channel} />
                        </span>
                      </label>
                    ) : (
                      source
                    )}
                    {!result && (
                      <label>
                        Статус
                        <Select
                          label="Статус заказа"
                          options={active
                            .filter(
                              (a) =>
                                (form.id &&
                                  orders.find((o) => o.id === form.id)
                                    ?.status !== 0) ||
                                [0, 1, 8].includes(a.id),
                            )
                            .map((a) => a.name)}
                          value={stages[form.status]}
                          change={(s) =>
                            update({
                              status: active.find((a) => a.name === s)?.id,
                            })
                          }
                        />
                      </label>
                    )}
                  </div>
                  <div className="pair">
                    {input("deadline", "Срок", "Например, до 9 мая")}
                    {input("budget", "Бюджет")}
                  </div>
                  {input(
                    "notes",
                    "Описание",
                    "Пожелания клиента и детали портрета",
                  )}
                </div>
                <div className="row productHead">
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
                {form.history?.map((h: any, i: number) => (
                  <p key={i}>
                    {date(h.at)} · {stages[h.stage]}
                    {all.find((a) => a.id === h.stage)?.archived
                      ? " (архив)"
                      : ""}
                  </p>
                ))}
                <div className="orderActions">
                  <div>
                    <span>Итого</span>
                    <strong>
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
                    </strong>
                  </div>{" "}
                  {result && !active.some((a) => a.id === 0) && (
                    <p role="alert">
                      Сначала восстановите этап «{stages[0]}» в настройках
                      статусов.
                    </p>
                  )}
                  <button
                    className="primary"
                    disabled={
                      searching ||
                      busy ||
                      (!!result && !active.some((a) => a.id === 0))
                    }
                    onClick={() => save(form)}
                  >
                    {busy
                      ? "Сохранение…"
                      : result
                        ? "Создать черновик"
                        : "Сохранить"}
                  </button>
                </div>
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
      <footer
        aria-hidden={moving === null}
        className={drag === -2 ? "hot" : ""}
        onDragOver={(e) => {
          e.preventDefault();
          D(-2);
        }}
        onDragLeave={() => D(-1)}
        onDrop={(e) => {
          e.preventDefault();
          clearDrag();
          const o = orders.find((o) => o.id === moving);
          if (o) discard(o);
        }}
        aria-label="Перетащите в корзину"
      >
        <Trash2 />
      </footer>
      {toast && <aside role="status">{toast}</aside>}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
