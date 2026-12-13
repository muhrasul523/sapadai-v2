import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calculator,
  CheckCircle2,
  Coins,
  Layers,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SortableHeader, type SortDirection } from '../components/DataTableControls';
import type {
  KinerjaLevelColor,
  KinerjaScoringConfig,
  UserAccount,
} from '../types/sapadai';
import { formatRupiah as formatCurrencyId } from '../utils/formatters';
import {
  computeIndicatorWeights,
  DEFAULT_KINERJA_SCORING_CONFIG,
  formatScoreId,
  formatWeightId,
  getLevelColorClasses,
  normalizeKinerjaScoringConfig,
  resolveLevelForScore,
} from '../utils/kinerjaScoring';

interface BobotKinerjaModuleProps {
  currentUser: UserAccount;
  config: KinerjaScoringConfig;
  isSaving?: boolean;
  onSaveConfig: (next: KinerjaScoringConfig) => Promise<boolean>;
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
  isSaving = false,
  onSaveConfig,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'nilai_kinerja' | 'karya_unggulan'>('nilai_kinerja');
  const [draft, setDraft] = useState<KinerjaScoringConfig>(() =>
    normalizeKinerjaScoringConfig(config)
  );
  const [resetModalOpen, setResetModalOpen] = useState(false);

  // Simulasi cepat
  const [simValues, setSimValues] = useState<Record<string, number>>({});
  const [simKarya, setSimKarya] = useState<Record<string, number>>({
    a1_jml: 1,
    a2_jml: 0,
    a3_jml: 0,
    a4_jml: 1,
    a5_jml: 0,
  });

  useEffect(() => {
    setDraft(normalizeKinerjaScoringConfig(config));
  }, [config]);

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

