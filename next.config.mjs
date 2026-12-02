import { execSync } from "node:child_process";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatPortalDate(date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "numeric",
    year: "numeric",
  }).formatToParts(date);
  const day = parts.find((p) => p.type === "day")?.value;
  const monthIndex = Number(parts.find((p) => p.type === "month")?.value) - 1;
  const year = parts.find((p) => p.type === "year")?.value;
  return day && monthIndex >= 0 && year ? `${day}-${MONTHS[monthIndex]}-${year}` : "02-Dec-2026";
}

function resolvePortalLastUpdated() {
  if (process.env.NEXT_PUBLIC_PORTAL_LAST_UPDATED?.trim()) {
    return process.env.NEXT_PUBLIC_PORTAL_LAST_UPDATED.trim();
  }
  try {
    const dirty = execSync("git status --porcelain", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (!dirty) {
      const commitIso = execSync("git log -1 --format=%cI", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      const parsed = new Date(commitIso);
      if (!Number.isNaN(parsed.getTime())) {
        return formatPortalDate(parsed);
      }
    }
  } catch {
    // Fall back to build timestamp when git metadata is unavailable
  }
  return formatPortalDate(new Date());
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  env: {
    NEXT_PUBLIC_PORTAL_LAST_UPDATED: resolvePortalLastUpdated(),
  },
};

export default nextConfig;
