import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { 
  Project, 
  ProjectExpense, 
  Worker, 
  WorkerTransaction, 
  getWorkerFinancialOverview 
} from '@/lib/storage';

export function formatPdfCurrency(amount: number): string {
  if (amount === undefined || amount === null || isNaN(amount)) return 'Rs. 0';
  return 'Rs. ' + new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface GeneratePdfOptions {
  project: Project;
  expenses: ProjectExpense[];
  workers: Worker[];
  workerTransactions: WorkerTransaction[];
  dateFilterLabel?: string;
}

export function generateProjectPdfReport({
  project,
  expenses,
  workers,
  workerTransactions,
  dateFilterLabel = 'Entire Project Duration',
}: GeneratePdfOptions) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const primaryColor: [number, number, number] = [234, 88, 12]; // Orange primary (#ea580c)
  const secondaryColor: [number, number, number] = [30, 41, 59]; // Dark Slate
  const textColor: [number, number, number] = [51, 65, 85];

  // Filter items specifically linked to this project
  const projectExpenses = expenses.filter(e => e.projectId === project.id);
  const projectWorkers = workers.filter(w => w.siteId === project.id);
  const projectWorkerTxs = workerTransactions.filter(t => t.projectId === project.id);

  // Group Expenses by Category
  let materialTotal = 0;
  let workerTotal = 0;
  let teaFoodTotal = 0;
  let transportTotal = 0;
  let equipmentTotal = 0;
  let customOtherTotal = 0;

  projectExpenses.forEach(exp => {
    const amt = exp.amount || 0;
    if (exp.category === 'Material') materialTotal += amt;
    else if (exp.category === 'Labor') workerTotal += amt;
    else if (exp.category === 'Tea/Food') teaFoodTotal += amt;
    else if (exp.category === 'Transportation') transportTotal += amt;
    else if (exp.category === 'Equipment') equipmentTotal += amt;
    else customOtherTotal += amt;
  });

  const otherTotal = teaFoodTotal + transportTotal + equipmentTotal + customOtherTotal;
  const grandTotalExpense = materialTotal + workerTotal + otherTotal;
  const remainingBudget = Math.max(0, project.budget - grandTotalExpense);
  const budgetUtilization = project.budget > 0 ? ((grandTotalExpense / project.budget) * 100).toFixed(1) : '0';

  // -------------------------------------------------------------
  // HEADER & BRANDING
  // -------------------------------------------------------------
  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, 210, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('CPR CONSTRUCTION ERP', 14, 13);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('DETAILED PROJECT EXPENSE & FINANCIAL REPORT', 14, 19);

  const currentDateStr = new Date().toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  doc.setFontSize(9);
  doc.text(`Generated: ${currentDateStr}`, 196, 13, { align: 'right' });
  doc.text(`Scope: ${dateFilterLabel}`, 196, 19, { align: 'right' });

  let yPos = 32;

  // -------------------------------------------------------------
  // PROJECT OVERALL SUMMARY BOX
  // -------------------------------------------------------------
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, yPos, 182, 38, 3, 3, 'FD');

  doc.setTextColor(...secondaryColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Project: ${project.name}`, 18, yPos + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...textColor);
  doc.text(`Location: ${project.location || 'Site Location'}`, 18, yPos + 15);
  doc.text(`Project Type: ${project.type} | Stage: ${project.stage || 'In Progress'} | Status: ${project.status}`, 18, yPos + 21);
  doc.text(`Total Area: ${project.totalSqFt ? project.totalSqFt.toLocaleString('en-IN') + ' Sq.Ft' : 'N/A'}`, 18, yPos + 27);

  // Financial Stats Grid inside summary box
  doc.setFont('helvetica', 'bold');
  doc.text(`Total Budget:`, 130, yPos + 8);
  doc.text(formatPdfCurrency(project.budget), 190, yPos + 8, { align: 'right' });

  doc.text(`Total Spent:`, 130, yPos + 15);
  doc.setTextColor(234, 88, 12);
  doc.text(formatPdfCurrency(grandTotalExpense), 190, yPos + 15, { align: 'right' });

  doc.setTextColor(...textColor);
  doc.text(`Remaining Budget:`, 130, yPos + 22);
  doc.setTextColor(16, 185, 129); // Green
  doc.text(formatPdfCurrency(remainingBudget), 190, yPos + 22, { align: 'right' });

  doc.setTextColor(...textColor);
  doc.text(`Budget Utilized:`, 130, yPos + 29);
  doc.text(`${budgetUtilization}%`, 190, yPos + 29, { align: 'right' });

  yPos += 44;

  // -------------------------------------------------------------
  // FINAL EXPENSE FORMULA BANNER
  // -------------------------------------------------------------
  doc.setFillColor(254, 243, 199); // Amber tint
  doc.setDrawColor(251, 191, 36);
  doc.roundedRect(14, yPos, 182, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(180, 83, 9);
  const formulaText = `Total Project Expense (${formatPdfCurrency(grandTotalExpense)}) = Materials (${formatPdfCurrency(materialTotal)}) + Worker Salaries (${formatPdfCurrency(workerTotal)}) + Other Expenses (${formatPdfCurrency(otherTotal)})`;
  doc.text(formulaText, 105, yPos + 9, { align: 'center' });

  yPos += 20;

  // -------------------------------------------------------------
  // SECTION 1: MATERIAL-WISE EXPENSE BREAKDOWN
  // -------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...secondaryColor);
  doc.text('1. Material-wise Expense Breakdown', 14, yPos);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(234, 88, 12);
  doc.text(`Total Material Expense: ${formatPdfCurrency(materialTotal)}`, 196, yPos, { align: 'right' });

  yPos += 4;

  const materialExpenses = projectExpenses.filter(e => e.category === 'Material');
  const materialRows = materialExpenses.map((m, idx) => {
    const qty = m.quantity || 1;
    const rate = m.rate || (m.amount / qty);
    const total = m.amount || (qty * rate);
    return [
      (idx + 1).toString(),
      m.materialName || m.subCategory || m.description,
      m.date,
      `${qty} ${m.unit || 'units'}`,
      formatPdfCurrency(rate),
      formatPdfCurrency(total),
      m.vendor || 'Supplier',
      m.notes || m.description || '-',
    ];
  });

  autoTable(doc, {
    startY: yPos,
    head: [['#', 'Item / Material Name', 'Date', 'Quantity', 'Rate', 'Total Amount', 'Supplier/Vendor', 'Notes']],
    body: materialRows.length > 0 ? materialRows : [['-', 'No material expenses recorded', '-', '-', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: primaryColor, textColor: [255, 255, 255], fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 2, textColor: textColor },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  yPos = (doc as any).lastAutoTable.finalY + 10;

  // -------------------------------------------------------------
  // SECTION 2: WORKER SALARIES, ADVANCES & BALANCES
  // -------------------------------------------------------------
  if (yPos > 240) {
    doc.addPage();
    yPos = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...secondaryColor);
  doc.text('2. Worker Salaries, Advances & Pending Balances', 14, yPos);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(234, 88, 12);
  doc.text(`Total Worker Expense: ${formatPdfCurrency(workerTotal)}`, 196, yPos, { align: 'right' });

  yPos += 4;

  const workerSummaryRows = projectWorkers.map((w, idx) => {
    const overview = getWorkerFinancialOverview(w.id);
    const workerExps = projectExpenses.filter(e => e.workerId === w.id || e.workerName === w.name);
    const totalPaid = workerExps.reduce((sum, e) => sum + e.amount, 0);
    const totalAdvance = workerExps.filter(e => e.subCategory === 'Advance Payment').reduce((sum, e) => sum + e.amount, 0);
    const pendingBalance = Math.max(0, (w.salaryAmount || 0) - totalPaid);

    return [
      (idx + 1).toString(),
      w.name,
      w.role,
      w.salaryType || 'Day',
      formatPdfCurrency(w.salaryAmount || w.dailyWage || 0),
      formatPdfCurrency(totalAdvance),
      formatPdfCurrency(totalPaid),
      formatPdfCurrency(pendingBalance),
    ];
  });

  autoTable(doc, {
    startY: yPos,
    head: [['#', 'Worker Name', 'Job / Role', 'Salary Type', 'Salary Rate', 'Advances Paid', 'Total Paid', 'Pending Balance']],
    body: workerSummaryRows.length > 0 ? workerSummaryRows : [['-', 'No assigned workers found', '-', '-', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: [124, 58, 237], textColor: [255, 255, 255], fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 2, textColor: textColor },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  yPos = (doc as any).lastAutoTable.finalY + 10;

  // -------------------------------------------------------------
  // SECTION 3: OTHER EXPENSES (TEA/FOOD, TRANSPORT, EQUIPMENT, MISC)
  // -------------------------------------------------------------
  if (yPos > 240) {
    doc.addPage();
    yPos = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...secondaryColor);
  doc.text('3. Other Expenses (Tea/Food, Transport, Equipment & Custom)', 14, yPos);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(234, 88, 12);
  doc.text(`Total Other Expenses: ${formatPdfCurrency(otherTotal)}`, 196, yPos, { align: 'right' });

  yPos += 4;

  const otherExpenses = projectExpenses.filter(e => e.category !== 'Material' && e.category !== 'Labor');
  const otherRows = otherExpenses.map((o, idx) => [
    (idx + 1).toString(),
    o.category,
    o.subCategory || o.category,
    o.date,
    o.description + (o.vehicleDetails ? ` (${o.vehicleDetails})` : ''),
    formatPdfCurrency(o.amount),
    o.notes || '-',
  ]);

  autoTable(doc, {
    startY: yPos,
    head: [['#', 'Category', 'Sub-Category / Item', 'Date', 'Description / Details', 'Amount', 'Notes']],
    body: otherRows.length > 0 ? otherRows : [['-', 'No other expenses logged', '-', '-', '-', '-', '-']],
    theme: 'grid',
    headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontSize: 8, fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 2, textColor: textColor },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  yPos = (doc as any).lastAutoTable.finalY + 12;

  // -------------------------------------------------------------
  // SIGN-OFF & AUTHORIZATION FOOTER
  // -------------------------------------------------------------
  if (yPos > 250) {
    doc.addPage();
    yPos = 20;
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(14, yPos, 196, yPos);
  yPos += 12;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...textColor);

  // Left Sign Box
  doc.line(20, yPos + 12, 70, yPos + 12);
  doc.text('Prepared By (Site Engineer)', 20, yPos + 16);

  // Right Sign Box
  doc.line(140, yPos + 12, 190, yPos + 12);
  doc.text('Approved By (Project Admin)', 140, yPos + 16);

  // Page Numbers Footer on every page
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`CPR Construction ERP • Confidential Financial Report • Page ${i} of ${totalPages}`, 105, 290, { align: 'center' });
  }

  // Trigger browser download
  const safeFilename = `${project.name.replace(/[^a-zA-Z0-9]/g, '_')}_Expense_Report.pdf`;
  doc.save(safeFilename);
}
