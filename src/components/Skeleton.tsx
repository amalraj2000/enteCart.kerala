/**
 * Skeleton loading screens: grey shapes that match the real page, shown the instant a page is opened while its data loads.
 * Every route has a `loading.tsx` that uses these, so the whole shop feels instant and nothing jumps when the content arrives.
 */
export const Sk = ({ className = "" }: { className?: string }) => <div className={`ek-sk rounded-md ${className}`} aria-hidden />;

/** Wrapper that tells screen readers the page is loading (the grey blocks themselves are hidden from them). */
export function SkPage({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div role="status" aria-busy="true" aria-live="polite" className={className}><span className="sr-only">Loading…</span>{children}</div>;
}

export function ProductCardSkeleton() {
  return (
    <div className="card overflow-hidden" aria-hidden>
      <Sk className="aspect-square w-full !rounded-none" />
      <div className="space-y-2 p-2.5 sm:p-3">
        <Sk className="h-4 w-11/12" /><Sk className="h-4 w-2/3" />
        <Sk className="mt-1 h-5 w-1/3" />
      </div>
    </div>
  );
}
export function ProductGridSkeleton({ n = 8 }: { n?: number }) {
  return <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: n }, (_, i) => <ProductCardSkeleton key={i} />)}</div>;
}

export function HomeSkeleton() {
  return (
    <SkPage>
      <Sk className="mb-6 h-40 w-full !rounded-2xl sm:h-56 md:h-72" />
      <div className="-mx-4 mb-6 flex gap-2 overflow-hidden px-4" aria-hidden>
        {[72, 96, 88, 110, 92, 80].map((w, i) => <div key={i} className="ek-sk h-9 shrink-0 rounded-full" style={{ width: w }} />)}
      </div>
      <Sk className="mb-4 h-6 w-40" />
      <ProductGridSkeleton n={8} />
    </SkPage>
  );
}

export function ProductPageSkeleton() {
  return (
    <SkPage>
      <div className="card grid grid-cols-1 gap-8 p-4 md:grid-cols-2 md:p-8">
        <div className="space-y-3">
          <Sk className="aspect-square w-full !rounded-xl" />
          <div className="flex gap-2">{Array.from({ length: 4 }, (_, i) => <Sk key={i} className="h-16 w-16 !rounded-lg" />)}</div>
        </div>
        <div className="space-y-4">
          <Sk className="h-6 w-28 !rounded-full" />
          <Sk className="h-7 w-11/12" /><Sk className="h-7 w-2/3" />
          <Sk className="h-4 w-40" />
          <Sk className="h-10 w-48" />
          <div className="space-y-2 pt-2"><Sk className="h-4 w-full" /><Sk className="h-4 w-full" /><Sk className="h-4 w-4/5" /></div>
          <div className="flex gap-3 pt-4"><Sk className="h-12 flex-1 !rounded-lg" /><Sk className="h-12 flex-1 !rounded-lg" /></div>
        </div>
      </div>
      <div className="mt-10"><Sk className="mb-4 h-6 w-44" /><ProductGridSkeleton n={4} /></div>
    </SkPage>
  );
}

export function OrderRowSkeleton() {
  return (
    <div className="card flex flex-wrap items-center gap-4 p-4" aria-hidden>
      <Sk className="h-20 w-20 shrink-0 !rounded-lg" />
      <div className="min-w-0 flex-1 basis-48 space-y-2"><Sk className="h-4 w-3/4" /><Sk className="h-3 w-1/2" /><Sk className="h-5 w-24 !rounded-full" /></div>
      <div className="space-y-2"><Sk className="h-6 w-20 !rounded-full" /><Sk className="h-4 w-16" /></div>
    </div>
  );
}
export function OrdersSkeleton({ n = 4 }: { n?: number }) {
  return <SkPage className="space-y-3"><Sk className="h-7 w-36" />{Array.from({ length: n }, (_, i) => <OrderRowSkeleton key={i} />)}</SkPage>;
}

