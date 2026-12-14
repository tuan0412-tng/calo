import { useId, useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../data/AppData';
import type { Checkin, Measurement, Profile } from '../data/types';
import {
  adaptiveTdee, carbFor, DEFICIT, MIN_KCAL, navyBodyFat, trendAt, trendSeries, weeklyRate,
  type AdaptiveInput, type AdaptiveResult,
} from '../lib/calc';
import { addDays, fmtDayLabel, fmtDec, fmtInt, fmtMonthPart, fmtShortDate } from '../lib/format';
import {
  checkinDayFor, checkinDaysNeeded, forecastWithTet, planWeek, progressWarnings, weekRows, type ProgressWarning,
} from '../lib/progress';
import { ErrorNote } from '../ui/ErrorNote';
import { TrendChart } from '../ui/TrendChart';
import { useSheet } from '../ui/useSheet';
import { mondayOf } from '../ui/WeekStrip';
import { WeightSheet } from './WeightSheet';

type Ready = Extract<AdaptiveResult, { ok: true }>;

const RANGES = [
  { label: '3 tuần', days: 21 },
  { label: '3 tháng', days: 90 },
  { label: 'Tất cả', days: null },
] as const;

/** Bảng tuần hiện tối đa 16 tuần: nhật ký ăn được tải sẵn 120 ngày gần nhất. */
const MAX_WEEKS = 16;

const WARNING_TEXT: Record<ProgressWarning, string> = {
  fast_loss: 'Giảm nhanh hơn 1 % cân nặng mỗi tuần, hai tuần liền: nên ăn thêm 100–200 kcal để giữ cơ.',
  low_protein: 'Protein dưới 100 g ba ngày liền: thêm trứng, ức gà, cá hoặc sữa chua Hy Lạp vào bữa tới.',
  plateau: 'Cân đứng yên 3 tuần dù log đủ: kiểm lại khẩu phần món hay ăn, hoặc giảm thêm 100–150 kcal.',
};

const plain = (n: number) => fmtDec(n, Number.isInteger(n) ? 0 : 1);
/** −1,4 · +0,3 (dấu trừ thật); `whole` bỏ ",0" cho số đo nguyên như vòng bụng */
const signed = (n: number, whole = false) =>
  `${n < -0.04 ? '−' : n > 0.04 ? '+' : ''}${whole ? plain(Math.abs(n)) : fmtDec(Math.abs(n))}`;
/** 14–20/12 · 28/12–03/01 */
const fmtRange = (from: string, to: string) =>
  from.slice(5, 7) === to.slice(5, 7) ? `${from.slice(8)}–${fmtShortDate(to)}` : `${fmtShortDate(from)}–${fmtShortDate(to)}`;

function latest(list: Measurement[], today: string, pick: (m: Measurement) => number | null) {
  const found = list.filter((m) => pick(m) !== null && m.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  return found.length ? { first: pick(found[0]) as number, last: pick(found[found.length - 1]) as number } : null;
}

export function Progress() {
  const { profile } = useApp();
  if (!profile) return null;
  return <ProgressView profile={profile} />;
}

function ProgressView({ profile }: { profile: Profile }) {
  const { weights, measurements, entries, days, checkins, today } = useApp();
  const sheet = useSheet();
  const chartId = useId();
  const weeksId = useId();
  const [range, setRange] = useState(0);

  const rows = useMemo(() => trendSeries(weights), [weights]);
  const trendNow = trendAt(rows, today);
  const startKg = trendAt(rows, profile.startDate) ?? rows[0]?.trend ?? null;
  const rate = weeklyRate(rows, today);
  const goal = plain(profile.goalKg);
  const forecast = trendNow === null ? null : forecastWithTet(trendNow, profile.goalKg, rate, today);
  const warnings = useMemo(() => progressWarnings({ today, trend: rows, entries, days }), [today, rows, entries, days]);

  // Check-in: một lần mỗi tuần, từ đúng thứ đã chọn cho tới khi trả lời
  const checkinDay = checkinDayFor(today, profile.checkinWeekday);
  const input = useMemo<AdaptiveInput>(
    () => ({ days, entries, trend: rows, startDate: profile.startDate, today, oldTdee: profile.tdee, deficit: DEFICIT[profile.rate] }),
    [days, entries, rows, profile.startDate, profile.tdee, profile.rate, today],
  );
  const result = useMemo(() => adaptiveTdee(input), [input]);
  const done = checkins.find((c) => c.weekStart === checkinDay && c.status !== 'pending') ?? null;
  const needed = useMemo(() => (result.ok || done ? 0 : checkinDaysNeeded(input)), [result, done, input]);

  const weeks = useMemo(() => {
    const list = weekRows({ startDate: profile.startDate, today, days, entries, trend: rows, checkins }).slice(0, MAX_WEEKS);
    if (done || !result.ok) return list;
    // Check-in đang chờ: TDEE thật của tuần vừa xong đã tính được
    const end = addDays(checkinDay, -1);
    return list.map((w) => (w.tdee === null && end >= w.from && end <= w.to ? { ...w, tdee: result.tdee } : w));
  }, [profile.startDate, today, days, entries, rows, checkins, done, result, checkinDay]);

  const firstDate = rows[0]?.date ?? today;
  const span = RANGES[range].days;
  const earliest = span === null ? firstDate : addDays(today, -span);
  const from = earliest > firstDate ? earliest : firstDate < today ? firstDate : today;

  const lost = trendNow !== null && startKg !== null ? trendNow - startKg : null;
  const left = trendNow !== null ? trendNow - profile.goalKg : null;
  const heroLine =
    lost === null || left === null || startKg === null
      ? 'Chưa có số cân: cân mỗi sáng để thấy xu hướng'
      : `${signed(lost)} kg từ ${fmtDec(startKg)} · ${left > 0 ? `còn ${fmtDec(left)} kg tới ${goal}` : `đã chạm ${goal} kg`}`;

  let forecastText: string;
  if (trendNow === null) forecastText = 'Cân vài buổi sáng để có ngày dự kiến';
  else if (left !== null && left <= 0) forecastText = `Đã chạm ${goal} kg: giữ nhịp ăn này để giữ cân`;
  else if (rate === null) forecastText = `Dự kiến chạm ${goal} kg: chưa dự đoán được, cần số cân của 2 tuần`;
  else if (!forecast?.date) forecastText = `Dự kiến chạm ${goal} kg: chưa dự đoán được, xu hướng chưa giảm`;
  else forecastText = `Dự kiến chạm ${goal} kg: khoảng ${fmtMonthPart(forecast.date)}${forecast.tet ? ' (đã tính tuần Tết)' : ''}`;

  // Thẻ số đo & thói quen (công thức Navy ở đây là bản cho nam)
  const waist = latest(measurements, today, (m) => m.waistCm);
  const neck = latest(measurements, today, (m) => m.neckCm);
  const goalWaist = profile.goalWaistCm ?? 82;
  const fat =
    profile.sex === 'male' && waist && neck && profile.heightCm && waist.last > neck.last
      ? navyBodyFat(waist.last, neck.last, profile.heightCm)
      : null;
  const protein7 = useMemo(() => {
    const from7 = addDays(today, -7);
    const byDay = new Map<string, number>();
    for (const e of entries) if (e.date >= from7 && e.date < today) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.macros.protein);
    return byDay.size ? Math.round([...byDay.values()].reduce((a, b) => a + b, 0) / byDay.size) : null;
  }, [entries, today]);
  const monday = mondayOf(today);
  const trained = days.filter((d) => d.trained && d.date >= monday && d.date <= today).length;
  const week = planWeek(profile.startDate, today);
  const proteinGap = protein7 === null ? null : profile.targets.protein - protein7;

  return (
    <div className="pg">
      <header className="pg-head">
        <div>
          <h1 className="h1">Tiến độ</h1>
          <p className="pg-sub muted">
            {fmtDayLabel(today)}/{today.slice(0, 4)}
            {week >= 1 ? ` · tuần ${week}` : ''}
          </p>
        </div>
        <button type="button" className="btn btn-small btn-light" onClick={() => sheet.open('weight')}>
          Nhập cân
        </button>
      </header>

      <dl className="pg-stats desk-only">
        <div>
          <dt>{lost !== null && lost > 0.04 ? 'Đã tăng' : 'Đã giảm'}</dt>
          <dd>{lost === null ? '—' : `${signed(lost)} kg`}</dd>
        </div>
        <div>
          <dt>Còn lại</dt>
          <dd>{left === null ? '—' : `${fmtDec(Math.max(0, left))} kg`}</dd>
        </div>
        <div>
          <dt>Tốc độ 2 tuần gần</dt>
          <dd>{rate === null ? '—' : `${signed(rate)} kg/tuần`}</dd>
        </div>
        <div>
          <dt>Dự kiến {goal} kg</dt>
          <dd>{forecast?.date && left !== null && left > 0 ? fmtMonthPart(forecast.date).replace('tháng ', '') : '—'}</dd>
        </div>
      </dl>

      <section className="card pg-chart" aria-labelledby={chartId}>
        <div className="pg-chart-head">
          <div>
            <h2 id={chartId} className="pg-label">
              Cân nặng xu hướng
            </h2>
            <p className="pg-big">
              {trendNow === null ? '—' : fmtDec(trendNow)} <span>kg</span>
            </p>
            <p className="pg-line mob-only">{heroLine}</p>
          </div>
          <div className="seg pg-range" role="group" aria-label="Khoảng thời gian">
            {RANGES.map((r, i) => (
              <button key={r.label} type="button" aria-pressed={range === i} onClick={() => setRange(i)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <TrendChart rows={rows} from={from} to={today} />
        <p className="pg-axis">
          <span>{fmtShortDate(from)}</span>
          <span>Chấm: cân thật · Đường: xu hướng</span>
          <span>{fmtShortDate(today)}</span>
        </p>
        <p className="pg-forecast">{forecastText}</p>
      </section>

      <div className="pg-side">
        {warnings.length > 0 && (
          <ul className="pg-warn" aria-label="Lưu ý">
            {warnings.map((w) => (
              <li key={w} className="note">
                {WARNING_TEXT[w]}
              </li>
            ))}
          </ul>
        )}
        <CheckinCard
          profile={profile}
          checkinDay={checkinDay}
          result={result}
          done={done}
          needed={needed}
          first={checkins.length === 0}
        />
        <div className="pg-cards">
          <StatCard
            title="Vòng bụng"
            value={waist ? `${plain(waist.last)} cm` : undefined}
            sub={
              waist
                ? `${waist.first !== waist.last ? `${signed(waist.last - waist.first, true)} cm từ ${plain(waist.first)} · ` : ''}mục tiêu < ${goalWaist} cm`
                : `Chưa đo · mục tiêu < ${goalWaist} cm`
            }
          >
            {!waist && (
              <button type="button" className="btn btn-small btn-light" onClick={() => sheet.open('weight')}>
                Đo vòng bụng
              </button>
            )}
          </StatCard>
          {fat !== null && <StatCard title="% mỡ ước tính" value={`~${Math.round(fat)}%`} sub="công thức Navy" />}
          <StatCard
            title="Protein TB 7 ngày"
            value={protein7 === null ? '—' : `${protein7} g`}
            sub={
              proteinGap === null
                ? 'chưa ghi bữa nào 7 ngày qua'
                : proteinGap > 0
                  ? `thiếu ${proteinGap} g/ngày`
                  : `đủ mục tiêu ${profile.targets.protein} g`
            }
          />
          <StatCard title="Buổi tập tuần này" value={String(trained)} sub="tính từ Thứ Hai" />
        </div>
      </div>

      <section className="pg-weeks" aria-labelledby={weeksId}>
        <h2 id={weeksId} className="h2">
          Theo tuần
        </h2>
        {weeks.length === 0 ? (
          <p className="small muted">Bảng hiện từ tuần đầu tiên có bữa được ghi.</p>
        ) : (
          <div className="table-wrap">
            <table className="t pg-table" aria-labelledby={weeksId}>
              <thead>
                <tr>
                  <th scope="col">Tuần</th>
                  <th scope="col" className="r">Log đủ</th>
                  <th scope="col" className="r">TB kcal</th>
                  <th scope="col" className="r">TB protein</th>
                  <th scope="col">Xu hướng</th>
                  <th scope="col" className="r">TDEE thật</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((w) => (
                  <tr key={w.week}>
                    <th scope="row">
                      Tuần {w.week} · {fmtRange(w.from, w.to)}
                    </th>
                    <td className="r">
                      {w.complete}/{w.length}
                    </td>
                    <td className="r">{w.avgKcal === null ? '—' : fmtInt(w.avgKcal)}</td>
                    <td className="r">{w.avgProtein === null ? '—' : `${w.avgProtein} g`}</td>
                    <td>{w.trendFrom === null || w.trendTo === null ? '—' : `${fmtDec(w.trendFrom)} → ${fmtDec(w.trendTo)}`}</td>
                    <td className="r">{w.tdee === null ? '—' : fmtInt(w.tdee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {sheet.sheet === 'weight' && <WeightSheet date={today} onClose={sheet.close} />}
    </div>
  );
}

function StatCard({ title, value, sub, children }: { title: string; value?: string; sub: string; children?: ReactNode }) {
  const id = useId();
  return (
    <section className="card pg-card" aria-labelledby={id}>
      <h3 id={id} className="pg-card-title">
        {title}
      </h3>
      {value !== undefined && <p className="pg-card-num">{value}</p>}
      <p className="pg-card-sub">{sub}</p>
      {children}
    </section>
  );
}

function CheckinCard({ profile, checkinDay, result, done, needed, first }: {
  profile: Profile;
  checkinDay: string;
  result: AdaptiveResult;
  done: Checkin | null;
  needed: number | null;
  first: boolean;
}) {
  const { today, actions } = useApp();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const week = planWeek(profile.startDate, addDays(checkinDay, -1));

  const run = (action: () => Promise<void>) => {
    const go = async () => {
      setBusy(true);
      setRetry(null);
      try {
        await action();
      } catch {
        setRetry(() => go);
      } finally {
        setBusy(false);
      }
    };
    void go();
  };

  const record = (r: Ready, status: Checkin['status']): Checkin => ({
    weekStart: checkinDay,
    avgKcal: r.avgKcal,
    avgProtein: r.avgProtein,
    daysComplete: r.daysComplete,
    trendStart: Math.round(r.trendStart * 100) / 100,
    trendEnd: Math.round(r.trendEnd * 100) / 100,
    tdee: r.tdee,
    proposedKcal: r.proposedKcal,
    status,
  });

  // Lưu mục tiêu trước, rồi mới đánh dấu check-in: lỗi giữa chừng thì thẻ vẫn còn để thử lại
  const accept = (r: Ready) => async () => {
    const kcal = r.proposedKcal;
    const t = profile.targets;
    await actions.saveProfile({ ...profile, tdee: r.tdee, targets: { ...t, kcal, carb: carbFor(kcal, t.protein, t.fat) } });
    await actions.saveCheckin(record(r, 'accepted'));
  };
  const keep = (r: Ready) => async () => {
    await actions.saveCheckin(record(r, 'kept'));
  };

  if (done) {
    return (
      <section className="card ci" aria-labelledby={id}>
        <h2 id={id} className="ci-title">
          Check-in tuần {week}
        </h2>
        <p>
          {done.status === 'accepted'
            ? `Đã cập nhật: mục tiêu mới ${fmtInt(done.proposedKcal)} kcal/ngày, TDEE thật ≈ ${fmtInt(done.tdee)} kcal.`
            : `Giữ nguyên ${fmtInt(profile.targets.kcal)} kcal/ngày. TDEE đo được tuần này ≈ ${fmtInt(done.tdee)} kcal.`}
        </p>
        <p className="small muted">Check-in tiếp: {fmtDayLabel(addDays(checkinDay, 7))}</p>
      </section>
    );
  }

  if (result.ok) {
    const r = result;
    const delta = r.trendEnd - r.trendStart;
    const trendText = Math.abs(delta) < 0.05 ? 'xu hướng đi ngang' : `xu hướng ${delta < 0 ? 'giảm' : 'tăng'} ${fmtDec(Math.abs(delta))} kg`;
    const span = r.windowDays % 7 === 0 ? `${r.windowDays / 7} tuần qua` : `${r.windowDays} ngày qua`;
    const floored = r.proposedKcal === MIN_KCAL && r.tdee - DEFICIT[profile.rate] < MIN_KCAL;
    return (
      <section className="card dark ci" aria-labelledby={id}>
        <div className="ci-top">
          <h2 id={id} className="ci-title">
            Check-in tuần {week}
          </h2>
          <span className="ci-chip">
            Log đủ {r.daysComplete}/{r.windowDays} ngày
          </span>
        </div>
        <p className="ci-text">
          {span} bạn ăn trung bình {fmtInt(r.avgKcal)} kcal, {trendText} → TDEE thật ≈ {fmtInt(r.tdee)} kcal.
        </p>
        <div className="ci-offer">
          <p className="ci-label">Đề xuất mới</p>
          <p className="ci-big">{fmtInt(r.proposedKcal)} kcal</p>
          <p className="ci-label">
            Đang là {fmtInt(profile.targets.kcal)} kcal · TDEE {first ? 'ước tính ban đầu' : 'trước đó'} {fmtInt(profile.tdee)}
            {floored ? ' · không đặt dưới 1.500 kcal' : ''}
          </p>
        </div>
        {retry && <ErrorNote onRetry={retry} />}
        <div className="ci-actions">
          <button type="button" className="btn btn-light" disabled={busy} onClick={() => run(accept(r))}>
            Đồng ý
          </button>
          <button type="button" className="btn ci-keep" disabled={busy} onClick={() => run(keep(r))}>
            Giữ nguyên
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card ci" aria-labelledby={id}>
      <h2 id={id} className="ci-title">
        Check-in hằng tuần
      </h2>
      {needed === null ? (
        <p className="strong">Chưa đủ dữ liệu để check-in</p>
      ) : (
        <>
          <p className="strong">Chưa đủ dữ liệu: cần thêm {needed} ngày log đủ</p>
          <p className="small muted">Sớm nhất {fmtDayLabel(addDays(today, needed))}, nếu từ hôm nay ngày nào cũng log đủ và cân.</p>
        </>
      )}
      <p className="small muted">
        Check-in tính TDEE thật từ 14–21 ngày gần nhất (bỏ tuần đầu): cần log đủ từ 85 % số ngày và cân từ 10 buổi.
      </p>
    </section>
  );
}
