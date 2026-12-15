import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Invoice, Payslip, Quotation } from './types';

// jsPDF's built-in fonts have no ₹ glyph, so amounts are printed as "Rs.".
const rs = (n: number | null | undefined) =>
  'Rs. ' + new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n ?? 0));
const d = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

/** Downloads a quotation as a PDF. */
export function downloadQuotationPdf(q: Quotation, company = 'CPR Construction') {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  doc.setFillColor(18, 61, 112);
  doc.rect(0, 0, W, 25, 'F');
  doc.setFillColor(19, 196, 232);
  doc.rect(0, 25, W, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(company, 14, 16);
  doc.setFontSize(11);
  doc.text('QUOTATION', W - 14, 16, { align: 'right' });

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  let y = 36;
  const right = (label: string, value: string) => {
    doc.setFont('helvetica', 'bold');
    doc.text(label, W - 60, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, W - 14, y, { align: 'right' });
    y += 6;
  };
  right('Quotation No.', q.code ?? '-');
  right('Date', d(q.quotation_date));
  right('Valid until', d(q.valid_until));
  right('Status', q.status);

  y = 36;
  doc.setFont('helvetica', 'bold');
  doc.text('To', 14, y);
  doc.setFont('helvetica', 'normal');
  const to = [
    q.client.name,
    q.client.company_name && q.client.company_name !== q.client.name ? q.client.company_name : null,
    q.client.address,
    q.client.phone ? `Phone: ${q.client.phone}` : null,
    q.client.email,
    q.client.gst_no ? `GSTIN: ${q.client.gst_no}` : null,
  ].filter(Boolean) as string[];
  to.forEach((line, i) => doc.text(doc.splitTextToSize(line, 95), 14, y + 6 + i * 5));
  y = Math.max(y + 6 + to.length * 5, 62) + 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(q.title, 14, y);
  y += 5;
  if (q.site_address) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Site: ${q.site_address}`, 14, y + 1);
    y += 5;
  }

  autoTable(doc, {
    startY: y + 2,
    head: [['#', 'Description', 'Unit', 'Qty', 'Rate', 'Amount']],
    body: (q.items ?? []).map((it, i) => [
      String(i + 1),
      it.description,
      it.unit ?? '',
      String(it.quantity),
      rs(it.rate),
      rs(it.amount ?? it.quantity * it.rate),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [18, 61, 112] },
    styles: { fontSize: 9 },
    columnStyles: { 0: { cellWidth: 8 }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  const total = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(label, W - 75, y);
    doc.text(value, W - 14, y, { align: 'right' });
    y += 6;
  };
  doc.setFontSize(10);
  total('Subtotal', rs(q.subtotal));
  if (Number(q.discount_amount)) total('Discount', `- ${rs(q.discount_amount)}`);
  if (Number(q.tax_percent)) total(`Tax (${q.tax_percent}%)`, rs(q.tax_amount));
  doc.setDrawColor(203, 213, 225);
  doc.line(W - 75, y - 3, W - 14, y - 3);
  total('Total', rs(q.total_amount), true);

  if (q.terms) {
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.text('Terms & conditions', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(q.terms, W - 28), 14, y + 6);
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated on ${new Date().toLocaleString('en-IN')}`, 14, doc.internal.pageSize.getHeight() - 10);
  doc.save(`${q.code ?? 'quotation'}.pdf`);
}

/** Amount in words (Indian numbering), e.g. "Rupees One Lakh Twenty Thousand Only". */
export function amountInWords(value: number) {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (n: number) => (n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`);
  const three = (n: number) => (n >= 100 ? `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' + two(n % 100) : ''}` : two(n));
  const words = (n: number): string => {
    if (n === 0) return 'Zero';
    const parts: string[] = [];
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n / 100000) % 100);
    const thousand = Math.floor((n / 1000) % 100);
    const rest = n % 1000;
    if (crore) parts.push(`${words(crore)} Crore`);
    if (lakh) parts.push(`${two(lakh)} Lakh`);
    if (thousand) parts.push(`${two(thousand)} Thousand`);
    if (rest) parts.push(three(rest));
    return parts.join(' ');
  };
  const rupees = Math.floor(Math.abs(value));
  const paise = Math.round((Math.abs(value) - rupees) * 100);
  return `Rupees ${words(rupees)}${paise ? ` and ${two(paise)} Paise` : ''} Only`;
}

