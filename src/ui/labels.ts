import type { Trust } from '../data/types';

/** Nguồn của con số: Đã cân (xanh lá) · Tham khảo (vàng) · Tự tạo (xanh dương) */
export const TRUST_LABEL: Record<Trust, string> = { weighed: 'Đã cân', reference: 'Tham khảo', custom: 'Tự tạo' };
