import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Db } from "../db";
import type { Actor } from "../authz";
import { getAccount } from "./accounts";
import { getTransaction } from "./transactions";
import { centsToDecimal, formatMoney } from "@/lib/money";
import { rejected } from "../errors";

export const BANK_NAME = "Corvane Bank";
const MAX_STATEMENT_DAYS = 366;
const INK = rgb(0.06, 0.09, 0.15);
const MUTED = rgb(0.4, 0.44, 0.5);
const BRAND = rgb(0.04, 0.36, 0.29);

// Standard PDF fonts are WinAnsi only: strip anything outside printable ASCII so user text can't break rendering.
const safe = (text: string) => text.replace(/[^\x20-\x7E]/g, "?");

function stamp(d: Date) {
  return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

async function newDoc() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  return { pdf, font, bold };
}

function header(page: PDFPage, bold: PDFFont, font: PDFFont, title: string) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: height - 90, width, height: 90, color: BRAND });
  page.drawText(BANK_NAME, { x: 40, y: height - 50, size: 20, font: bold, color: rgb(1, 1, 1) });
  page.drawText(safe(title), { x: 40, y: height - 72, size: 11, font, color: rgb(0.85, 0.95, 0.9) });
}

/** One-page PDF receipt for a transaction the actor is allowed to see. */
export async function transactionReceipt(db: Db, actor: Actor, id: string): Promise<{ bytes: Uint8Array; filename: string }> {
  const txn = await getTransaction(db, actor, id);
  const { pdf, font, bold } = await newDoc();
  const page = pdf.addPage([595, 842]);
  header(page, bold, font, "Transaction receipt");

  let y = 700;
  page.drawText("Transaction ID", { x: 40, y, size: 10, font, color: MUTED });
  page.drawText(txn.reference, { x: 40, y: y - 18, size: 16, font: bold, color: INK });
  page.drawText(formatMoney(txn.amount), { x: 380, y: y - 18, size: 20, font: bold, color: BRAND });
  y -= 60;

  const rows: [string, string][] = [
    ["Type", txn.type.replaceAll("_", " ")],
    ["Status", txn.status],
    ["Date", stamp(txn.createdAt)],
    ["Completed", txn.completedAt ? stamp(txn.completedAt) : "-"],
    ["From account", txn.sender ? `${txn.sender.accountNumber} (${txn.sender.owner.name})` : "-"],
    ["To account", txn.receiver ? `${txn.receiver.accountNumber} (${txn.receiver.owner.name})` : "-"],
    ["Amount", formatMoney(txn.amount)],
    ["Fee", formatMoney(txn.fee)],
    ["Total debited", txn.senderAccountId ? formatMoney(txn.amount + txn.fee) : "-"],
    ["Description", txn.description ?? "-"],
  ];
  for (const [label, value] of rows) {
    page.drawLine({ start: { x: 40, y: y + 14 }, end: { x: 555, y: y + 14 }, thickness: 0.5, color: rgb(0.88, 0.9, 0.93) });
    page.drawText(label, { x: 40, y, size: 10, font, color: MUTED });
    page.drawText(safe(value).slice(0, 80), { x: 180, y, size: 10, font, color: INK });
    y -= 28;
  }
  page.drawText(`Generated ${stamp(new Date())}. This is a simulated banking document for assessment purposes.`, {
    x: 40,
    y: 50,
    size: 8,
    font,
    color: MUTED,
  });
  return { bytes: await pdf.save(), filename: `receipt-${txn.reference}.pdf` };
}

type StatementRange = { from: string; to: string };

async function statementData(db: Db, actor: Actor, accountId: string, range: StatementRange) {
  const account = await getAccount(db, actor, accountId);
  const start = new Date(`${range.from}T00:00:00.000Z`);
  const end = new Date(new Date(`${range.to}T00:00:00.000Z`).getTime() + 86_400_000);
  if (end <= start) throw rejected("The end date must be on or after the start date", "INVALID_RANGE");
  if ((end.getTime() - start.getTime()) / 86_400_000 > MAX_STATEMENT_DAYS) {
    throw rejected("Statements can cover at most one year", "INVALID_RANGE");
  }
  const [opening, entries] = await Promise.all([
    db.ledgerEntry.findFirst({ where: { accountId, createdAt: { lt: start } }, orderBy: { createdAt: "desc" } }),
    db.ledgerEntry.findMany({
      where: { accountId, createdAt: { gte: start, lt: end } },
      orderBy: { createdAt: "asc" },
      include: { transaction: { select: { reference: true, type: true, description: true } } },
    }),
  ]);
  const openingBalance = opening?.balanceAfter ?? 0n;
  const closingBalance = entries.at(-1)?.balanceAfter ?? openingBalance;
  return { account, entries, openingBalance, closingBalance };
}

