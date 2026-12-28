import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  Calculator,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  HeartHandshake,
  Layers,
  Lock,
  MapPin,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Unlock,
  Wallet,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortableHeader,
  TablePagination,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import {
  compareProvinsiByCode,
  comparePulauByCode,
  sortPulauByCode,
  wilayahService,
  type WilayahProvinsi,
} from '../services/wilayahService';
import { NumericInput } from '../components/NumericInput';
import { SmartLoader } from '../components/SmartLoader';
import type {
  KafalahTariffConfig,
  KinerjaInitData,
  KinerjaLevelColor,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  UserAccount,
} from '../types/sapadai';
import {
  formatNumberId,
  formatRupiah as formatCurrencyId,
  roundToRibuan,
} from '../utils/formatters';
import { lookupTariffMap, normalizeLookupKey } from '../utils/kafalahCalculation';
import {
  computeIndicatorWeights,
  DEFAULT_KINERJA_SCORING_CONFIG,
  formatScoreId,
  formatWeightId,
  getLevelColorClasses,
  normalizeKinerjaScoringConfig,
  resolveLevelForScore,
} from '../utils/kinerjaScoring';
import { isActiveDaiStatus } from '../utils/kinerjaHelpers';

interface BobotKinerjaModuleProps {
  currentUser: UserAccount;
  config: KinerjaScoringConfig;
  kinerjaInit?: KinerjaInitData | null;
  reports?: KinerjaReportRecord[];
  allUsers?: UserAccount[];
  isSaving?: boolean;
  onSaveConfig: (next: KinerjaScoringConfig) => Promise<boolean>;
  onRefreshAmanah?: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const COLOR_OPTIONS: { value: KinerjaLevelColor; label: string; dot: string }[] = [
  { value: 'emerald', label: 'Hijau (Emerald)', dot: '#10b981' },
  { value: 'sky', label: 'Biru (Sky)', dot: '#0ea5e9' },
  { value: 'amber', label: 'Kuning (Amber)', dot: '#f59e0b' },
  { value: 'rose', label: 'Merah (Rose)', dot: '#f43f5e' },
  { value: 'violet', label: 'Ungu (Violet)', dot: '#8b5cf6' },
];

export const BobotKinerjaModule: React.FC<BobotKinerjaModuleProps> = ({
  config,
  kinerjaInit,
  reports = [],
  allUsers = [],
  isSaving = false,
  onSaveConfig,
  onRefreshAmanah,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<
    'nilai_kinerja' | 'karya_unggulan' | 'tarif_kafalah' | 'aturan_umum'
  >('nilai_kinerja');
  const [draft, setDraft] = useState<KinerjaScoringConfig>(() =>
    normalizeKinerjaScoringConfig(config)
  );
  const [resetModalOpen, setResetModalOpen] = useState(false);

  // Master provinsi Indonesia untuk Tunjangan Wilayah
  const [provinces, setProvinces] = useState<WilayahProvinsi[]>([]);
  const [loadingProvinces, setLoadingProvinces] = useState(false);

  // Filter & sinkronisasi untuk Bagian 3 (Tarif Kafalah)
  const [amanahSearch, setAmanahSearch] = useState('');
  const [amanahOnlyNonZero, setAmanahOnlyNonZero] = useState(false);
  const [syncingAmanah, setSyncingAmanah] = useState(false);

  const [wilayahSearch, setWilayahSearch] = useState('');
  const [wilayahPulauFilter, setWilayahPulauFilter] = useState('ALL');
  const [wilayahOnlyRelevant, setWilayahOnlyRelevant] = useState(false);

  type AmanahSortKey = 'nama' | 'jmlLaporan' | 'nominal';
  type WilayahSortKey = 'nama' | 'pulau' | 'jmlSdm' | 'nominal';
  const [amanahSort, setAmanahSort] = useState<{ key: AmanahSortKey; dir: SortDirection } | null>(null);
  const [wilayahSort, setWilayahSort] = useState<{ key: WilayahSortKey; dir: SortDirection } | null>(null);

  // Simulasi cepat
  const [simValues, setSimValues] = useState<Record<string, number>>({});
  const [simKarya, setSimKarya] = useState<Record<string, number>>({
    a1_jml: 1,
    a2_jml: 0,
    a3_jml: 0,
    a4_jml: 1,
    a5_jml: 0,
  });

  const lastSyncedConfigKeyRef = useRef<string>('');

  const serializeComparableConfig = (cfg: KinerjaScoringConfig): string => {
    const norm = normalizeKinerjaScoringConfig(cfg);
    return JSON.stringify({
      indicators: norm.indicators,
      levels: norm.levels,
      karyaUnggulan: norm.karyaUnggulan,
      kafalahTariff: norm.kafalahTariff,
    });
  };

  useEffect(() => {
    const normalized = normalizeKinerjaScoringConfig(config);
    const key = serializeComparableConfig(normalized);
    if (lastSyncedConfigKeyRef.current !== key) {
      lastSyncedConfigKeyRef.current = key;
      setDraft(normalized);
    }
  }, [config]);

  const hasUnsavedChanges = useMemo(
    () => serializeComparableConfig(draft) !== serializeComparableConfig(config),
    [draft, config]
  );

  useEffect(() => {
    let mounted = true;
    setLoadingProvinces(true);
    wilayahService
      .loadMaster()
      .then((master) => {
        if (mounted && Array.isArray(master?.provinsi)) {
          setProvinces(master.provinsi);
        }
      })
      .catch(() => {
        // Fallback diam-diam jika file lokal wilayah gagal dimuat
      })
      .finally(() => {
        if (mounted) setLoadingProvinces(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const weightSummary = useMemo(
    () => computeIndicatorWeights(draft.indicators),
    [draft.indicators]
  );

  type IndicatorSortKey = 'aktif' | 'label' | 'target' | 'satuan' | 'prioritas' | 'bobot' | 'nilaiMaks' | 'berlakuUntuk';
  type KaryaSortKey = 'aktif' | 'kode' | 'label' | 'satuan' | 'nominalRp' | 'simQty' | 'simSub';
  const [indSort, setIndSort] = useState<{ key: IndicatorSortKey; dir: SortDirection } | null>(null);
  const [karyaSort, setKaryaSort] = useState<{ key: KaryaSortKey; dir: SortDirection } | null>(null);

  const toggleIndSort = (key: IndicatorSortKey) => {
    setIndSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const isText = key === 'label' || key === 'satuan' || key === 'berlakuUntuk';
      return { key, dir: isText ? 'asc' : 'desc' };
    });
  };

  const toggleKaryaSort = (key: KaryaSortKey) => {
    setKaryaSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const isText = key === 'kode' || key === 'label' || key === 'satuan';
      return { key, dir: isText ? 'asc' : 'desc' };
    });
  };

  const sortedIndicatorEntries = useMemo(() => {
    const list = weightSummary.items.map((item, origIdx) => ({ item, origIdx }));
    if (!indSort) return list;
    const factor = indSort.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      switch (indSort.key) {
        case 'aktif':
          cmp = Number(a.item.aktif && a.item.prioritas > 0) - Number(b.item.aktif && b.item.prioritas > 0);
          break;
        case 'label':
          cmp = a.item.label.localeCompare(b.item.label, 'id', { sensitivity: 'base' });
          break;
        case 'target':
          cmp = a.item.target - b.item.target;
          break;
        case 'satuan':
          cmp = a.item.satuan.localeCompare(b.item.satuan, 'id', { sensitivity: 'base' });
          break;
        case 'prioritas':
          cmp = a.item.prioritas - b.item.prioritas;
          break;
        case 'bobot':
          cmp = a.item.bobot - b.item.bobot;
          break;
        case 'nilaiMaks':
          cmp = a.item.nilaiMaks - b.item.nilaiMaks;
          break;
        case 'berlakuUntuk':
          cmp = a.item.berlakuUntuk.localeCompare(b.item.berlakuUntuk, 'id', { sensitivity: 'base' });
          break;
      }
      return cmp !== 0 ? cmp * factor : a.origIdx - b.origIdx;
    });
    return list;
  }, [weightSummary.items, indSort]);

  const sortedKaryaEntries = useMemo(() => {
    const list = draft.karyaUnggulan.map((ku, origIdx) => {
      const qty = Math.max(0, Number(simKarya[ku.key] || 0));
      const sub = ku.aktif ? qty * Math.max(0, ku.nominalRp) : 0;
      return { ku, origIdx, qty, sub };
    });
    if (!karyaSort) return list;
    const factor = karyaSort.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      switch (karyaSort.key) {
        case 'aktif':
          cmp = Number(a.ku.aktif) - Number(b.ku.aktif);
          break;
        case 'kode':
          cmp = a.ku.kode.localeCompare(b.ku.kode, 'id', { numeric: true });
          break;
        case 'label':
          cmp = a.ku.label.localeCompare(b.ku.label, 'id', { sensitivity: 'base' });
          break;
        case 'satuan':
          cmp = a.ku.satuan.localeCompare(b.ku.satuan, 'id', { sensitivity: 'base' });
          break;
        case 'nominalRp':
          cmp = a.ku.nominalRp - b.ku.nominalRp;
          break;
        case 'simQty':
          cmp = a.qty - b.qty;
          break;
        case 'simSub':
          cmp = a.sub - b.sub;
          break;
      }
      return cmp !== 0 ? cmp * factor : a.origIdx - b.origIdx;
    });
    return list;
  }, [draft.karyaUnggulan, simKarya, karyaSort]);

  // Validasi kontinuitas 4 level
  const levelValidation = useMemo(() => {
    const issues: string[] = [];
    const sorted = [...draft.levels].sort((a, b) => b.minScore - a.minScore);
    if (sorted.length !== 4) {
      issues.push('Harus tepat 4 level penilaian.');
    }
    sorted.forEach((lvl) => {
      if (!lvl.nama.trim()) issues.push(`Nama Level ${lvl.urutan} tidak boleh kosong.`);
      if (lvl.minScore > lvl.maxScore) {
        issues.push(`Batas bawah "${lvl.nama}" (${lvl.minScore}) lebih besar dari batas atas (${lvl.maxScore}).`);
      }
    });
    if (sorted.length === 4) {
      if (sorted[0].maxScore < 100) {
        issues.push(`Batas atas level tertinggi sebaiknya mencapai 100 (saat ini ${sorted[0].maxScore}).`);
      }
      if (sorted[3].minScore > 0) {
        issues.push(`Batas bawah level terendah sebaiknya dimulai dari 0 (saat ini ${sorted[3].minScore}).`);
      }
      for (let i = 0; i < sorted.length - 1; i++) {
        const upper = sorted[i];
        const lower = sorted[i + 1];
        if (lower.maxScore >= upper.minScore) {
          issues.push(
            `Rentang "${upper.nama}" (${upper.minScore}–${upper.maxScore}) tumpang tindih dengan "${lower.nama}" (${lower.minScore}–${lower.maxScore}).`
          );
        }
      }
    }
    return issues;
  }, [draft.levels]);

  // Simulasi nilai kinerja
  const simResult = useMemo(() => {
    let total = 0;
    const rows = weightSummary.items
      .filter((i) => i.bobot > 0)
      .map((item) => {
        const aktual = simValues[String(item.key)] ?? item.target;
        const ratio = item.target > 0 ? aktual / item.target : 0;
        const eff = draft.capIndicatorAt100 ? Math.min(1, Math.max(0, ratio)) : Math.max(0, ratio);
        const skor = eff * item.nilaiMaks;
        total += skor;
        return { ...item, aktual, skor };
      });
    const clamped = Math.round(Math.max(0, Math.min(100, total)) * 100) / 100;
    const level = resolveLevelForScore(clamped, draft.levels);
    return { rows, total: clamped, level };
  }, [weightSummary.items, simValues, draft.capIndicatorAt100, draft.levels]);

  const simKaryaTotalRp = useMemo(() => {
    return draft.karyaUnggulan.reduce((sum, item) => {
      if (!item.aktif) return sum;
      const qty = Math.max(0, Number(simKarya[item.key] || 0));
      return sum + qty * Math.max(0, item.nominalRp);
    }, 0);
  }, [draft.karyaUnggulan, simKarya]);

  const updateIndicator = (
    idx: number,
    patch: Partial<KinerjaScoringConfig['indicators'][number]>
  ) => {
    setDraft((prev) => {
      const next = [...prev.indicators];
      const current = { ...next[idx], ...patch };
      if (patch.aktif === true && current.prioritas <= 0) {
        current.prioritas = 1;
      }
      if (patch.aktif === false) {
        current.prioritas = 0;
      }
      if (patch.prioritas !== undefined) {
        current.aktif = patch.prioritas > 0;
      }
      next[idx] = current;
      return { ...prev, indicators: next };
    });
  };

  const updateLevel = (
    idx: number,
    patch: Partial<KinerjaScoringConfig['levels'][number]>
  ) => {
    setDraft((prev) => {
      const next = [...prev.levels];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, levels: next };
    });
  };

  const autoSnapLevelRanges = () => {
    setDraft((prev) => {
      const sorted = [...prev.levels].sort((a, b) => b.minScore - a.minScore);
      const fixed = sorted.map((lvl, i) => {
        const minScore = i === sorted.length - 1 ? 0 : Math.max(0, Math.min(99, lvl.minScore));
        const maxScore =
          i === 0
            ? 100
            : Math.max(minScore, Math.round((sorted[i - 1].minScore - 0.01) * 100) / 100);
        return {
          ...lvl,
          urutan: i + 1,
          minScore,
          maxScore,
        };
      });
      return { ...prev, levels: fixed };
    });
    onToast('Rentang 4 level dirapikan otomatis tanpa celah maupun tumpang tindih.', 'info');
  };

  const updateKarya = (
    idx: number,
    patch: Partial<KinerjaScoringConfig['karyaUnggulan'][number]>
  ) => {
    setDraft((prev) => {
      const next = [...prev.karyaUnggulan];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, karyaUnggulan: next };
    });
  };

  const updateKafalahTariff = (patch: Partial<KafalahTariffConfig>) => {
    setDraft((prev) => ({
      ...prev,
      kafalahTariff: {
        ...prev.kafalahTariff,
        ...patch,
      },
    }));
  };

  const updateAmanahNominal = (amanahName: string, nominalRp: number) => {
    const cleanName = amanahName.trim();
    if (!cleanName) return;
    const safeVal = Math.max(0, Math.round(nominalRp || 0));
    setDraft((prev) => {
      const nextMap = { ...prev.kafalahTariff.tunjanganAmanah };
      // Hapus key duplikat beda kapitalisasi agar tidak ganda
      const normTarget = normalizeLookupKey(cleanName);
      Object.keys(nextMap).forEach((k) => {
        if (k !== cleanName && normalizeLookupKey(k) === normTarget) {
          delete nextMap[k];
        }
      });
      if (safeVal > 0) {
        nextMap[cleanName] = safeVal;
      } else {
        delete nextMap[cleanName];
      }
      return {
        ...prev,
        kafalahTariff: {
          ...prev.kafalahTariff,
          tunjanganAmanah: nextMap,
        },
      };
    });
  };

  const updateWilayahNominal = (provName: string, nominalRp: number) => {
    const cleanName = provName.trim();
    if (!cleanName) return;
    const safeVal = Math.max(0, Math.round(nominalRp || 0));
    setDraft((prev) => {
      const nextMap = { ...prev.kafalahTariff.tunjanganWilayah };
      const normTarget = normalizeLookupKey(cleanName);
      Object.keys(nextMap).forEach((k) => {
        if (k !== cleanName && normalizeLookupKey(k) === normTarget) {
          delete nextMap[k];
        }
      });
      if (safeVal > 0) {
        nextMap[cleanName] = safeVal;
      } else {
        delete nextMap[cleanName];
      }
      return {
        ...prev,
        kafalahTariff: {
          ...prev.kafalahTariff,
          tunjanganWilayah: nextMap,
        },
      };
    });
  };

  // Sinkron 1:1 dengan daftar Amanah resmi dari Menu Laporan Kinerja
  const { amanahRows, totalMasterAmanah, totalConfiguredAmanah } = useMemo(() => {
    const countMap = new Map<string, number>();
    reports.forEach((r) => {
      const raw = String(r.amanah || '').trim();
      if (!raw) return;
      const norm = normalizeLookupKey(raw);
      countMap.set(norm, (countMap.get(norm) || 0) + 1);
    });

    const uniqueByNorm = new Map<string, string>();
    const addLabel = (raw?: string) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const norm = normalizeLookupKey(clean);
      if (!uniqueByNorm.has(norm)) {
        uniqueByNorm.set(norm, clean);
      }
    };

    const masterAmanah =
      kinerjaInit?.amanah && kinerjaInit.amanah.length > 0
        ? kinerjaInit.amanah
        : ['Pengurus DPW / DPD', 'Pengurus MWC / MWRa', 'Guru / Pengajar', 'Lainnya'];
    masterAmanah.forEach(addLabel);
    reports.forEach((r) => addLabel(r.amanah));
    Object.keys(draft.kafalahTariff.tunjanganAmanah || {}).forEach(addLabel);

    const allMasterRows = Array.from(uniqueByNorm.entries()).map(([norm, nama]) => {
      const lookup = lookupTariffMap(draft.kafalahTariff.tunjanganAmanah, nama);
      return {
        nama,
        jmlLaporan: countMap.get(norm) || 0,
        nominal: lookup.nominal,
      };
    });

    const configuredCount = allMasterRows.filter((row) => row.nominal > 0).length;

    const q = amanahSearch.trim().toLowerCase();
    const filtered = allMasterRows.filter((row) => {
      if (amanahOnlyNonZero && row.nominal <= 0) return false;
      if (q && !row.nama.toLowerCase().includes(q)) return false;
      return true;
    });

    if (amanahSort) {
      const factor = amanahSort.dir === 'asc' ? 1 : -1;
      filtered.sort((a, b) => {
        let cmp = 0;
        if (amanahSort.key === 'nama') cmp = a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
        else if (amanahSort.key === 'jmlLaporan') cmp = a.jmlLaporan - b.jmlLaporan;
        else if (amanahSort.key === 'nominal') cmp = a.nominal - b.nominal;
        return cmp !== 0 ? cmp * factor : a.nama.localeCompare(b.nama, 'id');
      });
    }
    return {
      amanahRows: filtered,
      totalMasterAmanah: allMasterRows.length,
      totalConfiguredAmanah: configuredCount,
    };
  }, [
    kinerjaInit?.amanah,
    reports,
    draft.kafalahTariff.tunjanganAmanah,
    amanahSearch,
    amanahOnlyNonZero,
    amanahSort,
  ]);

  // Gabungkan semua Provinsi Indonesia + Provinsi Penempatan SDM + Saved Tariff
  const { wilayahRows, pulauOptions, totalConfiguredWilayah } = useMemo(() => {
    const sdmCountMap = new Map<string, number>();
    allUsers.forEach((u) => {
      if (u.role !== 'dai' && u.role !== 'daiyah') return;
      if (!isActiveDaiStatus(u.statusKeaktifan)) return;
      const prov = String(u.provinsiPenempatan || '').trim();
      if (!prov) return;
      const norm = normalizeLookupKey(prov);
      sdmCountMap.set(norm, (sdmCountMap.get(norm) || 0) + 1);
    });

    const provMap = new Map<string, { nama: string; pulau: string }>();
    provinces.forEach((p) => {
      const norm = normalizeLookupKey(p.nama);
      if (norm && !provMap.has(norm)) {
        provMap.set(norm, { nama: p.nama.trim(), pulau: p.pulau || 'Lainnya' });
      }
    });
    allUsers.forEach((u) => {
      const pName = String(u.provinsiPenempatan || '').trim();
      if (!pName) return;
      const norm = normalizeLookupKey(pName);
      if (norm && !provMap.has(norm)) {
        provMap.set(norm, { nama: pName, pulau: u.pulauPenempatan || 'Lainnya' });
      }
    });
    Object.keys(draft.kafalahTariff.tunjanganWilayah || {}).forEach((k) => {
      const norm = normalizeLookupKey(k);
      if (norm && !provMap.has(norm)) {
        provMap.set(norm, { nama: k.trim(), pulau: 'Lainnya' });
      }
    });

    const allList = Array.from(provMap.entries()).map(([norm, info]) => {
      const lookup = lookupTariffMap(draft.kafalahTariff.tunjanganWilayah, info.nama);
      return {
        nama: info.nama,
        pulau: info.pulau,
        jmlSdm: sdmCountMap.get(norm) || 0,
        nominal: lookup.nominal,
      };
    });

    const configuredCount = allList.filter((r) => r.nominal > 0).length;
    const uniquePulau = sortPulauByCode(
      Array.from(new Set(allList.map((r) => r.pulau).filter(Boolean)))
    );

    const q = wilayahSearch.trim().toLowerCase();
    const filtered = allList.filter((row) => {
      if (wilayahPulauFilter !== 'ALL' && row.pulau !== wilayahPulauFilter) return false;
      if (wilayahOnlyRelevant && row.jmlSdm === 0 && row.nominal <= 0) return false;
      if (
        q &&
        !row.nama.toLowerCase().includes(q) &&
        !row.pulau.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (wilayahSort) {
      const factor = wilayahSort.dir === 'asc' ? 1 : -1;
      filtered.sort((a, b) => {
        let cmp = 0;
        if (wilayahSort.key === 'nama') cmp = compareProvinsiByCode(a.nama, b.nama);
        else if (wilayahSort.key === 'pulau') cmp = comparePulauByCode(a.pulau, b.pulau);
        else if (wilayahSort.key === 'jmlSdm') cmp = a.jmlSdm - b.jmlSdm;
        else if (wilayahSort.key === 'nominal') cmp = a.nominal - b.nominal;
        return cmp !== 0 ? cmp * factor : compareProvinsiByCode(a.nama, b.nama);
      });
    } else {
      filtered.sort((a, b) => compareProvinsiByCode(a.nama, b.nama));
    }

    return {
      wilayahRows: filtered,
      pulauOptions: uniquePulau,
      totalConfiguredWilayah: configuredCount,
    };
  }, [
    provinces,
    allUsers,
    draft.kafalahTariff.tunjanganWilayah,
    wilayahSearch,
    wilayahPulauFilter,
    wilayahOnlyRelevant,
    wilayahSort,
  ]);

  const amanahPagination = useTablePagination(amanahRows, {
    defaultPageSize: 20,
    resetDeps: [amanahSearch, amanahOnlyNonZero, amanahSort?.key, amanahSort?.dir],
  });

  const wilayahPagination = useTablePagination(wilayahRows, {
    defaultPageSize: 20,
    resetDeps: [
      wilayahSearch,
      wilayahPulauFilter,
      wilayahOnlyRelevant,
      wilayahSort?.key,
      wilayahSort?.dir,
    ],
  });

  const toggleAmanahSort = (key: AmanahSortKey) => {
    setAmanahSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: key === 'nama' ? 'asc' : 'desc' };
    });
  };

  const toggleWilayahSort = (key: WilayahSortKey) => {
    setWilayahSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: key === 'nama' || key === 'pulau' ? 'asc' : 'desc' };
    });
  };

  const handleSyncAmanah = async () => {
    if (!onRefreshAmanah) return;
    setSyncingAmanah(true);
    try {
      await onRefreshAmanah();
      onToast('Daftar Amanah berhasil disinkronkan dari Menu Laporan Kinerja.', 'success');
    } catch {
      onToast('Gagal menyinkronkan daftar Amanah. Silakan coba lagi.', 'error');
    } finally {
      setSyncingAmanah(false);
    }
  };

  const handleSave = async () => {
    if (weightSummary.totalPrioritas <= 0) {
      onToast('Minimal satu indikator penilaian kinerja harus aktif dengan prioritas > 0 (cek Tab 1).', 'error');
      return;
    }
    if (levelValidation.length > 0) {
      onToast(`Periksa Tab 1 (Bobot & 4 Level): ${levelValidation[0]}`, 'error');
      return;
    }
    const ok = await onSaveConfig(draft);
    if (ok) {
      onToast(
        'Pengaturan Bobot Indikator, 4 Level, Bonus KUD & Tarif Kafalah berhasil disimpan.',
        'success'
      );
    }
  };

  const handleConfirmReset = () => {
    setDraft(normalizeKinerjaScoringConfig(DEFAULT_KINERJA_SCORING_CONFIG));
    setResetModalOpen(false);
    onToast('Pengaturan dikembalikan ke standar awal (belum disimpan — klik Simpan untuk menerapkan).', 'info');
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="surface-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <SlidersHorizontal className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Pengaturan Bobot &amp; Level Kinerja
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Atur bobot indikator penilaian kinerja (skala 0–100), batas 4 level, nominal Bonus KUD (Karya Unggulan Dai), dan seluruh tarif komponen Kafalah.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasUnsavedChanges && (
            <span className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Perubahan belum disimpan
            </span>
          )}
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            disabled={isSaving}
            className="btn-secondary text-xs whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Standar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="btn-primary text-xs whitespace-nowrap"
          >
            {isSaving ? <SmartLoader size="xs" inline tone="inherit" context="bobot-save" /> : <Save className="h-3.5 w-3.5" />}
            {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </div>

      {levelValidation.length > 0 && activeTab !== 'nilai_kinerja' && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Pengaturan belum dapat disimpan karena ada kendala di Tab 1 (4 Level Kinerja): {levelValidation[0]}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('nilai_kinerja')}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
          >
            Perbaiki di Tab 1
          </button>
        </div>
      )}

      {/* 4 Bagian Terpisah — Tab Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('nilai_kinerja')}
          className={`surface-card p-4 text-left transition-all cursor-pointer border-2 ${
            activeTab === 'nilai_kinerja' ? 'shadow-md' : 'opacity-80 hover:opacity-100'
          }`}
          style={{
            borderColor: activeTab === 'nilai_kinerja' ? 'var(--accent-primary)' : 'var(--border-subtle)',
            backgroundColor: activeTab === 'nilai_kinerja' ? 'var(--accent-soft)' : 'var(--bg-surface)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: activeTab === 'nilai_kinerja' ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
                  color: activeTab === 'nilai_kinerja' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Award className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--accent-primary)' }}>
                  Bagian 1 · Nilai Kinerja (0–100)
                </div>
                <div className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                  Bobot Indikator &amp; 4 Level
                </div>
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums shrink-0"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }}
            >
              {formatNumberId(weightSummary.totalPrioritas)} · 100
            </span>
          </div>
          <p className="text-[11px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Seluruh indikator angka laporan kinerja (Berkantor, Halakah, Khotbah, Dakwah Umum, Silaturahmi).
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('karya_unggulan')}
          className={`surface-card p-4 text-left transition-all cursor-pointer border-2 ${
            activeTab === 'karya_unggulan' ? 'shadow-md' : 'opacity-80 hover:opacity-100'
          }`}
          style={{
            borderColor: activeTab === 'karya_unggulan' ? '#d97706' : 'var(--border-subtle)',
            backgroundColor: activeTab === 'karya_unggulan' ? 'rgba(245,158,11,0.10)' : 'var(--bg-surface)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: activeTab === 'karya_unggulan' ? '#d97706' : 'var(--bg-surface-muted)',
                  color: activeTab === 'karya_unggulan' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Coins className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 truncate">
                  Bagian 2 · Bonus KUD
                </div>
                <div className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                  Bonus KUD — Karya Unggulan Dai
                </div>
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums shrink-0"
              style={{ backgroundColor: 'var(--bg-surface)', color: '#b45309' }}
            >
              {formatNumberId(draft.karyaUnggulan.filter((k) => k.aktif).length)} / 5 Aktif
            </span>
          </div>
          <p className="text-[11px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Dikalikan langsung dengan nominal rupiah per capaian untuk Bonus KUD (Karya Unggulan Dai).
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tarif_kafalah')}
          className={`surface-card p-4 text-left transition-all cursor-pointer border-2 ${
            activeTab === 'tarif_kafalah' ? 'shadow-md' : 'opacity-80 hover:opacity-100'
          }`}
          style={{
            borderColor: activeTab === 'tarif_kafalah' ? '#0f766e' : 'var(--border-subtle)',
            backgroundColor: activeTab === 'tarif_kafalah' ? 'rgba(13,148,136,0.10)' : 'var(--bg-surface)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: activeTab === 'tarif_kafalah' ? '#0f766e' : 'var(--bg-surface-muted)',
                  color: activeTab === 'tarif_kafalah' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Wallet className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 truncate">
                  Bagian 3 · Pengali Kafalah
                </div>
                <div className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                  Tarif &amp; Tunjangan Kafalah
                </div>
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums shrink-0"
              style={{ backgroundColor: 'var(--bg-surface)', color: '#0f766e' }}
            >
              {formatNumberId(totalConfiguredAmanah + totalConfiguredWilayah)} Tarif
            </span>
          </div>
          <p className="text-[11px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Atur Kafalah Pokok, Pengali Tunjangan Kinerja, Tunjangan Keluarga (Istri/Anak), Amanah, dan Wilayah.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('aturan_umum')}
          className={`surface-card p-4 text-left transition-all cursor-pointer border-2 ${
            activeTab === 'aturan_umum' ? 'shadow-md' : 'opacity-80 hover:opacity-100'
          }`}
          style={{
            borderColor: activeTab === 'aturan_umum' ? '#2563eb' : 'var(--border-subtle)',
            backgroundColor: activeTab === 'aturan_umum' ? 'rgba(37,99,235,0.09)' : 'var(--bg-surface)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: activeTab === 'aturan_umum' ? '#2563eb' : 'var(--bg-surface-muted)',
                  color: activeTab === 'aturan_umum' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <ShieldCheck className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 truncate">
                  Bagian 4 · Kebijakan
                </div>
                <div className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                  Aturan Kinerja &amp; Kafalah
                </div>
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold shrink-0"
              style={{ backgroundColor: 'var(--bg-surface)', color: '#1d4ed8' }}
            >
              3 Aturan
            </span>
          </div>
          <p className="text-[11px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Wajib verifikasi laporan, visibilitas rincian kafalah di akun Dai/Daiyah, dan batas maksimal kafalah bulanan.
          </p>
        </button>
      </div>

      {/* =====================================================================
          BAGIAN 1: BOBOT INDIKATOR KINERJA (0-100) + 4 LEVEL
         ===================================================================== */}
      {activeTab === 'nilai_kinerja' && (
        <div className="space-y-4">
          {/* Tabel Bobot Indikator */}
          <section className="surface-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Tabel Target, Prioritas, Bobot &amp; Nilai Maksimal Indikator
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Rumus otomatis: <strong>Bobot = Prioritas ÷ Total Prioritas</strong>, dan <strong>Nilai Maks = Bobot × 100</strong>. Skor tiap indikator = <strong>(Capaian ÷ Target) × Nilai Maks</strong>.
                </p>
              </div>
              <label
                className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer shrink-0"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <input
                  type="checkbox"
                  checked={draft.capIndicatorAt100}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, capIndicatorAt100: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-600 cursor-pointer"
                />
                <span>Batasi capaian indikator maks 100%</span>
              </label>
            </div>

            <div className="max-h-[58vh] overflow-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr
                    className="border-b text-[11px] font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <SortableHeader label="Aktif" sortKey="aktif" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'desc'} onToggle={toggleIndSort} align="center" className="py-2.5 px-3 w-14" />
                    <SortableHeader label="Indikator Kinerja" sortKey="label" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'asc'} onToggle={toggleIndSort} className="py-2.5 px-3 min-w-[210px]" />
                    <SortableHeader label="Target" sortKey="target" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'desc'} onToggle={toggleIndSort} align="center" className="py-2.5 px-3 w-28" />
                    <SortableHeader label="Satuan" sortKey="satuan" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'asc'} onToggle={toggleIndSort} align="center" className="py-2.5 px-3 w-24" />
                    <SortableHeader label="Prioritas" sortKey="prioritas" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'desc'} onToggle={toggleIndSort} align="center" className="py-2.5 px-3 w-28" />
                    <SortableHeader label="Bobot" sortKey="bobot" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'desc'} onToggle={toggleIndSort} align="right" className="py-2.5 px-3 w-24" />
                    <SortableHeader label="Nilai" sortKey="nilaiMaks" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'desc'} onToggle={toggleIndSort} align="right" className="py-2.5 px-3 w-24" />
                    <SortableHeader label="Berlaku Untuk" sortKey="berlakuUntuk" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'asc'} onToggle={toggleIndSort} align="center" className="py-2.5 px-3 w-40" />
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {sortedIndicatorEntries.map(({ item, origIdx: idx }) => {
                    const isActive = item.aktif && item.prioritas > 0;
                    return (
                      <tr
                        key={String(item.key)}
                        className={isActive ? '' : 'opacity-55'}
                        style={{
                          backgroundColor: isActive ? 'transparent' : 'var(--bg-surface-muted)',
                        }}
                      >
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isActive}
                            onChange={(e) => updateIndicator(idx, { aktif: e.target.checked })}
                            className="h-4 w-4 accent-emerald-600 cursor-pointer"
                            aria-label={`Aktifkan ${item.label}`}
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={item.label}
                            onChange={(e) => updateIndicator(idx, { label: e.target.value })}
                            className="input-field w-full py-1.5 px-2.5 text-xs font-semibold"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <NumericInput
                            min={0}
                            emptyFallback={0}
                            formatThousands
                            value={item.target}
                            onValueChange={(val) => updateIndicator(idx, { target: val })}
                            className="input-field !w-22 text-center py-1.5 px-2 text-xs font-bold tabular-nums mx-auto"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                            {item.satuan}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <NumericInput
                            min={0}
                            emptyFallback={0}
                            formatThousands
                            value={item.prioritas}
                            onValueChange={(val) => updateIndicator(idx, { prioritas: val })}
                            className="input-field !w-20 text-center py-1.5 px-2 text-xs font-extrabold tabular-nums mx-auto"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {formatWeightId(item.bobot)}
                        </td>
                        <td
                          className="py-2.5 px-3 text-right font-extrabold tabular-nums"
                          style={{ color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                        >
                          {formatScoreId(item.nilaiMaks)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <select
                            value={item.berlakuUntuk}
                            onChange={(e) =>
                              updateIndicator(idx, {
                                berlakuUntuk: e.target.value as 'semua' | 'dai' | 'daiyah',
                              })
                            }
                            className="input-field py-1.5 px-2 text-[11px] font-semibold"
                          >
                            <option value="semua">Semua (Dai &amp; Daiyah)</option>
                            <option value="dai">Khusus Dai (L)</option>
                            <option value="daiyah">Khusus Daiyah (P)</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="sticky bottom-0 z-20">
                  <tr
                    className="border-t-2 font-extrabold"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--accent-primary) 11%, var(--bg-popover))',
                      borderColor: 'var(--accent-primary)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <td className="py-3 px-3" colSpan={4}>
                      TOTAL PENILAIAN KINERJA (DI LUAR BONUS KUD)
                    </td>
                    <td className="py-3 px-3 text-center text-sm tabular-nums">
                      {formatNumberId(weightSummary.totalPrioritas)}
                    </td>
                    <td className="py-3 px-3 text-right text-sm tabular-nums">
                      {formatWeightId(weightSummary.totalBobot)}
                    </td>
                    <td className="py-3 px-3 text-right text-sm tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                      {formatScoreId(weightSummary.totalNilaiMaks)}
                    </td>
                    <td className="py-3 px-3 text-center text-[11px]">
                      {weightSummary.totalPrioritas > 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Skala 0–100
                        </span>
                      ) : (
                        <span className="text-rose-600">Belum ada bobot aktif</span>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Pengaturan 4 Level Kinerja */}
          <section className="surface-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4.5 w-4.5" style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Pengaturan 4 Level Kinerja Dai (Skala 0–100)
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Tentukan nama keempat level beserta rentang nilai minimal &amp; maksimal sebagai dasar klasifikasi tren dan kafalah.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={autoSnapLevelRanges}
                className="btn-secondary text-xs shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Rapikan Rentang Otomatis
              </button>
            </div>

            {levelValidation.length > 0 && (
              <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 px-3.5 py-2.5 text-xs space-y-1 text-amber-800 dark:text-amber-300">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Periksa Rentang Level:
                </div>
                {levelValidation.map((msg, i) => (
                  <p key={i} className="pl-5">• {msg}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {draft.levels.map((lvl, idx) => {
                const palette = getLevelColorClasses(lvl.color);
                return (
                  <div
                    key={lvl.id}
                    className="rounded-xl border p-3.5 space-y-3"
                    style={{
                      borderColor: palette.border,
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold"
                        style={{ backgroundColor: palette.bg, color: palette.text }}
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: palette.hex }} />
                        Peringkat #{idx + 1}
                      </span>
                      <span className="text-xs font-extrabold tabular-nums" style={{ color: palette.text }}>
                        {formatScoreId(lvl.minScore)} – {formatScoreId(lvl.maxScore)}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div>
                        <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                          Nama Level
                        </label>
                        <input
                          type="text"
                          value={lvl.nama}
                          onChange={(e) => updateLevel(idx, { nama: e.target.value })}
                          placeholder="Contoh: Level 1 — Mumtaz"
                          className="input-field w-full py-1.5 px-2.5 text-xs font-semibold"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Nilai Minimal
                          </label>
                          <NumericInput
                            allowDecimal
                            min={0}
                            max={100}
                            emptyFallback={0}
                            value={lvl.minScore}
                            onValueChange={(val) => updateLevel(idx, { minScore: val })}
                            className="input-field w-full py-1.5 px-2 text-xs font-bold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Nilai Maksimal
                          </label>
                          <NumericInput
                            allowDecimal
                            min={0}
                            max={100}
                            emptyFallback={0}
                            value={lvl.maxScore}
                            onValueChange={(val) => updateLevel(idx, { maxScore: val })}
                            className="input-field w-full py-1.5 px-2 text-xs font-bold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Warna Label
                          </label>
                          <select
                            value={lvl.color}
                            onChange={(e) =>
                              updateLevel(idx, { color: e.target.value as KinerjaLevelColor })
                            }
                            className="input-field w-full py-1.5 px-2 text-xs font-semibold"
                          >
                            {COLOR_OPTIONS.map((c) => (
                              <option key={c.value} value={c.value}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                          Keterangan Singkat
                        </label>
                        <input
                          type="text"
                          value={lvl.keterangan || ''}
                          onChange={(e) => updateLevel(idx, { keterangan: e.target.value })}
                          placeholder="Deskripsi singkat level ini..."
                          className="input-field w-full py-1.5 px-2.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Simulasi Cepat Nilai Kinerja */}
          <section className="surface-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calculator className="h-4.5 w-4.5" style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Simulasi Cepat Perhitungan Nilai Kinerja
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Ubah angka capaian simulasi di bawah ini untuk menguji hasil nilai (0–100) dan levelnya.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Hasil Simulasi
                  </div>
                  <div className="text-xl font-black tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                    {formatScoreId(simResult.total)} <span className="text-xs font-semibold opacity-60">/ 100</span>
                  </div>
                </div>
                <span
                  className="rounded-xl px-3 py-1.5 text-xs font-extrabold border"
                  style={{
                    backgroundColor: getLevelColorClasses(simResult.level.color).bg,
                    color: getLevelColorClasses(simResult.level.color).text,
                    borderColor: getLevelColorClasses(simResult.level.color).border,
                  }}
                >
                  {simResult.level.nama}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {simResult.rows.map((r) => (
                <div
                  key={String(r.key)}
                  className="rounded-xl border p-2.5 space-y-1.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {r.label}
                    </span>
                    <span className="text-[10px] font-bold tabular-nums shrink-0" style={{ color: 'var(--accent-primary)' }}>
                      +{formatScoreId(r.skor)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <NumericInput
                      min={0}
                      emptyFallback={0}
                      formatThousands
                      value={r.aktual}
                      onValueChange={(val) =>
                        setSimValues((prev) => ({
                          ...prev,
                          [String(r.key)]: val,
                        }))
                      }
                      className="input-field w-full py-1 px-2 text-xs font-bold tabular-nums"
                    />
                    <span className="text-[11px] shrink-0 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      / {formatNumberId(r.target)} {r.satuan}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          BAGIAN 2: BONUS KUD (KARYA UNGGULAN DAI — TERPISAH UNTUK KAFALAH)
         ===================================================================== */}
      {activeTab === 'karya_unggulan' && (
        <section className="surface-card p-4 sm:p-5 space-y-4">
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            <strong>Terpisah dari Nilai Kinerja (0–100):</strong> Kelima poin <strong>Bonus KUD (Karya Unggulan Dai)</strong> di bawah ini tidak memengaruhi skor maupun level kinerja bulanan. Setiap capaian yang dilaporkan langsung dikalikan dengan nominal rupiah yang Anda atur untuk perhitungan Kafalah (berlaku juga bagi penerima Kafalah Khusus).
          </div>

          <div className="max-h-[58vh] overflow-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr
                  className="border-b text-[11px] font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <SortableHeader label="Aktif" sortKey="aktif" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'desc'} onToggle={toggleKaryaSort} align="center" className="py-2.5 px-3 w-14" />
                  <SortableHeader label="Kode" sortKey="kode" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'asc'} onToggle={toggleKaryaSort} align="center" className="py-2.5 px-3 w-16" />
                  <SortableHeader label="Poin Karya Unggulan Dai (KUD)" sortKey="label" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'asc'} onToggle={toggleKaryaSort} className="py-2.5 px-3 min-w-[230px]" />
                  <SortableHeader label="Satuan" sortKey="satuan" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'asc'} onToggle={toggleKaryaSort} align="center" className="py-2.5 px-3 w-24" />
                  <SortableHeader label="Nominal per Capaian (Rp)" sortKey="nominalRp" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'desc'} onToggle={toggleKaryaSort} align="right" className="py-2.5 px-3 w-48" />
                  <SortableHeader label="Simulasi Jml" sortKey="simQty" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'desc'} onToggle={toggleKaryaSort} align="center" className="py-2.5 px-3 w-28" />
                  <SortableHeader label="Subtotal Simulasi" sortKey="simSub" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'desc'} onToggle={toggleKaryaSort} align="right" className="py-2.5 px-3 w-40" />
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {sortedKaryaEntries.map(({ ku, origIdx: idx, qty, sub }) => {
                  return (
                    <tr
                      key={ku.key}
                      className={ku.aktif ? '' : 'opacity-55'}
                      style={{
                        backgroundColor: ku.aktif ? 'transparent' : 'var(--bg-surface-muted)',
                      }}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={ku.aktif}
                          onChange={(e) => updateKarya(idx, { aktif: e.target.checked })}
                          className="h-4 w-4 accent-amber-600 cursor-pointer"
                          aria-label={`Aktifkan ${ku.label}`}
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-flex rounded-md px-2 py-0.5 text-[11px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          {ku.kode}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={ku.label}
                          onChange={(e) => updateKarya(idx, { label: e.target.value })}
                          className="input-field w-full py-1.5 px-2.5 text-xs font-semibold"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="text"
                          value={ku.satuan}
                          onChange={(e) => updateKarya(idx, { satuan: e.target.value })}
                          className="input-field !w-20 text-center py-1.5 px-2 text-xs mx-auto"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                            Rp
                          </span>
                          <NumericInput
                            min={0}
                            emptyFallback={0}
                            formatThousands
                            value={ku.nominalRp}
                            onValueChange={(val) => updateKarya(idx, { nominalRp: val })}
                            className="input-field !w-34 text-right py-1.5 px-2.5 text-xs font-extrabold tabular-nums"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <NumericInput
                          min={0}
                          emptyFallback={0}
                          formatThousands
                          value={qty}
                          onValueChange={(val) =>
                            setSimKarya((prev) => ({
                              ...prev,
                              [ku.key]: val,
                            }))
                          }
                          className="input-field !w-18 text-center py-1.5 px-2 text-xs font-bold tabular-nums mx-auto"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                        {formatCurrencyId(roundToRibuan(sub))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="sticky bottom-0 z-20">
                <tr
                  className="border-t-2 font-extrabold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, #f59e0b 14%, var(--bg-popover))',
                    borderColor: 'rgba(245,158,11,0.55)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <td className="py-3 px-3" colSpan={5}>
                    TOTAL SIMULASI BONUS KUD — KARYA UNGGULAN DAI (UNTUK KAFALAH)
                  </td>
                  <td className="py-3 px-3 text-center tabular-nums">
                    {formatNumberId(Object.values(simKarya).reduce((a, b) => a + (Number(b) || 0), 0))} item
                  </td>
                  <td className="py-3 px-3 text-right text-sm tabular-nums text-amber-700 dark:text-amber-300">
                    {formatCurrencyId(roundToRibuan(simKaryaTotalRp))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* =====================================================================
          BAGIAN 3: TARIF & KOMPONEN KAFALAH
         ===================================================================== */}
      {activeTab === 'tarif_kafalah' && (
        <div className="space-y-4">
          {/* Card 1: Kafalah Pokok, Pengali Tunjangan Kinerja & Tunjangan Keluarga */}
          <section className="surface-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'rgba(13,148,136,0.12)', color: '#0f766e' }}
              >
                <HeartHandshake className="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Kafalah Pokok, Pengali Tunjangan Kinerja &amp; Tunjangan Keluarga
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Nominal pengali dasar yang otomatis digunakan di Menu Kafalah untuk seluruh Dai dan Daiyah.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Kafalah Pokok */}
              <div
                className="rounded-xl border p-4 space-y-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    1. Kafalah Pokok (Rata Semua Dai/Daiyah)
                  </label>
                  <span className="text-[11px] font-bold tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                    {formatCurrencyId(draft.kafalahTariff.kafalahPokokRp)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    Rp
                  </span>
                  <NumericInput
                    min={0}
                    emptyFallback={0}
                    formatThousands
                    value={draft.kafalahTariff.kafalahPokokRp}
                    onValueChange={(val) => updateKafalahTariff({ kafalahPokokRp: val })}
                    className="input-field w-full py-2 px-3 text-sm font-extrabold tabular-nums text-right"
                  />
                </div>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Standar awal Rp 1.000.000 per bulan untuk setiap Dai/Daiyah.
                </p>
              </div>

              {/* Pengali Tunjangan Kinerja */}
              <div
                className="rounded-xl border p-4 space-y-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    2. Pengali Tunjangan Kinerja (per 1 Poin Nilai)
                  </label>
                  <span className="text-[11px] font-bold tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                    {formatCurrencyId(draft.kafalahTariff.tunjanganKinerjaPerPoinRp)} / poin
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    Rp
                  </span>
                  <NumericInput
                    min={0}
                    emptyFallback={0}
                    formatThousands
                    value={draft.kafalahTariff.tunjanganKinerjaPerPoinRp}
                    onValueChange={(val) =>
                      updateKafalahTariff({ tunjanganKinerjaPerPoinRp: val })
                    }
                    className="input-field w-full py-2 px-3 text-sm font-extrabold tabular-nums text-right"
                  />
                </div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Contoh: Nilai Kinerja <strong>75,20</strong> ×{' '}
                  {formatCurrencyId(draft.kafalahTariff.tunjanganKinerjaPerPoinRp)} ={' '}
                  <strong className="tabular-nums text-teal-700 dark:text-teal-400">
                    {formatCurrencyId(
                      roundToRibuan(75.2 * draft.kafalahTariff.tunjanganKinerjaPerPoinRp)
                    )}
                  </strong>{' '}
                  (dibulatkan ribuan). Khusus perhitungan Kafalah, setiap indikator dibatasi maksimal 100% dari target.
                </p>
              </div>

              {/* Tunjangan Keluarga: Istri */}
              <div
                className="rounded-xl border p-4 space-y-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    3a. Tunjangan Keluarga — per Istri
                  </label>
                  <span className="text-[11px] font-bold tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                    {formatCurrencyId(draft.kafalahTariff.tunjanganIstriRp)} / istri
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    Rp
                  </span>
                  <NumericInput
                    min={0}
                    emptyFallback={0}
                    formatThousands
                    value={draft.kafalahTariff.tunjanganIstriRp}
                    onValueChange={(val) => updateKafalahTariff({ tunjanganIstriRp: val })}
                    className="input-field w-full py-2 px-3 text-sm font-extrabold tabular-nums text-right"
                  />
                </div>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Dikalikan otomatis dengan jumlah istri yang tercatat pada profil Dai.
                </p>
              </div>

              {/* Tunjangan Keluarga: Anak */}
              <div
                className="rounded-xl border p-4 space-y-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    3b. Tunjangan Keluarga — per Anak
                  </label>
                  <span className="text-[11px] font-bold tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                    {formatCurrencyId(draft.kafalahTariff.tunjanganAnakRp)} / anak
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                    Rp
                  </span>
                  <NumericInput
                    min={0}
                    emptyFallback={0}
                    formatThousands
                    value={draft.kafalahTariff.tunjanganAnakRp}
                    onValueChange={(val) => updateKafalahTariff({ tunjanganAnakRp: val })}
                    className="input-field w-full py-2 px-3 text-sm font-extrabold tabular-nums text-right"
                  />
                </div>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Contoh 1 Istri + 2 Anak ={' '}
                  <strong className="tabular-nums text-teal-700 dark:text-teal-400">
                    {formatCurrencyId(
                      roundToRibuan(
                        draft.kafalahTariff.tunjanganIstriRp + 2 * draft.kafalahTariff.tunjanganAnakRp
                      )
                    )}
                  </strong>
                  .
                </p>
              </div>

              {/* Batasan Maksimal Kafalah */}
              <div
                className="md:col-span-2 rounded-xl border-2 p-4 space-y-2"
                style={{
                  borderColor: 'rgba(245,158,11,0.45)',
                  backgroundColor: 'rgba(245,158,11,0.06)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    4. Batasan Maksimal Kafalah Bulanan
                  </label>
                  <span className="text-xs font-extrabold tabular-nums text-amber-700 dark:text-amber-300 shrink-0">
                    {draft.kafalahTariff.batasMaksimalKafalahRp > 0
                      ? `Maksimal ${formatCurrencyId(draft.kafalahTariff.batasMaksimalKafalahRp)}`
                      : 'Tanpa Batas'}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="flex items-center gap-2 sm:w-72 shrink-0">
                    <span className="text-xs font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                      Rp
                    </span>
                    <NumericInput
                      min={0}
                      emptyFallback={0}
                      formatThousands
                      value={draft.kafalahTariff.batasMaksimalKafalahRp}
                      onValueChange={(val) =>
                        updateKafalahTariff({ batasMaksimalKafalahRp: val })
                      }
                      className="input-field w-full py-2 px-3 text-sm font-extrabold tabular-nums text-right"
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Tidak boleh ada penerima yang kafalah bulanannya melebihi batas ini (standar{' '}
                    <strong className="tabular-nums">Rp 3.500.000</strong>). Isi <strong>0</strong> jika ingin menonaktifkan batas maksimal.
                  </p>
                </div>
              </div>

              {/* Visibilitas Rincian Kafalah untuk Akun Dai & Daiyah */}
              <div
                className="md:col-span-2 rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                style={{
                  borderColor: draft.kafalahTariff.showRincianKafalahToDai
                    ? 'rgba(13,148,136,0.45)'
                    : 'var(--border-subtle)',
                  backgroundColor: draft.kafalahTariff.showRincianKafalahToDai
                    ? 'rgba(13,148,136,0.08)'
                    : 'var(--bg-surface-muted)',
                }}
              >
                <div className="space-y-1">
                  <div className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    {draft.kafalahTariff.showRincianKafalahToDai ? (
                      <Eye className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    ) : (
                      <EyeOff className="h-4 w-4 opacity-70 shrink-0" />
                    )}
                    5. Tampilkan Rincian Komponen Kafalah ke Akun Dai &amp; Daiyah
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {draft.kafalahTariff.showRincianKafalahToDai
                      ? 'Aktif: Akun Dai & Daiyah dapat melihat rincian Kafalah Pokok, Tunjangan Kinerja, Bonus KUD, Amanah, Wilayah, Keluarga, dan Potongan Izin.'
                      : 'Disembunyikan: Akun Dai & Daiyah hanya melihat Total Kafalah, Tanggungan DPW/DPD, Tanggungan Persaudaraan, Tanggungan Lajnah Dai, serta status Disalurkan / Belum Tersalurkan.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateKafalahTariff({
                      showRincianKafalahToDai: !draft.kafalahTariff.showRincianKafalahToDai,
                    })
                  }
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold border transition cursor-pointer shrink-0 whitespace-nowrap ${
                    draft.kafalahTariff.showRincianKafalahToDai
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {draft.kafalahTariff.showRincianKafalahToDai ? (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Rincian Ditampilkan
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Rincian Disembunyikan
                    </>
                  )}
                </button>
              </div>

              {/* Aturan Wajib Verifikasi Laporan */}
              <div
                className="md:col-span-2 rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                style={{
                  borderColor: draft.kafalahTariff.requireVerifiedForNilaiAndKafalah
                    ? 'rgba(245,158,11,0.5)'
                    : 'var(--border-subtle)',
                  backgroundColor: draft.kafalahTariff.requireVerifiedForNilaiAndKafalah
                    ? 'rgba(245,158,11,0.08)'
                    : 'var(--bg-surface-muted)',
                }}
              >
                <div className="space-y-1">
                  <div className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        draft.kafalahTariff.requireVerifiedForNilaiAndKafalah
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'opacity-60'
                      }`}
                    />
                    6. Wajib Verifikasi Laporan untuk Menampilkan Nilai Kinerja &amp; Kafalah
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {draft.kafalahTariff.requireVerifiedForNilaiAndKafalah
                      ? 'Aktif: Jika laporan kinerja belum diverifikasi (Diterima), maka nilai kinerja dan nominal kafalah tidak akan dimunculkan.'
                      : 'Nonaktif: Seluruh laporan kinerja yang sudah masuk langsung memunculkan nilai kinerja dan estimasi kafalah.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateKafalahTariff({
                      requireVerifiedForNilaiAndKafalah:
                        !draft.kafalahTariff.requireVerifiedForNilaiAndKafalah,
                    })
                  }
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold border transition cursor-pointer shrink-0 whitespace-nowrap ${
                    draft.kafalahTariff.requireVerifiedForNilaiAndKafalah
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {draft.kafalahTariff.requireVerifiedForNilaiAndKafalah ? 'Aktif (Wajib Verifikasi)' : 'Nonaktif'}
                </button>
              </div>
            </div>
          </section>

          {/* Card 2: Tunjangan Amanah (Sinkron 1:1 dengan Menu Laporan Kinerja) */}
          <section className="surface-card p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'rgba(79,70,229,0.12)', color: '#4f46e5' }}
                >
                  <Briefcase className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Tunjangan Amanah ({formatNumberId(totalMasterAmanah)} Jenis Amanah)
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Sinkron otomatis dengan daftar Amanah pada <strong>Menu Laporan Kinerja</strong>. Saat ini{' '}
                    <strong className="tabular-nums">{formatNumberId(totalConfiguredAmanah)}</strong> amanah sudah memiliki nominal &gt; Rp 0.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 w-full xl:w-[680px] shrink-0">
                <div className="relative w-full">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                  <input
                    type="text"
                    value={amanahSearch}
                    onChange={(e) => setAmanahSearch(e.target.value)}
                    placeholder="Cari nama amanah..."
                    className="input-field !min-h-0 h-9 w-full pl-8 pr-3 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAmanahOnlyNonZero((v) => !v)}
                  className={`h-9 w-full px-3 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap truncate ${
                    amanahOnlyNonZero
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {amanahOnlyNonZero ? 'Tampil Bernominal' : 'Semua Amanah'}
                </button>
                <button
                  type="button"
                  onClick={handleSyncAmanah}
                  disabled={!onRefreshAmanah || syncingAmanah}
                  className="btn-secondary !min-h-0 h-9 w-full justify-center text-xs whitespace-nowrap"
                  title="Ambil ulang daftar Amanah terbaru dari Menu Laporan Kinerja"
                >
                  <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${syncingAmanah ? 'animate-spin' : ''}`} />
                  <span className="truncate">{syncingAmanah ? 'Menyinkronkan...' : 'Sinkronkan'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="btn-primary !min-h-0 h-9 w-full justify-center text-xs whitespace-nowrap"
                  title="Simpan nominal Tunjangan Amanah"
                >
                  {isSaving ? <SmartLoader size="xs" inline tone="inherit" context="bobot-amanah" /> : <Save className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{isSaving ? 'Menyimpan...' : 'Simpan Amanah'}</span>
                </button>
              </div>
            </div>

            <div className="max-h-[54vh] overflow-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr
                    className="border-b text-[11px] font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <th className="py-2.5 px-3 text-center w-12">No.</th>
                    <SortableHeader
                      label="Jenis Amanah (dari Laporan Kinerja)"
                      sortKey="nama"
                      activeKey={amanahSort?.key || ('' as AmanahSortKey)}
                      direction={amanahSort?.dir || 'asc'}
                      onToggle={toggleAmanahSort}
                      className="py-2.5 px-3 min-w-[240px]"
                    />
                    <SortableHeader
                      label="Terpakai di Laporan"
                      sortKey="jmlLaporan"
                      activeKey={amanahSort?.key || ('' as AmanahSortKey)}
                      direction={amanahSort?.dir || 'desc'}
                      onToggle={toggleAmanahSort}
                      align="center"
                      className="py-2.5 px-3 w-40"
                    />
                    <SortableHeader
                      label="Nominal Tunjangan (Rp)"
                      sortKey="nominal"
                      activeKey={amanahSort?.key || ('' as AmanahSortKey)}
                      direction={amanahSort?.dir || 'desc'}
                      onToggle={toggleAmanahSort}
                      align="right"
                      className="py-2.5 px-3 w-52"
                    />
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {amanahPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada jenis amanah yang cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    amanahPagination.paginatedItems.map((row, i) => (
                      <tr key={row.nama}>
                        <td className="py-2 px-3 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {formatNumberId(amanahPagination.startIndex + i + 1)}
                        </td>
                        <td className="py-2 px-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {row.nama}
                        </td>
                        <td className="py-2 px-3 text-center tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {row.jmlLaporan > 0 ? `${formatNumberId(row.jmlLaporan)} laporan` : '—'}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                              Rp
                            </span>
                            <NumericInput
                              min={0}
                              emptyFallback={0}
                              formatThousands
                              value={row.nominal}
                              onValueChange={(val) => updateAmanahNominal(row.nama, val)}
                              className="input-field !w-36 text-right py-1.5 px-2.5 text-xs font-extrabold tabular-nums"
                            />
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="rounded-xl overflow-hidden border" style={{ borderColor: 'var(--border-subtle)' }}>
              <TablePagination
                page={amanahPagination.page}
                totalPages={amanahPagination.totalPages}
                pageSize={amanahPagination.pageSize}
                totalItems={amanahPagination.totalItems}
                startIndex={amanahPagination.startIndex}
                endIndex={amanahPagination.endIndex}
                onPageChange={amanahPagination.setPage}
                onPageSizeChange={amanahPagination.setPageSize}
                itemLabel="jenis amanah"
              />
            </div>
          </section>

          {/* Card 3: Tunjangan Wilayah (Seluruh Provinsi) */}
          <section className="surface-card p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'rgba(14,165,233,0.12)', color: '#0284c7' }}
                >
                  <MapPin className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Tunjangan Wilayah per Provinsi ({formatNumberId(wilayahRows.length)} Provinsi)
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Menampilkan seluruh provinsi di Indonesia. Saat ini{' '}
                    <strong className="tabular-nums">{formatNumberId(totalConfiguredWilayah)}</strong> provinsi sudah diatur nominal &gt; Rp 0.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 w-full xl:w-[680px] shrink-0">
                <div className="relative w-full">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                  <input
                    type="text"
                    value={wilayahSearch}
                    onChange={(e) => setWilayahSearch(e.target.value)}
                    placeholder="Cari nama provinsi..."
                    className="input-field !min-h-0 h-9 w-full pl-8 pr-3 text-xs"
                  />
                </div>
                <select
                  value={wilayahPulauFilter}
                  onChange={(e) => setWilayahPulauFilter(e.target.value)}
                  className="input-field !min-h-0 h-9 w-full px-2.5 text-xs font-semibold"
                >
                  <option value="ALL">Semua Pulau</option>
                  {pulauOptions.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setWilayahOnlyRelevant((v) => !v)}
                  className={`h-9 w-full px-3 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap truncate ${
                    wilayahOnlyRelevant
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {wilayahOnlyRelevant ? 'Ada SDM / Tarif' : 'Semua Provinsi'}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="btn-primary !min-h-0 h-9 w-full justify-center text-xs whitespace-nowrap"
                  title="Simpan nominal Tunjangan Wilayah"
                >
                  {isSaving ? <SmartLoader size="xs" inline tone="inherit" context="bobot-wilayah" /> : <Save className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{isSaving ? 'Menyimpan...' : 'Simpan Wilayah'}</span>
                </button>
              </div>
            </div>

            {loadingProvinces ? (
              <div className="py-8 flex items-center justify-center">
                <SmartLoader size="sm" inline label="Memuat daftar seluruh provinsi..." context="bobot-provinsi" />
              </div>
            ) : (
              <div className="max-h-[54vh] overflow-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr
                      className="border-b text-[11px] font-extrabold uppercase tracking-wider"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <th className="py-2.5 px-3 text-center w-12">No.</th>
                      <SortableHeader
                        label="Provinsi"
                        sortKey="nama"
                        activeKey={wilayahSort?.key || ('' as WilayahSortKey)}
                        direction={wilayahSort?.dir || 'asc'}
                        onToggle={toggleWilayahSort}
                        className="py-2.5 px-3 min-w-[220px]"
                      />
                      <SortableHeader
                        label="Pulau"
                        sortKey="pulau"
                        activeKey={wilayahSort?.key || ('' as WilayahSortKey)}
                        direction={wilayahSort?.dir || 'asc'}
                        onToggle={toggleWilayahSort}
                        className="py-2.5 px-3 w-40"
                      />
                      <SortableHeader
                        label="Dai/Daiyah Aktif"
                        sortKey="jmlSdm"
                        activeKey={wilayahSort?.key || ('' as WilayahSortKey)}
                        direction={wilayahSort?.dir || 'desc'}
                        onToggle={toggleWilayahSort}
                        align="center"
                        className="py-2.5 px-3 w-36"
                      />
                      <SortableHeader
                        label="Nominal Tunjangan (Rp)"
                        sortKey="nominal"
                        activeKey={wilayahSort?.key || ('' as WilayahSortKey)}
                        direction={wilayahSort?.dir || 'desc'}
                        onToggle={toggleWilayahSort}
                        align="right"
                        className="py-2.5 px-3 w-52"
                      />
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {wilayahPagination.paginatedItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                          Tidak ada provinsi yang cocok dengan filter.
                        </td>
                      </tr>
                    ) : (
                      wilayahPagination.paginatedItems.map((row, i) => (
                        <tr key={row.nama}>
                          <td className="py-2 px-3 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {formatNumberId(wilayahPagination.startIndex + i + 1)}
                          </td>
                          <td className="py-2 px-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {row.nama}
                          </td>
                          <td className="py-2 px-3" style={{ color: 'var(--text-secondary)' }}>
                            {row.pulau}
                          </td>
                          <td className="py-2 px-3 text-center tabular-nums">
                            {row.jmlSdm > 0 ? (
                              <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                                {formatNumberId(row.jmlSdm)} orang
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>0</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                                Rp
                              </span>
                              <NumericInput
                                min={0}
                                emptyFallback={0}
                                formatThousands
                                value={row.nominal}
                                onValueChange={(val) => updateWilayahNominal(row.nama, val)}
                                className="input-field !w-36 text-right py-1.5 px-2.5 text-xs font-extrabold tabular-nums"
                              />
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
            {!loadingProvinces && (
              <div className="rounded-xl overflow-hidden border" style={{ borderColor: 'var(--border-subtle)' }}>
                <TablePagination
                  page={wilayahPagination.page}
                  totalPages={wilayahPagination.totalPages}
                  pageSize={wilayahPagination.pageSize}
                  totalItems={wilayahPagination.totalItems}
                  startIndex={wilayahPagination.startIndex}
                  endIndex={wilayahPagination.endIndex}
                  onPageChange={wilayahPagination.setPage}
                  onPageSizeChange={wilayahPagination.setPageSize}
                  itemLabel="provinsi"
                />
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================================================
          BAGIAN 4: ATURAN UMUM KINERJA & KAFALAH (PINDAHAN DARI PENGATURAN SISTEM)
         ===================================================================== */}
      {activeTab === 'aturan_umum' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Aturan Wajib Verifikasi Laporan */}
            <div className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                  <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Wajib Verifikasi Laporan
                  </h2>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Jika aktif, laporan yang <strong>belum diverifikasi (Diterima)</strong> tidak akan menampilkan <strong>Nilai Kinerja</strong> maupun <strong>Nilai Kafalah</strong> di seluruh menu.
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Status:{' '}
                  <strong style={{ color: draft.kafalahTariff.requireVerifiedForNilaiAndKafalah ? '#047857' : 'var(--text-primary)' }}>
                    {draft.kafalahTariff.requireVerifiedForNilaiAndKafalah ? 'Aktif (Wajib Diterima)' : 'Nonaktif'}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      kafalahTariff: {
                        ...prev.kafalahTariff,
                        requireVerifiedForNilaiAndKafalah: !prev.kafalahTariff.requireVerifiedForNilaiAndKafalah,
                      },
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition whitespace-nowrap disabled:opacity-60 ${
                    draft.kafalahTariff.requireVerifiedForNilaiAndKafalah
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {draft.kafalahTariff.requireVerifiedForNilaiAndKafalah ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                  <span>{draft.kafalahTariff.requireVerifiedForNilaiAndKafalah ? 'Aktif' : 'Aktifkan'}</span>
                </button>
              </div>
            </div>

            {/* Visibilitas Rincian Kafalah di Akun Dai / Daiyah */}
            <div className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  {draft.kafalahTariff.showRincianKafalahToDai ? (
                    <Eye className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <EyeOff className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  )}
                  <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Rincian Kafalah di Akun Dai / Daiyah
                  </h2>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Jika disembunyikan, Dai/Daiyah hanya melihat Total Kafalah, Tanggungan DPW/DPD, Persaudaraan, Tanggungan Lajnah Dai, serta status penyaluran.
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Status:{' '}
                  <strong style={{ color: draft.kafalahTariff.showRincianKafalahToDai ? '#047857' : 'var(--text-primary)' }}>
                    {draft.kafalahTariff.showRincianKafalahToDai ? 'Tampil ke Dai' : 'Disembunyikan'}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      kafalahTariff: {
                        ...prev.kafalahTariff,
                        showRincianKafalahToDai: !prev.kafalahTariff.showRincianKafalahToDai,
                      },
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition whitespace-nowrap disabled:opacity-60 ${
                    draft.kafalahTariff.showRincianKafalahToDai
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {draft.kafalahTariff.showRincianKafalahToDai ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                  <span>{draft.kafalahTariff.showRincianKafalahToDai ? 'Tampil' : 'Tampilkan'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Batas Maksimal Kafalah Bulanan */}
          <div className="surface-card p-4 sm:p-5 space-y-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-amber-600" />
                <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Batasan Maksimal Kafalah Bulanan
                </h2>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Plafon tertinggi kafalah per bulan sebelum potongan izin. Isi <code>0</code> untuk tanpa batasan. Setelah mengubah pengaturan di tab ini, tekan <strong>Simpan Pengaturan</strong> di atas atau bawah halaman.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 max-w-md">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                  Rp
                </span>
                <NumericInput
                  min={0}
                  emptyFallback={0}
                  formatThousands
                  value={draft.kafalahTariff.batasMaksimalKafalahRp ?? 0}
                  onValueChange={(val) =>
                    setDraft((prev) => ({
                      ...prev,
                      kafalahTariff: {
                        ...prev.kafalahTariff,
                        batasMaksimalKafalahRp: Math.max(0, Math.round(val)),
                      },
                    }))
                  }
                  className="input-field w-full pl-9 pr-3 py-2 text-sm font-extrabold tabular-nums"
                />
              </div>
              <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
                {(draft.kafalahTariff.batasMaksimalKafalahRp ?? 0) > 0
                  ? `Aktif: ${formatCurrencyId(draft.kafalahTariff.batasMaksimalKafalahRp ?? 0)}`
                  : 'Tanpa batasan'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Footer Info + Save */}
      <div className="surface-card p-3.5 px-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div style={{ color: 'var(--text-muted)' }}>
          {config.updatedAt ? (
            <>
              Terakhir diperbarui: <strong style={{ color: 'var(--text-primary)' }}>{config.updatedAt}</strong>
              {config.updatedBy ? ` oleh ${config.updatedBy}` : ''}
            </>
          ) : (
            'Menggunakan standar bobot awal (Total Prioritas 35 · Nilai 100,00).'
          )}
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="btn-primary text-xs"
        >
          {isSaving ? <SmartLoader size="xs" inline tone="inherit" context="bobot-save-bottom" /> : <Save className="h-3.5 w-3.5" />}
          {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>

      {/* Modal Konfirmasi Reset */}
      <AppModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset ke Standar Awal?"
        subtitle="Kembalikan target, prioritas (total 35), 4 level, dan nominal Bonus KUD bawaan"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              className="btn-secondary text-xs"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmReset}
              className="btn-primary text-xs"
            >
              Ya, Reset Standar
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Perubahan ini hanya mengatur ulang form di layar. Anda masih perlu menekan tombol{' '}
          <strong>Simpan Pengaturan</strong> agar perubahan diterapkan ke seluruh perhitungan tren dan kafalah.
        </p>
      </AppModal>
    </div>
  );
};
