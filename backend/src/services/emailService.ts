import axios from "axios";
import nodemailer, { type Transporter } from "nodemailer";

const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "587", 10);
const SMTP_SECURE = process.env.SMTP_SECURE === "true" || SMTP_PORT === 465;
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || "";
const SMTP_FROM = process.env.SMTP_FROM || (SMTP_USER ? `"Travel AI Planner" <${SMTP_USER}>` : '"Travel AI Planner" <no-reply@travelai.com>');
const EMAIL_WEBHOOK_URL = process.env.EMAIL_WEBHOOK_URL || "";
const EMAIL_WEBHOOK_SECRET = process.env.EMAIL_WEBHOOK_SECRET || "";
const MAILJET_API_KEY = process.env.MAILJET_API_KEY || "";
const MAILJET_SECRET_KEY = process.env.MAILJET_SECRET_KEY || "";
const BREVO_API_KEY = process.env.BREVO_API_KEY || "";
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/+$/, "");

let transporter: Transporter | null = null;

export function isEmailConfigured(): boolean {
  return Boolean(
    EMAIL_WEBHOOK_URL ||
      (MAILJET_API_KEY && MAILJET_SECRET_KEY) ||
      BREVO_API_KEY ||
      RESEND_API_KEY ||
      (SMTP_USER && SMTP_PASS)
  );
}

function parseFromAddress(fromRaw: string): { name: string; email: string } {
  const match = fromRaw.match(/^(?:"?([^"<]+)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || "Travel AI Planner").trim(),
      email: match[2].trim(),
    };
  }
  return {
    name: "Travel AI Planner",
    email: fromRaw.trim() || SMTP_USER || "no-reply@travelai.com",
  };
}

