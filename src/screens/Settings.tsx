import { useId, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useApp } from '../data/AppData';
import { BackupError, backupFileName, backupSummary, parseBackup } from '../data/backup';
import type { Backup, DayMode, Profile } from '../data/types';
import { carbFor, computeTargets, DEFICIT, kcalForRate, MIN_KCAL, trendAt, trendSeries } from '../lib/calc';
import { addDays, fmtDec, fmtInt, localDateKey, parseViNumber, WEEKDAYS } from '../lib/format';
import { planWeek } from '../lib/progress';
import { profileFormOf, readProfileForm, type ProfileForm } from '../lib/profileForm';
import { downloadText } from '../ui/download';
import { ErrorNote } from '../ui/ErrorNote';
import { ACTIVITY_OPTIONS, RATE_LABEL, RATES, rateText } from '../ui/labels';
import { SyncBadge } from '../ui/SyncBadge';
import { useToast } from '../ui/Toast';

const plain = (n: number) => fmtDec(n, Number.isInteger(n) ? 0 : 1);
/** Thứ Hai trước, Chủ Nhật cuối */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const MODES: { mode: DayMode; label: string }[] = [
  { mode: 'normal', label: 'Bình thường' },
  { mode: 'break', label: 'Tết / nghỉ' },
  { mode: 'drinking', label: 'Đi nhậu' },
];
const MODE_NOTE: Record<DayMode, string> = {
  normal: 'Ăn theo mục tiêu thường ngày.',
  break: 'Tết / nghỉ diet: mục tiêu về mức duy trì (TDEE), ngày đó không tính vào check-in.',
  drinking: 'Đi nhậu: mục tiêu giữ nguyên, ghi bia nhanh theo lon ở màn Hôm nay.',
};

export function Settings() {
  const { profile } = useApp();
  if (!profile) return null;
  return <SettingsView profile={profile} />;
}

function SettingsView({ profile }: { profile: Profile }) {
  const [params] = useSearchParams();
  const editing = params.get('edit') === 'profile';
  return (
    <div className={`st${editing ? ' editing' : ''}`}>
      <header className="st-head">
        <div>
          <h1 className="h1">Cài đặt</h1>
          <p className="st-sub desk-only">Hồ sơ, mục tiêu và dữ liệu</p>
        </div>
        <SyncBadge className="desk-only" />
      </header>
      <ProfileSection profile={profile} />
      <div className="st-side">
        <TargetsSection profile={profile} />
        <ModeSection profile={profile} />
        <CheckinSection profile={profile} />
        <DataSection />
      </div>
    </div>
  );
}

