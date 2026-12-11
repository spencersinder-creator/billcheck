/**
 * Generates the three fake sample documents in public/samples/ from the
 * fixtures in samples/fixtures/. All names, numbers and addresses are
 * invented. Each file ends with a marker comment so demo mode can recognise it.
 * Run: npm run samples
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

const root = process.cwd();
const out = path.join(root, "public", "samples");
mkdirSync(out, { recursive: true });

type Fx = {
  providerName: string;
  providerAddress: string | null;
  insurerName: string | null;
  insurerAddress: string | null;
  accountNumber: string | null;
  claimNumber: string | null;
  dateOfService: string | null;
  statementDate: string | null;
  totals: { billed: number | null; insurancePaid: number | null; adjustments: number | null; patientOwes: number | null };
  lineItems: { date: string | null; code: string | null; description: string; quantity: number; amount: number }[];
  denial: { reason: string; deniedAmount: number | null } | null;
};

const money = (n: number | null) => (n == null ? "" : n.toLocaleString("en-US", { style: "currency", currency: "USD" }));
const FIXED_DATE = new Date("2026-11-01T00:00:00Z");

async function make(id: string, draw: (p: PDFPage, f: PDFFont, b: PDFFont, fx: Fx) => void) {
  const fx = JSON.parse(readFileSync(path.join(root, "samples", "fixtures", `${id}.json`), "utf8")) as Fx;
  const doc = await PDFDocument.create();
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  doc.setTitle(`BillCheck sample: ${id}`);
  const page = doc.addPage([612, 792]);
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawText("SAMPLE DOCUMENT - NOT A REAL BILL - FOR TESTING ONLY", { x: 120, y: 770, size: 9, font: b, color: rgb(0.8, 0.1, 0.1) });
  draw(page, f, b, fx);
  const bytes = await doc.save({ useObjectStreams: false });
  const marker = Buffer.from(`\n%BCSAMPLE:${id}\n`, "latin1");
  writeFileSync(path.join(out, `${id}.pdf`), Buffer.concat([Buffer.from(bytes), marker]));
  console.log(`wrote public/samples/${id}.pdf`);
}

function text(p: PDFPage, s: string, x: number, y: number, font: PDFFont, size = 10) {
  p.drawText(s, { x, y, size, font, color: rgb(0.1, 0.1, 0.1) });
}

function letterhead(p: PDFPage, f: PDFFont, b: PDFFont, name: string, addr: string | null) {
  text(p, name, 50, 730, b, 16);
  if (addr) text(p, addr, 50, 712, f, 9);
}

function patientBlock(p: PDFPage, f: PDFFont, b: PDFFont, fx: Fx, y: number) {
  text(p, "Patient: Jordan Sample", 50, y, b, 10);
  text(p, "123 Example St, Springfield, OH 45501", 50, y - 14, f, 9);
  text(p, `Account #: ${fx.accountNumber ?? ""}`, 360, y, f, 10);
  text(p, `Statement date: ${fx.statementDate ?? ""}`, 360, y - 14, f, 10);
  text(p, `Date of service: ${fx.dateOfService ?? ""}`, 360, y - 28, f, 10);
}

async function main() {
  await make("er-visit", (p, f, b, fx) => {
    letterhead(p, f, b, fx.providerName, fx.providerAddress);
    text(p, "ITEMIZED STATEMENT", 50, 685, b, 13);
    patientBlock(p, f, b, fx, 660);
    text(p, `Primary insurance: ${fx.insurerName}`, 50, 620, f, 9);
    let y = 590;
    for (const [x, h] of [[50, "Date"], [115, "Code"], [170, "Description"], [430, "Qty"], [480, "Charge"]] as const) text(p, h, x, y, b, 9);
    p.drawLine({ start: { x: 50, y: y - 4 }, end: { x: 560, y: y - 4 }, thickness: 0.5 });
    for (const li of fx.lineItems) {
      y -= 18;
      text(p, li.date ?? "", 50, y, f, 9);
      text(p, li.code ?? "", 115, y, f, 9);
      text(p, li.description, 170, y, f, 9);
      text(p, String(li.quantity), 435, y, f, 9);
      text(p, money(li.amount), 480, y, f, 9);
    }
    y -= 30;
    const rows: [string, number | null][] = [
      ["Total charges", fx.totals.billed],
      ["Insurance payments", -(fx.totals.insurancePaid ?? 0)],
      ["Contractual adjustments", -(fx.totals.adjustments ?? 0)],
      ["AMOUNT DUE FROM PATIENT", fx.totals.patientOwes],
    ];
    for (const [k, v] of rows) {
      text(p, k, 300, y, k.startsWith("AMOUNT") ? b : f, 10);
      text(p, money(v), 480, y, k.startsWith("AMOUNT") ? b : f, 10);
      y -= 16;
    }
    text(p, "Please pay within 30 days. Questions? Call Patient Financial Services at (555) 010-4400.", 50, 120, f, 9);
  });

  await make("surprise-anesthesia", (p, f, b, fx) => {
    letterhead(p, f, b, fx.providerName, fx.providerAddress);
    text(p, "PATIENT STATEMENT", 50, 685, b, 13);
    patientBlock(p, f, b, fx, 660);
    text(p, "Facility: Lakeside Surgical Center (in-network with your plan)", 50, 610, f, 10);
    text(p, `Insurance: ${fx.insurerName}  -  Provider network status: OUT OF NETWORK`, 50, 594, f, 10);
    let y = 555;
    const rows: [string, number | null][] = [
      ["Professional anesthesia services, 08/02/2026", fx.totals.billed],
      ["Insurance payment", -(fx.totals.insurancePaid ?? 0)],
      ["BALANCE DUE", fx.totals.patientOwes],
    ];
    for (const [k, v] of rows) {
      text(p, k, 50, y, k.startsWith("BALANCE") ? b : f, 11);
      text(p, money(v), 460, y, k.startsWith("BALANCE") ? b : f, 11);
      y -= 20;
    }
    text(p, "Your insurance has processed this claim. The remaining balance is your responsibility.", 50, 470, f, 10);
    text(p, "Payment is due upon receipt. Accounts unpaid after 90 days may be referred to collections.", 50, 455, f, 10);
  });

  await make("mri-denial", (p, f, b, fx) => {
    letterhead(p, f, b, fx.insurerName ?? "", fx.insurerAddress);
    text(p, "NOTICE OF ADVERSE BENEFIT DETERMINATION", 50, 685, b, 13);
    patientBlock(p, f, b, fx, 660);
    text(p, `Claim #: ${fx.claimNumber}`, 360, 618, f, 10);
    const li = fx.lineItems[0];
    const lines = [
      "Dear Jordan Sample,",
      "",
      `We reviewed the claim from Northgate Imaging Center for the service below and have denied coverage.`,
      "",
      `Service: ${li.description} (CPT ${li.code})     Date: ${li.date}     Billed: ${money(li.amount)}`,
      "",
      `Reason for denial: ${fx.denial?.reason}`,
      "",
      "Your right to appeal: You may request an internal appeal within 180 days of receiving this notice.",
      "Send your appeal to the address above. You may include medical records and a letter from your",
      "provider. You have the right to request, free of charge, copies of documents relevant to your claim.",
      "",
      "Member Services: (555) 010-7788",
    ];
    let y = 585;
    for (const l of lines) {
      text(p, l, 50, y, l.startsWith("Reason") ? b : f, 10);
      y -= 15;
    }
  });
}

main();
