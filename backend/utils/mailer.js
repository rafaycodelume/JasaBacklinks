const axios = require("axios");
const nodemailer = require("nodemailer");
const {
  getAdminEmailHtml,
  getClientEmailHtml,
  getContactAdminHtml,
  getContactClientHtml,
} = require("../templates/emailTemplates");

const RESEND_API_URL = "https://api.resend.com/emails";
let smtpTransporter;

function getSmtpTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const hasSmtpSetting = Boolean(host || user || pass);

  if (!hasSmtpSetting) return null;
  if (!host || !user || !pass || !Number.isInteger(port) || port <= 0) {
    throw new Error(
      "SMTP configuration is incomplete. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS.",
    );
  }

  if (!smtpTransporter) {
    smtpTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 15000,
      auth: { user, pass },
    });
  }
  return smtpTransporter;
}

async function sendMail({ from, to, replyTo, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (apiKey) {
    await axios.post(
      RESEND_API_URL,
      { from, to, reply_to: replyTo, subject, html },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        timeout: 15000,
      },
    );
    return;
  }

  const transporter = getSmtpTransporter();
  if (!transporter) {
    throw new Error("Email is not configured. Set SMTP credentials or RESEND_API_KEY.");
  }
  await transporter.sendMail({ from, to, replyTo, subject, html });
}

async function sendOrderEmailsIfReady(orderDoc) {
  if (!orderDoc?.customer?.email || orderDoc.emailsDispatched) return;

  const senderEmail = (
    process.env.SENDER_EMAIL || process.env.SMTP_USER || "hello@jasabacklinks.net"
  ).trim();
  const adminEmail = (process.env.ADMIN_EMAIL || senderEmail).trim();
  const emailData = {
    customer: orderDoc.customer,
    transactionId: orderDoc.transactionId,
    paymentMethod: orderDoc.paymentMethod,
    totalLinks: orderDoc.totalLinks,
    totalAmount: orderDoc.totalAmount,
    packages: orderDoc.packages,
  };

  const messages = [
    ["customerEmailDispatched", {
      from: senderEmail,
      to: orderDoc.customer.email,
      replyTo: senderEmail,
      subject: `Order received — ${orderDoc.transactionId}`,
      html: getClientEmailHtml(emailData),
    }],
    ["adminEmailDispatched", {
      from: senderEmail,
      to: adminEmail,
      replyTo: orderDoc.customer.email,
      subject: `New paid order — ${orderDoc.transactionId}`,
      html: getAdminEmailHtml(emailData),
    }],
  ];

  for (const [flag, message] of messages) {
    if (orderDoc[flag]) continue;
    try {
      await sendMail(message);
      orderDoc[flag] = true;
      await orderDoc.save();
    } catch (error) {
      console.error("Order email delivery failed", {
        orderId: orderDoc.id,
        recipient: flag,
        code: error.code || error.response?.status || error.name,
      });
    }
  }
  orderDoc.emailsDispatched = Boolean(
    orderDoc.customerEmailDispatched && orderDoc.adminEmailDispatched
  );
  await orderDoc.save();
  return orderDoc.emailsDispatched;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

async function sendContactEnquiry(enquiry) {
  const senderEmail = (
    process.env.SENDER_EMAIL || process.env.SMTP_USER || "hello@jasabacklinks.net"
  ).trim();
  const adminEmail = (process.env.ADMIN_EMAIL || senderEmail).trim();
  const safeEnquiry = Object.fromEntries(
    Object.entries(enquiry).map(([key, value]) => [key, escapeHtml(value)]),
  );

  await Promise.all([
    sendMail({
      from: senderEmail,
      to: adminEmail,
      replyTo: enquiry.email,
      subject: "New contact enquiry — Jasa Backlinks",
      html: getContactAdminHtml(safeEnquiry),
    }),
    sendMail({
      from: senderEmail,
      to: enquiry.email,
      replyTo: senderEmail,
      subject: "We received your enquiry — Jasa Backlinks",
      html: getContactClientHtml({
        fullName: safeEnquiry.fullName,
        message: safeEnquiry.message,
      }),
    }),
  ]);
}

module.exports = { sendOrderEmailsIfReady, sendContactEnquiry };