function ProfileSection({ profile }: { profile: Profile }) {
  const { weights, checkins, today, now, actions } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const id = useId();
  const currentKg = useMemo(() => {
    const t = trendAt(trendSeries(weights), today);
    return t === null ? null : Math.round(t * 10) / 10;
  }, [weights, today]);
  const [form, setForm] = useState<ProfileForm>(() => profileFormOf(profile, currentKg));
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<(() => void) | null>(null);

  const set = (k: 'birthYear' | 'heightCm' | 'weightKg' | 'goalKg' | 'goalWaistCm') => (e: ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const lastAccepted = checkins
    .filter((c) => c.status === 'accepted')
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .at(-1);
  const fromCheckin =
    lastAccepted && lastAccepted.proposedKcal === profile.targets.kcal
      ? planWeek(profile.startDate, addDays(lastAccepted.weekStart, -1))
      : null;

  const back = () => {
    if ((location.state as { inApp?: boolean } | null)?.inApp) navigate(-1);
    else navigate('/settings', { replace: true });
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const r = readProfileForm(form, { thisYear: Number(today.slice(0, 4)) });
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    const v = r.value;
    const p = profile;
    // Chỉ tính lại từ công thức khi đổi số đầu vào của công thức; đổi tốc độ thì giữ TDEE (có thể đã đo qua check-in)
    const bodyChanged =
      v.sex !== p.sex || v.birthYear !== p.birthYear || v.heightCm !== p.heightCm || v.goalKg !== p.goalKg ||
      v.activity !== p.activity || currentKg === null || Math.abs(v.weightKg - currentKg) >= 0.05;
    let next: Profile = {
      ...p, sex: v.sex, birthYear: v.birthYear, heightCm: v.heightCm, goalKg: v.goalKg, goalWaistCm: v.goalWaistCm,
      activity: v.activity, rate: v.rate,
    };
    let message = 'Đã lưu hồ sơ, mục tiêu giữ nguyên';
    if (bodyChanged) {
      const c = computeTargets(v, now());
      next = { ...next, tdee: c.tdee, targets: c.targets };
      const t = c.targets;
      message = `Đã tính lại: ${fmtInt(t.kcal)} kcal · P ${t.protein} · C ${t.carb} · F ${t.fat} g`;
    } else if (v.rate !== p.rate) {
      const kcal = kcalForRate(p.tdee, v.rate);
      next = { ...next, targets: { ...p.targets, kcal, carb: carbFor(kcal, p.targets.protein, p.targets.fat) } };
      message = `Đã đổi tốc độ: ${fmtInt(kcal)} kcal/ngày, giữ TDEE ${fmtInt(p.tdee)} kcal`;
    }
    const go = async () => {
      setBusy(true);
      setRetry(null);
      try {
        await actions.saveProfile(next);
        setStatus(message);
      } catch {
        setRetry(() => go);
      } finally {
        setBusy(false);
      }
    };
    void go();
  };

  return (
    <section className="card st-profile" aria-labelledby={id}>
      <button type="button" className="link-btn st-back mob-only" onClick={back}>
        ‹ Cài đặt
      </button>
      <h2 id={id} className="st-title">
        Hồ sơ
      </h2>
      <form className="st-form" onSubmit={save} noValidate>
        <div className="field-grid three st-fields">
          <label className="field">
            Giới tính
            <select value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value as Profile['sex'] })}>
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
            </select>
          </label>
          <label className="field">
            Năm sinh
            <input inputMode="numeric" autoComplete="off" value={form.birthYear} onChange={set('birthYear')} />
          </label>
          <label className="field">
            Chiều cao (cm)
            <input inputMode="decimal" autoComplete="off" value={form.heightCm} onChange={set('heightCm')} />
          </label>
          <label className="field">
            Cân hiện tại (kg)
            <input inputMode="decimal" autoComplete="off" value={form.weightKg} onChange={set('weightKg')} />
          </label>
          <label className="field">
            Cân mục tiêu (kg)
            <input inputMode="decimal" autoComplete="off" value={form.goalKg} onChange={set('goalKg')} />
          </label>
          <label className="field">
            Vòng bụng mục tiêu (cm)
            <input inputMode="decimal" autoComplete="off" placeholder="82" value={form.goalWaistCm} onChange={set('goalWaistCm')} />
          </label>
        </div>
        <p className="small muted">Cân hiện tại lấy theo cân xu hướng; sửa nếu bạn muốn tính theo số khác.</p>
        <div className="st-group" role="group" aria-label="Mức vận động">
          <p className="st-label">Mức vận động</p>
          <div className="pills">
            {ACTIVITY_OPTIONS.map((a) => (
              <button
                key={a.value}
                type="button"
                className="pill"
                aria-pressed={form.activity === a.value}
                title={a.hint}
                onClick={() => setForm({ ...form, activity: a.value })}
              >
                {a.short}
              </button>
            ))}
          </div>
        </div>
        <div className="st-group" role="group" aria-label="Tốc độ giảm">
          <p className="st-label">Tốc độ giảm</p>
          <div className="pills">
            {RATES.map((r) => (
              <button key={r} type="button" className="pill" aria-pressed={form.rate === r} onClick={() => setForm({ ...form, rate: r })}>
                {RATE_LABEL[r]} · {rateText(r)}
              </button>
            ))}
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {retry && <ErrorNote onRetry={retry} />}
        <div className="st-save">
          <button type="submit" className="btn btn-dark" disabled={busy}>
            Lưu & tính lại mục tiêu
          </button>
          {fromCheckin !== null && <p className="small muted">Mục tiêu hiện tại do check-in tuần {fromCheckin} đề xuất</p>}
        </div>
        <p className="st-status" role="status">
          {status}
        </p>
      </form>
    </section>
  );
}

