import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useApp } from '../data/AppData';
import { SEED_FOODS } from '../data/seedFoods';
import type { Profile } from '../data/types';
import { computeTargets } from '../lib/calc';
import { fmtDec, fmtInt, fmtMonthPart, parseViNumber } from '../lib/format';
import { forecastWithTet } from '../lib/progress';
import { readProfileForm, type ProfileForm } from '../lib/profileForm';
import { ErrorNote } from '../ui/ErrorNote';
import { ACTIVITY_OPTIONS, RATE_LABEL, RATES, rateKgPerWeek, rateText } from '../ui/labels';

const START_FORM: ProfileForm = {
  sex: 'male', birthYear: '', heightCm: '', weightKg: '', goalKg: '', goalWaistCm: '', activity: 1.465, rate: 'medium',
};
const round1 = (n: number) => Math.round(n * 10) / 10;
const optional = (s: string): number | null | undefined => (s.trim() === '' ? null : (parseViNumber(s) ?? undefined));

/** Thiết lập lần đầu: 1 chào · 2 hồ sơ & mục tiêu · 3 cân sáng nay (và thêm sẵn món Việt vào kho). */
export function Onboarding() {
  const { email, actions } = useApp();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<ProfileForm>(START_FORM);

  return (
    <div className="ob">
      <div className="ob-bars" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span key={n} className={n <= step ? 'on' : ''} />
        ))}
      </div>
      <p className="ob-step">Bước {step}/3</p>
      {step === 1 && (
        <section className="ob-hello">
          <h1 className="h1">Chào bạn</h1>
          <p className="ob-lead">
            Ba bước nhỏ để có mục tiêu calo và protein của riêng bạn. Sau 2–3 tuần ghi bữa và cân, app tự chỉnh theo số liệu thật.
          </p>
          <ul className="ob-points">
            <li>Ghi bữa theo Trưa · Tối · Phụ, có sẵn món Việt hay ăn</li>
            <li>Cân mỗi sáng, nhìn đường xu hướng thay vì số nhảy từng ngày</li>
            <li>Mỗi tuần một lần check-in để chỉnh mục tiêu</li>
          </ul>
          {email && <p className="small muted">Đã đăng nhập: {email}</p>}
          <button type="button" className="btn btn-dark btn-big btn-block" onClick={() => setStep(2)}>
            Bắt đầu thiết lập
          </button>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => void actions.signOut()}>
            Không phải bạn? Đăng xuất
          </button>
        </section>
      )}
      {step === 2 && <AboutYou form={form} onChange={setForm} onBack={() => setStep(1)} onNext={() => setStep(3)} />}
      {step === 3 && <FirstWeigh form={form} onBack={() => setStep(2)} />}
    </div>
  );
}

