import Image from "next/image";
import type { PlantCardData } from "@/lib/inaturalist";

const numberFormat = new Intl.NumberFormat("uk-UA");

export default function PlantCard({
  plant,
  eager = false,
}: {
  plant: PlantCardData;
  eager?: boolean;
}) {
  return (
    <article
      data-taxon-id={plant.id}
      className="flex w-full flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="relative aspect-[4/3] bg-zinc-100 dark:bg-zinc-800">
        {plant.photoUrl ? (
          <Image
            src={plant.photoUrl}
            alt={plant.name}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 100vw"
            loading={eager ? "eager" : "lazy"}
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-zinc-500">
            Немає фото
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h2 className="text-lg font-semibold leading-snug">{plant.name}</h2>
        {plant.hasLocalName && (
          <p className="text-sm italic text-zinc-600 dark:text-zinc-400">
            {plant.latin}
          </p>
        )}
        <p className="mt-2 text-sm">
          Спостережень:{" "}
          <span className="font-medium">{numberFormat.format(plant.count)}</span>
        </p>
        {plant.attribution && (
          <p className="mt-auto pt-2 text-xs text-zinc-500 dark:text-zinc-400">
            Фото: {plant.attribution}
          </p>
        )}
      </div>
    </article>
  );
}