type TargetText = Record<'kcal' | 'protein' | 'carb' | 'fat', string>;

function TargetsSection({ profile }: { profile: Profile }) {
  const { actions } = useApp();
  const id = useId();
  const [edit, setEdit] = useState<TargetText | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const t = profile.targets;

  const start = () => {
    setEdit({ kcal: String(t.kcal), protein: String(t.protein), carb: String(t.carb), fat: String(t.fat) });
    setError(null);
    setFailed(false);
  };
  const num = (s: string) => parseViNumber(s);
  const nums = edit ? { kcal: num(edit.kcal), protein: num(edit.protein), carb: num(edit.carb), fat: num(edit.fat) } : null;
  const sum =
    nums && nums.protein !== null && nums.carb !== null && nums.fat !== null
      ? nums.protein * 4 + nums.carb * 4 + nums.fat * 9
      : null;
  const set = (k: keyof TargetText) => (e: ChangeEvent<HTMLInputElement>) => edit && setEdit({ ...edit, [k]: e.target.value });

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!nums) return;
    const { kcal, protein, carb, fat } = nums;
    if (kcal === null || protein === null || carb === null || fat === null || [kcal, protein, carb, fat].some((x) => x < 0)) {
      setError('Nhập số hợp lệ cho cả 4 ô, vd 1.800 · 130 · 195 · 55');
      return;
    }
    if (kcal < MIN_KCAL) {
      setError('Mục tiêu tối thiểu 1.500 kcal');
      return;
    }
    if (kcal > 6000) {
      setError('Calo quá cao, kiểm tra lại số đã gõ');
      return;
    }
    setError(null);
    setBusy(true);
    setFailed(false);
    try {
      const targets = { kcal: Math.round(kcal), protein: Math.round(protein), carb: Math.round(carb), fat: Math.round(fat) };
      await actions.saveProfile({ ...profile, targets });
      setEdit(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card st-card" aria-labelledby={id}>
      <h2 id={id} className="st-title">
        Mục tiêu đang dùng
      </h2>
      {!edit ? (
        <>
          <dl className="st-rows">
            <div>
              <dt>Calo</dt>
              <dd>{fmtInt(t.kcal)} kcal</dd>
            </div>
            <div>
              <dt>Protein · Carb · Fat</dt>
              <dd>
                {t.protein} · {t.carb} · {t.fat} g
              </dd>
            </div>
            <div className="mob-only">
              <dt>Tốc độ giảm</dt>
              <dd>
                {RATE_LABEL[profile.rate]} · {rateText(profile.rate)}
              </dd>
            </div>
            <div className="mob-only">
              <dt>Cân mục tiêu</dt>
              <dd>{plain(profile.goalKg)} kg</dd>
            </div>
          </dl>
          <div className="st-actions">
            <button type="button" className="btn btn-small btn-light" onClick={start}>
              Sửa tay
            </button>
            <Link className="st-link mob-only" to="/settings?edit=profile" state={{ inApp: true }}>
              Sửa hồ sơ & tính lại <span aria-hidden="true">›</span>
            </Link>
          </div>
        </>
      ) : (
        <form className="st-form" onSubmit={save} noValidate>
          <div className="field-grid st-target-grid">
            <label className="field">
              Calo (kcal)
              <input inputMode="numeric" autoComplete="off" value={edit.kcal} onChange={set('kcal')} />
            </label>
            <label className="field">
              Protein (g)
              <input inputMode="numeric" autoComplete="off" value={edit.protein} onChange={set('protein')} />
            </label>
            <label className="field">
              Carb (g)
              <input inputMode="numeric" autoComplete="off" value={edit.carb} onChange={set('carb')} />
            </label>
            <label className="field">
              Fat (g)
              <input inputMode="numeric" autoComplete="off" value={edit.fat} onChange={set('fat')} />
            </label>
          </div>
          {sum !== null && (
            <p className="small muted">
              P/C/F cộng lại {fmtInt(sum)} kcal
              {nums?.kcal != null && nums.protein !== null && nums.fat !== null && Math.abs(sum - nums.kcal) >= 25 && (
                <>
                  {' · '}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setEdit({ ...edit, carb: String(carbFor(nums.kcal!, nums.protein!, nums.fat!)) })}
                  >
                    Tính carb theo calo
                  </button>
                </>
              )}
            </p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {failed && <ErrorNote onRetry={() => void save()} />}
          <div className="row gap">
            <button type="submit" className="btn btn-dark btn-small" disabled={busy}>
              Lưu mục tiêu
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setEdit(null)}>
              Huỷ
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function ModeSection({ profile }: { profile: Profile }) {
  const { days, today, actions } = useApp();
  const id = useId();
  const [failed, setFailed] = useState<DayMode | null>(null);
  const mode = days.find((d) => d.date === today)?.mode ?? 'normal';
  const hint: Record<DayMode, string> = { normal: `thâm hụt ${DEFICIT[profile.rate]}`, break: 'ăn duy trì', drinking: 'log theo lon' };

  const pick = async (m: DayMode) => {
    setFailed(null);
    try {
      await actions.saveDay({ date: today, mode: m });
    } catch {
      setFailed(m);
    }
  };

  return (
    <section className="card st-card" aria-labelledby={id}>
      <h2 id={id} className="st-title">
        Chế độ hôm nay
      </h2>
      <div className="seg st-modes" role="group" aria-label="Chế độ hôm nay">
        {MODES.map((m) => (
          <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => void pick(m.mode)}>
            <span>{m.label}</span> <small>{hint[m.mode]}</small>
          </button>
        ))}
      </div>
      <p className="small muted">{MODE_NOTE[mode]}</p>
      {failed && <ErrorNote onRetry={() => void pick(failed)} />}
    </section>
  );
}

function CheckinSection({ profile }: { profile: Profile }) {
  const { actions } = useApp();
  const id = useId();
  const [times, setTimes] = useState<string[] | null>(null);
  const [failed, setFailed] = useState<(() => void) | null>(null);

  const save = (next: Profile, after?: () => void) => {
    const go = async () => {
      setFailed(null);
      try {
        await actions.saveProfile(next);
        after?.();
      } catch {
        setFailed(() => go);
      }
    };
    void go();
  };

  const saveTimes = () => {
    if (!times) return;
    const clean = [...new Set(times.filter((t) => /^\d{2}:\d{2}$/.test(t)))].sort();
    save({ ...profile, reminders: clean }, () => setTimes(null));
  };

  return (
    <section className="card st-card" aria-labelledby={id}>
      <h2 id={id} className="st-title">
        Check-in & nhắc
      </h2>
      <label className="st-row">
        <span>Ngày check-in tuần</span>
        <select
          className="st-select"
          value={profile.checkinWeekday}
          onChange={(e) => save({ ...profile, checkinWeekday: Number(e.target.value) })}
        >
          {WEEK_ORDER.map((d) => (
            <option key={d} value={d}>
              {WEEKDAYS[d]}
            </option>
          ))}
        </select>
      </label>
      {!times ? (
        <div className="st-row">
          <span>Nhắc ghi bữa</span>
          <span className="st-val">
            {profile.reminders.length ? profile.reminders.join(' · ') : 'Chưa đặt'}{' '}
            <button type="button" className="link-btn" aria-label="Sửa giờ nhắc" onClick={() => setTimes([...profile.reminders])}>
              Sửa
            </button>
          </span>
        </div>
      ) : (
        <div className="st-times">
          <p className="st-label">Nhắc ghi bữa</p>
          {times.map((t, i) => (
            <div key={i} className="row gap">
              <input
                type="time"
                className="input"
                aria-label={`Giờ nhắc ${i + 1}`}
                value={t}
                onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))}
              />
              <button
                type="button"
                className="btn btn-ghost btn-small"
                aria-label={`Xoá giờ nhắc ${i + 1}`}
                onClick={() => setTimes(times.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
          {times.length < 4 && (
            <button type="button" className="link-btn" onClick={() => setTimes([...times, '12:00'])}>
              + Thêm giờ
            </button>
          )}
          <p className="small muted">Bản này chỉ lưu giờ nhắc, chưa gửi thông báo.</p>
          <div className="row gap">
            <button type="button" className="btn btn-dark btn-small" onClick={saveTimes}>
              Lưu giờ nhắc
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setTimes(null)}>
              Huỷ
            </button>
          </div>
        </div>
      )}
      {failed && <ErrorNote onRetry={failed} />}
    </section>
  );
}

function DataSection() {
  const { email, today, storeKind, actions } = useApp();
  const toast = useToast();
  const id = useId();
  const [exportFailed, setExportFailed] = useState(false);
  const [pending, setPending] = useState<Backup | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const exportFile = async () => {
    setExportFailed(false);
    try {
      const b = await actions.exportAll();
      downloadText(backupFileName(today), JSON.stringify(b, null, 2));
      toast({ message: 'Đã xuất file sao lưu' });
    } catch {
      setExportFailed(true);
    }
  };

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setPending(null);
    setImportError(null);
    setFailed(false);
    if (!file) return;
    try {
      setPending(parseBackup(await file.text()));
    } catch (err) {
      setImportError(err instanceof BackupError ? err.message : 'Không đọc được file này');
    }
  };

  const replace = async () => {
    if (!pending) return;
    setBusy(true);
    setFailed(false);
    try {
      await actions.importAll(pending);
      setPending(null);
      toast({ message: 'Đã nhập bản sao lưu' });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const when = pending && !Number.isNaN(Date.parse(pending.exportedAt)) ? localDateKey(new Date(pending.exportedAt)) : null;

  return (
    <section className="card st-card" aria-labelledby={id}>
      <div className="st-data-head">
        <h2 id={id} className="st-title">
          Dữ liệu
        </h2>
        <SyncBadge className="mob-only" />
      </div>
      <p className="small muted">
        {storeKind === 'memory'
          ? 'Bản demo: dữ liệu chỉ nằm trong trình duyệt này, tải lại trang là mất.'
          : 'Lưu trong tài khoản của bạn. Điện thoại và máy tính thấy cùng dữ liệu.'}
      </p>
      <div className="st-data-actions">
        <button type="button" className="btn btn-dark" onClick={() => void exportFile()}>
          Xuất file sao lưu
        </button>
        <label className="btn btn-light st-file">
          Nhập từ file
          <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void pick(e)} />
        </label>
      </div>
      {exportFailed && <ErrorNote message="Chưa xuất được — kiểm tra mạng rồi thử lại" onRetry={() => void exportFile()} />}
      {importError && (
        <p className="form-error" role="alert">
          {importError}
        </p>
      )}
      {pending && (
        <div className="st-confirm" role="group" aria-label="Xác nhận nhập file">
          <p className="strong">
            {when
              ? `Thay toàn bộ dữ liệu bằng bản sao lưu ngày ${when.slice(8)}/${when.slice(5, 7)}/${when.slice(0, 4)}?`
              : 'Thay toàn bộ dữ liệu bằng bản sao lưu này?'}
          </p>
          <p className="small">{backupSummary(pending)}. Dữ liệu đang có sẽ bị xoá và thay bằng nội dung file.</p>
          {failed && <ErrorNote message="Chưa nhập được — kiểm tra mạng rồi thử lại" onRetry={() => void replace()} />}
          <div className="row gap">
            <button type="button" className="btn btn-danger btn-small" disabled={busy} onClick={() => void replace()}>
              Thay dữ liệu
            </button>
            <button type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={() => setPending(null)}>
              Huỷ
            </button>
          </div>
        </div>
      )}
      <div className="st-account">
        <span className="small muted">{email ? `Tài khoản: ${email}` : 'Tài khoản'}</span>
        <button type="button" className="btn btn-small btn-light" onClick={() => void actions.signOut()}>
          Đăng xuất
        </button>
      </div>
    </section>
  );
}
