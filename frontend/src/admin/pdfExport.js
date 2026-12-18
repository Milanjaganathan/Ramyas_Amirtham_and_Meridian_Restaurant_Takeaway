// Zero-dependency PDF 1.4 builder for Daily Settlement Reports (A4 portrait).

function toPdfAscii(text) {
  return String(text ?? "")
    .replace(/₹/g, "Rs. ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function pdfMoney(value) {
  const num = Number(value || 0);
  return `Rs. ${num.toFixed(2)}`;
}

function truncate(text, maxLen) {
  const clean = String(text ?? "").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 2))}..`;
}

function statusLabel(status) {
  if (status === "COLLECTED") return "Delivered";
  if (status === "CANCELLED" || status === "REJECTED") return "Cancelled";
  return "Pending";
}

function buildPageStreams(report, restaurantFilter) {
  const pages = [];
  let lines = [];
  let y = 795;

  const pushText = (x, posY, text, size = 9, bold = false) => {
    const font = bold ? "F2" : "F1";
    lines.push(`BT /${font} ${size} Tf 1 0 0 1 ${x} ${posY} Tm (${toPdfAscii(text)}) Tj ET`);
  };

  const pushLine = (x1, y1, x2, y2) => {
    lines.push(`0.6 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  const startNewPage = (continuation = false) => {
    if (lines.length > 0) {
      pages.push(lines.join("\n"));
    }
    lines = [];
    y = 795;
    pushText(36, y, "Ramyas Hotels - Daily Settlement Report", 15, true);
    y -= 18;
    const scopeLabel =
      restaurantFilter === "all"
        ? "All Restaurants (Amirtham + Meridian)"
        : restaurantFilter.toUpperCase();
    pushText(
      36,
      y,
      `Date: ${report.date} (${report.timezone})   |   Scope: ${scopeLabel}${continuation ? "   (Continued)" : ""}`,
      9,
      false
    );
    y -= 10;
    pushLine(36, y, 559, y);
    y -= 18;
  };

  startNewPage(false);

  // Restaurant summary block
  pushText(36, y, `Settlement Summary - ${report.date}`, 11, true);
  y -= 15;
  pushText(
    36,
    y,
    `Delivered: ${report.summary.settled_count}   |   Pending: ${report.summary.pending_count}   |   Cancelled: ${report.summary.cancelled_count}`,
    9,
    false
  );
  y -= 16;

  // Restaurant summary table header
  pushText(36, y, "Restaurant", 9, true);
  pushText(180, y, "Delivered", 9, true);
  pushText(250, y, "Subtotal", 9, true);
  pushText(335, y, "Discount", 9, true);
  pushText(410, y, "GST", 9, true);
  pushText(485, y, "Net Total", 9, true);
  y -= 6;
  pushLine(36, y, 559, y);
  y -= 13;

  for (const row of report.by_restaurant || []) {
    pushText(36, y, truncate(row.restaurant_name, 24), 9, false);
    pushText(180, y, String(row.settled_count), 9, false);
    pushText(250, y, pdfMoney(row.gross_subtotal), 9, false);
    pushText(335, y, pdfMoney(row.discount_total), 9, false);
    pushText(410, y, pdfMoney(row.gst_total), 9, false);
    pushText(485, y, pdfMoney(row.settled_total), 9, true);
    y -= 14;
  }

  pushLine(36, y + 4, 559, y + 4);
  y -= 8;
  pushText(36, y, "Total", 9, true);
  pushText(180, y, String(report.summary.settled_count), 9, true);
  pushText(250, y, pdfMoney(report.summary.gross_subtotal), 9, true);
  pushText(335, y, pdfMoney(report.summary.discount_total), 9, true);
  pushText(410, y, pdfMoney(report.summary.gst_total), 9, true);
  pushText(485, y, pdfMoney(report.summary.settled_total), 9, true);
  y -= 24;

  // Order details header
  const drawOrderHeader = () => {
    pushText(36, y, "Order Details", 11, true);
    y -= 15;
    pushText(36, y, "Order ID", 8, true);
    pushText(102, y, "Restaurant", 8, true);
    pushText(168, y, "Customer Name", 8, true);
    pushText(295, y, "Mobile Number", 8, true);
    pushText(390, y, "Status", 8, true);
    pushText(455, y, "GST", 8, true);
    pushText(505, y, "Total", 8, true);
    y -= 6;
    pushLine(36, y, 559, y);
    y -= 13;
  };

  drawOrderHeader();

  const orders = report.orders || [];
  if (orders.length === 0) {
    pushText(36, y, "No orders found for this date.", 9, false);
  } else {
    for (const order of orders) {
      if (y < 54) {
        startNewPage(true);
        drawOrderHeader();
      }
      pushText(36, y, truncate(order.order_code, 12), 8, true);
      pushText(102, y, truncate(order.restaurant_name, 12), 8, false);
      pushText(168, y, truncate(order.customer_name, 22), 8, false);
      pushText(295, y, truncate(order.customer_mobile, 16), 8, false);
      pushText(390, y, statusLabel(order.status), 8, false);
      pushText(455, y, pdfMoney(order.gst_amount), 8, false);
      pushText(505, y, pdfMoney(order.total), 8, true);
      y -= 14;
    }
  }

  pages.push(lines.join("\n"));
  return pages;
}

export function buildSettlementPdfBlob(report, restaurantFilter = "all") {
  const streams = buildPageStreams(report, restaurantFilter);
  const encoder = new TextEncoder();

  // Object IDs:
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold
  // Then per page i: (5 + 2*i) = Page, (6 + 2*i) = Content stream
  const objects = [];
  const pageIds = streams.map((_, idx) => 5 + idx * 2);

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>\nendobj\n`
  );
  objects.push(
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
  );
  objects.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n"
  );

  streams.forEach((streamText, idx) => {
    const pageId = 5 + idx * 2;
    const contentId = 6 + idx * 2;
    const streamBytes = encoder.encode(streamText);

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${streamText}\nendstream\nendobj\n`
    );
  });

  const chunks = [encoder.encode("%PDF-1.4\n")];
  const offsets = [0];
  let bytePos = chunks[0].length;

  for (const objStr of objects) {
    offsets.push(bytePos);
    const bytes = encoder.encode(objStr);
    chunks.push(bytes);
    bytePos += bytes.length;
  }

  const xrefOffset = bytePos;
  const xrefLines = [
    `xref\n0 ${objects.length + 1}\n`,
    "0000000000 65535 f \n",
    ...offsets
      .slice(1)
      .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`),
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  ];
  chunks.push(encoder.encode(xrefLines.join("")));

  return new Blob(chunks, { type: "application/pdf" });
}
