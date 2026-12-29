import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { accentAlpha, accentGround } from "@/lib/invitation/contrast";
import { formatEventDay } from "@/lib/invitation/format";
import { eventSchedule } from "@/lib/invitation/schedule";
import { loadInvitation } from "@/lib/invitation/load";
import { defaultDesignTokens } from "@/lib/invitation/types";
import { resolveThemeColors } from "@/lib/invitation/themes";

export const runtime = "nodejs";
export const alt = "Undangan pernikahan";

const displayFont = readFile(
  join(process.cwd(), "public/fonts/BodoniModa-Regular.ttf"),
);
const monoFont = readFile(
  join(process.cwd(), "public/fonts/IBMPlexMono-Regular.ttf"),
);
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage({
  params,
}: {
  params: Promise<{ invitation: string }>;
}) {
  const { invitation } = await params;
  // Kartu bagikan tidak boleh gagal total saat Supabase sedang tidak terjangkau:
  // tanpa data, palet jatuh ke token bawaan dan gambar tetap terkirim.
  const data = await loadInvitation(invitation).catch((error: unknown) => {
    console.error("[opengraph] gagal memuat undangan:", error);
    return null;
  });

  const palette = data
    ? resolveThemeColors(data.settings.themeKey, data.settings.designTokens.colors)
    : defaultDesignTokens.colors;
  const fieldGround = accentGround(palette);
  const hairline = accentAlpha(palette, 0.12);
  const perforation = accentAlpha(palette, 0.5);

  const couple = data ? `${data.groomNickname} & ${data.brideNickname}` : "Undangan Pernikahan";
  const { event } = eventSchedule(data?.events ?? [], Date.now());
  const date = event ? formatEventDay(event.startsAt) : "Tanggal menyusul";

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          padding: "56px",
          background: `linear-gradient(135deg, ${palette.accent} 0%, ${fieldGround} 62%)`,
          color: palette.surface,
        }}
      >
        {data?.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={data.coverUrl}
            alt=""
            width={1200}
            height={630}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: 0.16,
            }}
          />
        ) : null}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "820px",
            overflow: "hidden",
            borderRadius: "16px",
            background: palette.surface,
            color: palette.text,
            boxShadow: "0 36px 90px rgba(0, 0, 0, 0.42)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "22px 32px",
              borderBottom: `1px solid ${hairline}`,
              color: palette.muted,
              fontFamily: "IBM Plex Mono",
              fontSize: "17px",
              letterSpacing: "3px",
              textTransform: "uppercase",
            }}
          >
            <span>Tiket undangan</span>
            <span>Pernikahan</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", padding: "34px 32px 26px" }}>
            <div
              style={{
                display: "flex",
                fontFamily: "Bodoni Moda",
                fontSize: couple.length > 22 ? "64px" : "82px",
                lineHeight: 1,
                letterSpacing: "-0.03em",
              }}
            >
              {couple}
            </div>

            <div
              style={{
                display: "flex",
                marginTop: "18px",
                color: palette.muted,
                fontFamily: "IBM Plex Mono",
                fontSize: "18px",
                letterSpacing: "2px",
                textTransform: "uppercase",
              }}
            >
              {date}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              margin: "0 32px",
              padding: "20px 0 26px",
              borderTop: `1px dashed ${perforation}`,
              color: palette.muted,
              fontFamily: "IBM Plex Mono",
              fontSize: "16px",
              letterSpacing: "2px",
              textTransform: "uppercase",
            }}
          >
            <span>Undangan pernikahan</span>
            <span>{data ? `${data.events.length} acara` : ""}</span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        {
          name: "Bodoni Moda",
          data: await displayFont,
          style: "normal",
          weight: 400,
        },
        {
          name: "IBM Plex Mono",
          data: await monoFont,
          style: "normal",
          weight: 400,
        },
      ],
    },
  );
}