export function OrderDetailSkeleton() {
  return (
    <SkPage className="space-y-4">
      <Sk className="h-4 w-36" />
      <div className="card space-y-3 p-5"><Sk className="h-6 w-48" /><Sk className="h-4 w-64" /><Sk className="h-8 w-full !rounded-full" /></div>
      <div className="card space-y-4 p-5">{[0, 1].map((i) => <div key={i} className="flex gap-3"><Sk className="h-16 w-16 shrink-0 !rounded-lg" /><div className="flex-1 space-y-2"><Sk className="h-4 w-3/4" /><Sk className="h-3 w-1/3" /></div><Sk className="h-5 w-16" /></div>)}</div>
      <div className="grid gap-4 md:grid-cols-2"><div className="card space-y-2 p-5"><Sk className="h-5 w-28" /><Sk className="h-4 w-full" /><Sk className="h-4 w-2/3" /></div><div className="card space-y-2 p-5"><Sk className="h-5 w-28" /><Sk className="h-4 w-full" /><Sk className="h-4 w-1/2" /></div></div>
    </SkPage>
  );
}

export function InfoSkeleton() {
  return (
    <SkPage className="mx-auto max-w-3xl">
      <Sk className="h-9 w-2/3" /><Sk className="mt-3 h-5 w-5/6" />
      <div className="card mt-6 space-y-6 p-6">{[0, 1, 2].map((i) => <div key={i} className="space-y-2"><Sk className="h-5 w-40" /><Sk className="h-4 w-full" /><Sk className="h-4 w-11/12" /><Sk className="h-4 w-2/3" /></div>)}</div>
    </SkPage>
  );
}

export function CartSkeleton() {
  return (
    <SkPage className="space-y-4">
      <Sk className="h-7 w-32" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">{[0, 1, 2].map((i) => <div key={i} className="card flex gap-4 p-4"><Sk className="h-24 w-24 shrink-0 !rounded-lg" /><div className="flex-1 space-y-2"><Sk className="h-4 w-3/4" /><Sk className="h-4 w-24" /><Sk className="h-9 w-28 !rounded-lg" /></div></div>)}</div>
        <div className="card h-fit space-y-3 p-5"><Sk className="h-5 w-32" /><Sk className="h-4 w-full" /><Sk className="h-4 w-full" /><Sk className="h-11 w-full !rounded-lg" /></div>
      </div>
    </SkPage>
  );
}

export function FormSkeleton() {
  return (
    <SkPage className="mx-auto max-w-2xl space-y-4">
      <Sk className="h-7 w-44" />
      <div className="flex gap-2"><Sk className="h-9 w-24 !rounded-full" /><Sk className="h-9 w-24 !rounded-full" /><Sk className="h-9 w-28 !rounded-full" /></div>
      <div className="card space-y-4 p-6"><div className="flex items-center gap-4"><Sk className="h-20 w-20 !rounded-full" /><Sk className="h-9 w-32 !rounded-lg" /></div>{[0, 1, 2].map((i) => <div key={i} className="space-y-2"><Sk className="h-4 w-24" /><Sk className="h-11 w-full !rounded-lg" /></div>)}<Sk className="h-11 w-32 !rounded-lg" /></div>
    </SkPage>
  );
}

/** Admin pages: a title, a row of summary tiles and a table. */
export function AdminSkeleton() {
  return (
    <SkPage className="space-y-4">
      <Sk className="h-7 w-48" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="card space-y-2 p-4"><Sk className="h-3 w-24" /><Sk className="h-7 w-20" /></div>)}</div>
      <div className="card divide-y">{Array.from({ length: 6 }, (_, i) => <div key={i} className="flex items-center gap-3 p-3"><Sk className="h-12 w-12 shrink-0 !rounded-lg" /><div className="flex-1 space-y-2"><Sk className="h-4 w-1/2" /><Sk className="h-3 w-1/3" /></div><Sk className="h-6 w-20 !rounded-full" /></div>)}</div>
    </SkPage>
  );
}
