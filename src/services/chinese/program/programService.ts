// ====================================================================
// OmniLife Chinese — Program Harian: Mesin Kurikulum + SRS Bertangga
//
// Mesin TERPISAH dari Anki (opsi B): punya penjadwal Dan tabel sendiri.
// Alur satu kata: kenalan (kartu pengenalan) → kenali (recognition)
// → ingat (recall) → kuasai (game Arena) → produksi (susun kalimat).
//
// Tangga interval (jawaban BENAR):
//   new → recognition D+1 → recall D+3 → mastery D+7
//       → production D+14 → ulang D+30 → LULUS (graduated)
// Jawaban SALAH: reset D+1, stage turun 1, lapses++, streak kata = 0.
//
// Hari bolong: ulangan menumpuk sebagai "utang ulasan" (due_date lewat
// tetap muncul sampai dibayar) — tanpa penalti, cukup saran kurangi
// target kata baru.
// ====================================================================
import { executeSql, selectSql, flushWebDbSnapshot } from '@/db/client';
import type { ChineseWord } from '@/services/chinese/chineseDataset';
import type { GameSentence } from '@/services/chinese/games/gameService';
import { tokenizeSentence } from '@/services/chinese/games/gameService';
import { getCurriculumByLevel, getCurriculumOrder, getCurriculumWord } from './curriculumOrder';
import { getActiveUser, getActiveUserId } from '@/services/auth/classAuthService';
import { rawIdFromScopedRowId, scopedPrefKey, scopedRowId } from '@/services/auth/accountScope';
import { supabase } from '@/services/sync/supabaseClient';
import { recordStudyActivity } from '@/services/study/streakService';

// ── Tipe ────────────────────────────────────────────────────────────────

export type ProgramStage = 'new' | 'recognition' | 'recall' | 'mastery' | 'production';

export interface ProgramProgress {
  id: string; // = wordId mentah (row-id SQLite berprefiks `${uid}::${wordId}`)
  order_index: number;
  stage: ProgramStage;
  interval_days: number;
  /** YYYY-MM-DD. '9999-12-31' = sudah lulus (graduated). */
  due_date: string;
  streak: number;
  lapses: number;
  introduced_on: string | null;
  last_reviewed_at: string | null;
}

export interface HolidaySprintSettings {
  enabled: boolean;
  startDate: string; // YYYY-MM-DD (default '2026-12-11')
  endDate: string; // YYYY-MM-DD (default '2027-01-18')
  snowballThreshold: number; // default 120
  healingMaxReviews: number; // default 25 (±15 menit)
  healingDates: string[]; // YYYY-MM-DD yang ditandai Hari Healing
}

export interface ProgramSettings {
  daily_new_target: number;
  program_started_on: string | null;
  /** Tanggal mulai rutin harian (hari tanpa sesi sebelum tanggal ini dianggap uji coba, bukan bolos). */
  routine_started_on?: string | null;
  streak_days: number;
  last_completed_on: string | null;
  holiday_sprint?: HolidaySprintSettings;
}

export interface LevelProgressItem {
  level: 1 | 2 | 3 | 4;
  total: number;
  introduced: number;
  graduated: number;
  active: number;
  remaining: number;
}

export type QuizMode = 'meaning' | 'reverse' | 'listen';

export type SessionItem =
  | { kind: 'intro'; progressId: string; word: ChineseWord }
  | { kind: 'quiz'; mode: QuizMode; progressId: string; word: ChineseWord }
  | { kind: 'mastery'; progressId: string; word: ChineseWord }
  | { kind: 'production'; progressId: string; word: ChineseWord; sentence: GameSentence };

export interface DailyPlan {
  date: string;
  started: boolean;
  /** Kartu pengenalan (dipelajari dulu, tidak dinilai). */
  items: SessionItem[];
  newCount: number;
  reviewCount: number;
  /** Ulasan yang melewati tanggalnya (hari bolong) — "utang ulasan". */
  debtCount: number;
  isHealingDay: boolean;
  snowballActive: boolean;
  snowballOverridden: boolean;
  totalDueBeforeCap: number;
  effectiveNewQuota: number;
}

export interface ProgramSummary {
  started: boolean;
  target: number;
  streakDays: number;
  /** Total review yang harus dikerjakan hari ini (dueTodayOnly + debtCount). */
  dueCount: number;
  /** Review yang tepat jatuh tempo hari ini (tanpa utang hari sebelumnya). */
  dueTodayOnly: number;
  newDoneTotal: number;
  masteredCount: number;
  debtCount: number;
  totalCurriculum: number;
  /** Prediksi beban ulasan 7 hari ke depan (indeks 0 = hari ini). */
  forecast: { date: string; count: number }[];
  snowballThreshold: number;
  snowballActive: boolean;
  isHealingToday: boolean;
  holidaySprint: HolidaySprintSettings;
  levelProgress: LevelProgressItem[];
  /** Rata-rata akurasi 7 hari terakhir (0..100), null bila belum ada sesi terukur. */
  accuracy7dPct: number | null;
}

export interface ProgramLogEntry {
  id: string;
  log_date: string;
  words_introduced: number;
  words_reviewed: number;
  accuracy: number;
  duration_seconds: number;
  created_at: string;
}

export interface TrackedWordEntry {
  word: ChineseWord;
  progress: ProgramProgress;
}

export type DayAttendanceStatus = 'active' | 'healing' | 'missed' | 'today_pending' | 'warmup';

export interface DailyHistoryDay {
  date: string;
  status: DayAttendanceStatus;
  sessionsCount: number;
  wordsIntroducedCount: number;
  wordsReviewedCount: number;
  accuracyPct: number | null;
  durationSeconds: number;
  learnedWords: TrackedWordEntry[];
}

export interface WeeklyReviewBucket {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  isWarmup: boolean;
  activeDays: number;
  totalDaysInRange: number;
  words: TrackedWordEntry[];
  weakWordsCount: number;
  masteredOrProductionCount: number;
}

export interface ProgramTransparencyData {
  startedOn: string | null;
  routineStartedOn: string | null;
  days: DailyHistoryDay[];
  weeks: WeeklyReviewBucket[];
  activeDaysCount: number;
  healingDaysCount: number;
  missedDaysCount: number;
  accuracy7dPct: number | null;
  reviewed7dTotal: number;
  fastTrackedWords: TrackedWordEntry[];
}

export interface SessionResult {
  introduced: number;
  reviewed: number;
  correct: number;
  total: number;
  durationSeconds: number;
}

