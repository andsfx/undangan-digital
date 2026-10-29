import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatEventDay, formatCoverDate } from "@/lib/invitation/format";
import { loadInvitation } from "@/lib/invitation/load";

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
  const data = await loadInvitation(invitation);

  const couple = data ? `${data.groomNickname} & ${data.brideNickname}` : "Undangan Pernikahan";
  const date = data?.events[0]
    ? formatEventDay(data.events[0].startsAt)
    : formatCoverDate(new Date().toISOString());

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
          background: "linear-gradient(135deg, #1f5f58 0%, #0b2b2b 62%)",
          color: "#f8f2e7",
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
            background: "#f8f2e7",
            color: "#14231f",
            boxShadow: "0 36px 90px rgba(0, 0, 0, 0.42)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "22px 32px",
              borderBottom: "1px solid #d7ccba",
              color: "#53615a",
              fontFamily: "IBM Plex Mono",
              fontSize: "17px",
              letterSpacing: "3px",
              textTransform: "uppercase",
            }}
          >
            <span>Boarding pass</span>
            <span>Undangan pribadi</span>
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
                color: "#53615a",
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
              borderTop: "1px dashed #87948c",
              color: "#53615a",
              fontFamily: "IBM Plex Mono",
              fontSize: "16px",
              letterSpacing: "2px",
              textTransform: "uppercase",
            }}
          >
            <span>Undangan pernikahan</span>
            <span>Satu tiket · satu tamu</span>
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
