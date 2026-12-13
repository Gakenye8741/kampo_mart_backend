// src/middlewares/mailer.ts

import { Resend } from "resend";
import dotenv from "dotenv";

dotenv.config();

const resend = new Resend(process.env.RESEND_API_KEY);

const BRAND_NAME = "KampoMarket";
const APP_URL = (process.env.APP_URL || "https://kampomarket.co.ke").replace(/\/+$/, "");
const SUPPORT_EMAIL =
  process.env.EMAIL_REPLY_TO ?? "info@kampomarket.co.ke";
const FROM_ADDRESS = process.env.EMAIL_SENDER;

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const greetingName = (name: string | null): string =>
  name?.trim() || "there";

const emailLayout = (content: string, preheader: string): string => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${BRAND_NAME}</title>
</head>
<body style="margin:0;padding:0;background-color:#f2f4f8;font-family:Arial,Helvetica,sans-serif;color:#17233f;">
  <div style="display:none;font-size:1px;color:#f2f4f8;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
    ${escapeHtml(preheader)}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f2f4f8;padding:34px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;background-color:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 12px 36px rgba(22,35,63,0.08);">
          <tr>
            <td style="padding:27px 34px;background-color:#111b35;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="left" style="font-size:22px;line-height:30px;font-weight:800;letter-spacing:-0.6px;color:#ffffff;">
                    <span style="display:inline-block;vertical-align:middle;width:31px;height:31px;line-height:31px;text-align:center;border-radius:9px;background-color:#c7f36b;color:#17233f;font-size:17px;font-weight:900;margin-right:8px;">K</span>
                    ${BRAND_NAME}
                  </td>
                  <td align="right" style="font-size:10px;line-height:16px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#c8d1e2;">
                    Campus life. Connected.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:38px 38px 36px;">
              ${content}
            </td>
          </tr>

          <tr>
            <td style="padding:24px 34px;background-color:#f8f9fc;border-top:1px solid #edf0f5;">
              <p style="margin:0 0 8px;font-size:12px;line-height:19px;color:#657089;">
                Need assistance? Reach our team at
                <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}" style="color:#263d70;text-decoration:none;font-weight:700;">${escapeHtml(SUPPORT_EMAIL)}</a>.
              </p>
              <p style="margin:0 0 8px;font-size:11px;line-height:18px;color:#8992a5;">
                This is an automated message from KampoMarket. Please do not reply directly to this email.
              </p>
              <p style="margin:0;font-size:11px;line-height:18px;color:#8992a5;">
                © ${new Date().getFullYear()} KampoMarket. All rights reserved.
                <a href="${escapeHtml(APP_URL)}" style="color:#657089;text-decoration:underline;">Visit KampoMarket</a>
              </p>
            </td>
          </tr>
        </table>

        <p style="max-width:560px;margin:18px auto 0;font-size:10px;line-height:16px;text-align:center;color:#a0a8b7;">
          Your security matters. KampoMarket will never ask you to share your password or one-time verification code.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

const emailHeading = (title: string, description: string): string => `
  <p style="margin:0 0 12px;font-size:11px;line-height:16px;font-weight:800;letter-spacing:1.7px;text-transform:uppercase;color:#71809c;">
    KAMPOMARKET ACCOUNT
  </p>
  <h1 style="margin:0 0 14px;font-size:29px;line-height:36px;letter-spacing:-0.8px;color:#17233f;">
    ${title}
  </h1>
  <p style="margin:0 0 24px;font-size:15px;line-height:25px;color:#657089;">
    ${description}
  </p>`;

const codePanel = (code: string, label: string): string => `
  <div style="margin:26px 0;padding:24px 20px;text-align:center;background-color:#f5f8ed;border:1px solid #e5edcf;border-radius:14px;">
    <p style="margin:0 0 10px;font-size:11px;line-height:16px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#647044;">
      ${label}
    </p>
    <div style="font-size:34px;line-height:42px;font-weight:800;letter-spacing:9px;color:#17233f;font-family:Arial,Helvetica,sans-serif;">
      ${escapeHtml(code)}
    </div>
    <p style="margin:12px 0 0;font-size:12px;line-height:18px;color:#71805b;">
      This code expires in <strong>10 minutes</strong>.
    </p>
  </div>`;

