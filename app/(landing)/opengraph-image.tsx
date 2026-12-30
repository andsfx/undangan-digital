// impeccable-disable design-system-font -- Satori next/og memakai TTF statis BodoniModa/IBMPlexMono sesuai DESIGN.md
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Vowed — Satu tiket untuk satu tamu";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const displayFont = readFile(join(process.cwd(), "public/fonts/BodoniModa-Regular.ttf"));
const monoFont = readFile(join(process.cwd(), "public/fonts/IBMPlexMono-Regular.ttf"));

export default async function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "56px 68px",
          background: "linear-gradient(135deg, #172b4a 0%, #0f1e36 62%)",
          color: "#f6f5f1",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "540px",
          }}
        >
          <div
            style={{
              display: "flex",
              fontFamily: "IBM Plex Mono",
              fontSize: "16px",
              letterSpacing: "3px",
              textTransform: "uppercase",
              color: "#d5bc8d",
            }}
          >
            VOWED · VOWED.WEB.ID
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: "22px",
              fontFamily: "Bodoni Moda",
              fontSize: "74px",
              lineHeight: 0.96,
              letterSpacing: "-0.03em",
            }}
          >
            <span>Satu tiket</span>
            <span style={{ color: "#d5bc8d" }}>untuk satu tamu.</span>
          </div>

          <div
            style={{
              display: "flex",
              marginTop: "28px",
              fontFamily: "IBM Plex Mono",
              fontSize: "18px",
              lineHeight: 1.5,
              color: "rgba(246, 245, 241, 0.82)",
            }}
          >
            RSVP per acara · Ucapan termoderasi · Tautan privat
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "430px",
            overflow: "hidden",
            borderRadius: "18px",
            background: "#ffffff",
            color: "#0f1e36",
            boxShadow: "0 32px 80px rgba(10, 18, 32, 0.55)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "18px 24px",
              borderBottom: "1px solid rgba(15, 30, 54, 0.13)",
              color: "#58657a",
              fontFamily: "IBM Plex Mono",
              fontSize: "13px",
              letterSpacing: "2px",
              textTransform: "uppercase",
            }}
          >
            <span>Boarding pass</span>
            <span>Privat</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", padding: "26px 24px 20px" }}>
            <div
              style={{
                display: "flex",
                fontFamily: "Bodoni Moda",
                fontSize: "46px",
                lineHeight: 1,
                letterSpacing: "-0.03em",
              }}
            >
              Rangga &amp; Ayu
            </div>
            <div
              style={{
                display: "flex",
                marginTop: "14px",
                color: "#58657a",
                fontFamily: "IBM Plex Mono",
                fontSize: "14px",
                letterSpacing: "1.5px",
                textTransform: "uppercase",
              }}
            >
              29 JANUARI 2027 · AKAD &amp; RESEPSI
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "18px 24px",
              borderTop: "1px dashed #76808f",
              background: "#f6f5f1",
              color: "#7d5e29",
              fontFamily: "IBM Plex Mono",
              fontSize: "13px",
              letterSpacing: "2px",
              textTransform: "uppercase",
            }}
          >
            <span>2 KURSI</span>
            <span>BUKA UNDANGAN</span>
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
