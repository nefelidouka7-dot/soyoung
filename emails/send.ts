type OrderEmailItem = {
  productName: string;
  quantity: number;
  howToUse: string | null;
};

type OrderEmail = {
  to: string;
  orderNumber: string;
  total: number;
  items?: OrderEmailItem[];
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatMultiline(value: string) {
  return escapeHtml(value).replace(/\n/g, "<br />");
}

async function sendEmail(input: {
  to: string | string[];
  subject: string;
  html: string;
  sensitive?: boolean;
}) {
  const from = process.env.EMAIL_FROM ?? "SoYoung <noreply@soyoung.example>";
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production" && input.sensitive) {
      throw new Error(
        "Email is not configured. Set RESEND_API_KEY before sending sensitive mail in production."
      );
    }
    // Never log bodies that may contain reset tokens or PII-rich HTML.
    console.info("[email]", {
      from,
      to: input.to,
      subject: input.subject,
      sensitive: Boolean(input.sensitive),
      logged: true,
    });
    return { queued: false, logged: true };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: input.to,
        subject: input.subject,
        html: input.html,
      }),
    });
    if (!res.ok) {
      // Resend explains the reason in the body (e.g. unverified "from" domain).
      const reason = (await res.text().catch(() => "")).slice(0, 500);
      console.error("[email] Resend rejected the email", {
        status: res.status,
        subject: input.subject,
        from,
        reason,
      });
    }
    return { queued: res.ok, logged: false };
  } catch (error) {
    console.error("[email] failed to send", input.subject, error);
    return { queued: false, logged: false };
  }
}

function buildUsageSection(items: OrderEmailItem[]) {
  const withInstructions = items.filter(
    (item) => item.howToUse && item.howToUse.trim().length > 0
  );
  if (withInstructions.length === 0) return "";

  const blocks = withInstructions
    .map(
      (item) => `
      <div style="margin:0 0 20px;">
        <p style="margin:0 0 6px;font-weight:600;">${escapeHtml(item.productName)}${
          item.quantity > 1 ? ` × ${item.quantity}` : ""
        }</p>
        <p style="margin:0;color:#5c5650;line-height:1.6;">${formatMultiline(
          item.howToUse!.trim()
        )}</p>
      </div>`
    )
    .join("");

  return `
    <hr style="border:none;border-top:1px solid #e8d9c8;margin:28px 0;" />
    <h2 style="margin:0 0 14px;font-size:18px;">Οδηγίες χρήσης</h2>
    ${blocks}
  `;
}

export async function sendOrderConfirmationEmail(payload: OrderEmail) {
  const items = payload.items ?? [];
  const lineList =
    items.length > 0
      ? `<ul style="padding-left:18px;margin:12px 0 0;">${items
          .map(
            (item) =>
              `<li style="margin:0 0 6px;">${escapeHtml(item.productName)} × ${
                item.quantity
              }</li>`
          )
          .join("")}</ul>`
      : "";

  return sendEmail({
    to: payload.to,
    subject: `Επιβεβαίωση παραγγελίας · ${payload.orderNumber}`,
    html: `
      <p>Σας ευχαριστούμε για την παραγγελία σας <strong>${escapeHtml(
        payload.orderNumber
      )}</strong>.</p>
      <p>Σύνολο: €${payload.total.toFixed(2)}</p>
      ${lineList}
      ${buildUsageSection(items)}
      <p style="margin-top:28px;color:#5c5650;font-size:13px;">SoYoung</p>
    `,
  });
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  return sendEmail({
    to,
    subject: "Επαναφορά κωδικού SoYoung",
    sensitive: true,
    html: `<p>Λάβαμε αίτημα για επαναφορά του κωδικού σας.</p><p><a href="${escapeHtml(
      resetUrl
    )}">Ορισμός νέου κωδικού</a></p><p>Ο σύνδεσμος λήγει σε 1 ώρα. Αν δεν κάνατε εσείς το αίτημα, αγνοήστε αυτό το email.</p>`,
  });
}

export type NewOrderNotice = {
  to: string[];
  orderNumber: string;
  adminUrl: string;
  createdAt: Date;
  customerName: string;
  email: string;
  phone: string | null;
  /** "Αποστολή με courier", "Παραλαβή από το κατάστημα", "BOX NOW locker" */
  deliveryLabel: string;
  /** Address, locker or store, one line. */
  deliveryDetail: string | null;
  /** "Κάρτα (πληρώθηκε)", "Αντικαταβολή" */
  paymentLabel: string;
  couponCode: string | null;
  total: number;
  items: Array<{ name: string; variant: string | null; quantity: number; lineTotal: number }>;
  notes: string | null;
};