async function deliverEmail(params: {
  toEmail: string;
  subject: string;
  textContent: string;
  htmlContent: string;
  successMessage: string;
  devLink: string;
  mockNotice: string;
}): Promise<{ success: boolean; message: string; devLink?: string }> {
  const { toEmail, subject, textContent, htmlContent, successMessage, devLink, mockNotice } = params;

  if (EMAIL_WEBHOOK_URL) {
    try {
      const res = await axios.post<{ ok?: boolean; error?: string }>(
        EMAIL_WEBHOOK_URL,
        {
          secret: EMAIL_WEBHOOK_SECRET || undefined,
          to: toEmail,
          subject,
          text: textContent,
          html: htmlContent,
        },
        {
          headers: { "Content-Type": "application/json" },
          timeout: 20000,
        }
      );
      if (res.data && res.data.ok === false) {
        throw new Error(res.data.error || "Webhook từ chối gửi email");
      }
      console.log(`[EMAIL-WEBHOOK] Đã gửi mail tới ${toEmail}`);
      return { success: true, message: successMessage };
    } catch (error: any) {
      const detail = error?.response?.data?.error || error.message;
      console.error(`[EMAIL-WEBHOOK ERROR] Không thể gửi tới ${toEmail}:`, detail);
      return { success: false, message: `Lỗi gửi email (Webhook): ${detail}`, devLink };
    }
  }

  if (MAILJET_API_KEY && MAILJET_SECRET_KEY) {
    try {
      const sender = parseFromAddress(SMTP_FROM);
      const auth = Buffer.from(`${MAILJET_API_KEY}:${MAILJET_SECRET_KEY}`).toString("base64");
      await axios.post(
        "https://api.mailjet.com/v3.1/send",
        {
          Messages: [
            {
              From: { Email: sender.email, Name: sender.name },
              To: [{ Email: toEmail }],
              Subject: subject,
              TextPart: textContent,
              HTMLPart: htmlContent,
            },
          ],
        },
        {
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/json",
          },
          timeout: 15000,
        }
      );
      console.log(`[EMAIL-MAILJET] Đã gửi mail tới ${toEmail}`);
      return { success: true, message: successMessage };
    } catch (error: any) {
      const detail = error?.response?.data?.ErrorMessage || error.message;
      console.error(`[EMAIL-MAILJET ERROR] Không thể gửi tới ${toEmail}:`, detail);
      return { success: false, message: `Lỗi gửi email (Mailjet): ${detail}`, devLink };
    }
  }

  if (BREVO_API_KEY) {
    try {
      const sender = parseFromAddress(SMTP_FROM);
      const res = await axios.post<{ messageId?: string }>(
        "https://api.brevo.com/v3/smtp/email",
        {
          sender,
          to: [{ email: toEmail }],
          subject,
          textContent,
          htmlContent,
        },
        {
          headers: {
            "api-key": BREVO_API_KEY,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          timeout: 15000,
        }
      );
      console.log(`[EMAIL-BREVO] Đã gửi mail tới ${toEmail} (MessageId: ${res.data?.messageId ?? "ok"})`);
      return { success: true, message: successMessage };
    } catch (error: any) {
      const detail = error?.response?.data?.message || error.message;
      console.error(`[EMAIL-BREVO ERROR] Không thể gửi tới ${toEmail}:`, detail);
      return { success: false, message: `Lỗi gửi email (Brevo): ${detail}`, devLink };
    }
  }

  if (RESEND_API_KEY) {
    try {
      const res = await axios.post<{ id?: string }>(
        "https://api.resend.com/emails",
        {
          from: process.env.RESEND_FROM || "Travel AI Planner <onboarding@resend.dev>",
          to: [toEmail],
          subject,
          text: textContent,
          html: htmlContent,
        },
        {
          headers: {
            Authorization: `Bearer ${RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          timeout: 15000,
        }
      );
      console.log(`[EMAIL-RESEND] Đã gửi mail tới ${toEmail} (Id: ${res.data?.id ?? "ok"})`);
      return { success: true, message: successMessage };
    } catch (error: any) {
      const detail = error?.response?.data?.message || error.message;
      console.error(`[EMAIL-RESEND ERROR] Không thể gửi tới ${toEmail}:`, detail);
      return { success: false, message: `Lỗi gửi email (Resend): ${detail}`, devLink };
    }
  }

  const mailer = getTransporter();
  if (!mailer) {
    console.log(`[EMAIL-MOCK] Email chưa được cấu hình. Link cho ${toEmail}: ${devLink}`);
    return { success: true, message: mockNotice, devLink };
  }

  try {
    const info = await mailer.sendMail({
      from: SMTP_FROM,
      to: toEmail,
      subject,
      text: textContent,
      html: htmlContent,
    });
    console.log(`[EMAIL] Đã gửi mail tới ${toEmail} (MessageId: ${info.messageId})`);
    return { success: true, message: successMessage };
  } catch (error: any) {
    console.error(`[EMAIL ERROR] Không thể gửi email tới ${toEmail}:`, error);
    return { success: false, message: `Lỗi gửi email: ${error.message}`, devLink };
  }
}

function getTransporter(): Transporter | null {
  if (!isEmailConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_SECURE,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });
  }
  return transporter;
}

export async function sendVerificationEmail(
  toEmail: string,
  name: string | null,
  otp: string,
  token: string
): Promise<{ success: boolean; message: string; devLink?: string }> {
  const verifyLink = `${FRONTEND_URL}/verify-email?token=${token}&email=${encodeURIComponent(toEmail)}`;
  const displayName = name || toEmail.split("@")[0];

  const htmlContent = `
  <!DOCTYPE html>
  <html lang="vi">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Xác thực tài khoản Travel AI Planner</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
      .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
      .header { background: linear-gradient(135deg, #0284c7 0%, #2563eb 50%, #4f46e5 100%); padding: 36px 30px; text-align: center; color: #ffffff; }
      .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
      .header p { margin: 8px 0 0; opacity: 0.9; font-size: 14px; }
      .body { padding: 36px 30px; }
      .greeting { font-size: 16px; font-weight: 600; margin-bottom: 14px; color: #0f172a; }
      .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
      .button-box { text-align: center; margin: 30px 0; }
      .btn { display: inline-block; background: #2563eb; color: #ffffff !important; font-weight: 700; font-size: 15px; padding: 14px 32px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 12px rgba(37,99,235,0.3); transition: background 0.2s; }
      .otp-box { background: #f1f5f9; border-radius: 12px; padding: 18px; text-align: center; margin: 24px 0; border: 1px dashed #cbd5e1; }
      .otp-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #64748b; margin-bottom: 8px; }
      .otp-code { font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #1e3a8a; font-family: monospace; }
      .note { font-size: 12px; color: #94a3b8; line-height: 1.5; margin-top: 24px; border-top: 1px solid #f1f5f9; pt: 16px; padding-top: 16px; }
      .footer { background: #f8fafc; padding: 20px 30px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <h1>✈️ Travel AI Planner</h1>
        <p>Trợ lý thiết kế lịch trình du lịch thông minh</p>
      </div>
      <div class="body">
        <div class="greeting">Xin chào ${displayName},</div>
        <p class="desc">
          Cảm ơn bạn đã tham gia cộng đồng <strong>Travel AI Planner</strong>. Để kích hoạt đầy đủ các tính năng như đăng bài chia sẻ, đánh giá địa điểm và bình luận trải nghiệm du lịch, vui lòng xác thực địa chỉ email của bạn.
        </p>
        
        <div class="button-box">
          <a href="${verifyLink}" target="_blank" class="btn">
            ✅ Xác thực tài khoản ngay
          </a>
        </div>

        <div class="otp-box">
          <div class="otp-title">Hoặc nhập mã xác nhận 6 số sau</div>
          <div class="otp-code">${otp}</div>
        </div>

        <p class="desc" style="font-size: 13px; margin-bottom: 0;">
          Liên kết và mã xác thực có hiệu lực trong vòng <strong>24 giờ</strong>. Nếu bạn không yêu cầu đăng ký tài khoản này, vui lòng bỏ qua email.
        </p>

        <div class="note">
          Nếu nút bấm bên trên không hoạt động, bạn có thể dán liên kết sau vào trình duyệt:<br>
          <a href="${verifyLink}" style="color: #2563eb; word-break: break-all;">${verifyLink}</a>
        </div>
      </div>
      <div class="footer">
        © ${new Date().getFullYear()} Travel AI Planner. Bảo lưu mọi quyền.
      </div>
    </div>
  </body>
  </html>
  `;

  const textContent = `
Xin chào ${displayName},

Cảm ơn bạn đã tham gia Travel AI Planner.
Vui lòng nhấp vào liên kết sau để xác thực tài khoản:
${verifyLink}

Hoặc nhập mã OTP 6 số: ${otp}
Mã này có hiệu lực trong 24 giờ.

Trân trọng,
Đội ngũ Travel AI Planner
  `.trim();

  return deliverEmail({
    toEmail,
    subject: "✈️ [Travel AI Planner] Xác thực tài khoản của bạn",
    textContent,
    htmlContent,
    successMessage: `Email xác thực đã được gửi tới ${toEmail}. Vui lòng kiểm tra hộp thư đến (hoặc thư rác).`,
    devLink: verifyLink,
    mockNotice: "Mã xác thực đã được tạo (Email chưa cấu hình, xem link trong console backend).",
  });
}

/** Gửi email đặt lại mật khẩu */
export async function sendResetPasswordEmail(
  toEmail: string,
  name: string | null,
  token: string
): Promise<{ success: boolean; message: string; devLink?: string }> {
  const resetLink = `${FRONTEND_URL}/reset-password?token=${encodeURIComponent(token)}&email=${encodeURIComponent(toEmail)}`;
  const displayName = name || toEmail.split("@")[0];

  const htmlContent = `
  <!DOCTYPE html>
  <html lang="vi">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Đặt lại mật khẩu - Travel AI Planner</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
      .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border: 1px solid #e2e8f0; }
      .header { background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); padding: 36px 30px; text-align: center; color: #ffffff; }
      .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
      .header p { margin: 8px 0 0; opacity: 0.9; font-size: 14px; }
      .body { padding: 36px 30px; }
      .greeting { font-size: 16px; font-weight: 600; margin-bottom: 14px; color: #0f172a; }
      .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
      .button-box { text-align: center; margin: 30px 0; }
      .btn { display: inline-block; background: #dc2626; color: #ffffff !important; font-weight: 700; font-size: 15px; padding: 14px 32px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 12px rgba(220,38,38,0.3); }
      .warning { background: #fef3c7; border: 1px solid #fcd34d; border-radius: 10px; padding: 14px 18px; font-size: 13px; color: #92400e; margin: 20px 0; }
      .note { font-size: 12px; color: #94a3b8; line-height: 1.5; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px; }
      .footer { background: #f8fafc; padding: 20px 30px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <h1>🔐 Đặt lại mật khẩu</h1>
        <p>Travel AI Planner</p>
      </div>
      <div class="body">
        <div class="greeting">Xin chào ${displayName},</div>
        <p class="desc">
          Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>${toEmail}</strong>. Nhấn vào nút bên dưới để tạo mật khẩu mới.
        </p>

        <div class="button-box">
          <a href="${resetLink}" target="_blank" class="btn">
            🔑 Đặt lại mật khẩu ngay
          </a>
        </div>

        <div class="warning">
          ⚠️ Liên kết này chỉ có hiệu lực trong <strong>1 giờ</strong>. Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — tài khoản của bạn vẫn an toàn.
        </div>

        <div class="note">
          Nếu nút bấm không hoạt động, dán liên kết sau vào trình duyệt:<br>
          <a href="${resetLink}" style="color: #dc2626; word-break: break-all;">${resetLink}</a>
        </div>
      </div>
      <div class="footer">
        © ${new Date().getFullYear()} Travel AI Planner. Bảo lưu mọi quyền.
      </div>
    </div>
  </body>
  </html>
  `;

  const textContent = `
Xin chào ${displayName},

Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản ${toEmail}.
Nhấp vào liên kết sau để tạo mật khẩu mới (có hiệu lực trong 1 giờ):

${resetLink}

Nếu bạn không yêu cầu, hãy bỏ qua email này.

Trân trọng,
Đội ngũ Travel AI Planner
  `.trim();

  return deliverEmail({
    toEmail,
    subject: "🔐 [Travel AI Planner] Yêu cầu đặt lại mật khẩu",
    textContent,
    htmlContent,
    successMessage: `Email hướng dẫn đặt lại mật khẩu đã gửi tới ${toEmail}. Vui lòng kiểm tra hộp thư (kể cả thư rác).`,
    devLink: resetLink,
    mockNotice: "Link đặt lại mật khẩu đã được tạo (Email chưa cấu hình, xem trong console backend).",
  });
}
