// ====================================================================
// Registrasi Perpustakaan Buku Kuliah (Multi-Semester)
// Untuk menambah buku Semester 2+, cukup buat dataset baru (mis.
// `xinGainian2.ts`) lalu daftarkan di `TEXTBOOK_LIBRARY` di bawah ini.
// ====================================================================
import type { TextbookBook } from './bookTypes';
import { XIN_GAINIAN_1_BOOK } from './xinGainian1';

const SEMESTER_2_PLACEHOLDER: TextbookBook = {
  id: 'xin_gainian_2',
  semester: 2,
  status: 'coming_soon',
  title: 'Buku Semester 2 (Siap Ditambahkan)',
  chineseTitle: '《新概念汉语·课本2》',
  subtitle: 'Slot khusus untuk buku kuliah Semester 2 mendatang — progres & daftar bab akan terpisah rapi.',
  author: 'Siap diisi saat semester 2 dimulai',
  accentColor: '#2563EB',
  totalExpectedWords: 0,
  chapters: [],
  words: [],
};

export const TEXTBOOK_LIBRARY: TextbookBook[] = [
  XIN_GAINIAN_1_BOOK,
  SEMESTER_2_PLACEHOLDER,
];

export function getTextbookById(bookId: string): TextbookBook | undefined {
  return TEXTBOOK_LIBRARY.find((b) => b.id === bookId);
}
