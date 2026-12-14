import type { ChineseWord } from '@/services/chinese/dataset/types';

/**
 * Utilitas ekspor daftar kosakata baru per tanggal (Program Harian):
 *  - Salin Teks Siap-AI (Markdown/list lengkap dengan Pinyin, arti, & contoh kalimat)
 *  - Unduh .TXT & .CSV (UTF-8 BOM, siap impor ke Anki / Quizlet / Excel)
 *  - Unduh Gambar Poster PNG resolusi tinggi via HTML5 Canvas (bebas isu CSS oklch/CORS)
 */

export function formatDailyVocabText(
  dateISO: string,
  dateLabel: string,
  words: ChineseWord[]
): string {
  const lines: string[] = [
    `Daftar Kosakata Baru Mandarin — ${dateLabel} (${dateISO})`,
    `Total: ${words.length} kata baru`,
    '----------------------------------------',
  ];

  words.forEach((w, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    lines.push(`${num}. ${w.hanzi} (${w.pinyin}) — ${w.meanings.join(', ')} [HSK ${w.hskLevel}]`);
    const ex = w.exampleSentences?.[0];
    if (ex) {
      lines.push(`    Contoh: ${ex.hanzi} (${ex.pinyin}) — "${ex.meaning}"`);
    }
  });

  return lines.join('\n');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadDailyVocabText(
  dateISO: string,
  dateLabel: string,
  words: ChineseWord[]
): void {
  const text = formatDailyVocabText(dateISO, dateLabel, words);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, `kosakata-mandarin-${dateISO}.txt`);
}

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function downloadDailyVocabCsv(dateISO: string, words: ChineseWord[]): void {
  const header = ['Hanzi', 'Pinyin', 'Arti', 'HSK', 'Contoh Kalimat', 'Pinyin Kalimat', 'Arti Kalimat'];
  const rows = words.map((w) => {
    const ex = w.exampleSentences?.[0];
    return [
      w.hanzi,
      w.pinyin,
      w.meanings.join('; '),
      `HSK ${w.hskLevel}`,
      ex?.hanzi || '',
      ex?.pinyin || '',
      ex?.meaning || '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  // Tambahkan UTF-8 BOM (\uFEFF) agar Excel / Anki membaca Hanzi & nada Pinyin tanpa karakter rusak
  const csv = '\uFEFF' + [header.join(','), ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, `kosakata-mandarin-${dateISO}.csv`);
}

// ── Canvas PNG Poster Renderer ───────────────────────────────────────────────

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // Potong dengan elipsis jika masih melebihi lebar
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 3 && ctx.measureText(last + '…').width > maxWidth) {
      last = last.slice(0, -1);
    }
    if (lines.join(' ').length < text.length) {
      lines[maxLines - 1] = last.replace(/[,\s]+$/, '') + '…';
    }
  }
  return lines;
}

/**
 * Render gambar daftar kosakata harian beresolusi tinggi (PNG 2x) menggunakan
 * HTML5 Canvas murni: tajam di galeri HP & sangat jelas untuk dibaca AI/OCR.
 */
export async function downloadDailyVocabImage(
  dateISO: string,
  dateLabel: string,
  words: ChineseWord[]
): Promise<void> {
  if (words.length === 0) return;

  // Tunggu font web (Noto Serif SC / Plus Jakarta Sans) bila tersedia
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);
    }
  } catch {
    /* abaikan */
  }

  const cols = words.length <= 5 ? 1 : 2;
  const rows = Math.ceil(words.length / cols);

  const width = cols === 1 ? 760 : 1240;
  const padX = 48;
  const headerH = 148;
  const footerH = 64;
  const gapX = 20;
  const gapY = 16;
  const cardH = 112;
  const cardW = (width - padX * 2 - gapX * (cols - 1)) / cols;
  const height = headerH + rows * cardH + Math.max(0, rows - 1) * gapY + footerH + 36;

  // Scale 2x untuk ketajaman Retina, namun jaga agar tinggi kanvas aman (< 14000px)
  const scale = height > 5500 ? 1 : 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);

  // Latar belakang warm editorial ivory (kontras tinggi untuk mata & AI/OCR)
  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(0, 0, width, height);

  // Header strip atas (aksen crimson Hanzi Quest)
  ctx.fillStyle = '#BE123C';
  ctx.fillRect(0, 0, width, 10);

  // Lencana cap stempel "字"
  roundRect(ctx, padX, 34, 58, 58, 14);
  ctx.fillStyle = '#BE123C';
  ctx.fill();
  ctx.fillStyle = '#FFFDF9';
  ctx.font = '900 32px "Noto Serif SC", "Microsoft YaHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('字', padX + 29, 64);

  // Judul & tanggal
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#18181B';
  ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Kosakata Baru · ${dateLabel}`, padX + 76, 62);

  const levels = Array.from(new Set(words.map((w) => w.hskLevel))).sort((a, b) => a - b);
  const levelStr = levels.map((l) => `HSK ${l}`).join(', ');
  ctx.fillStyle = '#52525B';
  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Tanggal ${dateISO}  •  ${words.length} kata baru  •  ${levelStr}`, padX + 76, 88);

  // Garis pemisah header
  ctx.strokeStyle = '#E4DFD5';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 118);
  ctx.lineTo(width - padX, 118);
  ctx.stroke();

  // Render kartu tiap kosakata
  const startY = headerH;
  words.forEach((word, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    // Card box
    roundRect(ctx, x, y, cardW, cardH, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E5DFD4';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Nomor urut kecil
    roundRect(ctx, x + 16, y + 16, 30, 24, 7);
    ctx.fillStyle = '#F4F1EA';
    ctx.fill();
    ctx.fillStyle = '#71717A';
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1).padStart(2, '0'), x + 31, y + 28);

    // Badge HSK kanan atas
    const badgeW = 54;
    roundRect(ctx, x + cardW - badgeW - 16, y + 16, badgeW, 24, 7);
    ctx.fillStyle = '#FEF2F2';
    ctx.fill();
    ctx.fillStyle = '#BE123C';
    ctx.font = '800 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`HSK ${word.hskLevel}`, x + cardW - badgeW / 2 - 16, y + 28);

    // Hanzi besar + Pinyin
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#18181B';
    ctx.font = '800 32px "Noto Serif SC", "Microsoft YaHei", "PingFang SC", serif';
    const hanziX = x + 58;
    const hanziY = y + 50;
    ctx.fillText(word.hanzi, hanziX, hanziY);

    const hanziW = ctx.measureText(word.hanzi).width;
    ctx.fillStyle = '#2563EB';
    ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(word.pinyin, hanziX + hanziW + 14, hanziY - 3);

    // Arti Bahasa Indonesia (wrap maks 2 baris)
    ctx.fillStyle = '#3F3F46';
    ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
    const meaningLines = wrapTextLines(ctx, word.meanings.join(', '), cardW - 76, 2);
    meaningLines.forEach((line, li) => {
      ctx.fillText(line, hanziX, y + 77 + li * 20);
    });
  });

  // Footer
  ctx.fillStyle = '#71717A';
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `Hanzi Quest · Program Harian Mandarin  •  ${dateISO} (${words.length} kata)`,
    width / 2,
    height - footerH / 2
  );

  // Ekspor ke Blob PNG & unduh
  await new Promise<void>((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          triggerBlobDownload(blob, `kosakata-mandarin-${dateISO}.png`);
        }
        resolve();
      },
      'image/png',
      1.0
    );
  });
}
