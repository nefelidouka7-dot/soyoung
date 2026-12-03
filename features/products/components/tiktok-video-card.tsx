"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Play, Volume2, VolumeX } from "lucide-react";
import { tiktokPlayerSrc } from "@/lib/tiktok";

const TIKTOK_ORIGIN = "https://www.tiktok.com";

type Props = {
  id: string;
  url: string;
  author: string | null;
  caption: string | null;
  thumbnailUrl: string | null;
  /** Product photo, shown when TikTok gives no thumbnail. */
  posterFallback: string | null;
  productName: string;
  playLabel: string;
  viewOnTiktok: string;
  /** Mount TikTok's player (otherwise only the poster is shown). */
  mounted: boolean;
  /** Whether a mounted player should be playing right now. */
  playing: boolean;
  onTap: () => void;
};

/** One TikTok video: a light poster until the rail decides to mount the player. */
export function TiktokVideoCard({
  id,
  url,
  author,
  caption,
  thumbnailUrl,
  posterFallback,
  productName,
  playLabel,
  viewOnTiktok,
  mounted,
  playing,
  onTap,
}: Props) {
  return (
    <figure>
      <div className="relative aspect-[9/16] overflow-hidden bg-ink/[0.06] ring-1 ring-oak/45">
        {thumbnailUrl ? (
          // TikTok's CDN thumbnails are signed, short-lived URLs: a plain
          // <img> avoids caching them through the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnailUrl}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : posterFallback ? (
          <Image
            src={posterFallback}
            alt=""
            fill
            sizes="248px"
            className="object-cover"
          />
        ) : null}

        {mounted ? (
          <TiktokPlayer
            id={id}
            title={caption || `TikTok · ${productName}`}
            playing={playing}
          />
        ) : (
          <button
            type="button"
            onClick={onTap}
            className="group absolute inset-0 h-full w-full text-left"
            aria-label={`${playLabel}: ${caption || productName}`}
          >
            <span className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" />
            <span className="absolute left-1/2 top-1/2 inline-flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-bg/90 text-ink ring-1 ring-oak/40 backdrop-blur-sm transition-transform group-hover:scale-105">
              <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden />
            </span>
            {caption ? (
              <span className="absolute inset-x-0 bottom-0 line-clamp-3 px-4 pb-4 text-[13px] leading-snug text-white">
                {caption}
              </span>
            ) : null}
          </button>
        )}
      </div>
      <figcaption className="mt-2 flex items-center justify-between gap-2 text-[12px] text-ink-muted">
        <span className="truncate">{author ? `@${author}` : "TikTok"}</span>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 underline underline-offset-4 hover:text-coral"
        >
          {viewOnTiktok}
        </a>
      </figcaption>
    </figure>
  );
}

/**
 * TikTok's embed player, started muted and looping, without TikTok's own
 * controls. Once it reports ready it is muted again and paused or resumed
 * through TikTok's postMessage API as the card scrolls in and out of view.
 * When it first plays, a transparent shield covers it (so taps and hovers
 * never bring up TikTok's controls) and our sound button appears. Until
 * then the player stays clickable, for TikTok's own EU cookie prompt.
 */
function TiktokPlayer({
  id,
  title,
  playing,
}: {
  id: string;
  title: string;
  playing: boolean;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const readyRef = useRef(false);
  const playingRef = useRef(playing);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    playingRef.current = playing;
    if (readyRef.current) send(frameRef.current, playing ? "play" : "pause");
  }, [playing]);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.origin !== TIKTOK_ORIGIN) return;
      if (e.source !== frameRef.current?.contentWindow) return;
      let data: unknown = e.data;
      if (typeof data === "string") {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      const msg = data as {
        "x-tiktok-player"?: boolean;
        type?: string;
        value?: unknown;
      };
      if (!msg?.["x-tiktok-player"]) return;
      if (msg.type === "onPlayerReady") {
        readyRef.current = true;
        send(frameRef.current, "mute");
        if (!playingRef.current) send(frameRef.current, "pause");
      } else if (
        (msg.type === "onStateChange" && msg.value === 1) ||
        msg.type === "onCurrentTime"
      ) {
        // Playing (state 1, or time advancing): TikTok's cookie prompt, if
        // any, is out of the way.
        setStarted(true);
      } else if (msg.type === "onMute" && typeof msg.value === "boolean") {
        setMuted(msg.value);
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    send(frameRef.current, next ? "mute" : "unMute");
  }

  return (
    <>
      <iframe
        ref={frameRef}
        src={tiktokPlayerSrc(id)}
        title={title}
        className="absolute inset-0 h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture"
      />
      {started ? (
        <>
          <div className="absolute inset-0" aria-hidden />
          <button
            type="button"
            onClick={toggleSound}
            className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center bg-bg/90 text-ink ring-1 ring-oak/40 backdrop-blur-sm transition-opacity hover:bg-bg"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? (
              <VolumeX className="h-4 w-4" aria-hidden />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden />
            )}
          </button>
        </>
      ) : null}
    </>
  );
}

function send(frame: HTMLIFrameElement | null, type: string) {
  frame?.contentWindow?.postMessage(
    { "x-tiktok-player": true, type },
    TIKTOK_ORIGIN
  );
}
