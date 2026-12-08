import Image from "next/image";
import type { PlantCardData } from "@/lib/inaturalist";

const numberFormat = new Intl.NumberFormat("uk-UA");

export default function PlantCard({
  plant,
  eager = false,
  onSelect,
}: {
  plant: PlantCardData;
  eager?: boolean;
  onSelect: (plant: PlantCardData) => void;
}) {
  // The outer wrapper never moves, so the hover area stays put while the
  // card lifts. Hovering the lifting card itself made the effect flicker.
  return (
    <div className="group relative flex w-full">
      <article
        data-taxon-id={plant.id}
        className="flex w-full flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm transition-[translate,box-shadow] duration-500 ease-out group-hover:-translate-y-1 group-hover:shadow-lg group-hover:shadow-emerald-700/25 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 dark:border-zinc-800 dark:bg-zinc-900 dark:group-hover:shadow-emerald-500/20"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-800">
          {plant.photoUrl ? (
            <Image
              src={plant.photoUrl}
              alt={plant.name}
              fill
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 100vw"
              loading={eager ? "eager" : "lazy"}
              className="object-cover saturate-[0.7] transition duration-500 ease-out group-hover:scale-105 group-hover:saturate-100 group-has-[:focus-visible]:saturate-100 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-zinc-500">
              Немає фото
            </div>
          )}
          {/* Hover reveals the button (the whole card is the hover area). Touch
              screens have no hover, so there it is always visible. */}
          <button
            type="button"
            onClick={() => onSelect(plant)}
            aria-label={`Детальніше: ${plant.name}`}
            className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-full cursor-pointer bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10 text-left text-sm font-medium text-white opacity-0 transition duration-500 ease-out group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:translate-y-0 group-has-[:focus-visible]:opacity-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white motion-reduce:transition-none [@media(any-pointer:coarse)]:pointer-events-auto [@media(any-pointer:coarse)]:translate-y-0 [@media(any-pointer:coarse)]:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100"
          >
            Детальніше
          </button>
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
    </div>
  );
}