const noticeBox = (title: string, message: string): string => `
  <div style="margin-top:22px;padding:16px 18px;background-color:#f7f8fb;border-left:3px solid #c7f36b;border-radius:8px;">
    <p style="margin:0 0 5px;font-size:13px;line-height:19px;font-weight:700;color:#26334f;">
      ${title}
    </p>
    <p style="margin:0;font-size:12px;line-height:20px;color:#6d7890;">
      ${message}
    </p>
  </div>`;

/* =========================================================
   GENERAL SENDER — same public signature and Resend setup
   ========================================================= */

export const sendNotificationEmail = async (
  email: string,
  subject: string,
  firstName: string | null,
  message: string,
  html?: string
): Promise<boolean> => {
  try {
    const safeName = escapeHtml(greetingName(firstName));
    const defaultHtml = emailLayout(
      `
        ${emailHeading(`Hello ${safeName},`, "You have a new notification from KampoMarket.")}
        <p style="margin:0;font-size:14px;line-height:24px;color:#657089;">${escapeHtml(message)}</p>
      `,
      subject
    );

    const { data, error } = await resend.emails.send({
      from: `KampoMarket <${FROM_ADDRESS}>`,
      to: [email],
      // Redirect incoming replies away from your active inbox.
      replyTo: SUPPORT_EMAIL,
      subject,
      text: message,
      html: html ? html : defaultHtml,
    });

    if (error) {
      console.error(
        `[MAILER FAILURE] Failed to send email to ${email}`,
        error
      );
      return false;
    }

    console.log(
      `[MAILER SUCCESS] Email sent successfully to ${email}. ID: ${data?.id}`
    );
    return true;
  } catch (error) {
    console.error(
      `[MAILER EXCEPTION] Unexpected error sending email to ${email}`,
      error
    );
    return false;
  }
};

/* =========================================================
   OTP EMAIL
   ========================================================= */

/* =========================================================
   OTP EMAIL  (purpose-aware)
   ========================================================= */

export type OtpEmailPurpose =
  | "email_verify"
  | "phone_verify"
  | "password_reset";

const OTP_COPY: Record<
  OtpEmailPurpose,
  { subject: string; heading: string; lead: string; label: string; preheader: string }
> = {
  email_verify: {
    subject: "Verify your email address — KampoMarket",
    heading: "Verify your email address.",
    lead: "Use the one-time code below to confirm this email address for your KampoMarket account.",
    label: "YOUR EMAIL VERIFICATION CODE",
    preheader: "Your KampoMarket email verification code is ready. It expires in 10 minutes.",
  },
  phone_verify: {
    subject: "Verify your phone number — KampoMarket",
    heading: "Verify your phone number.",
    lead: "Use the one-time code below to confirm your phone number for your KampoMarket account.",
    label: "YOUR PHONE VERIFICATION CODE",
    preheader: "Your KampoMarket phone verification code is ready. It expires in 10 minutes.",
  },
  password_reset: {
    subject: "Reset your KampoMarket password",
    heading: "Let's get you back in.",
    lead: "We received a request to reset the password for your KampoMarket account. Use the code below to choose a new password.",
    label: "YOUR PASSWORD RESET CODE",
    preheader: "A password reset was requested for your KampoMarket account.",
  },
};

export const sendOtpEmail = async (
  email: string,
  firstName: string | null,
  code: string,
  purpose: OtpEmailPurpose = "email_verify"
): Promise<boolean> => {
  const name = escapeHtml(greetingName(firstName));
  const copy = OTP_COPY[purpose];
  const message = `Your KampoMarket ${purpose.replace("_", " ")} code is ${code}. It expires in 10 minutes.`;

  const html = emailLayout(
    `
      ${emailHeading(copy.heading, `Hello ${name}, ${copy.lead}`)}
      ${codePanel(code, copy.label)}
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        Enter this code in the verification screen. For your protection, it can only be used once.
      </p>
      ${noticeBox(
        "Didn't request this code?",
        "You can safely ignore this email. Never forward this code or share it with anyone, including someone claiming to represent KampoMarket."
      )}
    `,
    copy.preheader
  );

  return sendNotificationEmail(email, copy.subject, firstName, message, html);
};

/* =========================================================
   PASSWORD RESET EMAIL
   ========================================================= */

