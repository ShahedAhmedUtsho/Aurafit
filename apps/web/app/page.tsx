import { getApiHealth } from "@/lib/api/health";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const health = await getApiHealth();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-bold tracking-tight">AuraFit</h1>
      <section
        aria-live="polite"
        className={`rounded-lg border p-4 ${
          health.ok ? "border-green-300 bg-green-50" : "border-red-300 bg-red-50"
        }`}
      >
        <h2 className="text-sm font-medium text-neutral-600">API status</h2>
        {health.ok ? (
          <p className="mt-1 text-lg font-semibold text-green-800">{health.data.message}</p>
        ) : (
          <p className="mt-1 text-lg font-semibold text-red-800">API unreachable: {health.error}</p>
        )}
      </section>
    </main>
  );
}
