import { getTiktokPreview, type TiktokPreview } from "@/lib/tiktok";
import { TiktokVideoRail } from "./tiktok-video-rail";

type Props = {
  urls: string[];
  posterFallback: string | null;
  productName: string;
  eyebrow: string;
  title: string;
  playLabel: string;
  viewOnTiktok: string;
  loadNotice: string;
};

/** TikTok videos for a product; the rail decides which ones play. */
export async function ProductTiktokVideos({
  urls,
  posterFallback,
  productName,
  eyebrow,
  title,
  playLabel,
  viewOnTiktok,
  loadNotice,
}: Props) {
  const previews = (await Promise.all(urls.map(getTiktokPreview))).filter(
    (p): p is TiktokPreview => p !== null
  );
  if (!previews.length) return null;

  return (
    <section className="border-b border-oak/30" aria-label={title}>
      <div className="container-page py-14 lg:py-20">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-coral">
          {eyebrow}
        </p>
        <h2 className="mt-3 font-serif text-[2rem] leading-[1.1] tracking-tight text-ink sm:text-[2.5rem]">
          {title}
        </h2>

        <TiktokVideoRail
          previews={previews}
          posterFallback={posterFallback}
          productName={productName}
          playLabel={playLabel}
          viewOnTiktok={viewOnTiktok}
        />
        <p className="mt-4 text-[11px] text-ink-muted">{loadNotice}</p>
      </div>
    </section>
  );
}
