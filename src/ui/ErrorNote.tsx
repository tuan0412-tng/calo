export function ErrorNote({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="error-note" role="alert">
      <span>{message ?? 'Chưa lưu được — kiểm tra mạng rồi bấm thử lại'}</span>
      {onRetry && (
        <button type="button" className="btn btn-small btn-light" onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  );
}
