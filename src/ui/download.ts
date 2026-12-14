/** Tải một file văn bản xuống máy (không cần máy chủ). */
export function downloadText(fileName: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  // Đợi trình duyệt bắt đầu tải rồi mới thu hồi địa chỉ tạm
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
