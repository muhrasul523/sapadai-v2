import type { AuthRole } from '../types/sapadai';

export type GenderTermMode = 'both' | 'L' | 'P';

export interface GenderTerms {
  mode: GenderTermMode;
  /** "Dai" | "Daiyah" | "Dai / Daiyah" */
  dai: string;
  /** "Dai" | "Daiyah" | "Dai & Daiyah" */
  daiLong: string;
  /** "Murabbi" | "Murabbiyah" | "Murabbi / Murabbiyah" */
  murabbi: string;
  /** "Murabbi" | "Murabbiyah" | "Murabbi & Murabbiyah" */
  murabbiLong: string;
  /** "Karya Unggulan Dai" | "Karya Unggulan Daiyah" | "Karya Unggulan Dai" */
  kudFull: string;
  /** "Bonus KUD" */
  bonusKud: string;
  /** "Istri" | "Suami" | "Istri/Suami" */
  pasangan: string;
}

/**
 * Menentukan peristilahan gender secara kontekstual:
 * - Super Admin tanpa filter gender -> "Dai / Daiyah" & "Murabbi / Murabbiyah"
 * - Super Admin dengan filter Dai (L), atau role Admin / Dai -> hanya "Dai" & "Murabbi"
 * - Super Admin dengan filter Daiyah (P), atau role Admin Muslimah / Daiyah -> hanya "Daiyah" & "Murabbiyah"
 */
export function getGenderTerms(
  role: AuthRole,
  activeGenderFilter: 'ALL' | 'L' | 'P' = 'ALL'
): GenderTerms {
  let mode: GenderTermMode = 'both';
  if (role === 'admin' || role === 'dai') {
    mode = 'L';
  } else if (role === 'admin_muslimah' || role === 'daiyah') {
    mode = 'P';
  } else if (activeGenderFilter === 'L') {
    mode = 'L';
  } else if (activeGenderFilter === 'P') {
    mode = 'P';
  }

  if (mode === 'L') {
    return {
      mode,
      dai: 'Dai',
      daiLong: 'Dai',
      murabbi: 'Murabbi',
      murabbiLong: 'Murabbi',
      kudFull: 'Karya Unggulan Dai',
      bonusKud: 'Bonus KUD',
      pasangan: 'Istri',
    };
  }
  if (mode === 'P') {
    return {
      mode,
      dai: 'Daiyah',
      daiLong: 'Daiyah',
      murabbi: 'Murabbiyah',
      murabbiLong: 'Murabbiyah',
      kudFull: 'Karya Unggulan Daiyah',
      bonusKud: 'Bonus KUD',
      pasangan: 'Suami',
    };
  }
  return {
    mode,
    dai: 'Dai / Daiyah',
    daiLong: 'Dai & Daiyah',
    murabbi: 'Murabbi / Murabbiyah',
    murabbiLong: 'Murabbi & Murabbiyah',
    kudFull: 'Karya Unggulan Dai',
    bonusKud: 'Bonus KUD',
    pasangan: 'Istri / Suami',
  };
}