function AboutYou({ form, onChange, onBack, onNext }: {
  form: ProfileForm;
  onChange: (f: ProfileForm) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { today, now } = useApp();
  const cardId = useId();
  const [error, setError] = useState<string | null>(null);
  const thisYear = Number(today.slice(0, 4));
  const set = (k: 'birthYear' | 'heightCm' | 'weightKg' | 'goalKg') => (e: { target: { value: string } }) =>
    onChange({ ...form, [k]: e.target.value });

  const read = readProfileForm(form, { thisYear });
  const plan = read.ok ? computeTargets(read.value, now()) : null;
  const forecast =
    read.ok && read.value.goalKg < read.value.weightKg
      ? forecastWithTet(read.value.weightKg, read.value.goalKg, -rateKgPerWeek(read.value.rate), today).date
      : null;
  const goal = read.ok ? fmtDec(read.value.goalKg, Number.isInteger(read.value.goalKg) ? 0 : 1) : '';

  const next = (e: FormEvent) => {
    e.preventDefault();
    const r = readProfileForm(form, { thisYear, requireLoss: true });
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    onNext();
  };

  return (
    <form className="ob-form" onSubmit={next} noValidate>
      <header className="ob-head">
        <h1 className="h1">Về bạn và mục tiêu</h1>
        <p className="ob-lead">Dùng để tính điểm xuất phát. Sau 2–3 tuần, app tự chỉnh theo dữ liệu thật.</p>
      </header>
      <div className="ob-grid">
        <div className="ob-fields">
          <div className="card ob-card">
            <div className="seg ob-sex" role="group" aria-label="Giới tính">
              <button type="button" aria-pressed={form.sex === 'male'} onClick={() => onChange({ ...form, sex: 'male' })}>
                Nam
              </button>
              <button type="button" aria-pressed={form.sex === 'female'} onClick={() => onChange({ ...form, sex: 'female' })}>
                Nữ
              </button>
            </div>
            <div className="field-grid">
              <label className="field">
                Năm sinh
                <input inputMode="numeric" autoComplete="off" placeholder="vd 2004" value={form.birthYear} onChange={set('birthYear')} />
              </label>
              <label className="field">
                Chiều cao (cm)
                <input inputMode="decimal" autoComplete="off" placeholder="vd 164" value={form.heightCm} onChange={set('heightCm')} />
              </label>
              <label className="field">
                Cân hiện tại (kg)
                <input inputMode="decimal" autoComplete="off" placeholder="vd 68" value={form.weightKg} onChange={set('weightKg')} />
              </label>
              <label className="field">
                Cân mục tiêu (kg)
                <input inputMode="decimal" autoComplete="off" placeholder="vd 60" value={form.goalKg} onChange={set('goalKg')} />
              </label>
            </div>
          </div>
          <div className="ob-group" role="group" aria-labelledby={`${cardId}-act`}>
            <h2 id={`${cardId}-act`} className="ob-label">
              Mức vận động
            </h2>
            {ACTIVITY_OPTIONS.map((a) => (
              <button
                key={a.value}
                type="button"
                className="ob-option"
                aria-pressed={form.activity === a.value}
                onClick={() => onChange({ ...form, activity: a.value })}
              >
                <span className="ob-option-title">{a.label}</span> <span className="ob-option-hint">{a.hint}</span>
              </button>
            ))}
          </div>
          <div className="ob-group" role="group" aria-labelledby={`${cardId}-rate`}>
            <h2 id={`${cardId}-rate`} className="ob-label">
              Tốc độ giảm
            </h2>
            <div className="ob-rates">
              {RATES.map((r) => (
                <button key={r} type="button" aria-pressed={form.rate === r} onClick={() => onChange({ ...form, rate: r })}>
                  <span className="strong">{RATE_LABEL[r]}</span> <span className="small">{rateText(r)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <section className="card ob-target" aria-labelledby={cardId}>
          <h2 id={cardId} className="ob-target-title">
            Mục tiêu mỗi ngày của bạn
          </h2>
          {plan ? (
            <>
              <p className="ob-kcal">
                {fmtInt(plan.targets.kcal)} <span>kcal</span>
              </p>
              <div className="ob-macros">
                <p className="ob-macro protein">
                  <strong>{plan.targets.protein} g</strong> <span>Protein</span>
                </p>
                <p className="ob-macro">
                  <strong>{plan.targets.carb} g</strong> <span>Carb</span>
                </p>
                <p className="ob-macro">
                  <strong>{plan.targets.fat} g</strong> <span>Fat</span>
                </p>
              </div>
              <p className="ob-note">
                TDEE ước tính ~{fmtInt(plan.tdee)} kcal
                {forecast && (
                  <>
                    {' '}
                    · dự kiến chạm <strong>{goal} kg</strong> khoảng <strong>{fmtMonthPart(forecast)}</strong>
                  </>
                )}
              </p>
            </>
          ) : (
            <p className="small muted">Nhập năm sinh, chiều cao và cân nặng để xem mục tiêu.</p>
          )}
        </section>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="ob-nav">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Quay lại
        </button>
        <button type="submit" className="btn btn-dark btn-big">
          Tiếp tục
        </button>
      </div>
    </form>
  );
}

function FirstWeigh({ form, onBack }: { form: ProfileForm; onBack: () => void }) {
  const { today, now, actions } = useApp();
  const navigate = useNavigate();
  const [kg, setKg] = useState(form.weightKg);
  const [waist, setWaist] = useState('');
  const [neck, setNeck] = useState('');
  const [seed, setSeed] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const finish = async (e?: FormEvent) => {
    e?.preventDefault();
    const r = readProfileForm(form, { thisYear: Number(today.slice(0, 4)), requireLoss: true });
    if (!r.ok) {
      onBack();
      return;
    }
    const weight = parseViNumber(kg);
    if (weight === null || weight < 30 || weight > 250) {
      setError('Nhập cân nặng hợp lệ, vd 67,4');
      return;
    }
    const w = optional(waist);
    const n = optional(neck);
    if (w === undefined || n === undefined || (w !== null && (w < 40 || w > 200)) || (n !== null && (n < 20 || n > 80))) {
      setError('Số đo chưa đúng, vd vòng bụng 89, vòng cổ 37');
      return;
    }
    setError(null);
    const { targets, tdee } = computeTargets(r.value, now());
    const v = r.value;
    const profile: Profile = {
      sex: v.sex, birthYear: v.birthYear, heightCm: v.heightCm, goalKg: v.goalKg, activity: v.activity, rate: v.rate,
      targets, tdee, checkinWeekday: 1, reminders: ['13:00', '20:30'], goalWaistCm: null, startDate: today,
    };
    setBusy(true);
    setFailed(false);
    try {
      if (seed) await actions.seedFoods();
      await actions.saveWeight({ date: today, kg: round1(weight) });
      if (w !== null || n !== null) await actions.saveMeasurement({ date: today, waistCm: w, neckCm: n });
      // Lưu hồ sơ sau cùng: có hồ sơ là app rời màn thiết lập. Đổi đường dẫn về Hôm nay trước,
      // vì màn thiết lập có thể đã mở trên /progress hay /settings (vd sau khi nhập bản sao lưu rỗng).
      navigate('/', { replace: true });
      await actions.saveProfile(profile);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <form className="ob-form ob-narrow" onSubmit={finish} noValidate>
      <header className="ob-head">
        <h1 className="h1">Cân sáng nay</h1>
        <p className="ob-lead">Cân sau khi đi vệ sinh, trước khi ăn uống. Mỗi sáng một lần là đủ, app tự vẽ đường xu hướng.</p>
      </header>
      <div className="card ob-card">
        <label className="field">
          Cân sáng nay (kg)
          <input inputMode="decimal" autoComplete="off" value={kg} onChange={(e) => setKg(e.target.value)} />
        </label>
        <div className="field-grid">
          <label className="field">
            Vòng bụng (cm) · không bắt buộc
            <input inputMode="decimal" autoComplete="off" placeholder="vd 89" value={waist} onChange={(e) => setWaist(e.target.value)} />
          </label>
          <label className="field">
            Vòng cổ (cm) · không bắt buộc
            <input inputMode="decimal" autoComplete="off" placeholder="vd 37" value={neck} onChange={(e) => setNeck(e.target.value)} />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={seed} onChange={(e) => setSeed(e.target.checked)} />
          Thêm sẵn {SEED_FOODS.length} món Việt hay ăn vào kho (sửa, xoá được)
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {failed && <ErrorNote onRetry={() => void finish()} />}
      <div className="ob-nav">
        <button type="button" className="btn btn-ghost" onClick={onBack} disabled={busy}>
          Quay lại
        </button>
        <button type="submit" className="btn btn-dark btn-big" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Bắt đầu dùng'}
        </button>
      </div>
    </form>
  );
}
