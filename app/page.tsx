import PlantCatalog from "@/components/PlantCatalog";
import ThemeToggle from "@/components/ThemeToggle";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-8">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">
            Квіткові рослини України
          </h1>
          <ThemeToggle />
        </div>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Найчастіше спостережувані види за даними iNaturalist.
        </p>
      </header>
      <PlantCatalog />
    </main>
  );
}
