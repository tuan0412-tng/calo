import { useSearchParams } from 'react-router';
import { ENTRY_WINDOW_DAYS, useApp } from '../data/AppData';
import { addDays } from '../lib/format';

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Ngày đang xem / đang ghi, lấy từ ?date= (không vào tương lai, không quá khoảng dữ liệu đã tải); mặc định hôm nay. */
export function useViewDate() {
  const { today } = useApp();
  const [params] = useSearchParams();
  const minDate = addDays(today, -ENTRY_WINDOW_DAYS);
  const wanted = params.get('date');
  const ok = !!wanted && DATE_KEY.test(wanted) && !Number.isNaN(Date.parse(wanted)) && wanted <= today && wanted >= minDate;
  const date = ok ? wanted : today;
  return { date, today, minDate, isToday: date === today };
}