export const sendPasswordResetEmail = async (
  email: string,
  firstName: string | null,
  code: string
): Promise<boolean> => {
  const name = escapeHtml(greetingName(firstName));
  const subject = "Reset your KampoMarket password";
  const message = `Your password reset code is ${code}. It expires in 10 minutes.`;

  const html = emailLayout(
    `
      ${emailHeading("Let's get you back in.", `Hello ${name}, we received a request to reset the password for your KampoMarket account.`)}
      ${codePanel(code, "YOUR PASSWORD RESET CODE")}
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        Enter this code on the password reset screen to choose a new password. This code expires in 10 minutes and can only be used once.
      </p>
      ${noticeBox("Wasn't this you?", "If you did not request a password reset, ignore this email. Your password will remain unchanged. If you are concerned about your account, contact our support team.")}
    `,
    "A password reset was requested for your KampoMarket account."
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   WELCOME EMAIL
   ========================================================= */

export const sendWelcomeEmail = async (
  email: string,
  firstName: string | null
): Promise<boolean> => {
  const name = escapeHtml(greetingName(firstName));
  const subject = "Welcome to KampoMarket 🎉";
  const message = `Welcome to KampoMarket, ${greetingName(firstName)}! Start buying, selling, and discovering today.`;

  const html = emailLayout(
    `
      <div style="margin:0 0 22px;width:54px;height:54px;line-height:54px;text-align:center;border-radius:16px;background-color:#eff8d9;color:#31451b;font-size:27px;font-weight:800;">
        ✓
      </div>
      ${emailHeading(`Welcome to KampoMarket, ${name}!`, "We're excited to have you here. You've joined a growing community built around campus life, useful discoveries and real opportunities.")}
      <div style="margin:26px 0;padding:21px;border:1px solid #edf0f5;border-radius:13px;">
        <p style="margin:0 0 13px;font-size:14px;line-height:20px;font-weight:700;color:#26334f;">
          Make the most of your KampoMarket experience
        </p>
        <p style="margin:0 0 10px;font-size:13px;line-height:21px;color:#657089;">🛒 <strong>Buy and sell</strong> items within your campus community.</p>
        <p style="margin:0 0 10px;font-size:13px;line-height:21px;color:#657089;">🔧 <strong>Discover services</strong> and useful providers around you.</p>
        <p style="margin:0 0 10px;font-size:13px;line-height:21px;color:#657089;">🏠 <strong>Explore accommodation</strong> and hostel opportunities.</p>
        <p style="margin:0 0 10px;font-size:13px;line-height:21px;color:#657089;">💼 <strong>Showcase projects</strong> and connect with opportunities.</p>
        <p style="margin:0;font-size:13px;line-height:21px;color:#657089;">🏷️ <strong>Discover student deals</strong> and discounts.</p>
      </div>
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        Your next discovery could be just around the corner. Sign in and start exploring.
      </p>
      ${noticeBox("Keep your account secure", "Use a strong, unique password and never share your password or verification codes with anyone.")}
      <p style="margin:25px 0 0;font-size:13px;line-height:22px;color:#657089;">
        Welcome aboard,<br /><strong style="color:#26334f;">The KampoMarket Team</strong>
      </p>
    `,
    `Welcome to KampoMarket, ${greetingName(firstName)}. Your journey starts here.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   GENERIC VERIFICATION / STATUS EMAIL
   ========================================================= */

export const sendStatusEmail = async (
  email: string,
  firstName: string | null,
  subject: string,
  heading: string,
  bodyLines: string[]
): Promise<boolean> => {
  const safeName = escapeHtml(greetingName(firstName));
  const safeHeading = escapeHtml(heading);
  const safeLines = bodyLines.map((line) => escapeHtml(line));
  const message = `${heading}. ${bodyLines.join(" ")}`;

  const html = emailLayout(
    `
      ${emailHeading(safeHeading, `Hello ${safeName}, here's an update from KampoMarket regarding your account.`)}
      <div style="margin:20px 0;">
        ${safeLines.map((line) => `<p style="margin:0 0 14px;font-size:14px;line-height:24px;color:#657089;">${line}</p>`).join("")}
      </div>
      <p style="margin:25px 0 0;font-size:13px;line-height:22px;color:#657089;">
        Regards,<br /><strong style="color:#26334f;">The KampoMarket Team</strong>
      </p>
    `,
    subject
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   LISTING EMAILS
   ---------------------------------------------------------
   PASTE THIS AT THE BOTTOM OF src/middlewares/mailer.ts

   Built with the same pieces as the OTP / welcome / password
   reset emails: emailLayout, emailHeading, noticeBox, the same
   panel style, the same sign-off, and sendNotificationEmail.
   ========================================================= */

export interface ListingEmailInfo {
  id: string;
  title: string;
  priceKes: number;
}

const formatKes = (amount: number): string =>
  `KES ${Number(amount).toLocaleString("en-KE")}`;

const firstNameOf = (name: string | null): string =>
  greetingName(name).split(/\s+/)[0];

const listingUrl = (id: string): string => `${APP_URL}/listings/${id}`;
const myListingsUrl = (): string => `${APP_URL}/dashboard/listings`;
const newListingUrl = (): string => `${APP_URL}/listings/new`;

/** Bordered panel (same style as the welcome email panel) with the listing details. */
const listingPanel = (listing: ListingEmailInfo): string => `
  <div style="margin:26px 0;padding:21px;border:1px solid #edf0f5;border-radius:13px;">
    <p style="margin:0 0 6px;font-size:11px;line-height:16px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#71809c;">
      LISTING
    </p>
    <p style="margin:0 0 6px;font-size:16px;line-height:24px;font-weight:700;color:#26334f;">
      ${escapeHtml(listing.title)}
    </p>
    <p style="margin:0;font-size:14px;line-height:22px;color:#657089;">
      ${escapeHtml(formatKes(listing.priceKes))}
    </p>
  </div>`;

/** Plain link line in the same colors the footer links use. */
const linkLine = (text: string, label: string, url: string): string => `
  <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
    ${text}
    <a href="${escapeHtml(url)}" style="color:#263d70;text-decoration:none;font-weight:700;">${escapeHtml(label)}</a>
  </p>`;

const teamSignoff = (word: string): string => `
  <p style="margin:25px 0 0;font-size:13px;line-height:22px;color:#657089;">
    ${word},<br /><strong style="color:#26334f;">The KampoMarket Team</strong>
  </p>`;

/* =========================================================
   LISTING SUBMITTED (waiting for review)
   ========================================================= */

export const sendListingSubmittedEmail = async (
  email: string,
  firstName: string | null,
  listing: ListingEmailInfo
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `We received your listing: ${listing.title}`;
  const message = `Hi ${firstNameOf(firstName)}, your listing "${listing.title}" (${formatKes(listing.priceKes)}) is waiting for review. We'll email you as soon as it goes live.`;

  const html = emailLayout(
    `
      ${emailHeading("We've got your listing. 📝", `Hello ${name}, thanks for posting on KampoMarket. Your listing has been received and is now waiting for review.`)}
      ${listingPanel(listing)}
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        We'll email you as soon as it goes live. You can still edit it while you wait.
      </p>
      ${noticeBox("Why do we review listings?", "Every new listing is checked to keep the marketplace safe and useful for everyone on campus.")}
      <div style="margin-top:22px;">
        ${linkLine("Manage your listings:", "My listings", myListingsUrl())}
      </div>
      ${teamSignoff("Regards")}
    `,
    `Your listing "${listing.title}" is waiting for review.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   LISTING PUBLISHED (live)
   ========================================================= */

export const sendListingPublishedEmail = async (
  email: string,
  firstName: string | null,
  listing: ListingEmailInfo
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `Your listing is live: ${listing.title}`;
  const message = `Hi ${firstNameOf(firstName)}, your listing "${listing.title}" is now live: ${listingUrl(listing.id)}`;

  const html = emailLayout(
    `
      ${emailHeading("Your listing is live! 🎉", `Hello ${name}, great news. Buyers on your campus can now see your listing and message you about it.`)}
      ${listingPanel(listing)}
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        ${`<a href="${escapeHtml(listingUrl(listing.id))}" style="color:#263d70;text-decoration:none;font-weight:700;">View your listing</a>`}
      </p>
      ${noticeBox("Sell faster", "Reply to buyers quickly, keep your photos clear, and mark the item as reserved or sold as soon as it's gone.")}
      ${teamSignoff("Happy selling")}
    `,
    `Your listing "${listing.title}" is now live on KampoMarket.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   LISTING REJECTED
   ========================================================= */

export const sendListingRejectedEmail = async (
  email: string,
  firstName: string | null,
  listing: ListingEmailInfo,
  reason: string
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `Your listing was not approved: ${listing.title}`;
  const message = `Hi ${firstNameOf(firstName)}, your listing "${listing.title}" was not approved. Reason: ${reason}`;

  const html = emailLayout(
    `
      ${emailHeading("We couldn't approve your listing.", `Hello ${name}, your listing didn't meet our guidelines, so it was not published.`)}
      ${listingPanel(listing)}
      ${noticeBox("Reason", escapeHtml(reason))}
      <div style="margin-top:22px;">
        ${linkLine("Fix the issue and try again:", "Post a new listing", newListingUrl())}
      </div>
      ${teamSignoff("Regards")}
    `,
    `Your listing "${listing.title}" was not approved.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   LISTING REMOVED BY AN ADMINISTRATOR
   ========================================================= */

export const sendListingRemovedEmail = async (
  email: string,
  firstName: string | null,
  listing: ListingEmailInfo,
  reason?: string | null
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `Your listing was removed: ${listing.title}`;
  const message = `Hi ${firstNameOf(firstName)}, your listing "${listing.title}" was removed by an administrator.${reason ? ` Reason: ${reason}` : ""}`;

  const html = emailLayout(
    `
      ${emailHeading("Your listing was removed.", `Hello ${name}, a KampoMarket administrator removed this listing from the marketplace.`)}
      ${listingPanel(listing)}
      ${reason?.trim() ? noticeBox("Reason", escapeHtml(reason.trim())) : ""}
      ${noticeBox("Think this was a mistake?", `Contact our team at ${escapeHtml(SUPPORT_EMAIL)} and we'll take another look.`)}
      ${teamSignoff("Regards")}
    `,
    `Your listing "${listing.title}" was removed.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   LISTING SOLD
   ========================================================= */

export const sendListingSoldEmail = async (
  email: string,
  firstName: string | null,
  listing: ListingEmailInfo
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `Sold! ${listing.title}`;
  const message = `Hi ${firstNameOf(firstName)}, "${listing.title}" is marked as sold. Congrats!`;

  const html = emailLayout(
    `
      ${emailHeading("Congrats, it's sold! 💰", `Hello ${name}, your item is marked as sold. Thanks for trading on KampoMarket.`)}
      ${listingPanel(listing)}
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        Got more to sell? Post another listing and keep the momentum going.
      </p>
      <div style="margin-top:14px;">
        ${linkLine("Ready for the next one?", "Post another listing", newListingUrl())}
      </div>
      ${teamSignoff("Happy selling")}
    `,
    `"${listing.title}" is marked as sold. Congrats!`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   VERIFICATION EMAILS
   ---------------------------------------------------------
   PASTE THIS AT THE BOTTOM OF src/middlewares/mailer.ts
   ========================================================= */

export interface VerificationEmailInfo {
  type: string;
  businessName?: string | null;
  status: "pending" | "approved" | "rejected" | "expired";
  rejectionReason?: string | null;
}

/** Bordered panel to show verification details */
const verificationPanel = (verification: VerificationEmailInfo): string => `
  <div style="margin:26px 0;padding:21px;border:1px solid #edf0f5;border-radius:13px;">
    <p style="margin:0 0 6px;font-size:11px;line-height:16px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#71809c;">
      VERIFICATION TYPE
    </p>
    <p style="margin:0 0 10px;font-size:16px;line-height:24px;font-weight:700;color:#26334f;text-transform:capitalize;">
      ${escapeHtml(verification.type)} ${verification.businessName ? `(${escapeHtml(verification.businessName)})` : ""}
    </p>
    <p style="margin:0;font-size:14px;line-height:22px;color:#657089;">
      Status: <strong style="color:#26334f;text-transform:uppercase;">${verification.status}</strong>
    </p>
  </div>`;

/* =========================================================
   VERIFICATION SUBMITTED (Admin notification or user receipt)
   ========================================================= */

export const sendVerificationSubmittedEmail = async (
  email: string,
  firstName: string | null,
  verification: VerificationEmailInfo
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `We received your verification request`;
  const message = `Hi ${firstNameOf(firstName)}, we've received your ${verification.type} verification request. We will review it shortly.`;

  const html = emailLayout(
    `
      ${emailHeading("We've got your verification request. 📝", `Hello ${name}, thanks for submitting your details. Our team is currently reviewing your request to keep KampoMarket safe and trusted.`)}
      ${verificationPanel(verification)}
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        This usually takes less than 24 hours. We'll send you another email as soon as there's an update. You can track the status in your dashboard.
      </p>
      ${noticeBox("Why do we verify?", "Verified accounts build trust on campus and unlock special badges on your listings and services.")}
      ${teamSignoff("Regards")}
    `,
    `Your ${verification.type} verification request is being reviewed.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   VERIFICATION APPROVED
   ========================================================= */

export const sendVerificationApprovedEmail = async (
  email: string,
  firstName: string | null,
  verification: VerificationEmailInfo
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `You are verified! 🎉`;
  const message = `Hi ${firstNameOf(firstName)}, your ${verification.type} verification has been approved.`;

  const html = emailLayout(
    `
      <div style="margin:0 0 22px;width:54px;height:54px;line-height:54px;text-align:center;border-radius:16px;background-color:#eff8d9;color:#31451b;font-size:27px;font-weight:800;">
        ✓
      </div>
      ${emailHeading("You're officially verified! 🎉", `Hello ${name}, great news. Your identity has been verified, and your trust level has increased.`)}
      ${verificationPanel(verification)}
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        The verified badge is now active on your profile. If you own any services or listings, customers will now see the blue checkmark next to your name, giving them extra confidence to buy from you.
      </p>
      ${noticeBox("Keep it up", "Keep providing great service and maintaining your good standing on the platform.")}
      ${teamSignoff("Welcome to the trusted circle")}
    `,
    `Your ${verification.type} verification has been approved.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   VERIFICATION REJECTED
   ========================================================= */

export const sendVerificationRejectedEmail = async (
  email: string,
  firstName: string | null,
  verification: VerificationEmailInfo
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `Update on your verification request`;
  const message = `Hi ${firstNameOf(firstName)}, your ${verification.type} verification was not approved. Reason: ${verification.rejectionReason || "Not specified"}`;

  const html = emailLayout(
    `
      ${emailHeading("We couldn't verify your account.", `Hello ${name}, we reviewed your verification request but unfortunately, we couldn't approve it at this time.`)}
      ${verificationPanel(verification)}
      ${verification.rejectionReason ? noticeBox("Reason for rejection", escapeHtml(verification.rejectionReason)) : ""}
      <p style="margin:0;font-size:13px;line-height:22px;color:#657089;">
        Please review the reason above. You can submit a new request at any time with updated, clearer documents.
      </p>
      <div style="margin-top:22px;">
        ${linkLine("Fix the issue and try again:", "Submit a new request", `${APP_URL}/verifications`)}
      </div>
      ${teamSignoff("Regards")}
    `,
    `Update on your ${verification.type} verification request.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};

/* =========================================================
   VERIFICATION REVOKED / EXPIRED
   ========================================================= */

export const sendVerificationRevokedEmail = async (
  email: string,
  firstName: string | null,
  verification: VerificationEmailInfo
): Promise<boolean> => {
  const name = escapeHtml(firstNameOf(firstName));
  const subject = `Your verification has been removed`;
  const message = `Hi ${firstNameOf(firstName)}, your ${verification.type} verification is no longer active.`;

  const html = emailLayout(
    `
      ${emailHeading("Verification removed.", `Hello ${name}, your verification status has changed and your verified badge has been removed from your profile.`)}
      ${verificationPanel(verification)}
      ${verification.rejectionReason ? noticeBox("Reason", escapeHtml(verification.rejectionReason)) : ""}
      ${noticeBox("Think this was a mistake?", `Contact our team at ${escapeHtml(SUPPORT_EMAIL)} if you believe this action was taken in error.`)}
      ${teamSignoff("Regards")}
    `,
    `Your ${verification.type} verification has been removed.`
  );

  return sendNotificationEmail(email, subject, firstName, message, html);
};