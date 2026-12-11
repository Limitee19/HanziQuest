import { executeSql, selectSql } from '@/db/client';
import { getActiveUserId } from '@/services/auth/classAuthService';
import type { ClassifierQuizMode } from './classifierData';

/**
 * Penyimpanan progres fitur Klasifier (量词), terisolasi per akun via suffix `__${uid}`
 * pada tabel `app_metadata` SQLite (pola identik dengan `radicalProgress.ts`).
 */

export type ClassifierMasteryStatus = 'new' | 'learning' | 'mastered';

export interface ClassifierStatRecord {
  correct: number;
  wrong: number;
  streak: number;
  lastSeenAt: number;
}

export interface ClassifierModeBest {
  bestScore: number;
  bestPct: number;
  bestStreak: number;
  sessions: number;
}

export interface ClassifierSessionLog {
  mode: ClassifierQuizMode;
  score: number;
  total: number;
  pct: number;
  bestStreak: number;
  ts: number;
}

export interface ClassifierProgressSnapshot {
  byId: Record<string, ClassifierStatRecord>;
  modeBest: Record<ClassifierQuizMode, ClassifierModeBest>;
  history: ClassifierSessionLog[];
}

const PROGRESS_KEY = 'classifier_progress_v1';
const HISTORY_CAP = 30;

function scopedMetaKey(base: string): string {
  return `${base}__${getActiveUserId()}`;
}

function emptySnapshot(): ClassifierProgressSnapshot {
  return {
    byId: {},
    modeBest: {
      image_to_cl: { bestScore: 0, bestPct: 0, bestStreak: 0, sessions: 0 },
      cl_to_image: { bestScore: 0, bestPct: 0, bestStreak: 0, sessions: 0 },
      duel_traps: { bestScore: 0, bestPct: 0, bestStreak: 0, sessions: 0 },
    },
    history: [],
  };
}

async function readMeta(key: string): Promise<string | null> {
  const rows = await selectSql<{ value: string }>(
    `SELECT value FROM app_metadata WHERE key = ? LIMIT 1;`,
    [scopedMetaKey(key)]
  );
  return rows && rows.length > 0 ? rows[0].value : null;
}

async function upsertMeta(key: string, value: string): Promise<void> {
  const now = new Date().toISOString();
  const finalKey = scopedMetaKey(key);
  const existing = await selectSql<{ key: string }>(
    `SELECT key FROM app_metadata WHERE key = ? LIMIT 1;`,
    [finalKey]
  );
  if (existing && existing.length > 0) {
    await executeSql(`UPDATE app_metadata SET value = ?, updated_at = ? WHERE key = ?;`, [
      value,
      now,
      finalKey,
    ]);
  } else {
    await executeSql(
      `INSERT INTO app_metadata (key, value, created_at, updated_at) VALUES (?, ?, ?, ?);`,
      [finalKey, value, now, now]
    );
  }
}

export function getMasteryStatus(stat?: ClassifierStatRecord): ClassifierMasteryStatus {
  if (!stat || stat.correct + stat.wrong === 0) return 'new';
  const total = stat.correct + stat.wrong;
  const accuracy = stat.correct / total;
  if (stat.correct >= 3 && stat.streak >= 2 && accuracy >= 0.75) {
    return 'mastered';
  }
  return 'learning';
}

export function getWeakClassifierIds(snapshot: ClassifierProgressSnapshot): string[] {
  return Object.entries(snapshot.byId)
    .filter(([, s]) => s.wrong > 0 && (s.streak < 2 || s.correct / (s.correct + s.wrong) < 0.75))
    .sort((a, b) => {
      const accA = a[1].correct / Math.max(1, a[1].correct + a[1].wrong);
      const accB = b[1].correct / Math.max(1, b[1].correct + b[1].wrong);
      return accA - accB;
    })
    .map(([id]) => id);
}

export async function loadClassifierProgress(): Promise<ClassifierProgressSnapshot> {
  try {
    const raw = await readMeta(PROGRESS_KEY);
    if (!raw) return emptySnapshot();
    const parsed = JSON.parse(raw) as Partial<ClassifierProgressSnapshot>;
    const base = emptySnapshot();
    return {
      byId: parsed.byId && typeof parsed.byId === 'object' ? parsed.byId : base.byId,
      modeBest: {
        image_to_cl: parsed.modeBest?.image_to_cl ?? base.modeBest.image_to_cl,
        cl_to_image: parsed.modeBest?.cl_to_image ?? base.modeBest.cl_to_image,
        duel_traps: parsed.modeBest?.duel_traps ?? base.modeBest.duel_traps,
      },
      history: Array.isArray(parsed.history) ? parsed.history.slice(-HISTORY_CAP) : [],
    };
  } catch (err) {
    console.warn('Gagal memuat progres klasifier:', err);
    return emptySnapshot();
  }
}

export async function saveClassifierProgress(snapshot: ClassifierProgressSnapshot): Promise<void> {
  try {
    await upsertMeta(PROGRESS_KEY, JSON.stringify(snapshot));
  } catch (err) {
    console.warn('Gagal menyimpan progres klasifier:', err);
  }
}

export async function recordClassifierAnswer(
  classifierId: string,
  isCorrect: boolean
): Promise<ClassifierProgressSnapshot> {
  const snap = await loadClassifierProgress();
  const prev = snap.byId[classifierId] ?? { correct: 0, wrong: 0, streak: 0, lastSeenAt: 0 };
  snap.byId[classifierId] = {
    correct: prev.correct + (isCorrect ? 1 : 0),
    wrong: prev.wrong + (isCorrect ? 0 : 1),
    streak: isCorrect ? prev.streak + 1 : 0,
    lastSeenAt: Date.now(),
  };
  await saveClassifierProgress(snap);
  return snap;
}

export async function recordClassifierSessionResult(
  mode: ClassifierQuizMode,
  score: number,
  total: number,
  bestStreak: number
): Promise<ClassifierProgressSnapshot> {
  const snap = await loadClassifierProgress();
  const pct = total > 0 ? Math.round((score / total) * 100) : 0;
  const cur = snap.modeBest[mode];
  snap.modeBest[mode] = {
    bestScore: Math.max(cur.bestScore, score),
    bestPct: Math.max(cur.bestPct, pct),
    bestStreak: Math.max(cur.bestStreak, bestStreak),
    sessions: cur.sessions + 1,
  };
  snap.history = [
    ...snap.history,
    { mode, score, total, pct, bestStreak, ts: Date.now() },
  ].slice(-HISTORY_CAP);

  await saveClassifierProgress(snap);
  return snap;
}
