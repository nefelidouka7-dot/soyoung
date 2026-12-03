"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  MAX_TIKTOK_VIDEOS,
  canonicalTiktokUrl,
  isTiktokShortLink,
} from "@/lib/tiktok";

type Props = { initialUrls?: string[] };

function linkStatus(value: string): "empty" | "ok" | "short" | "bad" {
  if (!value.trim()) return "empty";
  if (canonicalTiktokUrl(value)) return "ok";
  if (isTiktokShortLink(value)) return "short";
  return "bad";
}

export function ProductTiktokField({ initialUrls = [] }: Props) {
  const [urls, setUrls] = useState<string[]>(
    initialUrls.length ? initialUrls : []
  );

  function update(i: number, value: string) {
    setUrls((rows) => rows.map((r, j) => (j === i ? value : r)));
  }
  function remove(i: number) {
    setUrls((rows) => rows.filter((_, j) => j !== i));
  }
  function move(i: number, dir: -1 | 1) {
    setUrls((rows) => {
      const j = i + dir;
      if (j < 0 || j >= rows.length) return rows;
      const next = [...rows];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  return (
    <div className="rounded-lg border border-oak/40 bg-white p-4">
      <div>
        <p className="text-sm font-medium text-ink">Βίντεο TikTok</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Στο TikTok πάτα <strong>Κοινοποίηση → Αντιγραφή συνδέσμου</strong> και
          επικόλλησε το link εδώ. Εμφανίζονται στη σελίδα του προϊόντος με αυτή
          τη σειρά, έως {MAX_TIKTOK_VIDEOS}.
        </p>
      </div>

      {urls.length ? (
        <ul className="mt-4 space-y-3">
          {urls.map((url, i) => {
            const status = linkStatus(url);
            return (
              <li key={i}>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    name="tiktokUrls"
                    value={url}
                    onChange={(e) => update(i, e.target.value)}
                    placeholder="https://www.tiktok.com/@soyoung.gr/video/…"
                    className="h-10 min-w-0 flex-1 rounded-md border border-oak/50 bg-white px-3 text-sm text-ink outline-none focus:border-ink/40"
                    aria-label={`Link TikTok ${i + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    className="inline-flex h-10 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-bg-muted disabled:opacity-30"
                    aria-label="Πιο πάνω"
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === urls.length - 1}
                    className="inline-flex h-10 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-bg-muted disabled:opacity-30"
                    aria-label="Πιο κάτω"
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    className="inline-flex h-10 w-9 items-center justify-center rounded-md text-coral hover:bg-coral/10"
                    aria-label="Αφαίρεση"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                {status === "short" ? (
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Σύντομο link: θα ελεγχθεί στην αποθήκευση.
                  </p>
                ) : status === "bad" ? (
                  <p className="mt-1 text-[11px] text-coral">
                    Δεν μοιάζει με link βίντεο TikTok.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="mt-4"
        disabled={urls.length >= MAX_TIKTOK_VIDEOS}
        onClick={() => setUrls((rows) => [...rows, ""])}
      >
        <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden />
        Προσθήκη βίντεο TikTok
      </Button>
    </div>
  );
}
