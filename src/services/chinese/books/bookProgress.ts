// ====================================================================
// Penyimpanan Progres Buku Kuliah (TERPISAH total dari Program Harian)
// - Terisolasi per akun via suffix `__${uid}` di `app_metadata` SQLite
// - Disinkronkan ke Supabase `student_quest_meta.__textbook_progress_v1`
//   agar progres hafalan buku sinkron antara Laptop & HP.
// ====================================================================
import { executeSql, selectSql, flushWebDbSnapshot } from '@/db/client';
import { getActiveUserId } from '@/services/auth/classAuthService';
import { supabase } from '@/services/sync/supabaseClient';
import type { TextbookWordMastery } from './bookTypes';

export interface TextbookProgressState {
  /** bookId -> wordId -> 'known' | 'review' (yang tidak ada = 'new') */
  books: Record<string, Record<string, Exclude<TextbookWordMastery, 'new'>>>;
  updatedAt: number;
}

const LOCAL_META_KEY = 'textbook_progress_v1';
const CLOUD_NOTES_KEY = '__textbook_progress_v1';

const pulledForUser = new Set<string>();
let cloudPushTimer: ReturnType<typeof setTimeout> | null = null;

function scopedMetaKey(userId: string): string {
  return `${LOCAL_META_KEY}__${userId}`;
}

function emptyState(): TextbookProgressState {
  return { books: {}, updatedAt: 0 };
}

async function readLocalState(userId: string): Promise<TextbookProgressState> {
  try {
    const rows = await selectSql<{ value: string }>(
      `SELECT value FROM app_metadata WHERE key = ? LIMIT 1;`,
      [scopedMetaKey(userId)]
    );
    if (!rows || rows.length === 0) return emptyState();
    const parsed = JSON.parse(rows[0].value) as Partial<TextbookProgressState>;
    return {
      books: parsed.books && typeof parsed.books === 'object' ? parsed.books : {},
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return emptyState();
  }
}

async function writeLocalState(userId: string, state: TextbookProgressState): Promise<void> {
  const now = new Date().toISOString();
  const key = scopedMetaKey(userId);
  const json = JSON.stringify(state);
  const existing = await selectSql<{ key: string }>(
    `SELECT key FROM app_metadata WHERE key = ? LIMIT 1;`,
    [key]
  );
  if (existing && existing.length > 0) {
    await executeSql(`UPDATE app_metadata SET value = ?, updated_at = ? WHERE key = ?;`, [
      json,
      now,
      key,
    ]);
  } else {
    await executeSql(
      `INSERT INTO app_metadata (key, value, created_at, updated_at) VALUES (?, ?, ?, ?);`,
      [key, json, now, now]
    );
  }
  await flushWebDbSnapshot();
}

function scheduleCloudPush(userId: string, state: TextbookProgressState): void {
  if (!supabase || userId === 'usr_guest') return;
  if (cloudPushTimer) clearTimeout(cloudPushTimer);
  cloudPushTimer = setTimeout(async () => {
    cloudPushTimer = null;
    try {
      const { data } = await supabase!
        .from('student_quest_meta')
        .select('mnemonic_notes')
        .eq('user_id', userId)
        .maybeSingle();
      const notes: Record<string, any> = { ...(data?.mnemonic_notes || {}) };
      notes[CLOUD_NOTES_KEY] = state;
      await supabase!.from('student_quest_meta').upsert({
        user_id: userId,
        mnemonic_notes: notes,
        updated_at: Date.now(),
      });
    } catch {}
  }, 1200);
}

export async function loadTextbookProgress(forceCloud = false): Promise<TextbookProgressState> {
  const userId = getActiveUserId();
  let local = await readLocalState(userId);

  if (supabase && userId !== 'usr_guest' && (forceCloud || !pulledForUser.has(userId))) {
    pulledForUser.add(userId);
    try {
      const { data } = await supabase
        .from('student_quest_meta')
        .select('mnemonic_notes')
        .eq('user_id', userId)
        .maybeSingle();
      const cloud = data?.mnemonic_notes?.[CLOUD_NOTES_KEY] as Partial<TextbookProgressState> | undefined;
      if (cloud && typeof cloud.updatedAt === 'number' && cloud.updatedAt > local.updatedAt) {
        local = {
          books: cloud.books && typeof cloud.books === 'object' ? cloud.books : {},
          updatedAt: cloud.updatedAt,
        };
        await writeLocalState(userId, local);
      }
    } catch {}
  }

  return local;
}

export function getWordMastery(
  state: TextbookProgressState,
  bookId: string,
  wordId: string
): TextbookWordMastery {
  return state.books[bookId]?.[wordId] || 'new';
}

export async function setTextbookWordStatus(
  bookId: string,
  wordId: string,
  status: TextbookWordMastery
): Promise<TextbookProgressState> {
  const userId = getActiveUserId();
  const state = await readLocalState(userId);
  const nextBook = { ...(state.books[bookId] || {}) };
  if (status === 'new') {
    delete nextBook[wordId];
  } else {
    nextBook[wordId] = status;
  }
  const next: TextbookProgressState = {
    books: { ...state.books, [bookId]: nextBook },
    updatedAt: Date.now(),
  };
  await writeLocalState(userId, next);
  scheduleCloudPush(userId, next);
  return next;
}

export async function bulkSetTextbookWordStatus(
  bookId: string,
  wordIds: string[],
  status: TextbookWordMastery
): Promise<TextbookProgressState> {
  const userId = getActiveUserId();
  const state = await readLocalState(userId);
  const nextBook = { ...(state.books[bookId] || {}) };
  for (const wid of wordIds) {
    if (status === 'new') {
      delete nextBook[wid];
    } else {
      nextBook[wid] = status;
    }
  }
  const next: TextbookProgressState = {
    books: { ...state.books, [bookId]: nextBook },
    updatedAt: Date.now(),
  };
  await writeLocalState(userId, next);
  scheduleCloudPush(userId, next);
  return next;
}
