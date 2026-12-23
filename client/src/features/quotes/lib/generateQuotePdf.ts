/**
 * Quote PDF (jsPDF + autotable), same look as generateInvoicePdf.ts: blue header
 * band, Helvetica, striped tables, right-aligned money. Rendered from the
 * editor draft + the shared engine result, so an unsaved quote can be printed.
 * The comparison-currency columns appear only when the quote has one;
 * concise cost rows link to an explanatory appendix.
 */
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { getEngagementTypeLabel } from '@shared/engagementTypes';
import {
  QUOTE_BILLING_MODE_LABELS,
  QUOTE_DISCLAIMER,
  QUOTE_ENGAGEMENT_CATEGORY_LABELS,
  QUOTE_RATE_TYPE_LABELS,
  QUOTE_RATE_UNIT_LABELS,
  QUOTE_STATUS_LABELS,
  QUOTE_WORK_LOCATION_LABELS,
  ZERO_DECIMAL_CURRENCIES,
  describeCostLineBasis,
  describeFeeLineBasis,
  fmtFxRate,
  fmtQuoteMoney,
  printableCostLines,
  resolveQuoteBillingMode,
  type QuoteMoney,
  type QuoteResult,
  quoteCandidateName,
} from '@shared/quotes';
import { draftFx, type QuoteDraft } from '@/features/quotes/lib/quote-draft';
import { quoteMoneyInBasis, quotePresentationBasis, quotePresentationDivisor, QUOTE_PRESENTATION_LABELS, QUOTE_PRESENTATION_UNIT_LABELS } from '@/features/quotes/lib/quotePresentation';

export interface QuotePdfInput {
  draft: QuoteDraft;
  result: QuoteResult;
  countryName: string;
}

const BLUE = '#1e40af';
const LIGHT_BLUE = '#eff6ff';
const GRAY = '#6b7280';
const DARK = '#111827';