  const handleSave = async () => {
    if (weightSummary.totalPrioritas <= 0) {
      onToast('Minimal satu indikator penilaian kinerja harus aktif dengan prioritas > 0.', 'error');
      return;
    }
    if (levelValidation.length > 0) {
      onToast(levelValidation[0], 'error');
      return;
    }
    const ok = await onSaveConfig(draft);
    if (ok) {
      onToast('Pengaturan Bobot Indikator, 4 Level & Nominal Karya Unggulan berhasil disimpan.', 'success');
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
                Atur bobot indikator penilaian kinerja (skala 0–100), batas 4 level dai, dan nominal Karya Unggulan secara terpisah.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            disabled={isSaving}
            className="btn-secondary text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Standar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="btn-primary text-xs"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </div>

      {/* 2 Bagian Terpisah — Tab Switcher */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
            <div className="flex items-center gap-2.5">
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: activeTab === 'nilai_kinerja' ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
                  color: activeTab === 'nilai_kinerja' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Award className="h-4.5 w-4.5" />
              </span>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                  Bagian 1 · Penilaian Kinerja (0–100)
                </div>
                <div className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Bobot Indikator &amp; 4 Level Kinerja
                </div>
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }}
            >
              Total {weightSummary.totalPrioritas} · 100,00
            </span>
          </div>
          <p className="text-[11px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Seluruh indikator angka laporan kinerja (Berkantor, Halakah, Khotbah, Dakwah Umum, Silaturahmi) kecuali Karya Unggulan.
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
            <div className="flex items-center gap-2.5">
              <span
                className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: activeTab === 'karya_unggulan' ? '#d97706' : 'var(--bg-surface-muted)',
                  color: activeTab === 'karya_unggulan' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Coins className="h-4.5 w-4.5" />
              </span>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Bagian 2 · Terpisah untuk Kafalah
                </div>
                <div className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Nominal Karya Unggulan (5 Poin)
                </div>
              </div>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums"
              style={{ backgroundColor: 'var(--bg-surface)', color: '#b45309' }}
            >
              {draft.karyaUnggulan.filter((k) => k.aktif).length} / 5 Aktif
            </span>
          </div>
          <p className="text-[11px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Langsung dikalikan nominal rupiah per capaian untuk perhitungan kafalah — tidak masuk dalam Nilai Kinerja (0–100).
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

            <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-xs border-collapse">
                <thead>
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
                    <SortableHeader label="Berlaku Untuk" sortKey="berlakuUntuk" activeKey={indSort?.key || ('' as IndicatorSortKey)} direction={indSort?.dir || 'asc'} onToggle={toggleIndSort} align="center" className="py-2.5 px-3 w-36" />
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
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={item.target}
                            onChange={(e) =>
                              updateIndicator(idx, { target: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="input-field w-22 text-center py-1.5 px-2 text-xs font-bold tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                            {item.satuan}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={item.prioritas}
                            onChange={(e) =>
                              updateIndicator(idx, {
                                prioritas: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="input-field w-20 text-center py-1.5 px-2 text-xs font-extrabold tabular-nums"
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
                <tfoot>
                  <tr
                    className="border-t-2 font-extrabold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-primary)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <td className="py-3 px-3" colSpan={4}>
                      TOTAL PENILAIAN KINERJA (DI LUAR KARYA UNGGULAN)
                    </td>
                    <td className="py-3 px-3 text-center text-sm tabular-nums">
                      {weightSummary.totalPrioritas}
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
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.01}
                            value={lvl.minScore}
                            onChange={(e) =>
                              updateLevel(idx, {
                                minScore: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              })
                            }
                            className="input-field w-full py-1.5 px-2 text-xs font-bold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Nilai Maksimal
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.01}
                            value={lvl.maxScore}
                            onChange={(e) =>
                              updateLevel(idx, {
                                maxScore: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              })
                            }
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
                    <input
                      type="number"
                      min={0}
                      value={r.aktual}
                      onChange={(e) =>
                        setSimValues((prev) => ({
                          ...prev,
                          [String(r.key)]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="input-field w-full py-1 px-2 text-xs font-bold tabular-nums"
                    />
                    <span className="text-[11px] shrink-0 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      / {r.target} {r.satuan}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          BAGIAN 2: NOMINAL KARYA UNGGULAN (TERPISAH — LANGSUNG UNTUK KAFALAH)
         ===================================================================== */}
      {activeTab === 'karya_unggulan' && (
        <section className="surface-card p-4 sm:p-5 space-y-4">
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            <strong>Terpisah dari Nilai Kinerja (0–100):</strong> Kelima poin Karya Unggulan di bawah ini tidak memengaruhi skor maupun level kinerja bulanan. Setiap capaian yang dilaporkan Dai/Daiyah langsung dikalikan dengan nominal rupiah yang Anda atur untuk perhitungan Kafalah.
          </div>

          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
            <table className="w-full text-xs border-collapse">
              <thead>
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
                  <SortableHeader label="Poin Karya Unggulan" sortKey="label" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'asc'} onToggle={toggleKaryaSort} className="py-2.5 px-3 min-w-[230px]" />
                  <SortableHeader label="Satuan" sortKey="satuan" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'asc'} onToggle={toggleKaryaSort} align="center" className="py-2.5 px-3 w-24" />
                  <SortableHeader label="Nominal per Capaian (Rp)" sortKey="nominalRp" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'desc'} onToggle={toggleKaryaSort} align="right" className="py-2.5 px-3 w-44" />
                  <SortableHeader label="Simulasi Jml" sortKey="simQty" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'desc'} onToggle={toggleKaryaSort} align="center" className="py-2.5 px-3 w-28" />
                  <SortableHeader label="Subtotal Simulasi" sortKey="simSub" activeKey={karyaSort?.key || ('' as KaryaSortKey)} direction={karyaSort?.dir || 'desc'} onToggle={toggleKaryaSort} align="right" className="py-2.5 px-3 w-36" />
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
                          className="input-field w-20 text-center py-1.5 px-2 text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                            Rp
                          </span>
                          <input
                            type="number"
                            min={0}
                            step={5000}
                            value={ku.nominalRp}
                            onChange={(e) =>
                              updateKarya(idx, {
                                nominalRp: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="input-field w-32 text-right py-1.5 px-2.5 text-xs font-extrabold tabular-nums"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={qty}
                          onChange={(e) =>
                            setSimKarya((prev) => ({
                              ...prev,
                              [ku.key]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="input-field w-18 text-center py-1.5 px-2 text-xs font-bold tabular-nums"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                        {formatCurrencyId(sub)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr
                  className="border-t-2 font-extrabold"
                  style={{
                    backgroundColor: 'rgba(245,158,11,0.10)',
                    borderColor: 'rgba(245,158,11,0.45)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <td className="py-3 px-3" colSpan={5}>
                    TOTAL SIMULASI TUNJANGAN KARYA UNGGULAN (UNTUK KAFALAH)
                  </td>
                  <td className="py-3 px-3 text-center tabular-nums">
                    {Object.values(simKarya).reduce((a, b) => a + (Number(b) || 0), 0)} item
                  </td>
                  <td className="py-3 px-3 text-right text-sm tabular-nums text-amber-700 dark:text-amber-300">
                    {formatCurrencyId(simKaryaTotalRp)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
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
          {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          {isSaving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>

      {/* Modal Konfirmasi Reset */}
      <AppModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset ke Standar Awal?"
        subtitle="Kembalikan target, prioritas (total 35), 4 level, dan nominal Karya Unggulan bawaan"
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
