import { readBrokerFile } from './broker.js';
import { pdfLines } from './pdf.js';
import { parseForm16 } from './form16.js';
import { parseAis } from './ais.js';

export const MAX_FILE = 25 * 1024 * 1024;

export async function readFile(file, password) {
  if (file.size > MAX_FILE) throw new Error('This file is larger than 25 MB.');
  const buffer = await file.arrayBuffer();
  const head = new TextDecoder('latin1').decode(buffer.slice(0, 8));
  if (head.startsWith('%PDF')) {
    const { lines, pictures } = await pdfLines(buffer, password);
    if (lines.join('').length < 40) throw new Error('This PDF is a picture, so it has no text to read. Please type the figures in.');
    const text = lines.join('\n');
    const read = /annual information statement/i.test(text) && !/form\s*no\.?\s*16\b/i.test(text) ? parseAis(lines) : parseForm16(lines) || parseAis(lines);
    if (!read) throw Object.assign(new Error('This PDF was not recognised as a Form 16 or an AIS.'), { lines });
    if (pictures.length) (read.warnings ??= []).unshift(`${pictures.length > 1 ? 'Pages' : 'Page'} ${pictures.join(', ')} ${pictures.length > 1 ? 'have' : 'has'} only a picture and no text, so any figures there could not be read. Type them in.`);
    return { ...read, lines };
  }
  if (head.startsWith('\xD0\xCF')) throw new Error('This is an old .xls file or a locked workbook. Save it as .xlsx or .csv and try again.');
  if (head.startsWith('PK') || /\.(csv|txt|tsv)$/i.test(file.name)) {
    const read = await readBrokerFile(head.startsWith('PK') ? 'file.xlsx' : 'file.csv', buffer);
    read.trades.forEach((t) => { t.from = file.name; });
    if (!read.tables) throw new Error('No table of sales was found. It needs columns for purchase date, sale date, buy value and sell value.');
    return { kind: 'broker', ...read };
  }
  throw new Error('This file type is not supported. Use PDF, XLSX or CSV.');
}