function num(n: number | null | undefined, currency: string): string {
  const digits = ZERO_DECIMAL_CURRENCIES.includes(currency) ? 0 : 2;
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number.isFinite(n ?? NaN) ? (n as number) : 0);
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Builds the document. `downloadQuotePdf` saves it; `quotePdfBlob` hands the bytes to the send request. */
export function buildQuotePdf({ draft, result, countryName }: QuotePdfInput): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const PAGE_W = doc.internal.pageSize.getWidth();
  const PAGE_H = doc.internal.pageSize.getHeight();
  const currency = draft.currency || 'USD';
  const cmp = result.comparisonCurrency;
  const fx = draftFx(draft);
  const number = draft.quoteNumber ?? 'Draft quote';
  const t = result.totals;
  const inclusive = result.inclusive;
  const unit = QUOTE_RATE_UNIT_LABELS[draft.rateType];
  const presentationBasis = quotePresentationBasis(draft.presentationBasis ?? 'monthly');
  const presentationLabel = QUOTE_PRESENTATION_LABELS[presentationBasis];
  const presentationUnit = QUOTE_PRESENTATION_UNIT_LABELS[presentationBasis];
  const divisor = quotePresentationDivisor(presentationBasis, {
    hoursPerWeek: Number(draft.hoursPerWeek),
    daysPerWeek: Number(draft.daysPerWeek),
    weeksPerYear: Number(draft.weeksPerYear),
  });
  const inPresentation = (amount: QuoteMoney) => quoteMoneyInBasis(amount, divisor);
  const formatPresentation = (amount: QuoteMoney, code: string): string => {
    const converted = inPresentation(amount);
    return converted ? num(converted.local, code) : '—';
  };

  // Header band
  doc.setFillColor(BLUE);
  doc.rect(0, 0, PAGE_W, 40, 'F');
  doc.setTextColor('#ffffff');
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('SDP Global Pay', 14, 16);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Cost quote', 14, 24);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Quote: ${number}`, PAGE_W - 14, 16, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Status: ${QUOTE_STATUS_LABELS[draft.status].toUpperCase()}`, PAGE_W - 14, 24, { align: 'right' });

  let y = 52;
  doc.setTextColor(DARK);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(doc.splitTextToSize(draft.title || 'Untitled quote', PAGE_W - 28)[0] ?? '', 14, y);
  y += 9;

  const billingMode = resolveQuoteBillingMode(draft.isForClient, draft.sdpIsBillingAgent);
  const rateText = fmtQuoteMoney(Number(draft.rate) || 0, currency);
  const payBasis =
    draft.rateType === 'annual'
      ? `${inclusive ? 'All-inclusive annual amount' : QUOTE_RATE_TYPE_LABELS.annual} ${rateText}`
      : `${inclusive ? 'All-inclusive ' : ''}${rateText} ${unit} · ${
          draft.rateType === 'hourly' ? `${draft.hoursPerWeek || 0} h/week` : `${draft.daysPerWeek || 0} days/week`
        } · ${draft.weeksPerYear || 0} weeks/year`;
  const comparisonText =
    cmp && fx.localPerComparison
      ? `${fmtFxRate(fx.localPerComparison, currency, cmp)} (${draft.fxRateSource}${draft.fxRateAsOf ? `, ${fmtDate(draft.fxRateAsOf)}` : ''})`
      : 'none';
  const meta: Array<[string, string]> = [
    ['Prepared for', draft.clientName || '—'],
    ...(quoteCandidateName(draft) ? ([['Candidate', quoteCandidateName(draft) as string]] as Array<[string, string]>) : []),
    ['Valid until', fmtDate(draft.validUntil || null)],
    ['Country', `${countryName}${draft.jurisdiction ? ` · ${draft.jurisdiction}` : ''}`],
    ['Currency', `${currency} · comparison ${comparisonText}`],
    ['Engagement', `${QUOTE_ENGAGEMENT_CATEGORY_LABELS[draft.engagementCategory]} · ${getEngagementTypeLabel(draft.employmentType)}`],
    ['Work', QUOTE_WORK_LOCATION_LABELS[draft.isForClient ? 'host_client' : 'internal']],
    ['Billing', QUOTE_BILLING_MODE_LABELS[billingMode]],
    ['Pay basis', payBasis],
    ['Presentation', `${presentationLabel} ${presentationUnit}`],
  ];
  const colW = (PAGE_W - 28) / 2;
  doc.setFontSize(9);
  meta.forEach((row, i) => {
    const col = i % 2;
    if (col === 0 && i > 0) y += 6;
    const x = 14 + col * colW;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(GRAY);
    doc.text(row[0], x, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(DARK);
    doc.text(doc.splitTextToSize(row[1], colW - 26)[0] ?? '', x + 24, y);
  });
  y += 12;

  const rightAlignMoney = (fromColumn: number) => (data: any) => {
    if (data.column.index >= fromColumn) data.cell.styles.halign = 'right';
  };
  const tableBase = {
    theme: 'striped' as const,
    styles: { fontSize: 8, cellPadding: 2, textColor: DARK },
    headStyles: { fillColor: BLUE, textColor: '#ffffff', fontSize: 8 },
    footStyles: { fillColor: LIGHT_BLUE, textColor: DARK, fontStyle: 'bold' as const, fontSize: 8 },
    margin: { left: 14, right: 14 },
  };
  /** Every row uses the selected client-facing presentation basis. */
  const moneyCells = (annual: QuoteMoney): string[] =>
    cmp
      ? [formatPresentation(annual, currency), inPresentation(annual)?.comparison == null ? '—' : num(inPresentation(annual)!.comparison, cmp)]
      : [formatPresentation(annual, currency)];
  const moneyHead = cmp ? [`${presentationLabel} ${currency}`, `${presentationLabel} ${cmp}`] : [`${presentationLabel} ${currency}`];
  const pair = (annual: number, comparison: number | null | undefined) =>
    moneyCells({ local: annual, comparison: comparison ?? null });

  // Table 1 — pay and statutory costs
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(DARK);
  doc.text('Pay and statutory / employer costs', 14, y);
  y += 3;
  const payRows: any[][] = inclusive
    ? [
        [{ content: 'All-inclusive pay', styles: { fontStyle: 'bold' } }, `${payBasis} · includes the costs below`, ...moneyCells(inclusive.annualTotal)],
        ['Gross pay to worker (derived)', draft.rateType !== 'annual' ? `≈ ${fmtQuoteMoney(inclusive.derivedRate.local, currency)} ${unit}` : 'After the statutory and employer costs', ...moneyCells(result.annualPay)],
      ]
    : [['Gross pay', payBasis, ...moneyCells(result.annualPay)]];
  const costLineNames = new Map<string, string>();
  result.costLines.forEach((line) => {
    const name = line.name || 'Untitled item';
    costLineNames.set(line.id, name);
    if (line.sourceId) costLineNames.set(line.sourceId, name);
  });
  const costRows = printableCostLines(result.costLines).map((l) => [
    l.name || 'Untitled item',
    describeCostLineBasis(l, currency),
    ...moneyCells(l.annual),
  ]);
  autoTable(doc, {
    ...tableBase,
    startY: y,
    head: [['Item', 'Basis', ...moneyHead]],
    body: [...payRows, ...costRows],
    foot: [[
      'Total employer cost',
      inclusive ? `= the all-inclusive pay · on-costs ${t.onCostPct}% of gross pay` : `On-costs ${t.onCostPct}% of pay`,
      ...pair(t.local.annual.employerCost, t.comparison?.annual.employerCost),
    ]],
    columnStyles: cmp ? { 0: { cellWidth: 58 }, 1: { cellWidth: 36 } } : { 0: { cellWidth: 76 }, 1: { cellWidth: 46 } },
    didParseCell: rightAlignMoney(2),
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // Table 2 — SDP fees
  if (y > PAGE_H - 60) { doc.addPage(); y = 20; }
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(DARK);
  doc.text('SDP fees', 14, y);
  y += 3;
  const fixedFeeRate = currency !== 'USD' && fx.localPerUsd ? ` · at ${fmtFxRate(fx.localPerUsd, currency, 'USD')}` : '';
  const feeRows = result.feeLines
    .filter((l) => l.applies)
    .map((l) => [
      l.description || 'Untitled fee',
      `${describeFeeLineBasis(l, !!inclusive)}${l.lineType === 'fixed_amount' ? fixedFeeRate : ''}${l.calculationBasis === 'selected_costs' && l.basisCostIds?.length ? ` (${l.basisCostIds.map(id => costLineNames.get(id) ?? id).join(', ')})` : ''}`,
      draft.isForClient && l.paidBy === 'host_client' ? 'Host client' : 'Business',
      ...moneyCells(l.annual),
    ]);
  const feeCols = 3 + moneyHead.length;
  autoTable(doc, {
    ...tableBase,
    startY: y,
    head: [['Fee', 'Basis', 'Paid by', ...moneyHead]],
    body: feeRows.length ? feeRows : [[{ content: 'No SDP fees on this quote.', colSpan: feeCols, styles: { textColor: GRAY } }]],
    foot: [[
      'Total SDP fees',
      '',
      '',
      ...pair(t.local.annual.fees, t.comparison?.annual.fees),
    ]],
    // Keep the money columns aligned between tables where space permits.
    columnStyles: cmp ? { 0: { cellWidth: 40 }, 1: { cellWidth: 34 }, 2: { cellWidth: 20 } } : { 0: { cellWidth: 56 }, 1: { cellWidth: 44 }, 2: { cellWidth: 22 } },
    didParseCell: rightAlignMoney(3),
  });
  y = (doc as any).lastAutoTable.finalY + 10;

  // Totals block
  if (y > PAGE_H - 70) { doc.addPage(); y = 20; }
  const cmpText = (n: number | null | undefined) => (cmp && n != null ? fmtQuoteMoney(n, cmp) : '');
  const cmpPresentationText = (n: number | null | undefined) => {
    if (!cmp || n == null || divisor == null) return '';
    return fmtQuoteMoney(n / divisor, cmp);
  };
  const selectedLocal = (n: number) => divisor == null ? '—' : fmtQuoteMoney(n / divisor, currency);
  const totalsLines: Array<[string, string, string, boolean]> = [
    [`Total employer cost ${presentationUnit}`, selectedLocal(t.local.annual.employerCost), cmpPresentationText(t.comparison?.annual.employerCost), false],
    [`SDP fees ${presentationUnit}`, selectedLocal(t.local.annual.fees), cmpPresentationText(t.comparison?.annual.fees), false],
    [`Total quote ${presentationUnit}`, selectedLocal(t.local.annual.total), cmpPresentationText(t.comparison?.annual.total), true],
    ['Total quote per year (reference)', fmtQuoteMoney(t.local.annual.total, currency), cmpText(t.comparison?.annual.total), false],
    ['Total quote per month (reference)', fmtQuoteMoney(t.local.monthly.total, currency), cmpText(t.comparison?.monthly.total), false],
  ];
  // Three columns (label, local amount, comparison amount) laid out right-to-left
  // from the measured text, so a long label or a large amount can never run into
  // its neighbour. Fixed x offsets overlapped as soon as a quote had a comparison
  // currency: the label and the local amount then shared 59 mm.
  const rightX = PAGE_W - 14;
  const TOTALS_GAP = 8;
  const useMainStyle = (bold: boolean) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9);
  };
  const useComparisonStyle = (bold: boolean) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9 : 8);
  };
  let labelW = 0;
  let localW = 0;
  let comparisonW = 0;
  totalsLines.forEach(([label, local, comparison, bold]) => {
    useMainStyle(bold);
    labelW = Math.max(labelW, doc.getTextWidth(label));
    localW = Math.max(localW, doc.getTextWidth(local));
    if (comparison) {
      useComparisonStyle(bold);
      comparisonW = Math.max(comparisonW, doc.getTextWidth(comparison));
    }
  });
  const localRightX = comparisonW > 0 ? rightX - comparisonW - TOTALS_GAP : rightX;
  // Never further right than the old position (a quote with room to spare looks
  // as it did), never left of the page margin.
  const labelX = Math.max(14, Math.min(rightX - 95, localRightX - localW - TOTALS_GAP - labelW));
  totalsLines.forEach(([label, local, comparison, bold]) => {
    useMainStyle(bold);
    doc.setTextColor(bold ? BLUE : DARK);
    doc.text(label, labelX, y);
    doc.text(local, localRightX, y, { align: 'right' });
    if (comparison) {
      useComparisonStyle(bold);
      doc.setTextColor(GRAY);
      doc.text(comparison, rightX, y, { align: 'right' });
    }
    y += bold ? 7 : 6;
  });
  y += 4;

  const explainedCostLines = printableCostLines(result.costLines);
  if (explainedCostLines.length) {
    if (y > PAGE_H - 34) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(DARK);
    doc.text('Cost item explanations', 14, y);
    y += 6;
    for (const line of explainedCostLines) {
      const dependencies = line.basisCostIds?.map((id) => costLineNames.get(id) ?? id) ?? [];
      const title = line.name || 'Untitled item';
      const titleLines: string[] = doc.splitTextToSize(title, PAGE_W - 28);
      const details = [
        `Basis: ${describeCostLineBasis(line, currency)}`,
        ...(dependencies.length ? [`Selected cost items: ${dependencies.join(', ')}`] : []),
        ...(line.calcType !== 'flat' && Number.isFinite(line.effectiveBase) ? [`Effective annual base: ${fmtQuoteMoney(line.effectiveBase, currency)}`] : []),
        ...(line.description?.trim() ? [`Description: ${line.description.trim()}`] : []),
      ];
      const detailLines = details.flatMap((detail) => doc.splitTextToSize(detail, PAGE_W - 34) as string[]);
      const blockHeight = titleLines.length * 4 + detailLines.length * 4 + 4;
      if (y + blockHeight > PAGE_H - 18) { doc.addPage(); y = 20; }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(DARK);
      doc.text(titleLines, 14, y);
      y += titleLines.length * 4;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(GRAY);
      doc.text(detailLines, 18, y);
      y += detailLines.length * 4 + 4;
    }
  }

  // Notes
  if (draft.notes.trim()) {
    const lines: string[] = doc.splitTextToSize(draft.notes.trim(), PAGE_W - 28);
    if (y + lines.length * 4.5 + 12 > PAGE_H - 25) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(DARK);
    doc.text('Notes', 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 6;
  }

  // Disclaimer
  const disclaimer: string[] = doc.splitTextToSize(QUOTE_DISCLAIMER, PAGE_W - 28);
  if (y + disclaimer.length * 4 > PAGE_H - 25) { doc.addPage(); y = 20; }
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(GRAY);
  doc.text(disclaimer, 14, y);

  // Footer on every page
  const pages = doc.getNumberOfPages();
  const generated = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(GRAY);
    doc.text(`${number} · generated ${generated}`, 14, PAGE_H - 10);
    doc.text(`Page ${p} of ${pages}`, PAGE_W - 14, PAGE_H - 10, { align: 'right' });
  }

  const safe = (draft.quoteNumber ?? 'draft').replace(/[^A-Za-z0-9-]/g, '-');
  return { doc, filename: `Quote-${safe}.pdf` };
}

export function downloadQuotePdf(input: QuotePdfInput): void {
  const { doc, filename } = buildQuotePdf(input);
  doc.save(filename);
}

/** The PDF bytes as an `application/pdf` Blob: the raw body of `POST /api/quotes/:id/send`. */
export function quotePdfBlob(input: QuotePdfInput): Blob {
  return buildQuotePdf(input).doc.output('blob');
}
