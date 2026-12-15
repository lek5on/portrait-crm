import { ChevronRight, ChevronLeft } from "lucide-react";
import { useState } from "react";

type Month = { month: string; revenue: number; payments: number };
type Step = { stage: number; total: number; archived: boolean; name: string };
type Source = {
  channel: string;
  orders: number;
  payments: number;
  conversion: number;
  ticket: number | null;
};
export type Waiting = {
  id: number;
  client: number;
  name: string;
  channel: string;
  status: number;
  stage_name: string;
  since: string;
  days: number;
};
export type Reports = [
  Month[],
  Step[],
  Source[],
  { days: number | null; shipped: number }[],
  Waiting[],
];
const fmt = (v: number) =>
  Number(v).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
const rub = (v: number | null) => (v == null ? "—" : fmt(v) + " ₽");
const monthName = new Intl.DateTimeFormat("ru-RU", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dayName = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Moscow",
});
function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div className="measure" aria-hidden="true">
      <i style={{ width: (100 * value) / Math.max(1, max) + "%" }} />
    </div>
  );
}

export default function Analytics({
  reports,
  openOrder,
}: {
  reports: Reports;
  openOrder: (row: Waiting) => void;
}) {
  const [months, steps, sources, [delivery], waiting] = reports;
  const [stage, setStage] = useState("");
  const [page, setPage] = useState(0);
  const [metric, setMetric] = useState<"revenue" | "payments">("revenue");
  const sum =
    months.reduce((a, m) => a + Math.round(Number(m.revenue) * 100), 0) / 100;
  const paid = months.reduce((a, m) => a + m.payments, 0);
  const orders = sources.reduce((a, s) => a + s.orders, 0);
  const peak = Math.max(0, ...months.map((m) => Number(m[metric])));
  const regular = steps.filter((s) => s.stage !== 8);
  const cancelled = steps.find((s) => s.stage === 8);
  const most = Math.max(0, ...regular.map((s) => s.total));
  const options = new Map(waiting.map((w) => [String(w.status), w.stage_name]));
  const filter = options.has(stage) ? stage : "";
  const rows = filter
    ? waiting.filter((w) => String(w.status) === filter)
    : waiting;
  const size = 10;
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / size) - 1),
  );
  const start = current * size;
  return (
    <div className="charts">
      <dl className="reportTotals">
        <div>
          <dt>Выручка</dt>
          <dd>{rub(sum)}</dd>
          <dt>Оплачено заказов · {paid}</dt>
        </div>
        <div>
          <dt>Средний чек</dt>
          <dd>{rub(paid ? sum / paid : null)}</dd>
          <dt>На дату первой оплаты</dt>
        </div>
        <div>
          <dt>Конверсия в оплату</dt>
          <dd>{orders ? fmt((100 * paid) / orders) + " %" : "—"}</dd>
          <dt>
            {paid} из {orders} заявок
          </dt>
        </div>
        <div>
          <dt>От оплаты до отправки</dt>
          <dd>{delivery.days == null ? "—" : fmt(delivery.days) + " дн."}</dd>
          <dt>Отправлено заказов · {delivery.shipped}</dt>
        </div>
      </dl>
      <div className="reportPair">
        <div>
          <div className="reportTitle">
            <h2>По месяцам</h2>
            <div className="switch">
              {(["revenue", "payments"] as const).map((key) => (
                <button
                  key={key}
                  aria-pressed={metric === key}
                  onClick={() => setMetric(key)}
                >
                  {key === "revenue" ? "Выручка" : "Оплаты"}
                </button>
              ))}
            </div>
          </div>
          <div className="monthRows">
            {months.map((m) => (
              <div key={m.month} className="reportLine">
                <time dateTime={m.month}>
                  {monthName
                    .format(new Date(m.month + "-01"))
                    .replace(" г.", "")}
                </time>
                <Bar value={m[metric]} max={peak} />
                <strong>
                  {metric === "revenue" ? rub(m.revenue) : fmt(m.payments)}
                </strong>
              </div>
            ))}
            {!months.length && <p>Пока нет оплаченных заказов.</p>}
          </div>
        </div>
        <div>
          <div className="reportTitle">
            <h2>Воронка заказов</h2>
            <span>Дошли до этапа</span>
          </div>
          {regular.map((s) => (
            <div key={s.stage} className="reportLine funnelLine">
              <div>
                {s.name}
                {s.archived ? " (архив)" : ""}
              </div>
              <Bar value={s.total} max={most} />
              <strong>{s.total}</strong>
            </div>
          ))}
          {cancelled && (
            <div className="row cancellations">
              {cancelled.name}
              <strong>{cancelled.total}</strong>
            </div>
          )}
        </div>
      </div>
      <div className="reportBlock">
        <div className="reportTitle">
          <h2>Каналы продаж</h2>
        </div>
        {sources.length ? (
          <div className="reportTable">
            <table>
              <thead>
                <tr>
                  <th>Канал</th>
                  <th>Заявки</th>
                  <th>Оплаты</th>
                  <th>Конверсия в оплату</th>
                  <th>Средний чек</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => (
                  <tr key={s.channel}>
                    <td>{s.channel}</td>
                    <td>{s.orders}</td>
                    <td>{s.payments}</td>
                    <td>
                      <div className="conversion">
                        <Bar value={s.conversion} max={100} />
                        {fmt(s.conversion)} %
                      </div>
                    </td>
                    <td>{rub(s.ticket)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Пока нет заявок за пределами черновиков.</p>
        )}
      </div>
      <div className="reportBlock">
        <div className="reportTitle">
          <h2>
            Без движения больше 5 дней <small>{rows.length}</small>
          </h2>
          {!!waiting.length && (
            <select
              aria-label="Статус заказов без движения"
              value={filter}
              onChange={(e) => {
                setStage(e.target.value);
                setPage(0);
              }}
            >
              <option value="">Все статусы</option>
              {Array.from(options, ([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </div>
        {!rows.length ? (
          <p>
            Нет рабочих заказов, которые оставались на одном этапе дольше пяти
            дней.
          </p>
        ) : (
          <>
            <div className="waitingLabels">
              <div>Заказ</div>
              <div>Клиент</div>
              <div>Статус</div>
              <div>Дата перехода</div>
              <div>В статусе</div>
            </div>
            {rows.slice(start, start + size).map((w) => (
              <button
                key={w.id}
                className="waitingRow"
                onClick={() => openOrder(w)}
              >
                <b>№{w.id}</b>
                <div>{w.name}</div>
                <div>{w.stage_name}</div>
                <time dateTime={w.since}>
                  {dayName.format(new Date(w.since))}
                </time>
                <span>
                  {w.days} дн. <ChevronRight />
                </span>
              </button>
            ))}
            {rows.length > size && (
              <div className="reportPages">
                {start + 1}–{Math.min(start + size, rows.length)} из{" "}
                {rows.length}
                <div className="arrows">
                  <button
                    disabled={!current}
                    aria-label="Предыдущие заказы"
                    onClick={() => setPage(current - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    disabled={start + size >= rows.length}
                    aria-label="Следующие заказы"
                    onClick={() => setPage(current + 1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
