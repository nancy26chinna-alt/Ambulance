const nodemailer = require('nodemailer');

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT) || 587,
      secure: Number(SMTP_PORT) === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });
    return transporter;
  }

  // Fallback JSON transport for local demonstration when SMTP credentials are not set
  transporter = nodemailer.createTransport({
    jsonTransport: true,
  });
  return transporter;
};

const sendEmail = async ({ to, subject, text, html }) => {
  if (!to) return { delivered: false, reason: 'No recipient email' };

  try {
    const activeTransporter = getTransporter();
    const from = process.env.SMTP_FROM || 'Smart Ambulance Dispatch <dispatch@smartambulance.local>';
    const info = await activeTransporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });

    const isDemoTransport = !process.env.SMTP_HOST;
    if (isDemoTransport) {
      console.log(`[EMAIL - DEMO MODE] To: ${to} | Subject: ${subject}`);
    }

    return {
      delivered: true,
      mode: isDemoTransport ? 'demo-json' : 'smtp',
      messageId: info.messageId,
    };
  } catch (err) {
    console.warn(`[EMAIL] Failed to send email to ${to}: ${err.message}`);
    return { delivered: false, error: err.message };
  }
};

module.exports = { sendEmail };
