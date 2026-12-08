// Builds a tiny but valid PDF for tests, so no binary fixture has to live in the repo.
// Each string is one page; an empty string makes a blank page, which looks to a reader exactly
// like a scanned page (a page with nothing but, in real life, a picture).
export function makePdf(pages: string[]): Buffer {
  const objects: string[] = [];
  // Object numbers: 1 catalog, 2 page tree, 3 font, then a (page, content) pair per page.
  const pageObj = (i: number) => 4 + i * 2;
  const contentObj = (i: number) => 5 + i * 2;
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pages
    .map((_, i) => `${pageObj(i)} 0 R`)
    .join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((text, i) => {
    // One line of the string per line on the page (T* moves down one line). A line wider than the
    // page is cut off at the page edge by the reader, like in a real PDF, so long text needs "\n".
    const shows = text
      .split('\n')
      .map((line) => `(${line.replace(/([\\()])/g, '\\$1')}) Tj`)
      .join(' T* ');
    const stream = text ? `BT /F1 12 Tf 14 TL 72 720 Td ${shows} ET` : '';
    objects[pageObj(i)] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObj(i)} 0 R >>`;
    objects[contentObj(i)] =
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let n = 1; n < objects.length; n++) {
    offsets[n] = out.length;
    out += `${n} 0 obj\n${objects[n]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let n = 1; n < objects.length; n++) {
    out += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
