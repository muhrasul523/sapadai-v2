import React, { createContext, useContext } from 'react';
import type { KelompokDai } from '../types/sapadai';
import { KELOMPOK_FILTER_ALL } from '../utils/kelompokHelpers';

export interface KelompokFilterContextValue {
  /** True untuk Super Admin, Admin Ikhwan, dan Admin Muslimah */
  canUseKelompokFilter: boolean;
  kelompokList: KelompokDai[];
  myPjKelompoks: KelompokDai[];
  activeKelompokFilter: string;
  setActiveKelompokFilter: (value: string) => void;
  totalRoleScopedCount: number;
  filteredScopedCount: number;
  isKelompokFiltered: boolean;
  selectedKelompok: KelompokDai | null;
}

const DEFAULT_VALUE: KelompokFilterContextValue = {
  canUseKelompokFilter: false,
  kelompokList: [],
  myPjKelompoks: [],
  activeKelompokFilter: KELOMPOK_FILTER_ALL,
  setActiveKelompokFilter: () => {},
  totalRoleScopedCount: 0,
  filteredScopedCount: 0,
  isKelompokFiltered: false,
  selectedKelompok: null,
};

const KelompokFilterContext = createContext<KelompokFilterContextValue>(DEFAULT_VALUE);

export const KelompokFilterProvider: React.FC<{
  value: KelompokFilterContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <KelompokFilterContext.Provider value={value}>{children}</KelompokFilterContext.Provider>
);

export function useKelompokFilter(): KelompokFilterContextValue {
  return useContext(KelompokFilterContext);
}
