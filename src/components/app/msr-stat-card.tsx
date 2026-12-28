import {
  MSRIcon,
  type MSRIconName,
} from "@/components/app/msr-icons";

type CardTone = "blue" | "green" | "orange" | "red";

const tones = {
  blue: {
    background: "#eff6ff",
    color: "#2563eb",
  },
  green: {
    background: "#f0fdf4",
    color: "#16a34a",
  },
  orange: {
    background: "#fffbeb",
    color: "#d97706",
  },
  red: {
    background: "#fef2f2",
    color: "#dc2626",
  },
};

export function MSRStatCard({
  title,
  value,
  icon,
  tone = "blue",
  description,
}: {
  title: string;
  value: string | number;
  icon: MSRIconName;
  tone?: CardTone;
  description?: string;
}) {
  const theme = tones[tone];

  return (
    <div className="msr-modern-card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
        }}
      >
        <span style={{ color: "#64748b", fontWeight: 600 }}>
          {title}
        </span>

        <span
          style={{
            display: "inline-flex",
            padding: 10,
            borderRadius: 12,
            background: theme.background,
            color: theme.color,
          }}
        >
          <MSRIcon name={icon} size={22} />
        </span>
      </div>

      <div
        style={{
          fontSize: 32,
          fontWeight: 750,
          marginTop: 14,
          color: "#0f172a",
        }}
      >
        {value}
      </div>

      {description && (
        <p
          style={{
            color: "#64748b",
            fontSize: 14,
            marginTop: 6,
          }}
        >
          {description}
        </p>
      )}
    </div>
  );
}
