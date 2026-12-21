import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Clock,
  Layers,
  Library,
  PlusCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { TEXTBOOK_LIBRARY, getTextbookById } from '@/services/chinese/books/bookRegistry';
import {
  TextbookProgressState,
  getWordMastery,
  loadTextbookProgress,
} from '@/services/chinese/books/bookProgress';
import { TextbookStudyView } from './TextbookStudyView';

export function TextbookHubView() {
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [progress, setProgress] = useState<TextbookProgressState>({ books: {}, updatedAt: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    loadTextbookProgress().then((st) => {
      if (!alive) return;
      setProgress(st);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const activeBook = selectedBookId ? getTextbookById(selectedBookId) : null;

  if (activeBook && activeBook.status === 'available') {
    return (
      <TextbookStudyView
        book={activeBook}
        progress={progress}
        onProgressChange={setProgress}
        onBack={() => setSelectedBookId(null)}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Perpustakaan Buku Kuliah */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-[#C0392B] dark:text-[#FB7185] flex items-center justify-center">
              <Library className="w-4 h-4" />
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100">
              Buku Kuliah & Flashcard Semester
            </h3>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-2xl leading-relaxed">
            Modul hafalan khusus kosakata buku teks kuliah per bab —{' '}
            <strong>terpisah total dari Program Harian HSK</strong> sehingga kamu bisa bebas
            menandai kata yang sudah hafal dan melatih sisanya tanpa mengganggu jadwal SRS harian.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-xs text-zinc-400">Memuat rak buku kuliah…</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TEXTBOOK_LIBRARY.map((book) => {
            const isAvailable = book.status === 'available';
            let known = 0;
            let review = 0;
            for (const w of book.words) {
              const st = getWordMastery(progress, book.id, w.id);
              if (st === 'known') known++;
              else if (st === 'review') review++;
            }
            const total = book.words.length;
            const pct = total > 0 ? Math.round((known / total) * 100) : 0;

            if (!isAvailable) {
              return (
                <Card
                  key={book.id}
                  className="bg-zinc-50/70 dark:bg-zinc-900/40 border-2 border-dashed border-zinc-200 dark:border-zinc-800 shadow-none"
                >
                  <CardContent className="p-5 h-full flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900/60">
                          Semester {book.semester}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-400">
                          <Clock className="w-3.5 h-3.5" /> Segera Hadir
                        </span>
                      </div>

                      <div>
                        <p className="font-serif text-sm font-bold text-zinc-400 dark:text-zinc-500">
                          {book.chineseTitle}
                        </p>
                        <h4 className="text-base font-extrabold text-zinc-700 dark:text-zinc-300 mt-0.5">
                          {book.title}
                        </h4>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                          {book.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center gap-2 text-[11px] font-semibold text-zinc-400">
                      <PlusCircle className="w-4 h-4 shrink-0" />
                      <span>Tinggal unggah daftar kosakata buku Semester 2 kapan saja — langsung siap pakai.</span>
                    </div>
                  </CardContent>
                </Card>
              );
            }

            return (
              <Card
                key={book.id}
                className="bg-white dark:bg-zinc-900 border-zinc-200/90 dark:border-zinc-800 hover:border-[#E11D48]/60 shadow-xs transition-all group"
              >
                <CardContent className="p-5 flex flex-col justify-between gap-4 h-full">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 dark:bg-rose-950/60 text-[#C0392B] dark:text-[#FB7185] border border-rose-200 dark:border-rose-900/60">
                        Semester {book.semester} · Aktif
                      </span>
                      <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
                        <BookMarked className="w-3.5 h-3.5 text-[#E11D48]" />
                        {book.chapters.length} Bab · {total} Kata
                      </span>
                    </div>

                    <div>
                      <p className="font-serif text-sm font-bold text-[#C0392B] dark:text-[#FB7185]">
                        {book.chineseTitle}
                      </p>
                      <h4 className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mt-0.5">
                        {book.title}
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {book.subtitle}
                      </p>
                      <p className="text-[11px] text-zinc-400 mt-1">{book.author}</p>
                    </div>

                    {/* Progress bar buku */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          {known} / {total} Sudah Hafal
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400">{pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${total ? (known / total) * 100 : 0}%` }}
                        />
                        <div
                          className="h-full bg-amber-400 transition-all"
                          style={{ width: `${total ? (review / total) * 100 : 0}%` }}
                        />
                      </div>
                      {review > 0 && (
                        <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          {review} kata ditandai perlu latihan
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedBookId(book.id)}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-transform active:scale-[0.99]"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Buka Buku, Daftar Bab & Flashcard</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