function csvCell(value: string): string {
  // Neutralise spreadsheet formula injection and quote every cell.
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${guarded.replaceAll('"', '""')}"`;
}

export async function statementCsv(db: Db, actor: Actor, accountId: string, range: StatementRange) {
  const { account, entries, openingBalance, closingBalance } = await statementData(db, actor, accountId, range);
  const lines = [
    ["Date (UTC)", "Transaction ID", "Type", "Description", "Debit", "Credit", "Balance"].map(csvCell).join(","),
    ["", "", "", "Opening balance", "", "", centsToDecimal(openingBalance)].map(csvCell).join(","),
    ...entries.map((e) =>
      [
        e.createdAt.toISOString(),
        e.transaction.reference,
        e.transaction.type,
        e.transaction.description ?? "",
        e.direction === "DEBIT" ? centsToDecimal(e.amount) : "",
        e.direction === "CREDIT" ? centsToDecimal(e.amount) : "",
        centsToDecimal(e.balanceAfter),
      ]
        .map(csvCell)
        .join(","),
    ),
    ["", "", "", "Closing balance", "", "", centsToDecimal(closingBalance)].map(csvCell).join(","),
  ];
  return { body: lines.join("\r\n"), filename: `statement-${account.accountNumber}-${range.from}-to-${range.to}.csv` };
}

export async function statementPdf(db: Db, actor: Actor, accountId: string, range: StatementRange) {
  const { account, entries, openingBalance, closingBalance } = await statementData(db, actor, accountId, range);
  const { pdf, font, bold } = await newDoc();
  let page = pdf.addPage([595, 842]);
  header(page, bold, font, `Account statement  ${range.from} to ${range.to}`);

  const meta: [string, string][] = [
    ["Account holder", account.owner.name],
    ["Account number", account.accountNumber],
    ["Account type", account.type],
    ["Opening balance", formatMoney(openingBalance)],
    ["Closing balance", formatMoney(closingBalance)],
  ];
  let y = 720;
  for (const [label, value] of meta) {
    page.drawText(label, { x: 40, y, size: 9, font, color: MUTED });
    page.drawText(safe(value), { x: 160, y, size: 9, font: bold, color: INK });
    y -= 16;
  }

  const cols = [40, 130, 245, 375, 440, 505];
  const drawHead = (p: PDFPage, at: number) => {
    ["Date", "Transaction ID", "Description", "Debit", "Credit", "Balance"].forEach((h, i) =>
      p.drawText(h, { x: cols[i], y: at, size: 8, font: bold, color: MUTED }),
    );
  };
  y -= 14;
  drawHead(page, y);
  y -= 16;
  for (const e of entries) {
    if (y < 60) {
      page = pdf.addPage([595, 842]);
      y = 800;
      drawHead(page, y);
      y -= 16;
    }
    const cells = [
      e.createdAt.toISOString().slice(0, 10),
      e.transaction.reference,
      safe(e.transaction.description ?? e.transaction.type).slice(0, 24),
      e.direction === "DEBIT" ? centsToDecimal(e.amount) : "",
      e.direction === "CREDIT" ? centsToDecimal(e.amount) : "",
      centsToDecimal(e.balanceAfter),
    ];
    cells.forEach((c, i) => page.drawText(c, { x: cols[i], y, size: 8, font, color: INK }));
    y -= 14;
  }
  if (entries.length === 0) page.drawText("No transactions in this period.", { x: 40, y, size: 9, font, color: MUTED });
  return { bytes: await pdf.save(), filename: `statement-${account.accountNumber}-${range.from}-to-${range.to}.pdf` };
}
