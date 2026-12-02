import {HttpError} from '../../utils/http.js';
import {localToUtc} from '../care-planning/recurrence.js';
import {CURRENT_LOOKBACK_DAYS, DAY_MS, EARLY_MATCH_MINUTES, MINUTE_MS, RETROSPECTIVE_DAYS} from './policy.js';

export interface PerformedLocal {
  date: string;
  time: string;
}

export type CareOutcome = 'care-performed' | 'checked-ok' | 'checked-concern';

export interface MatchableOccurrence {
  id: string;
  careScheduleId?: string;
  taskKind: 'direct' | 'check';
  state: 'open' | 'completed' | 'cancelled';
  due: number;
  revisionStart: number;
  revisionEnd?: number;
}

const earlyMatchMs = EARLY_MATCH_MINUTES * MINUTE_MS;

export function actualPerformance(local: PerformedLocal | undefined, timezone: string, now: Date, earliest: number): Date {
  const performed = local ? localToUtc(local.date, local.time, timezone) : now;
  if (!performed) throw new HttpError(422, 'Jam setempat tidak tersedia. Pilih jam lain.', 'INVALID_PERFORMED_TIME');
  const time = performed.getTime();
  if (time > now.getTime()) throw new HttpError(422, 'Perawatan belum bisa dicatat untuk waktu yang akan datang.', 'PERFORMED_TIME_FUTURE');
  if (time < now.getTime() - RETROSPECTIVE_DAYS * DAY_MS) {
    throw new HttpError(422, `Catat kegiatan yang terjadi dalam ${RETROSPECTIVE_DAYS} hari terakhir.`, 'PERFORMED_TIME_TOO_OLD');
  }
  if (time < earliest) throw new HttpError(422, 'Pilih waktu setelah Pet mulai dicatat dan kepemilikannya dikonfirmasi.', 'PERFORMED_TIME_BEFORE_OWNERSHIP');
  return performed;
}

function revisionActive(occurrence: MatchableOccurrence, performed: number) {
  return occurrence.revisionStart <= performed && (occurrence.revisionEnd === undefined || performed < occurrence.revisionEnd);
}

export function latestDirectOpportunities<T extends MatchableOccurrence>(occurrences: T[], performed: number): T[] {
  const eligible = occurrences.filter(occurrence =>
    occurrence.taskKind === 'direct' && occurrence.state !== 'cancelled' &&
    occurrence.due >= performed - CURRENT_LOOKBACK_DAYS * DAY_MS &&
    occurrence.due <= performed + earlyMatchMs && revisionActive(occurrence, performed));
  const latest = eligible.reduce((value, occurrence) => Math.max(value, occurrence.due), -Infinity);
  // Include already-completed opportunities so duplicate presses cannot consume an older open one.
  return eligible.filter(occurrence => occurrence.due === latest);
}

export function explicitOpportunity(
  selected: MatchableOccurrence, alternatives: MatchableOccurrence[], performed: number, now: number,
  outcome: CareOutcome, allowUnscheduled: boolean,
): boolean {
  if (selected.state !== 'open') {
    throw new HttpError(409, selected.state === 'cancelled' ? 'Jadwal ini telah dibatalkan.' : 'Kegiatan ini sudah tercatat.',
      selected.state === 'cancelled' ? 'OCCURRENCE_CANCELLED' : 'OCCURRENCE_COMPLETED');
  }
  if (selected.taskKind === 'direct' && outcome !== 'care-performed') {
    throw new HttpError(422, 'Jadwal ini memerlukan konfirmasi tindakan perawatan.', 'OUTCOME_NOT_ALLOWED');
  }
  if (selected.due < now - RETROSPECTIVE_DAYS * DAY_MS) {
    throw new HttpError(422, 'Jadwal sudah di luar batas waktu pencatatan.', 'OCCURRENCE_TOO_OLD');
  }
  if (performed < selected.due - earlyMatchMs) {
    if (outcome === 'care-performed' && allowUnscheduled) return false;
    throw new HttpError(409, 'Waktu kegiatan terlalu awal untuk jadwal ini.', 'OCCURRENCE_TOO_EARLY');
  }
  if (!revisionActive(selected, performed)) {
    throw new HttpError(409, 'Jadwal ini tidak berlaku saat kegiatan dilakukan.', 'OCCURRENCE_NOT_EFFECTIVE');
  }
  if (alternatives.some(occurrence => occurrence.state !== 'cancelled' &&
    occurrence.taskKind === selected.taskKind && occurrence.due > selected.due && occurrence.due <= performed &&
    revisionActive(occurrence, performed))) {
    throw new HttpError(409, 'Saat kegiatan dilakukan sudah ada jadwal yang lebih baru.', 'OCCURRENCE_SUPERSEDED');
  }
  return true;
}
