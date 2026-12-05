import nodemailer, { type Transporter } from "nodemailer";
import { OTP_TTL_MINUTES } from "@/lib/server/otp";

const cache = globalThis as typeof globalThis & {
  __trustflowMailer?: Transporter;
};

/** SMTP delivery is optional at build time; the OTP route reports 503 when unset. */
export function isEmailConfigured() {
  return Boolean(
    process.env.SMTP_HOST?.trim() && process.env.AUTH_EMAIL_FROM?.trim(),
  );
}

function getTransport() {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.AUTH_EMAIL_FROM?.trim();
  if (!host || !from) {
    throw new Error("SMTP_HOST and AUTH_EMAIL_FROM are required to send mail.");
  }

  cache.__trustflowMailer ??= nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
  });

  return cache.__trustflowMailer;
}

export async function sendOtpEmail(email: string, code: string) {
  await getTransport().sendMail({
    from: process.env.AUTH_EMAIL_FROM,
    to: email,
    subject: `Your TRUSTFLOW verification code: ${code}`,
    text: [
      "Your TRUSTFLOW verification code is:",
      "",
      code,
      "",
      `It expires in ${OTP_TTL_MINUTES} minutes and can be used once.`,
      "If you did not request this, you can ignore this email.",
    ].join("\n"),
  });
}