function header(doc: jsPDF, company: string, label: string) {
  const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(18, 61, 112);
  doc.rect(0, 0, W, 25, 'F');
  doc.setFillColor(19, 196, 232);
  doc.rect(0, 25, W, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(company, 14, 16);
  doc.setFontSize(11);
  doc.text(label, W - 14, 16, { align: 'right' });
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
}

function footer(doc: jsPDF) {
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generated on ${new Date().toLocaleString('en-IN')}`, 14, doc.internal.pageSize.getHeight() - 10);
}

/** Downloads a sales invoice as a PDF. */
export function downloadInvoicePdf(inv: Invoice, company = 'CPR Construction') {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  header(doc, company, inv.status === 'DRAFT' ? 'PROFORMA (DRAFT)' : 'TAX INVOICE');

  let y = 36;
  const right = (label: string, value: string) => {
    doc.setFont('helvetica', 'bold');
    doc.text(label, W - 64, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, W - 14, y, { align: 'right' });
    y += 6;
  };
  right('Invoice No.', inv.code ?? '-');
  right('Date', d(inv.invoice_date));
  right('Due date', d(inv.due_date));
  if (inv.project) right('Project', inv.project.code ?? inv.project.name);

  y = 36;
  doc.setFont('helvetica', 'bold');
  doc.text('Bill to', 14, y);
  doc.setFont('helvetica', 'normal');
  const to = [
    ...(inv.billing_address ?? inv.client.name).split('\n'),
    inv.client.phone ? `Phone: ${inv.client.phone}` : null,
    inv.client.gst_no ? `GSTIN: ${inv.client.gst_no}` : null,
  ].filter(Boolean) as string[];
  to.forEach((line, i) => doc.text(doc.splitTextToSize(line, 100), 14, y + 6 + i * 5));
  y = Math.max(y + 6 + to.length * 5, 62) + 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(inv.title, 14, y);

  autoTable(doc, {
    startY: y + 4,
    head: [['#', 'Description', 'Unit', 'Qty', 'Rate', 'Amount']],
    body: (inv.items ?? []).map((it, i) => [String(i + 1), it.description, it.unit ?? '', String(Number(it.quantity)), rs(it.rate), rs(it.amount)]),
    theme: 'striped',
    headStyles: { fillColor: [18, 61, 112] },
    styles: { fontSize: 9 },
    columnStyles: { 0: { cellWidth: 8 }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  const total = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(label, W - 80, y);
    doc.text(value, W - 14, y, { align: 'right' });
    y += 6;
  };
  doc.setFontSize(10);
  total('Subtotal', rs(inv.subtotal));
  if (Number(inv.discount_amount)) total('Discount', `- ${rs(inv.discount_amount)}`);
  if (Number(inv.tax_percent)) {
    const half = Number(inv.tax_amount) / 2;
    total(`CGST (${Number(inv.tax_percent) / 2}%)`, rs(half));
    total(`SGST (${Number(inv.tax_percent) / 2}%)`, rs(half));
  }
  doc.setDrawColor(203, 213, 225);
  doc.line(W - 80, y - 3, W - 14, y - 3);
  total('Grand total', rs(inv.total_amount), true);
  if (Number(inv.paid_amount)) {
    total('Received', rs(inv.paid_amount));
    total('Balance due', rs(inv.balance), true);
  }
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.text(doc.splitTextToSize(amountInWords(Number(inv.total_amount)), W - 28), 14, y + 2);
  y += 10;

  if (inv.terms) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Terms & conditions', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(inv.terms, W - 28), 14, y + 6);
  }
  const H = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`For ${company}`, W - 14, H - 34, { align: 'right' });
  doc.text('Authorised signatory', W - 14, H - 20, { align: 'right' });
  footer(doc);
  doc.save(`${inv.code ?? 'invoice'}.pdf`);
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Downloads a payslip as a PDF. */
export function downloadPayslipPdf(p: Payslip, company = 'CPR Construction') {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  header(doc, company, `PAYSLIP · ${MONTH_NAMES[p.month - 1].toUpperCase()} ${p.year}`);

  autoTable(doc, {
    startY: 34,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 1.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 }, 2: { fontStyle: 'bold', cellWidth: 40 } },
    body: [
      ['Employee', p.employee.name, 'Payslip No.', p.code ?? '-'],
      ['Employee ID', p.employee.code ?? '-', 'Status', p.status],
      ['Designation', p.employee.designation ?? '-', 'Paid on', d(p.paid_on)],
      ['Bank', [p.employee.bank_name, p.employee.bank_account].filter(Boolean).join(' / ') || '-', 'Pay basis', `${rs(p.salary_rate)} per ${p.salary_type.toLowerCase()}`],
    ],
  });

  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  autoTable(doc, {
    startY: y,
    head: [['Attendance', 'Days']],
    body: [
      ['Days in month', String(p.days_in_month)],
      ['Present', String(p.present_days)],
      ['Half days', String(p.half_days)],
      ['Paid leave', String(p.leave_days)],
      ['Holidays', String(p.holiday_days)],
      ['Absent', String(p.absent_days)],
      ['Payable days', String(Number(p.payable_days))],
      ['Overtime hours', String(Number(p.overtime_hours))],
    ],
    theme: 'striped',
    headStyles: { fillColor: [18, 61, 112] },
    styles: { fontSize: 9 },
    margin: { right: W / 2 + 2 },
    columnStyles: { 1: { halign: 'right' } },
  });
  autoTable(doc, {
    startY: y,
    head: [['Earnings / deductions', 'Amount']],
    body: [
      ['Basic pay', rs(p.basic_amount)],
      ['Overtime', rs(p.overtime_amount)],
      ['Allowances', rs(p.allowances)],
      ['Gross earnings', rs(p.gross_amount)],
      ['Deductions', `- ${rs(p.deductions)}`],
      ['Advance recovery', `- ${rs(p.advance_recovery)}`],
    ],
    theme: 'striped',
    headStyles: { fillColor: [18, 61, 112] },
    styles: { fontSize: 9 },
    margin: { left: W / 2 + 2 },
    columnStyles: { 1: { halign: 'right' } },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFillColor(244, 247, 251);
  doc.rect(14, y - 6, W - 28, 16, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Net pay', 18, y + 3);
  doc.text(rs(p.net_amount), W - 18, y + 3, { align: 'right' });
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.text(amountInWords(Number(p.net_amount)), 14, y + 18);
  if (p.payment_method) {
    doc.setFont('helvetica', 'normal');
    doc.text(`Paid by ${p.payment_method.replace('_', ' ').toLowerCase()}${p.payment_ref ? ` (ref ${p.payment_ref})` : ''}`, 14, y + 24);
  }
  footer(doc);
  doc.save(`${p.code ?? 'payslip'}-${p.employee.name.replace(/\s+/g, '_')}.pdf`);
}
