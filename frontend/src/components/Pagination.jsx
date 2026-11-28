import { ChevronLeft, ChevronRight } from 'lucide-react';
export default function Pagination({ page, totalPages, onChange }) {
  if (totalPages < 2) return null;
  const start = Math.max(1, Math.min(page - 2, totalPages - 4)),
    pages = Array.from({ length: Math.min(5, totalPages) }, (_, i) => start + i);
  return (
    <nav className="pagination" aria-label="Results pages">
      <button aria-label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} />
      </button>
      {start > 1 && (
        <>
          <button onClick={() => onChange(1)}>1</button>
          {start > 2 && <span>…</span>}
        </>
      )}
      {pages.map((n) => (
        <button
          key={n}
          aria-label={'Page ' + n}
          aria-current={n === page ? 'page' : undefined}
          onClick={() => onChange(n)}
        >
          {n}
        </button>
      ))}
      {pages.at(-1) < totalPages && (
        <>
          {pages.at(-1) < totalPages - 1 && <span>…</span>}
          <button onClick={() => onChange(totalPages)}>{totalPages}</button>
        </>
      )}
      <button
        aria-label="Next page"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}
