export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return <div className="rounded-md border border-slate-200 bg-white p-6 text-sm text-slate-600">{label}</div>;
}

export function EmptyState({ label }: { label: string }) {
  return <div className="rounded-md border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">{label}</div>;
}

export function ErrorState({ label }: { label: string }) {
  return <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">{label}</div>;
}