/** Tells the shop a new order is waiting (COD/pickup on placement, card once paid). */
export async function sendNewOrderNotification(n: NewOrderNotice) {
  if (n.to.length === 0) return { queued: false, logged: false };
  const rows = n.items
    .map(
      (i) => `<tr>
        <td style="padding:6px 0;">${escapeHtml(i.name)}${
          i.variant ? ` <span style="color:#8a8178;">· ${escapeHtml(i.variant)}</span>` : ""
        }</td>
        <td style="padding:6px 12px;text-align:center;">× ${i.quantity}</td>
        <td style="padding:6px 0;text-align:right;white-space:nowrap;">€${i.lineTotal.toFixed(2)}</td>
      </tr>`
    )
    .join("");
  const when = n.createdAt.toLocaleString("el-GR", {
    timeZone: "Europe/Athens",
    dateStyle: "short",
    timeStyle: "short",
  });
  const line = (label: string, value: string | null) =>
    value
      ? `<p style="margin:0 0 6px;"><span style="color:#8a8178;">${label}:</span> ${escapeHtml(value)}</p>`
      : "";

  return sendEmail({
    to: n.to,
    subject: `Νέα παραγγελία ${n.orderNumber} · €${n.total.toFixed(2)} · ${n.customerName}`,
    sensitive: true,
    html: `
      <div style="font-family:Arial,sans-serif;color:#2b2927;font-size:14px;line-height:1.5;">
        <h1 style="font-size:20px;margin:0 0 4px;">Νέα παραγγελία ${escapeHtml(n.orderNumber)}</h1>
        <p style="margin:0 0 20px;color:#8a8178;">${escapeHtml(when)}</p>
        ${line("Πελάτης", n.customerName)}
        ${line("Email", n.email)}
        ${line("Τηλέφωνο", n.phone)}
        ${line("Παράδοση", n.deliveryLabel)}
        ${line("Διεύθυνση", n.deliveryDetail)}
        ${line("Πληρωμή", n.paymentLabel)}
        ${line("Κουπόνι", n.couponCode)}
        ${line("Σημειώσεις", n.notes)}
        <table style="width:100%;border-collapse:collapse;margin:18px 0 8px;border-top:1px solid #e8d9c8;border-bottom:1px solid #e8d9c8;">${rows}</table>
        <p style="margin:0 0 24px;text-align:right;font-size:16px;"><strong>Σύνολο €${n.total.toFixed(2)}</strong></p>
        <p style="margin:0;"><a href="${escapeHtml(n.adminUrl)}" style="display:inline-block;background:#2b2927;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px;">Άνοιγμα στο admin</a></p>
      </div>
    `,
  });
}

export type CartReminder = {
  to: string;
  locale: "el" | "en";
  firstName: string | null;
  resumeUrl: string;
  stopUrl: string;
  items: Array<{ name: string; variant: string | null; quantity: number; price: number; image: string }>;
};

/** The one reminder sent a few hours after a checkout was left unfinished. */
export async function sendCartReminderEmail(r: CartReminder) {
  const el = r.locale === "el";
  const hello = r.firstName
    ? el
      ? `Γεια σου ${escapeHtml(r.firstName)},`
      : `Hi ${escapeHtml(r.firstName)},`
    : el
      ? "Γεια σου,"
      : "Hi,";
  const rows = r.items
    .map(
      (i) => `<tr>
        <td style="padding:10px 12px 10px 0;width:72px;"><img src="${escapeHtml(i.image)}" alt="" width="64" height="64" style="display:block;width:64px;height:64px;object-fit:contain;background:#ffffff;border-radius:8px;" /></td>
        <td style="padding:10px 0;">${escapeHtml(i.name)}${
          i.variant ? `<br /><span style="color:#8a8178;font-size:13px;">${escapeHtml(i.variant)}</span>` : ""
        }${i.quantity > 1 ? ` <span style="color:#8a8178;">× ${i.quantity}</span>` : ""}</td>
        <td style="padding:10px 0;text-align:right;white-space:nowrap;">€${i.price.toFixed(2)}</td>
      </tr>`
    )
    .join("");

  return sendEmail({
    to: r.to,
    subject: el ? "Το καλάθι σου σε περιμένει" : "Your bag is waiting",
    html: `
      <div style="font-family:Arial,sans-serif;color:#2b2927;font-size:15px;line-height:1.55;max-width:520px;">
        <p style="margin:0 0 12px;">${hello}</p>
        <p style="margin:0 0 18px;">${
          el
            ? "Κράτησες αυτά τα προϊόντα στο καλάθι σου αλλά δεν ολοκλήρωσες την παραγγελία. Είναι ακόμα διαθέσιμα:"
            : "You left these in your bag without finishing your order. They're still available:"
        }</p>
        <table style="width:100%;border-collapse:collapse;border-top:1px solid #e8d9c8;border-bottom:1px solid #e8d9c8;">${rows}</table>
        <p style="margin:26px 0;"><a href="${escapeHtml(r.resumeUrl)}" style="display:inline-block;background:#d97757;color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 26px;border-radius:999px;">${
          el ? "Ολοκλήρωση παραγγελίας" : "Complete your order"
        }</a></p>
        <p style="margin:0 0 6px;color:#8a8178;font-size:13px;">${
          el
            ? "Τιμές και διαθεσιμότητα όπως είναι σήμερα. Για οποιαδήποτε απορία, απάντησε σε αυτό το email."
            : "Prices and availability as of today. Questions? Just reply to this email."
        }</p>
        <p style="margin:24px 0 0;color:#8a8178;font-size:12px;">SoYoung · <a href="${escapeHtml(r.stopUrl)}" style="color:#8a8178;">${
          el ? "Να μη λαμβάνω υπενθυμίσεις καλαθιού" : "Stop cart reminders"
        }</a></p>
      </div>
    `,
  });
}
