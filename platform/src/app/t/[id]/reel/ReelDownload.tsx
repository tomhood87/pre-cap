"use client";

import React, { useRef, useState } from "react";
// Properties.
//
export type ReelFrame = {
  /** Index into the tour's photos, drawn through `/t/<id>/photo/<index>`. */
  photo: number | null;
  eyebrow: string;
  title: string;
  lines: string[];
  /** The last card: draws the "See the tour" button. */
  cta?: string;
};

type ReelDownloadProps = {
  shareId: string;
  fileName: string;
  frames: ReelFrame[];
  seconds: number;
  ink: string;
  accent: string;
  footer: string;
};

type State = { kind: "idle" } | { kind: "making"; done: number } | { kind: "error"; message: string };
// Main variables.
//
const WIDTH = 720;
const HEIGHT = 1280;
const FPS = 30;
const FADE = 0.35;
const TYPES = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
// Functions.
//
const loadPhoto = async function loadPhoto(shareId: string, photo: number | null): Promise<HTMLImageElement | null> {
  if (photo === null) {
    return null;
  }

  try {
    const res = await fetch(`/t/${shareId}/photo/${photo}`);
    if (!res.ok) {
      return null;
    }

    const image = new Image();
    image.src = URL.createObjectURL(await res.blob());
    await image.decode();
    return image;
  } catch {
    return null;
  }
};

/** Breaks text into lines no wider than `width`. */
const wrap = function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return line ? [...lines, line] : lines;
};

const roundRect = function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

/** "Download video": draws the reel's cards on a canvas in real time and
 * records it in the browser, so no video server is needed. The same cards, in
 * the same order and timing, as the page's slideshow. */
