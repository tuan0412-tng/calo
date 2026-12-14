import { useState } from 'react';
import { useApp } from '../data/AppData';
import type { Entry, Meal } from '../data/types';
import { fmtTime } from '../lib/format';
import { scaleMacros } from '../lib/portion';
import { ErrorNote } from '../ui/ErrorNote';
import { MacroRow } from '../ui/Meters';
import { ServingPicker } from '../ui/ServingPicker';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';

const MEALS: { meal: Meal; label: string }[] = [
  { meal: 'lunch', label: 'Trưa' },
  { meal: 'dinner', label: 'Tối' },
  { meal: 'extra', label: 'Phụ' },
];
const MEAL_WORD: Record<Meal, string> = { lunch: 'trưa', dinner: 'tối', extra: 'phụ' };
const SAVE_FAILED = 'Chưa lưu được — kiểm tra mạng rồi thử lại';

/** Sửa một món đã ghi: đổi khẩu phần (chia tỉ lệ), chuyển bữa, hoặc xoá (có Hoàn tác 5 giây). */
export function EditEntrySheet({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { actions } = useApp();
  const toast = useToast();
  const [qty, setQty] = useState<number | null>(entry.qty);
  const [meal, setMeal] = useState<Meal>(entry.meal);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<'save' | 'delete' | null>(null);

  const valid = qty !== null && qty > 0 && qty <= 20;
  const macros = valid ? scaleMacros(entry.macros, entry.qty, qty) : entry.macros;

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    setFailed(null);
    try {
      await actions.updateEntry({ ...entry, qty, meal, macros });
      onClose();
    } catch {
      setFailed('save');
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const removed = await actions.deleteEntry(entry.id);
      onClose();
      if (removed) {
        toast({
          message: `Đã xoá ${removed.name}`,
          actionLabel: 'Hoàn tác',
          duration: 5000,
          onAction: () => void actions.restoreEntry(removed).catch(() => toast({ message: SAVE_FAILED })),
        });
      }
    } catch {
      setFailed('delete');
      setBusy(false);
    }
  };

  return (
    <Sheet title={entry.name} kicker={`Bữa ${MEAL_WORD[entry.meal]} · ghi lúc ${fmtTime(entry.createdAt)}`} onClose={onClose}>
      <div className="stack">
        <ServingPicker qty={qty} onChange={setQty} />
        <div className="stack-sm">
          <span className="small muted">Chuyển sang bữa</span>
          <div className="seg" role="group" aria-label="Chuyển sang bữa">
            {MEALS.map((m) => (
              <button key={m.meal} type="button" aria-pressed={meal === m.meal} onClick={() => setMeal(m.meal)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <MacroRow m={macros} />
        {failed && <ErrorNote onRetry={() => void (failed === 'delete' ? remove() : save())} />}
        <div className="field-grid">
          <button type="button" className="btn btn-danger btn-big" disabled={busy} onClick={() => void remove()}>
            Xoá món này
          </button>
          <button type="button" className="btn btn-dark btn-big" disabled={busy || !valid} onClick={() => void save()}>
            Lưu thay đổi
          </button>
        </div>
      </div>
    </Sheet>
  );
}
