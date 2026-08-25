export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-4 px-6">
      <p className="text-sm tracking-widest text-(--color-accent) uppercase">Movie Night</p>
      <h1 className="font-display text-4xl font-semibold text-balance">Scaffolding is in place.</h1>
      <p className="text-(--color-ink-muted) text-lg">
        Phase 0 complete. The viewer experience arrives in Phase 3 — see{" "}
        <code className="text-(--color-ink)">docs/PLAN.md</code>.
      </p>
    </main>
  );
}
