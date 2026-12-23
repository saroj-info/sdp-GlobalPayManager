/** Emails a report as an attachment. */
import { sendEmail } from "./sender";
import { getReportEmailTemplate } from "./templates/reports";

export async function sendReportEmail(options: {
  to: string[];
  subject?: string;
  message?: string;
  reportData: any[];
  reportType: string;
  format: string;
}): Promise<boolean> {
  const template = getReportEmailTemplate(options.message, options.reportType, options.format);
  
  // Generate the report file content
  let attachmentContent: Buffer;
  let filename: string;
  let contentType: string;
  
  if (options.format === 'xlsx') {
    const XLSX = await import('xlsx');
    const worksheet = XLSX.utils.json_to_sheet(options.reportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, options.reportType);
    
    attachmentContent = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    filename = `${options.reportType}-report.xlsx`;
    contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  } else if (options.format === 'pdf') {
    // For PDF, we'll use pdfkit which is Node.js compatible
    const { default: PDFDocument } = await import('pdfkit');
    
    const doc = new PDFDocument();
    const chunks: Buffer[] = [];
    
    // Capture PDF content in memory
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    
    // Create PDF content
    doc.fontSize(20);
    doc.text(`${options.reportType.toUpperCase()} Report`, 50, 50);
    doc.moveDown();
    
    if (options.reportData.length > 0) {
      doc.fontSize(12);
      
      // Add table headers
      const columns = Object.keys(options.reportData[0]);
      let currentY = doc.y + 20;
      
      // Simple table implementation
      columns.forEach((col, i) => {
        doc.text(col, 50 + (i * 100), currentY, { width: 100 });
      });
      
      currentY += 20;
      
      // Add data rows (limit to prevent oversized PDFs)
      const maxRows = Math.min(options.reportData.length, 50);
      for (let row = 0; row < maxRows; row++) {
        const rowData = options.reportData[row];
        columns.forEach((col, i) => {
          const value = rowData[col] || '';
          doc.text(String(value).substring(0, 15), 50 + (i * 100), currentY, { width: 100 });
        });
        currentY += 15;
        
        // Add new page if needed
        if (currentY > 700) {
          doc.addPage();
          currentY = 50;
        }
      }
      
      if (options.reportData.length > maxRows) {
        doc.text(`... and ${options.reportData.length - maxRows} more rows`, 50, currentY);
      }
    }
    
    // End the document and wait for completion
    await new Promise<void>((resolve) => {
      doc.on('end', resolve);
      doc.end();
    });
    
    attachmentContent = Buffer.concat(chunks);
    filename = `${options.reportType}-report.pdf`;
    contentType = 'application/pdf';
  } else {
    throw new Error(`Unsupported format: ${options.format}`);
  }
  
  return sendEmail({
    to: options.to,
    subject: options.subject || template.subject,
    html: template.html,
    text: template.text,
    attachments: [{
      filename,
      content: attachmentContent,
      contentType,
    }],
  });
}
