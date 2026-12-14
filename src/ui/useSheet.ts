import { useLocation, useNavigate, useSearchParams } from 'react-router';

/**
 * Sheet mở bằng ?sheet=… trên địa chỉ hiện tại. Mở là một bước lịch sử mới, nên nút Back của điện thoại đóng sheet.
 * Nếu trang được mở thẳng bằng địa chỉ có ?sheet=… thì đóng bằng cách thay địa chỉ, không rời app.
 */
export function useSheet() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  const open = (sheet: string, extra: Record<string, string> = {}) => {
    const next = new URLSearchParams(params);
    next.set('sheet', sheet);
    for (const [k, v] of Object.entries(extra)) next.set(k, v);
    navigate({ search: `?${next}` }, { state: { sheetOpened: true } });
  };

  const close = () => {
    if ((location.state as { sheetOpened?: boolean } | null)?.sheetOpened) {
      navigate(-1);
      return;
    }
    const next = new URLSearchParams(params);
    next.delete('sheet');
    next.delete('id');
    const s = next.toString();
    navigate({ search: s ? `?${s}` : '' }, { replace: true });
  };

  return { sheet: params.get('sheet'), id: params.get('id'), open, close };
}
