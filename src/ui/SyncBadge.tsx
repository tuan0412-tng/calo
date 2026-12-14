import { useEffect, useState } from 'react';
import { useApp } from '../data/AppData';
import { fmtSince } from '../lib/format';

/** "Đã đồng bộ · 2 phút trước", tự cập nhật mỗi 30 giây. */
export function SyncBadge({ className = '' }: { className?: string }) {
  const { sync, storeKind, online } = useApp();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  let text: string;
  let tone: string;
  if (storeKind === 'memory') [text, tone] = ['Bản demo · chưa lưu lên mạng', 'warn'];
  else if (!online) [text, tone] = ['Mất mạng · chưa đồng bộ', 'warn'];
  else if (sync.state === 'saving') [text, tone] = ['Đang lưu…', ''];
  else if (sync.state === 'error') [text, tone] = ['Chưa lưu được', 'danger'];
  else [text, tone] = [sync.at ? `Đã đồng bộ · ${fmtSince(sync.at, Date.now())}` : 'Đã đồng bộ', 'ok'];
  return <span className={`sync-badge ${tone} ${className}`.trim()}>{text}</span>;
}