// ── Util tanggal (lokal, YYYY-MM-DD) ────────────────────────────────────

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function daysBetweenISO(startISO: string, endISO: string): number {
  const [y1, m1, d1] = startISO.split('-').map(Number);
  const [y2, m2, d2] = endISO.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

const GRADUATED_DUE = '9999-12-31';

/**
 * Tangga muncul-ulang kata (jawaban BENAR), ditambatkan ke HARI PENGENALAN
 * (introduced_on) sesuai desain: recognition muncul D+1, recall D+3,
 * mastery D+7, production D+14, lalu ulang D+30. `interval_days` di baris
 * progress menyimpan offset tangga ini.
 */
const STAGE_LADDER: Record<ProgramStage, { next: ProgramStage; interval: number }> = {
  new: { next: 'recognition', interval: 1 },
  recognition: { next: 'recall', interval: 3 },
  recall: { next: 'mastery', interval: 7 },
  mastery: { next: 'production', interval: 14 },
  production: { next: 'production', interval: 30 },
};

function stageDown(stage: ProgramStage): ProgramStage {
  const order: ProgramStage[] = ['new', 'recognition', 'recall', 'mastery', 'production'];
  const i = order.indexOf(stage);
  return order[Math.max(0, i - 1)];
}

// ── Settings (per-akun: localStorage + snapshot cloud student_quest_meta) ──

export const DEFAULT_HOLIDAY_SPRINT: HolidaySprintSettings = {
  enabled: true,
  startDate: '2026-12-11',
  endDate: '2027-01-18',
  snowballThreshold: 120,
  healingMaxReviews: 25,
  healingDates: [],
};

const DEFAULT_SETTINGS: ProgramSettings = {
  daily_new_target: 15,
  program_started_on: null,
  streak_days: 0,
  last_completed_on: null,
  holiday_sprint: { ...DEFAULT_HOLIDAY_SPRINT },
};

function normalizeHolidaySprint(raw?: Partial<HolidaySprintSettings> | null): HolidaySprintSettings {
  return {
    enabled: raw?.enabled ?? DEFAULT_HOLIDAY_SPRINT.enabled,
    startDate: raw?.startDate || DEFAULT_HOLIDAY_SPRINT.startDate,
    endDate: raw?.endDate || DEFAULT_HOLIDAY_SPRINT.endDate,
    snowballThreshold:
      typeof raw?.snowballThreshold === 'number' && raw.snowballThreshold > 0
        ? raw.snowballThreshold
        : DEFAULT_HOLIDAY_SPRINT.snowballThreshold,
    healingMaxReviews:
      typeof raw?.healingMaxReviews === 'number' && raw.healingMaxReviews > 0
        ? raw.healingMaxReviews
        : DEFAULT_HOLIDAY_SPRINT.healingMaxReviews,
    healingDates: Array.isArray(raw?.healingDates)
      ? Array.from(new Set(raw.healingDates.filter((d): d is string => typeof d === 'string')))
      : [],
  };
}

const SETTINGS_LOCAL_BASE = 'omnilife_program_settings';
const SETTINGS_CLOUD_SNAPSHOT_KEY = '__program_settings';
const PROGRESS_CLOUD_SNAPSHOT_KEY = '__program_progress_v1';
const LOGS_CLOUD_SNAPSHOT_KEY = '__program_logs_v1';

// ── Sinkronisasi Cloud Program Harian per-akun (via student_quest_meta) ──

const cloudPulledForUser = new Set<string>();
let cloudPushTimer: ReturnType<typeof setTimeout> | null = null;

/** Dorong snapshot progres & log Program Harian milik akun aktif ke cloud (debounced). */
function scheduleProgramDataPush(immediate = false): void {
  const userId = getActiveUserId();
  if (!supabase || userId === 'usr_guest') return;

  const run = async () => {
    try {
      const [progress, logs, settings] = await Promise.all([
        loadAllProgressRaw(userId),
        loadProgramLogsRaw(userId),
        loadSettings(),
      ]);
      const compactProgress = progress.map((p) => ({
        id: p.id,
        o: p.order_index,
        s: p.stage,
        i: p.interval_days,
        d: p.due_date,
        st: p.streak,
        l: p.lapses,
        in: p.introduced_on,
        lr: p.last_reviewed_at,
      }));
      const compactLogs = logs.slice(0, 90).map((l) => ({
        id: l.id,
        dt: l.log_date,
        wi: l.words_introduced,
        wr: l.words_reviewed,
        a: l.accuracy,
        sec: l.duration_seconds,
        c: l.created_at,
      }));

      const { data } = await supabase!
        .from('student_quest_meta')
        .select('mnemonic_notes')
        .eq('user_id', userId)
        .maybeSingle();
      const notes: Record<string, any> = { ...(data?.mnemonic_notes || {}) };
      notes[SETTINGS_CLOUD_SNAPSHOT_KEY] = { ...settings, snapshot_at: Date.now() };
      notes[PROGRESS_CLOUD_SNAPSHOT_KEY] = compactProgress;
      notes[LOGS_CLOUD_SNAPSHOT_KEY] = compactLogs;

      await supabase!.from('student_quest_meta').upsert({
        user_id: userId,
        mnemonic_notes: notes,
        updated_at: Date.now(),
      });
    } catch {}
  };

  if (cloudPushTimer) {
    clearTimeout(cloudPushTimer);
    cloudPushTimer = null;
  }
  if (immediate) {
    void run();
  } else {
    cloudPushTimer = setTimeout(() => {
      cloudPushTimer = null;
      void run();
    }, 1800);
  }
}

/** Tarik & gabungkan progres + log Program Harian milik akun aktif dari cloud (sekali per sesi). */
export async function syncProgramFromCloud(force = false): Promise<void> {
  const userId = getActiveUserId();
  if (!supabase || userId === 'usr_guest') return;
  if (!force && cloudPulledForUser.has(userId)) return;
  cloudPulledForUser.add(userId);

  try {
    const { data } = await supabase
      .from('student_quest_meta')
      .select('mnemonic_notes')
      .eq('user_id', userId)
      .maybeSingle();
    const notes = data?.mnemonic_notes;
    if (!notes || typeof notes !== 'object') return;

    const now = new Date().toISOString();

    // 1) Merge progress rows (pertahankan yg lebih baru atau graduated)
    const cloudProgress = notes[PROGRESS_CLOUD_SNAPSHOT_KEY];
    if (Array.isArray(cloudProgress) && cloudProgress.length > 0) {
      const localRows = await loadAllProgressRaw(userId);
      const localById = new Map(localRows.map((r) => [r.id, r]));

      for (const cp of cloudProgress) {
        if (!cp?.id) continue;
        const local = localById.get(cp.id);
        const cloudReviewTs = cp.lr ? Date.parse(cp.lr) || 0 : 0;
        const localReviewTs = local?.last_reviewed_at ? Date.parse(local.last_reviewed_at) || 0 : 0;
        const shouldTakeCloud =
          !local ||
          cloudReviewTs > localReviewTs ||
          (cp.d === GRADUATED_DUE && local.due_date !== GRADUATED_DUE && cloudReviewTs >= localReviewTs);

        if (shouldTakeCloud) {
          await executeSql(
            `INSERT OR REPLACE INTO chinese_program_progress
             (id, user_id, word_id, order_index, stage, interval_days, due_date, streak, lapses, introduced_on, last_reviewed_at, source, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'program', ?, ?);`,
            [
              scopedRowId(cp.id, userId),
              userId,
              cp.id,
              cp.o ?? 0,
              cp.s || 'new',
              cp.i ?? 1,
              cp.d || GRADUATED_DUE,
              cp.st ?? 0,
              cp.l ?? 0,
              cp.in ?? null,
              cp.lr ?? null,
              now,
              now,
            ]
          );
        }
      }
    }

    // 2) Merge program logs
    const cloudLogs = notes[LOGS_CLOUD_SNAPSHOT_KEY];
    if (Array.isArray(cloudLogs) && cloudLogs.length > 0) {
      for (const cl of cloudLogs) {
        if (!cl?.id || !cl?.dt) continue;
        await executeSql(
          `INSERT OR IGNORE INTO chinese_program_log
           (id, user_id, log_date, words_introduced, words_reviewed, accuracy, duration_seconds, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            cl.id,
            userId,
            cl.dt,
            Number(cl.wi || 0),
            Number(cl.wr || 0),
            Number(cl.a || 0),
            Number(cl.sec || 0),
            cl.c || now,
          ]
        );
      }
    }

    // 3) Sinkronkan pengaturan dari cloud jika snapshot cloud lebih baru
    const cloudSnap = notes[SETTINGS_CLOUD_SNAPSHOT_KEY];
    if (cloudSnap && typeof cloudSnap.snapshot_at === 'number') {
      try {
        const localRaw = localStorage.getItem(scopedPrefKey(SETTINGS_LOCAL_BASE, userId));
        const localObj = localRaw ? JSON.parse(localRaw) : null;
        const localTs = typeof localObj?.snapshot_at === 'number' ? localObj.snapshot_at : 0;
        if (!localObj || cloudSnap.snapshot_at > localTs) {
          localStorage.setItem(scopedPrefKey(SETTINGS_LOCAL_BASE, userId), JSON.stringify(cloudSnap));
        }
      } catch {}
    }

    await flushWebDbSnapshot();
  } catch {}
}

/** Paksa flush snapshot IndexedDB lokal + dorong snapshot ke cloud (dipakai saat keluar sesi). */
export async function flushProgramSync(): Promise<void> {
  await flushWebDbSnapshot();
  scheduleProgramDataPush(true);
}

export async function destroyProgramData(userId: string): Promise<void> {
  try {
    localStorage.removeItem(scopedPrefKey(SETTINGS_LOCAL_BASE, userId));
  } catch {}
}

async function pushProgramSnapshotToCloud(
  userId: string,
  settings: ProgramSettings
): Promise<void> {
  if (!supabase || userId === 'usr_guest') return;
  try {
    const { data } = await supabase
      .from('student_quest_meta')
      .select('mnemonic_notes')
      .eq('user_id', userId)
      .maybeSingle();
    const notes: Record<string, any> = { ...(data?.mnemonic_notes || {}) };
    notes[SETTINGS_CLOUD_SNAPSHOT_KEY] = { ...settings, snapshot_at: Date.now() };
    await supabase.from('student_quest_meta').upsert({
      user_id: userId,
      mnemonic_notes: notes,
      updated_at: Date.now(),
    });
  } catch {}
}

async function persistSettings(userId: string, settings: ProgramSettings): Promise<void> {
  const stamped = { ...settings, snapshot_at: Date.now() };
  try {
    localStorage.setItem(scopedPrefKey(SETTINGS_LOCAL_BASE, userId), JSON.stringify(stamped));
  } catch {}
  void Promise.resolve(pushProgramSnapshotToCloud(userId, settings)).catch(() => {});
}

/** Muat settings Program Harian milik akun aktif (fallback: cloud → legacy SQLite). */
export async function loadSettings(): Promise<ProgramSettings> {
  const userId = getActiveUserId();
  let settings: ProgramSettings | null = null;

  // 1. localStorage scoped-per-akun (sumber utama)
  try {
    const raw = localStorage.getItem(scopedPrefKey(SETTINGS_LOCAL_BASE, userId));
    if (raw) settings = JSON.parse(raw);
  } catch {}

  // 2. Snapshot cloud milik akun (HP ↔ PC sinkron)
  if (!settings && supabase && userId !== 'usr_guest') {
    try {
      const { data } = await supabase
        .from('student_quest_meta')
        .select('mnemonic_notes')
        .eq('user_id', userId)
        .maybeSingle();
      const snap = data?.mnemonic_notes?.[SETTINGS_CLOUD_SNAPSHOT_KEY];
      if (snap?.program_started_on || snap?.holiday_sprint) {
        settings = {
          daily_new_target: snap.daily_new_target ?? 15,
          program_started_on: snap.program_started_on ?? null,
          routine_started_on: snap.routine_started_on ?? null,
          streak_days: snap.streak_days ?? 0,
          last_completed_on: snap.last_completed_on ?? null,
          holiday_sprint: normalizeHolidaySprint(snap.holiday_sprint),
        };
      }
    } catch {}
  }

  // 3. Legacy global SQLite row id=1 — HANYA untuk akun admin (jangan bocor ke akun siswa baru)
  if (!settings && getActiveUser()?.role === 'admin') {
    try {
      const rows = await selectSql<any>(
        'SELECT * FROM chinese_program_settings WHERE id = 1 LIMIT 1;'
      );
      if (rows.length > 0) {
        const r = rows[0];
        settings = {
          daily_new_target: r.daily_new_target ?? 10,
          program_started_on: r.program_started_on ?? null,
          streak_days: r.streak_days ?? 0,
          last_completed_on: r.last_completed_on ?? null,
        };
      }
    } catch {}
  }

  if (!settings) return { ...DEFAULT_SETTINGS, holiday_sprint: { ...DEFAULT_HOLIDAY_SPRINT } };

  settings = {
    ...settings,
    holiday_sprint: normalizeHolidaySprint(settings.holiday_sprint),
  };

  // Adopt: simpan sebagai milik akun aktif agar tidak dibaca ulang tiap kali
  if (settings.program_started_on || settings.streak_days > 0 || settings.last_completed_on) {
    void persistSettings(userId, settings);
  }
  return settings;
}

/** Mulai program: simpan target harian + tanggal mulai (hari ini). */
export async function startProgram(dailyNewTarget: number): Promise<void> {
  const userId = getActiveUserId();
  const settings = await loadSettings();
  const next: ProgramSettings = {
    ...settings,
    daily_new_target: dailyNewTarget,
    program_started_on: settings.program_started_on || todayISO(),
  };
  await persistSettings(userId, next);
  void Promise.resolve(pushProgramSnapshotToCloud(userId, next)).catch(() => {});
}

export async function updateDailyTarget(dailyNewTarget: number): Promise<void> {
  const userId = getActiveUserId();
  const settings = await loadSettings();
  const next: ProgramSettings = { ...settings, daily_new_target: dailyNewTarget };
  await persistSettings(userId, next);
}

/** Atur tanggal mulai coba program & tanggal mulai konsisten harian (untuk riwayat & ulasan mingguan). */
export async function updateProgramStartDates(
  programStartedOn: string,
  routineStartedOn?: string | null
): Promise<void> {
  const userId = getActiveUserId();
  const settings = await loadSettings();
  const next: ProgramSettings = {
    ...settings,
    program_started_on: programStartedOn || settings.program_started_on,
    routine_started_on:
      routineStartedOn !== undefined ? routineStartedOn : settings.routine_started_on ?? null,
  };
  await persistSettings(userId, next);
  void Promise.resolve(pushProgramSnapshotToCloud(userId, next)).catch(() => {});
}

/** Ubah konfigurasi Sprint Liburan 38 Hari / ambang Rem Snowball / batas review Healing. */
export async function updateHolidaySprintSettings(
  patch: Partial<HolidaySprintSettings>
): Promise<HolidaySprintSettings> {
  const userId = getActiveUserId();
  const settings = await loadSettings();
  const nextSprint = normalizeHolidaySprint({ ...settings.holiday_sprint, ...patch });
  await persistSettings(userId, { ...settings, holiday_sprint: nextSprint });
  return nextSprint;
}

/** Toggle Hari Healing / Ndaki untuk tanggal tertentu (default hari ini). */
export async function toggleHealingDay(date?: string): Promise<boolean> {
  const day = date || todayISO();
  const userId = getActiveUserId();
  const settings = await loadSettings();
  const sprint = normalizeHolidaySprint(settings.holiday_sprint);
  const exists = sprint.healingDates.includes(day);
  const nextDates = exists
    ? sprint.healingDates.filter((d) => d !== day)
    : [...sprint.healingDates, day].slice(-60); // simpan 60 tanggal terakhir
  const nextSprint: HolidaySprintSettings = { ...sprint, healingDates: nextDates };
  await persistSettings(userId, { ...settings, holiday_sprint: nextSprint });
  return !exists;
}

// ── Progress rows (per-akun: row id `${uid}::${wordId}`) ────────────────

const DUPLICATE_HSK3_ALIASES: Record<string, string> = {
  h3_256: 'h3_102', // 习惯 (duplikat)
  h3_260: 'h3_107', // 香蕉 (duplikat)
  h3_198: 'h3_124', // 几乎 (duplikat)
};

async function pruneDuplicateProgressRows(userId: string): Promise<void> {
  try {
    const rows = await selectSql<{ id: string; word_id: string }>(
      `SELECT id, word_id FROM chinese_program_progress WHERE user_id = ?;`,
      [userId]
    );
    const presentIds = new Set(rows.map((r) => r.word_id || rawIdFromScopedRowId(r.id)));
    let removed = false;
    for (const [dupId, canonicalId] of Object.entries(DUPLICATE_HSK3_ALIASES)) {
      if (presentIds.has(dupId) && presentIds.has(canonicalId)) {
        await executeSql(
          `DELETE FROM chinese_program_progress WHERE user_id = ? AND (word_id = ? OR id = ?);`,
          [userId, dupId, scopedRowId(dupId, userId)],
          true
        );
        removed = true;
      }
    }
    if (removed) {
      await flushWebDbSnapshot();
    }
  } catch {}
}

async function loadAllProgressRaw(userId: string): Promise<ProgramProgress[]> {
  await pruneDuplicateProgressRows(userId);
  const rows = await selectSql<any>(
    `SELECT * FROM chinese_program_progress WHERE user_id = ? AND (source IS NULL OR source = '' OR source = 'program') ORDER BY order_index ASC;`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.word_id || rawIdFromScopedRowId(r.id),
    order_index: r.order_index ?? 0,
    stage: (r.stage || 'new') as ProgramStage,
    interval_days: r.interval_days ?? 1,
    due_date: r.due_date || GRADUATED_DUE,
    streak: r.streak ?? 0,
    lapses: r.lapses ?? 0,
    introduced_on: r.introduced_on ?? null,
    last_reviewed_at: r.last_reviewed_at ?? null,
  }));
}

async function loadAllProgress(): Promise<ProgramProgress[]> {
  await syncProgramFromCloud();
  return loadAllProgressRaw(getActiveUserId());
}

async function insertProgress(wordId: string, orderIndex: number, today: string): Promise<void> {
  const userId = getActiveUserId();
  const now = new Date().toISOString();
  // due_date = hari pengenalan: bila sesi ditinggal setelah kartu pengenalan,
  // kata tetap muncul lagi (tidak hilang) pada rencana berikutnya.
  await executeSql(
    `INSERT OR REPLACE INTO chinese_program_progress
     (id, user_id, word_id, order_index, stage, interval_days, due_date, streak, lapses, introduced_on, last_reviewed_at, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'new', 1, ?, 0, 0, ?, ?, 'program', ?, ?);`,
    [
      scopedRowId(wordId),
      userId,
      wordId,
      orderIndex,
      today,
      today,
      null,
      now,
      now,
    ]
  );
}

/** Peta progres kata mentah (wordId → ProgramProgress) untuk UI Fast-Track / Triage. */
export async function getProgressByWordId(): Promise<Record<string, ProgramProgress>> {
  const rows = await loadAllProgress();
  const map: Record<string, ProgramProgress> = {};
  for (const r of rows) map[r.id] = r;
  return map;
}

/**
 * Fast-Track: tandai seluruh kata dalam satu level HSK sebagai dikuasai (graduated).
 * Bila `preserveActiveWeak` = true, kata yang sudah aktif berstatus belum lulus tidak ditimpa.
 */
export async function markLevelGraduated(
  level: 1 | 2 | 3,
  opts?: { preserveActiveWeak?: boolean }
): Promise<{ updated: number }> {
  const settings = await loadSettings();
  if (!settings.program_started_on) {
    await startProgram(settings.daily_new_target || 15);
  }

  const userId = getActiveUserId();
  const now = new Date().toISOString();
  const orderMap = new Map(getCurriculumOrder().map((e) => [e.wordId, e.orderIndex]));
  const existing = opts?.preserveActiveWeak ? await getProgressByWordId() : {};
  const words = getCurriculumByLevel(level);

  let updated = 0;
  for (const word of words) {
    const prev = existing[word.id];
    if (opts?.preserveActiveWeak && prev && prev.due_date !== GRADUATED_DUE) {
      continue;
    }
    await executeSql(
      `INSERT OR REPLACE INTO chinese_program_progress
       (id, user_id, word_id, order_index, stage, interval_days, due_date, streak, lapses, introduced_on, last_reviewed_at, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'production', 9999, ?, 5, 0, ?, ?, 'program', ?, ?);`,
      [
        scopedRowId(word.id),
        userId,
        word.id,
        orderMap.get(word.id) ?? 0,
        GRADUATED_DUE,
        prev?.introduced_on || null,
        now,
        now,
        now,
      ]
    );
    updated++;
  }
  scheduleProgramDataPush(true);
  return { updated };
}

/**
 * Quick Triage satu level HSK:
 * - `knownWordIds` → langsung graduated (dilompati).
 * - `weakWordIds` → dijadwalkan ulang hari ini di stage 'recognition' agar langsung ditambal.
 */
export async function applyQuickTriage(
  level: 1 | 2,
  knownWordIds: string[],
  weakWordIds: string[],
  date?: string
): Promise<{ graduated: number; queuedWeak: number }> {
  const settings = await loadSettings();
  if (!settings.program_started_on) {
    await startProgram(settings.daily_new_target || 15);
  }

  const day = date || todayISO();
  const now = new Date().toISOString();
  const userId = getActiveUserId();
  const levelIds = new Set(getCurriculumByLevel(level).map((w) => w.id));
  const orderMap = new Map(getCurriculumOrder().map((e) => [e.wordId, e.orderIndex]));
  const existing = await getProgressByWordId();

  const weakSet = new Set(weakWordIds.filter((id) => levelIds.has(id)));
  const knownFiltered = knownWordIds.filter((id) => levelIds.has(id) && !weakSet.has(id));

  let graduated = 0;
  for (const wordId of knownFiltered) {
    const prev = existing[wordId];
    await executeSql(
      `INSERT OR REPLACE INTO chinese_program_progress
       (id, user_id, word_id, order_index, stage, interval_days, due_date, streak, lapses, introduced_on, last_reviewed_at, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'production', 9999, ?, ?, ?, ?, ?, 'program', ?, ?);`,
      [
        scopedRowId(wordId),
        userId,
        wordId,
        orderMap.get(wordId) ?? 0,
        GRADUATED_DUE,
        Math.max(5, prev?.streak ?? 0),
        prev?.lapses ?? 0,
        prev?.introduced_on || null,
        now,
        now,
        now,
      ]
    );
    graduated++;
  }

  const queuedWeak = await queueWeakWords(Array.from(weakSet), day);
  scheduleProgramDataPush(true);
  return { graduated, queuedWeak };
}

/**
 * Masukkan sekumpulan kata lemah (dari Quick Triage atau hasil Mini-Tryout)
 * ke antrean review hari ini pada stage 'recognition' agar segera dilatih ulang.
 */
export async function queueWeakWords(wordIds: string[], date?: string): Promise<number> {
  if (wordIds.length === 0) return 0;
  const settings = await loadSettings();
  if (!settings.program_started_on) {
    await startProgram(settings.daily_new_target || 15);
  }

  const day = date || todayISO();
  const now = new Date().toISOString();
  const userId = getActiveUserId();
  const orderMap = new Map(getCurriculumOrder().map((e) => [e.wordId, e.orderIndex]));
  const existing = await getProgressByWordId();
  const uniqueIds = Array.from(new Set(wordIds)).filter((id) => orderMap.has(id));

  let queued = 0;
  for (const wordId of uniqueIds) {
    const prev = existing[wordId];
    await executeSql(
      `INSERT OR REPLACE INTO chinese_program_progress
       (id, user_id, word_id, order_index, stage, interval_days, due_date, streak, lapses, introduced_on, last_reviewed_at, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'recognition', 1, ?, 0, ?, ?, ?, 'program', ?, ?);`,
      [
        scopedRowId(wordId),
        userId,
        wordId,
        orderMap.get(wordId) ?? 0,
        day,
        Math.max(1, prev?.lapses ?? 0),
        prev?.introduced_on || day,
        prev?.last_reviewed_at || null,
        now,
        now,
      ]
    );
    queued++;
  }
  if (queued > 0) scheduleProgramDataPush(true);
  return queued;
}

// ── Rencana harian ──────────────────────────────────────────────────────

/** Pilih bentuk latihan sesuai stage — makin tinggi tangga, makin produktif. */
function makeReviewItem(progressId: string, word: ChineseWord, stage: ProgramStage): SessionItem {
  if (stage === 'mastery') return { kind: 'mastery', progressId, word };
  if (stage === 'production') {
    const s = word.exampleSentences?.[0];
    const parsed = s ? tokenizeSentence(`${word.id}_p`, s.hanzi, s.pinyin, s.meaning) : null;
    if (parsed) return { kind: 'production', progressId, word, sentence: parsed };
    return { kind: 'quiz', mode: 'reverse', progressId, word };
  }
  if (stage === 'recall') return { kind: 'quiz', mode: 'reverse', progressId, word };
  // recognition Dan new: campur kenali arti Dan kuis dengar.
  return Math.random() < 0.3
    ? { kind: 'quiz', mode: 'listen', progressId, word }
    : { kind: 'quiz', mode: 'meaning', progressId, word };
}

/**
 * Susun rencana sesi untuk `date` (default hari ini):
 * kartu pengenalan dulu, lalu campuran latihan (kata baru hari ini +
 * semua ulasan yang jatuh tempo, termasuk utang hari bolong).
 *
 * Hormati juga:
 * - Mode Hari Healing: 0 kata baru, ulasan dibatasi maks `healingMaxReviews` (±15 mnt).
 * - Rem Snowball otomatis: jika total review jatuh tempo > threshold (120),
 *   kata baru = 0 kecuali `opts.ignoreSnowball` = true.
 */
export async function getDailyPlan(
  date?: string,
  opts?: { ignoreSnowball?: boolean }
): Promise<DailyPlan> {
  const day = date || todayISO();
  const settings = await loadSettings();
  const sprint = normalizeHolidaySprint(settings.holiday_sprint);
  const isHealingDay = sprint.healingDates.includes(day);

  const empty: DailyPlan = {
    date: day,
    started: Boolean(settings.program_started_on),
    items: [],
    newCount: 0,
    reviewCount: 0,
    debtCount: 0,
    isHealingDay,
    snowballActive: false,
    snowballOverridden: false,
    totalDueBeforeCap: 0,
    effectiveNewQuota: 0,
  };
  if (!settings.program_started_on) return empty;

  const [progress, curriculum] = await Promise.all([loadAllProgress(), Promise.resolve(getCurriculumOrder())]);
  const progressById = new Map(progress.map((p) => [p.id, p]));
  const introducedToday = progress.filter((p) => p.introduced_on === day && p.due_date !== GRADUATED_DUE);

  // Ulasan: semua kata yang due_date ≤ hari ini (termasuk utang hari bolong).
  // Stage 'new' tetap disertakan — kata yang kuis pertamanya salah pun harus
  // muncul lagi besok (jangan sampai hilang dari radar).
  const allDueRows = progress.filter(
    (p) => p.due_date <= day && p.due_date !== GRADUATED_DUE
  );
  const debtCount = allDueRows.filter((p) => p.due_date < day).length;
  const totalDueBeforeCap = allDueRows.length;
  const snowballActive = totalDueBeforeCap > sprint.snowballThreshold;
  const snowballOverridden = Boolean(snowballActive && opts?.ignoreSnowball && !isHealingDay);

  let newQuota = Math.max(0, settings.daily_new_target - introducedToday.length);
  if (isHealingDay) {
    newQuota = 0;
  } else if (snowballActive && !opts?.ignoreSnowball) {
    newQuota = 0;
  }

  // Kata baru berikutnya dari kurikulum: hindari wordId yang sudah punya progres
  // MAUPUN Hanzi yang sudah pernah dipelajari/diluluskan di ID atau level lain
  // (mis. duplikat lintas HSK atau duplikat internal), serta unik dalam 1 sesi.
  const learnedHanzi = new Set<string>();
  for (const p of progress) {
    const pw = getCurriculumWord(p.id);
    if (pw?.hanzi) learnedHanzi.add(pw.hanzi);
  }
  const seenNewHanzi = new Set<string>();
  const newEntries = curriculum
    .filter((e) => {
      if (progressById.has(e.wordId)) return false;
      const w = getCurriculumWord(e.wordId);
      if (!w || learnedHanzi.has(w.hanzi) || seenNewHanzi.has(w.hanzi)) return false;
      seenNewHanzi.add(w.hanzi);
      return true;
    })
    .slice(0, newQuota);

  // Pada Hari Healing, prioritaskan utang terlama + lapses tertinggi, lalu batasi ±15 menit.
  let selectedDueRows = allDueRows;
  if (isHealingDay && allDueRows.length > sprint.healingMaxReviews) {
    selectedDueRows = [...allDueRows]
      .sort((a, b) => {
        if (a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
        return b.lapses - a.lapses;
      })
      .slice(0, sprint.healingMaxReviews);
  }

  const items: SessionItem[] = [];

  // 1) Kartu pengenalan kata baru (urutan kurikulum).
  for (const e of newEntries) {
    const word = getCurriculumWord(e.wordId);
    if (word) items.push({ kind: 'intro', progressId: e.wordId, word });
  }

  // 2) Kuis pertama untuk kata baru hari ini (kenalan → kenali).
  for (const e of newEntries) {
    const word = getCurriculumWord(e.wordId);
    if (word) items.push({ kind: 'quiz', mode: 'meaning', progressId: e.wordId, word });
  }

  // 3) Campuran ulasan yang jatuh tempo (acak agar tidak monoton).
  const reviewItems: SessionItem[] = [];
  for (const p of selectedDueRows) {
    const word = getCurriculumWord(p.id);
    if (word) reviewItems.push(makeReviewItem(p.id, word, p.stage));
  }
  for (let i = reviewItems.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [reviewItems[i], reviewItems[j]] = [reviewItems[j], reviewItems[i]];
  }
  items.push(...reviewItems);

  return {
    date: day,
    started: true,
    items,
    newCount: newEntries.length,
    reviewCount: selectedDueRows.length,
    debtCount,
    isHealingDay,
    snowballActive,
    snowballOverridden,
    totalDueBeforeCap,
    effectiveNewQuota: newQuota,
  };
}

/** Catat satu kata baru sebagai "diperkenalkan hari ini" (dipanggil saat kartu pengenalan selesai). */
export async function introduceWord(progressId: string, date?: string): Promise<void> {
  const entry = getCurriculumOrder().find((e) => e.wordId === progressId);
  await insertProgress(progressId, entry?.orderIndex ?? 0, date || todayISO());
  // Flush IndexedDB segera agar kata yang baru dikenalkan tidak hilang bila tab ditutup cepat
  await flushWebDbSnapshot();
  scheduleProgramDataPush(false);
}

// ── Jawaban Dan penjadwalan ───────────────────────────────────────────────

/**
 * Catat jawaban satu kata Dan majukan/reset tangga SRS-nya.
 * Benar  → naik stage, due = D + interval tangga.
 * Salah  → reset D+1, stage turun 1, lapses++, streak kata = 0.
 * Lulus  → production benar saat interval sudah 30 → graduated.
 */
export async function answer(progressId: string, correct: boolean, date?: string): Promise<void> {
  const day = date || todayISO();
  const userId = getActiveUserId();
  const rowPk = scopedRowId(progressId);
  const rows = await selectSql<any>(
    'SELECT * FROM chinese_program_progress WHERE id = ? LIMIT 1;',
    [rowPk]
  );
  if (rows.length === 0) return;
  const row = rows[0];
  const stage: ProgramStage = row.stage || 'new';
  const now = new Date().toISOString();
  const graduated = row.due_date === GRADUATED_DUE;

  let nextStage: ProgramStage;
  let nextInterval: number;
  let nextDue: string;
  let nextStreak: number;
  let lapses: number = row.lapses ?? 0;

  if (correct) {
    if (graduated) {
      // Sudah lulus — jawaban benar hanya menyegarkan streak kata.
      nextStage = 'production';
      nextInterval = 30;
      nextDue = GRADUATED_DUE;
      nextStreak = (row.streak ?? 0) + 1;
    } else if (stage === 'production' && (row.interval_days ?? 0) >= 30) {
      // Ulang D+30 benar → LULUS.
      nextStage = 'production';
      nextInterval = 9999;
      nextDue = GRADUATED_DUE;
      nextStreak = (row.streak ?? 0) + 1;
    } else if (stage === 'production' && (row.interval_days ?? 0) >= 14) {
      // Production pertama benar (D+14) → jadwal ulang D+30 dari pengenalan.
      nextStage = 'production';
      nextInterval = 30;
      const anchor = row.introduced_on || day;
      nextDue = addDaysISO(anchor, 30);
      if (nextDue <= day) nextDue = addDaysISO(day, 30);
      nextStreak = (row.streak ?? 0) + 1;
    } else {
      // Naik tangga: due ditambatkan ke hari pengenalan (D+1/D+3/D+7/D+14).
      // Ulang produksi (production → production) pakai offset 30.
      const step = STAGE_LADDER[stage];
      nextStage = step.next;
      nextInterval = step.interval;
      const anchor = row.introduced_on || day;
      nextDue = addDaysISO(anchor, step.interval);
      if (nextDue <= day) nextDue = addDaysISO(day, 1); // review sangat terlambat → drill besok
      nextStreak = (row.streak ?? 0) + 1;
    }
  } else {
    nextStage = graduated ? 'production' : stageDown(stage);
    nextInterval = 1;
    nextDue = addDaysISO(day, 1);
    nextStreak = 0;
    lapses = (row.lapses ?? 0) + 1;
  }

  await executeSql(
    `UPDATE chinese_program_progress
     SET stage = ?, interval_days = ?, due_date = ?, streak = ?, lapses = ?, last_reviewed_at = ?, updated_at = ?
     WHERE id = ? AND user_id = ?;`,
    [nextStage, nextInterval, nextDue, nextStreak, lapses, now, now, rowPk, userId]
  );
  scheduleProgramDataPush(false);
}

// ── Akhir sesi: log + streak harian ─────────────────────────────────────

export async function completeSession(result: SessionResult, date?: string): Promise<void> {
  const day = date || todayISO();
  const now = new Date().toISOString();
  const userId = getActiveUserId();

  await executeSql(
    `INSERT OR REPLACE INTO chinese_program_log
     (id, user_id, log_date, words_introduced, words_reviewed, accuracy, duration_seconds, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      `plog_${userId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      day,
      result.introduced,
      result.reviewed,
      result.total > 0 ? result.correct / result.total : 0,
      result.durationSeconds,
      now,
    ]
  );

  // Streak program: naik bila kemarin juga selesai, reset bila bolong.
  const settings = await loadSettings();
  void recordStudyActivity().catch(() => {});
  if (settings.last_completed_on === day) {
    scheduleProgramDataPush(true);
    return; // sesi kedua di hari sama — streak tetap
  }
  const yesterday = addDaysISO(day, -1);
  const nextStreak = settings.last_completed_on === yesterday ? settings.streak_days + 1 : 1;
  await persistSettings(userId, {
    ...settings,
    streak_days: nextStreak,
    last_completed_on: day,
  });
  scheduleProgramDataPush(true);
}

/**
 * Konfirmasi Hari Healing selesai bila tidak ada kartu jatuh tempo hari ini,
 * agar streak Program Harian dan streak global tetap terjaga.
 */
export async function completeHealingRestDay(date?: string): Promise<void> {
  await completeSession(
    { introduced: 0, reviewed: 0, correct: 0, total: 0, durationSeconds: 0 },
    date
  );
}

// ── Log & Transparansi Harian ───────────────────────────────────────────

function isFastTrackedProgress(p: ProgramProgress): boolean {
  if (p.due_date !== GRADUATED_DUE) return false;
  if (!p.introduced_on) return true;
  // Kompatibilitas mundur: baris fast-track lama menaruh introduced_on === tanggal last_reviewed_at
  const revDate = p.last_reviewed_at ? p.last_reviewed_at.slice(0, 10) : '';
  return p.interval_days >= 9999 && p.lapses === 0 && Boolean(revDate) && p.introduced_on === revDate;
}

async function loadProgramLogsRaw(userId: string): Promise<ProgramLogEntry[]> {
  try {
    const rows = await selectSql<any>(
      `SELECT * FROM chinese_program_log WHERE user_id = ? ORDER BY log_date DESC, created_at DESC;`,
      [userId]
    );
    return rows.map((r) => ({
      id: r.id,
      log_date: r.log_date,
      words_introduced: Number(r.words_introduced || 0),
      words_reviewed: Number(r.words_reviewed || 0),
      accuracy: Number(r.accuracy || 0),
      duration_seconds: Number(r.duration_seconds || 0),
      created_at: r.created_at || '',
    }));
  } catch {
    return [];
  }
}

function compute7dAccuracy(logs: ProgramLogEntry[], day: string): { pct: number | null; reviewedTotal: number } {
  const cutoff = addDaysISO(day, -6);
  let weightedSum = 0;
  let totalItems = 0;
  for (const log of logs) {
    if (log.log_date < cutoff || log.log_date > day) continue;
    const count = log.words_introduced + log.words_reviewed;
    if (count <= 0) continue;
    weightedSum += log.accuracy * count;
    totalItems += count;
  }
  return {
    pct: totalItems > 0 ? Math.round((weightedSum / totalItems) * 100) : null,
    reviewedTotal: totalItems,
  };
}

/**
 * Riwayat transparan Program Harian:
 * - Kalender kehadiran hari demi hari (Aktif / Healing / Bolos) sejak mulai program.
 * - Daftar kosakata yang dipelajari pada tiap tanggal (bisa dibuka & diulang kapan saja).
 * - Daftar kosakata yang dilewati via Fast-Track (bisa ditarik ulang bila ada yang lupa).
 * - Rata-rata akurasi 7 hari terakhir (kompas zona sweet-spot 80–90%).
 */
export async function getProgramTransparency(date?: string): Promise<ProgramTransparencyData> {
  const day = date || todayISO();
  await syncProgramFromCloud();
  const userId = getActiveUserId();
  const [settings, progress, logs] = await Promise.all([
    loadSettings(),
    loadAllProgressRaw(userId),
    loadProgramLogsRaw(userId),
  ]);

  const sprint = normalizeHolidaySprint(settings.holiday_sprint);
  const healingSet = new Set(sprint.healingDates);

  // Kelompokkan kata dipelajari per tanggal vs kata yang di-Fast-Track
  const wordsByDate = new Map<string, TrackedWordEntry[]>();
  const fastTrackedWords: TrackedWordEntry[] = [];

  for (const p of progress) {
    const word = getCurriculumWord(p.id);
    if (!word) continue;
    if (isFastTrackedProgress(p)) {
      fastTrackedWords.push({ word, progress: p });
    } else if (p.introduced_on) {
      const list = wordsByDate.get(p.introduced_on) || [];
      list.push({ word, progress: p });
      wordsByDate.set(p.introduced_on, list);
    }
  }

  // Kelompokkan log sesi per tanggal
  const logsByDate = new Map<string, ProgramLogEntry[]>();
  for (const log of logs) {
    const list = logsByDate.get(log.log_date) || [];
    list.push(log);
    logsByDate.set(log.log_date, list);
  }

  // Rentang tanggal menghormati program_started_on sebagai batas awal (agar tanggal sebelum mulai tidak muncul sebagai bolos)
  const minWindow = addDaysISO(day, -59);
  let startDate: string;
  if (settings.program_started_on) {
    startDate = settings.program_started_on < minWindow ? minWindow : settings.program_started_on;
  } else {
    const earliestCandidates: string[] = [];
    for (const d of wordsByDate.keys()) earliestCandidates.push(d);
    for (const d of logsByDate.keys()) earliestCandidates.push(d);
    earliestCandidates.sort();
    startDate =
      earliestCandidates.length > 0
        ? earliestCandidates[0] < minWindow
          ? minWindow
          : earliestCandidates[0]
        : day;
  }
  if (startDate > day) startDate = day;

  const routineStart = settings.routine_started_on || null;

  const days: DailyHistoryDay[] = [];
  let activeDaysCount = 0;
  let healingDaysCount = 0;
  let missedDaysCount = 0;

  let cursor = day;
  let guard = 0;
  while (cursor >= startDate && guard < 62) {
    const dayLogs = logsByDate.get(cursor) || [];
    const learnedWords = wordsByDate.get(cursor) || [];
    const isHealing = healingSet.has(cursor);

    const wordsIntroducedFromLogs = dayLogs.reduce((a, b) => a + b.words_introduced, 0);
    const wordsReviewedFromLogs = dayLogs.reduce((a, b) => a + b.words_reviewed, 0);
    const durationSeconds = dayLogs.reduce((a, b) => a + b.duration_seconds, 0);

    let accWeighted = 0;
    let accTotal = 0;
    for (const l of dayLogs) {
      const cnt = l.words_introduced + l.words_reviewed;
      if (cnt > 0) {
        accWeighted += l.accuracy * cnt;
        accTotal += cnt;
      }
    }
    const accuracyPct = accTotal > 0 ? Math.round((accWeighted / accTotal) * 100) : null;

    const hasActivity = dayLogs.length > 0 || learnedWords.length > 0;
    let status: DayAttendanceStatus;
    if (isHealing) {
      status = 'healing';
      healingDaysCount++;
    } else if (hasActivity) {
      status = 'active';
      activeDaysCount++;
    } else if (cursor === day) {
      status = 'today_pending';
    } else if (routineStart && cursor < routineStart) {
      status = 'warmup';
    } else {
      status = 'missed';
      missedDaysCount++;
    }

    days.push({
      date: cursor,
      status,
      sessionsCount: dayLogs.length,
      wordsIntroducedCount: Math.max(learnedWords.length, wordsIntroducedFromLogs),
      wordsReviewedCount: wordsReviewedFromLogs,
      accuracyPct,
      durationSeconds,
      learnedWords,
    });

    cursor = addDaysISO(cursor, -1);
    guard++;
  }

  // Kelompokkan kosakata ke dalam kantong Ulasan Mingguan (ditambatkan ke routine_started_on atau startDate)
  const weekAnchor = routineStart && routineStart >= startDate ? routineStart : startDate;
  const weekMap = new Map<
    string,
    {
      id: string;
      label: string;
      startDate: string;
      endDate: string;
      isWarmup: boolean;
      activeDays: number;
      totalDaysInRange: number;
      words: TrackedWordEntry[];
      seenIds: Set<string>;
      order: number;
    }
  >();

  // Urutkan kronologis agar daftar kata di dalam minggu rapi dari hari pertama ke terakhir
  for (const d of [...days].reverse()) {
    let bucketKey: string;
    let label: string;
    let bStart: string;
    let bEnd: string;
    let isWarmup = false;
    let order = 0;

    if (routineStart && d.date < weekAnchor) {
      bucketKey = 'warmup';
      label = 'Masa Uji Coba (Pra-Rutin)';
      bStart = startDate;
      bEnd = addDaysISO(weekAnchor, -1);
      isWarmup = true;
      order = -1;
    } else {
      const diff = Math.max(0, daysBetweenISO(weekAnchor, d.date));
      const wkIdx = Math.floor(diff / 7);
      bucketKey = `week_${wkIdx + 1}`;
      label = `Minggu ${wkIdx + 1}`;
      bStart = addDaysISO(weekAnchor, wkIdx * 7);
      const rawEnd = addDaysISO(bStart, 6);
      bEnd = rawEnd > day ? day : rawEnd;
      order = wkIdx + 1;
    }

    let bucket = weekMap.get(bucketKey);
    if (!bucket) {
      bucket = {
        id: bucketKey,
        label,
        startDate: bStart,
        endDate: bEnd,
        isWarmup,
        activeDays: 0,
        totalDaysInRange: 0,
        words: [],
        seenIds: new Set(),
        order,
      };
      weekMap.set(bucketKey, bucket);
    }

    bucket.totalDaysInRange++;
    if (d.status === 'active' || d.status === 'healing') {
      bucket.activeDays++;
    }
    for (const entry of d.learnedWords) {
      if (!bucket.seenIds.has(entry.word.id)) {
        bucket.seenIds.add(entry.word.id);
        bucket.words.push(entry);
      }
    }
  }

  const weeks: WeeklyReviewBucket[] = Array.from(weekMap.values())
    .sort((a, b) => {
      if (a.isWarmup !== b.isWarmup) return a.isWarmup ? 1 : -1;
      return b.order - a.order;
    })
    .map((b) => ({
      id: b.id,
      label: b.label,
      startDate: b.startDate,
      endDate: b.endDate,
      isWarmup: b.isWarmup,
      activeDays: b.activeDays,
      totalDaysInRange: b.totalDaysInRange,
      words: b.words,
      weakWordsCount: b.words.filter(
        (e) =>
          e.progress.lapses > 0 ||
          e.progress.stage === 'new' ||
          e.progress.stage === 'recognition' ||
          e.progress.stage === 'recall'
      ).length,
      masteredOrProductionCount: b.words.filter(
        (e) =>
          e.progress.due_date === GRADUATED_DUE ||
          e.progress.stage === 'mastery' ||
          e.progress.stage === 'production'
      ).length,
    }));

  const acc7d = compute7dAccuracy(logs, day);

  return {
    startedOn: settings.program_started_on,
    routineStartedOn: routineStart,
    days,
    weeks,
    activeDaysCount,
    healingDaysCount,
    missedDaysCount,
    accuracy7dPct: acc7d.pct,
    reviewed7dTotal: acc7d.reviewedTotal,
    fastTrackedWords,
  };
}

// ── Ringkasan program ───────────────────────────────────────────────────

export async function getProgramSummary(date?: string): Promise<ProgramSummary> {
  const day = date || todayISO();
  await syncProgramFromCloud();
  const userId = getActiveUserId();
  const [settings, progress, curriculum, logs] = await Promise.all([
    loadSettings(),
    loadAllProgressRaw(userId),
    Promise.resolve(getCurriculumOrder()),
    loadProgramLogsRaw(userId),
  ]);

  const sprint = normalizeHolidaySprint(settings.holiday_sprint);
  const active = progress.filter((p) => p.due_date !== GRADUATED_DUE);
  const dueRows = active.filter((p) => p.due_date <= day);
  const debtCount = dueRows.filter((p) => p.due_date < day).length;
  const dueTodayOnly = dueRows.length - debtCount;
  const progressById = new Map(progress.map((p) => [p.id, p]));
  const acc7d = compute7dAccuracy(logs, day);

  const forecast = Array.from({ length: 7 }, (_, i) => {
    const d = addDaysISO(day, i);
    return { date: d, count: active.filter((p) => p.due_date === d).length };
  });

  const levelProgress: LevelProgressItem[] = ([1, 2, 3, 4] as const).map((level) => {
    const words = getCurriculumByLevel(level);
    let introduced = 0;
    let graduated = 0;
    let activeCount = 0;
    for (const w of words) {
      const p = progressById.get(w.id);
      if (!p) continue;
      introduced++;
      if (p.due_date === GRADUATED_DUE) graduated++;
      else activeCount++;
    }
    return {
      level,
      total: words.length,
      introduced,
      graduated,
      active: activeCount,
      remaining: Math.max(0, words.length - introduced),
    };
  });

  return {
    started: Boolean(settings.program_started_on),
    target: settings.daily_new_target,
    streakDays: settings.streak_days,
    dueCount: dueRows.length,
    dueTodayOnly,
    newDoneTotal: progress.length,
    masteredCount: progress.filter((p) => p.due_date === GRADUATED_DUE).length,
    debtCount,
    totalCurriculum: curriculum.length,
    forecast,
    snowballThreshold: sprint.snowballThreshold,
    snowballActive: dueRows.length > sprint.snowballThreshold,
    isHealingToday: sprint.healingDates.includes(day),
    holidaySprint: sprint,
    levelProgress,
    accuracy7dPct: acc7d.pct,
  };
}
