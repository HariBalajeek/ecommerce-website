export function Welcome({ title, status }: { title: string; status: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl items-center px-6 py-12">
      <section className="w-full rounded-lg border bg-card p-8 text-card-foreground">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p role="status" className="mt-3 text-muted-foreground">
          {status}
        </p>
      </section>
    </main>
  );
}
