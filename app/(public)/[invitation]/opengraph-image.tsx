import { ImageResponse } from "next/og";
import { formatEventDay, formatCoverDate } from "@/lib/invitation/format";
import { loadInvitation } from "@/lib/invitation/load";

export const alt = "Undangan pernikahan";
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
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          padding: "72px",
          background:
            "linear-gradient(135deg, #f6f1e8 0%, #efe4d1 48%, #d9c3a4 100%)",
          color: "#241c14",
          textAlign: "center",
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
              opacity: 0.35,
            }}
          />
        ) : null}

        <div
          style={{
            position: "absolute",
            inset: 32,
            border: "1px solid rgba(154, 107, 63, 0.45)",
            display: "flex",
          }}
        />

        <div
          style={{
            display: "flex",
            fontSize: 22,
            letterSpacing: 10,
            textTransform: "uppercase",
            color: "#7a6c5c",
          }}
        >
          The Wedding Of
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 24,
            fontSize: couple.length > 22 ? 72 : 92,
            lineHeight: 1.1,
            fontWeight: 400,
          }}
        >
          {couple}
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 36,
            width: 120,
            height: 1,
            background: "#9a6b3f",
          }}
        />

        <div
          style={{
            display: "flex",
            marginTop: 36,
            fontSize: 28,
            letterSpacing: 4,
            color: "#5c4a38",
          }}
        >
          {date}
        </div>
      </div>
    ),
    size,
  );
}