export const ReelDownload = ({ shareId, fileName, frames, seconds, ink, accent, footer }: ReelDownloadProps) => {
  const [state, setState] = useState<State>({ kind: "idle" });
  const busy = useRef(false);

  const make = async () => {
    const mimeType = TYPES.find((type) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type));
    if (!mimeType || busy.current) {
      if (!mimeType) {
        setState({ kind: "error", message: "This browser can't make videos. Try Chrome, Edge, Firefox or Safari 14.1+." });
      }
      return;
    }

    busy.current = true;
    setState({ kind: "making", done: 0 });
    try {
      const sample = document.querySelector(".reel h1, .reel h2");
      const display = sample ? getComputedStyle(sample).fontFamily : "Georgia, serif";
      const body = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
      const photos = await Promise.all(frames.map((frame) => loadPhoto(shareId, frame.photo)));
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("no canvas");
      }

      const total = frames.length * seconds;
      const draw = (time: number) => {
        const at = Math.min(frames.length - 1, Math.floor(time / seconds));
        const local = time - at * seconds;
        const frame = frames[at];
        const photo = photos[at];
        ctx.globalAlpha = 1;
        ctx.fillStyle = ink;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        if (photo) {
          const zoom = 1 + 0.12 * (local / seconds);
          const scale = Math.max(WIDTH / photo.width, HEIGHT / photo.height) * zoom;
          const w = photo.width * scale;
          const h = photo.height * scale;
          ctx.drawImage(photo, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
        }

        const shade = ctx.createLinearGradient(0, 0, 0, HEIGHT);
        shade.addColorStop(0, "rgb(0 0 0 / 25%)");
        shade.addColorStop(0.35, "rgb(0 0 0 / 10%)");
        shade.addColorStop(1, "rgb(0 0 0 / 80%)");
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        const alpha = Math.min(1, local / FADE, (seconds - local) / FADE + (at === frames.length - 1 ? 1 : 0));
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = "#fff";
        ctx.textBaseline = "alphabetic";
        const left = 58;
        const maxWidth = WIDTH - left * 2;

        // Build the text block bottom-up from the same 22% margin as the page.
        const titleSize = at === 0 ? 70 : 56;
        ctx.font = `700 ${titleSize}px ${display}`;
        const titleLines = wrap(ctx, frame.title, maxWidth);
        ctx.font = `400 28px ${body}`;
        const bodyLines = frame.lines.flatMap((line) => wrap(ctx, line, maxWidth));
        const ctaHeight = frame.cta ? 96 : 0;
        let y = HEIGHT - 282 + ctaHeight - bodyLines.length * 40 - (bodyLines.length ? 6 : 0);
        const blockTop = y - titleLines.length * titleSize * 1.08 - 40;

        ctx.font = `600 22px ${body}`;
        ctx.globalAlpha = Math.max(0, alpha) * 0.85;
        (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "2px";
        ctx.fillText(frame.eyebrow.toUpperCase(), left, blockTop + 22);
        (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0px";

        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `700 ${titleSize}px ${display}`;
        y = blockTop + 40;
        for (const line of titleLines) {
          y += titleSize * 1.08;
          ctx.fillText(line, left, y);
        }

        ctx.font = `400 28px ${body}`;
        bodyLines.forEach((line, row) => {
          // Lists rise in one by one, as on the page.
          const rise = Math.min(1, Math.max(0, (local - 0.5 - row * 0.25) / 0.4));
          ctx.globalAlpha = Math.max(0, alpha) * (frame.lines.length > 2 ? rise : 0.95);
          ctx.fillText(line, left, y + 44 + row * 40 + (frame.lines.length > 2 ? (1 - rise) * 10 : 0));
        });

        ctx.globalAlpha = Math.max(0, alpha);
        if (frame.cta) {
          const top = y + 44 + bodyLines.length * 40 + 20;
          ctx.fillStyle = accent;
          roundRect(ctx, left, top, 250, 66, 33);
          ctx.fill();
          ctx.fillStyle = ink;
          ctx.font = `800 28px ${body}`;
          ctx.textAlign = "center";
          ctx.fillText(frame.cta, left + 125, top + 43);
          ctx.textAlign = "left";
        }

        ctx.globalAlpha = 0.75;
        ctx.fillStyle = "#fff";
        ctx.font = `400 20px ${body}`;
        ctx.textAlign = "center";
        ctx.fillText(footer, WIDTH / 2, HEIGHT - 36);
        ctx.textAlign = "left";

        // Progress bars across the top.
        ctx.globalAlpha = 1;
        const gap = 6;
        const barWidth = (WIDTH - 28 - gap * (frames.length - 1)) / frames.length;
        frames.forEach((_, index) => {
          const x = 14 + index * (barWidth + gap);
          ctx.fillStyle = "rgb(255 255 255 / 30%)";
          ctx.fillRect(x, 20, barWidth, 5);
          const done = index < at ? 1 : index === at ? local / seconds : 0;
          ctx.fillStyle = "#fff";
          ctx.fillRect(x, 20, barWidth * done, 5);
        });
        ctx.globalAlpha = 1;
      };

      draw(0);
      const stream = canvas.captureStream(FPS);
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
      const finished = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType.split(";")[0] }));
      });
      recorder.start(500);

      const start = performance.now();
      await new Promise<void>((resolve) => {
        const tick = () => {
          const time = (performance.now() - start) / 1000;
          if (time >= total) {
            resolve();
            return;
          }
          draw(time);
          setState({ kind: "making", done: Math.round((time / total) * 100) });
          window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      });
      recorder.stop();

      const blob = await finished;
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = `${fileName}.${blob.type === "video/mp4" ? "mp4" : "webm"}`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
      setState({ kind: "idle" });
    } catch {
      setState({ kind: "error", message: "We couldn't make the video here. Please try again." });
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className="reel-dl">
      <button type="button" onClick={make} disabled={state.kind === "making"}>
        {state.kind === "making" ? `Making your video… ${state.done}%` : "Download video"}
      </button>
      {state.kind === "making" ? <small>Keep this tab open until it finishes.</small> : null}
      {state.kind === "error" ? <small role="alert">{state.message}</small> : null}
    </div>
  );
};
