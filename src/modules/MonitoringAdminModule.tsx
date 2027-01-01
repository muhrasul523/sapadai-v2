import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SmartLoader } from '../components/SmartLoader';
import { apiService } from '../services/apiService';
import type {
  DpwDpdMasterSyncData,
  DpwMasterEntry,
  MonitoringCustomAccount,
  MonitoringDpwOverride,
  MonitoringPortalConfig,
  MonitoringScopeMode,
  UserAccount,
} from '../types/sapadai';
import { formatNumberId, normalizeWhatsApp } from '../utils/formatters';
import { getCanonicalDaiName } from '../utils/kinerjaHelpers';

interface MonitoringAdminModuleProps {
  users: UserAccount[];
  dpwDpdMaster?: DpwDpdMasterSyncData | null;
  actor: { actorId: string; actorName: string; actorRole: string };
  onOpenMonitoringPortal: () => void;
  onToast: (msg: string) => void;
}

function normalizeProvKey(raw?: string | null): string {
  const s = String(raw || '')
    .toLowerCase()
    .replace(/^(provinsi|prov\.?|dpw\s*wi|dpw)\s+/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const aliases: Record<string, string> = {
    nad: 'aceh',
    'nanggroe aceh darussalam': 'aceh',
    diy: 'di yogyakarta',
    yogyakarta: 'di yogyakarta',
    dki: 'dki jakarta',
    jakarta: 'dki jakarta',
    kepri: 'kepulauan riau',
    babel: 'kepulauan bangka belitung',
    ntb: 'nusa tenggara barat',
    ntt: 'nusa tenggara timur',
    sulsel: 'sulawesi selatan',
    sulbar: 'sulawesi barat',
    sulteng: 'sulawesi tengah',
    sultra: 'sulawesi tenggara',
    sulut: 'sulawesi utara',
    kalsel: 'kalimantan selatan',
    kaltim: 'kalimantan timur',
    kalteng: 'kalimantan tengah',
    kalbar: 'kalimantan barat',
    kaltara: 'kalimantan utara',
    sumut: 'sumatera utara',
    sumbar: 'sumatera barat',
    sumsel: 'sumatera selatan',
    jabar: 'jawa barat',
    jateng: 'jawa tengah',
    jatim: 'jawa timur',
    malut: 'maluku utara',
  };
  return aliases[s] || s;
}

function generateReadablePassword(length = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const arr = new Uint32Array(length);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i++) arr[i] = Math.floor(Math.random() * chars.length);
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[arr[i] % chars.length];
  }
  return out;
}

const DEFAULT_CONFIG: MonitoringPortalConfig = {
  enabled: true,
  defaultDpwEnabled: true,
  defaultDpwPasswordSet: false,
  dpwOverrides: [],
  customAccounts: [],
  dpwMasterList: [],
};

export const MonitoringAdminModule: React.FC<MonitoringAdminModuleProps> = ({
  users,
  dpwDpdMaster,
  actor,
  onOpenMonitoringPortal,
  onToast,
}) => {
  const { actorId, actorName, actorRole } = actor;
  const [config, setConfig] = useState<MonitoringPortalConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState<'dpw' | 'custom'>('dpw');
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);

  // Default DPW password form
  const [newDefaultPw, setNewDefaultPw] = useState('');
  const [showDefaultPw, setShowDefaultPw] = useState(false);

  // Search filters
  const [dpwSearch, setDpwSearch] = useState('');
  const [customSearch, setCustomSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Edit DPW Override Modal
  const [editingDpw, setEditingDpw] = useState<{
    master: DpwMasterEntry;
    namaKetua: string;
    waKetua: string;
    enabled: boolean;
    hasCustomPassword: boolean;
    newPassword: string;
    clearCustomPassword: boolean;
    extraDaiIds: string[];
    excludedDaiIds: string[];
  } | null>(null);
  const [showDpwModalPw, setShowDpwModalPw] = useState(false);
  const [dpwDaiSearch, setDpwDaiSearch] = useState('');

  // Add/Edit Custom Account Modal
  const [editingCustom, setEditingCustom] = useState<MonitoringCustomAccount | null>(null);
  const [showCustomPw, setShowCustomPw] = useState(false);
  const [customDaiSearch, setCustomDaiSearch] = useState('');
  const [customDaiProvFilter, setCustomDaiProvFilter] = useState('ALL');

  const monitoringUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/monitoring';
    return `${window.location.origin}/monitoring`;
  }, []);

  const daiOnlyUsers = useMemo(
    () =>
      users
        .filter((u) => u.role === 'dai' || u.role === 'daiyah' || u.roles?.includes('dai') || u.roles?.includes('daiyah'))
        .sort((a, b) => getCanonicalDaiName(a).localeCompare(getCanonicalDaiName(b), 'id')),
    [users]
  );

  const daiCountByProvKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of daiOnlyUsers) {
      const k = normalizeProvKey(u.provinsiPenempatan);
      if (k) map.set(k, (map.get(k) || 0) + 1);
    }
    return map;
  }, [daiOnlyUsers]);

  const allProvinces = useMemo(() => {
    const set = new Set<string>();
    const masterList =
      (config.dpwMasterList && config.dpwMasterList.length > 0
        ? config.dpwMasterList
        : dpwDpdMaster?.dpwList) || [];
    masterList.forEach((d) => {
      if (d.provinsi) set.add(d.provinsi);
    });
    daiOnlyUsers.forEach((u) => {
      if (u.provinsiPenempatan) set.add(u.provinsiPenempatan);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [config.dpwMasterList, dpwDpdMaster?.dpwList, daiOnlyUsers]);

  const loadConfig = useCallback(
    async (isManualRefresh = false) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      if (!hasLoadedRef.current) {
        setLoading(true);
      } else if (isManualRefresh) {
        setRefreshing(true);
      }
      setLoadError('');
      try {
        const res = await apiService.getMonitoringConfig({
          actorId,
          actorName,
          actorRole,
        });
        if (res.ok && res.config) {
          setConfig(res.config);
        } else {
          setLoadError(
            res.error ||
              'Belum terhubung ke endpoint Portal Monitoring di GAS. Pastikan Code.gs terbaru sudah di-deploy.'
          );
        }
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : 'Gagal memuat pengaturan Portal Monitoring.'
        );
      } finally {
        hasLoadedRef.current = true;
        inFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [actorId, actorName, actorRole]
  );

  useEffect(() => {
    void loadConfig(false);
  }, [loadConfig]);

  const persistConfig = async (
    nextCfg: Partial<MonitoringPortalConfig>,
    successMsg: string
  ): Promise<boolean> => {
    setSaving(true);
    try {
      const res = await apiService.saveMonitoringConfig(nextCfg, {
        actorId,
        actorName,
        actorRole,
      });
      if (res.ok && res.config) {
        setConfig(res.config);
        onToast(successMsg);
        return true;
      }
      onToast(res.error || 'Gagal menyimpan pengaturan Portal Monitoring.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
      onToast(`${label} berhasil disalin.`);
    } catch {
      onToast(`Salin manual: ${text}`);
    }
  };

  const effectiveDpwMasterList = useMemo<DpwMasterEntry[]>(() => {
    const src =
      config.dpwMasterList && config.dpwMasterList.length > 0
        ? config.dpwMasterList
        : dpwDpdMaster?.dpwList || [];
    return src;
  }, [config.dpwMasterList, dpwDpdMaster?.dpwList]);

  const dpwOverrideByKey = useMemo(() => {
    const map = new Map<string, MonitoringDpwOverride>();
    (config.dpwOverrides || []).forEach((ov) => {
      const k = normalizeProvKey(ov.namaProvinsi);
      if (k) map.set(k, ov);
    });
    return map;
  }, [config.dpwOverrides]);

  const mergedDpwRows = useMemo(() => {
    const q = dpwSearch.trim().toLowerCase();
    return effectiveDpwMasterList
      .map((item) => {
        const k = normalizeProvKey(item.provinsi);
        const ov = dpwOverrideByKey.get(k) || null;
        const namaKetua = ov?.namaKetua || item.namaKetua || '';
        const waKetua = normalizeWhatsApp(ov?.waKetua || item.waKetua || '');
        const enabled = ov ? ov.enabled !== false : Boolean(config.defaultDpwEnabled && item.isFormed);
        const daiCount = daiCountByProvKey.get(k) || 0;
        return {
          master: item,
          override: ov,
          provKey: k,
          namaKetua,
          waKetua,
          enabled,
          hasCustomPassword: Boolean(ov?.hasCustomPassword),
          daiCount,
        };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          row.master.provinsi.toLowerCase().includes(q) ||
          row.namaKetua.toLowerCase().includes(q) ||
          row.waKetua.toLowerCase().includes(q)
        );
      });
  }, [effectiveDpwMasterList, dpwOverrideByKey, config.defaultDpwEnabled, daiCountByProvKey, dpwSearch]);

  const filteredCustomAccounts = useMemo(() => {
    const q = customSearch.trim().toLowerCase();
    return (config.customAccounts || []).filter((acc) => {
      if (!q) return true;
      return (
        acc.nama.toLowerCase().includes(q) ||
        acc.jabatan.toLowerCase().includes(q) ||
        acc.wa.toLowerCase().includes(q) ||
        acc.provinsiList.join(' ').toLowerCase().includes(q)
      );
    });
  }, [config.customAccounts, customSearch]);

  const handleToggleDpwEnabled = async (row: (typeof mergedDpwRows)[number]) => {
    const nextEnabled = !row.enabled;
    const prevOverrides = [...(config.dpwOverrides || [])];
    const idx = prevOverrides.findIndex(
      (ov) => normalizeProvKey(ov.namaProvinsi) === row.provKey
    );
    const updatedOv: MonitoringDpwOverride = {
      provId: row.master.id,
      namaProvinsi: row.master.provinsi,
      namaKetua: row.override?.namaKetua || row.master.namaKetua || '',
      waKetua: row.override?.waKetua || row.master.waKetua || '',
      enabled: nextEnabled,
      hasCustomPassword: row.override?.hasCustomPassword,
      extraDaiIds: row.override?.extraDaiIds || [],
      excludedDaiIds: row.override?.excludedDaiIds || [],
    };
    if (idx >= 0) prevOverrides[idx] = updatedOv;
    else prevOverrides.push(updatedOv);

    await persistConfig(
      { ...config, dpwOverrides: prevOverrides },
      `Akses Ketua DPW ${row.master.provinsi} ${nextEnabled ? 'diaktifkan' : 'dinonaktifkan'}.`
    );
  };

  const handleSaveDpwOverrideModal = async () => {
    if (!editingDpw) return;
    if (editingDpw.newPassword.trim() && editingDpw.newPassword.trim().length < 4) {
      onToast('Kata sandi khusus minimal 4 karakter.');
      return;
    }
    const prevOverrides = [...(config.dpwOverrides || [])];
    const provKey = normalizeProvKey(editingDpw.master.provinsi);
    const idx = prevOverrides.findIndex((ov) => normalizeProvKey(ov.namaProvinsi) === provKey);
    const nextOv: MonitoringDpwOverride = {
      provId: editingDpw.master.id,
      namaProvinsi: editingDpw.master.provinsi,
      namaKetua: editingDpw.namaKetua.trim(),
      waKetua: normalizeWhatsApp(editingDpw.waKetua.trim()),
      enabled: editingDpw.enabled,
      hasCustomPassword: editingDpw.hasCustomPassword,
      newPassword: editingDpw.newPassword.trim() || undefined,
      clearCustomPassword: editingDpw.clearCustomPassword || undefined,
      extraDaiIds: editingDpw.extraDaiIds,
      excludedDaiIds: editingDpw.excludedDaiIds,
    };
    if (idx >= 0) prevOverrides[idx] = nextOv;
    else prevOverrides.push(nextOv);

    const ok = await persistConfig(
      { ...config, dpwOverrides: prevOverrides },
      `Pengaturan Ketua DPW ${editingDpw.master.provinsi} berhasil disimpan.`
    );
    if (ok) setEditingDpw(null);
  };

  const handleSaveCustomModal = async () => {
    if (!editingCustom) return;
    const cleanWa = normalizeWhatsApp(editingCustom.wa);
    if (!editingCustom.nama.trim()) {
      onToast('Nama pengawas wajib diisi.');
      return;
    }
    if (!cleanWa || cleanWa.length < 10) {
      onToast('Nomor WhatsApp tidak valid (minimal 10 digit).');
      return;
    }
    if (!editingCustom.hasPassword && !editingCustom.newPassword?.trim()) {
      onToast('Atur kata sandi untuk akun pengawas baru ini.');
      return;
    }
    if (editingCustom.newPassword?.trim() && editingCustom.newPassword.trim().length < 4) {
      onToast('Kata sandi minimal 4 karakter.');
      return;
    }
    if (
      editingCustom.scopeMode === 'selected_dai' &&
      editingCustom.daiIds.length === 0 &&
      editingCustom.provinsiList.length === 0
    ) {
      onToast('Pilih minimal 1 Dai yang boleh dipantau.');
      return;
    }
    if (editingCustom.scopeMode === 'provinsi' && editingCustom.provinsiList.length === 0) {
      onToast('Pilih minimal 1 Provinsi / DPW.');
      return;
    }

    const prevList = [...(config.customAccounts || [])];
    const normalizedAcc: MonitoringCustomAccount = {
      ...editingCustom,
      nama: editingCustom.nama.trim(),
      jabatan: editingCustom.jabatan.trim() || 'Pengawas Khusus',
      wa: cleanWa,
      newPassword: editingCustom.newPassword?.trim() || undefined,
    };
    const idx = prevList.findIndex((a) => a.id === normalizedAcc.id);
    if (idx >= 0) prevList[idx] = normalizedAcc;
    else prevList.unshift(normalizedAcc);

    const ok = await persistConfig(
      { ...config, customAccounts: prevList },
      `Akun Pengawas "${normalizedAcc.nama}" berhasil disimpan.`
    );
    if (ok) setEditingCustom(null);
  };

  const handleDeleteCustomAccount = async (acc: MonitoringCustomAccount) => {
    const nextList = (config.customAccounts || []).filter((a) => a.id !== acc.id);
    await persistConfig(
      { ...config, customAccounts: nextList },
      `Akun Pengawas "${acc.nama}" telah dihapus.`
    );
  };

  const filteredModalDaiForCustom = useMemo(() => {
    const q = customDaiSearch.trim().toLowerCase();
    return daiOnlyUsers.filter((u) => {
      if (customDaiProvFilter !== 'ALL' && u.provinsiPenempatan !== customDaiProvFilter) return false;
      if (!q) return true;
      return (
        getCanonicalDaiName(u).toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        String(u.kabupatenPenempatan || '').toLowerCase().includes(q) ||
        String(u.provinsiPenempatan || '').toLowerCase().includes(q)
      );
    });
  }, [daiOnlyUsers, customDaiSearch, customDaiProvFilter]);

  const filteredModalDaiForDpw = useMemo(() => {
    const q = dpwDaiSearch.trim().toLowerCase();
    return daiOnlyUsers.filter((u) => {
      if (!q) return true;
      return (
        getCanonicalDaiName(u).toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        String(u.provinsiPenempatan || '').toLowerCase().includes(q) ||
        String(u.kabupatenPenempatan || '').toLowerCase().includes(q)
      );
    });
  }, [daiOnlyUsers, dpwDaiSearch]);

  if (loading) {
    return (
      <div className="surface-card p-10 flex items-center justify-center">
        <SmartLoader label="Memuat pengaturan Portal Monitoring..." />
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      {/* ====================================================================
          HEADER + LINK /monitoring
          ==================================================================== */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Portal Monitoring Ketua DPW &amp; Pengawas Khusus</span>
            </h1>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Kelola akses halaman tersendiri <span className="font-mono-code font-bold">/monitoring</span> agar Ketua DPW dapat memantau kinerja, SK tugas, dan kafalah seluruh Dai di DPW-nya, serta beri akses khusus kepada orang tertentu untuk memantau beberapa Dai pilihan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadConfig(true)}
              disabled={refreshing}
              className="btn-secondary !min-h-0 h-9 px-3 text-xs font-bold disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Memuat...' : 'Muat Ulang'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenMonitoringPortal}
              className="btn-primary !min-h-0 h-9 px-3.5 text-xs font-bold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Buka /monitoring</span>
            </button>
          </div>
        </div>

        {loadError && (
          <div
            className="rounded-xl border px-3.5 py-2.5 flex items-start gap-2 text-xs"
            style={{
              backgroundColor: 'var(--semantic-warning-bg)',
              borderColor: 'var(--semantic-warning-border)',
              color: 'var(--semantic-warning-text)',
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{loadError}</span>
          </div>
        )}

        {/* Copyable Link Bar */}
        <div
          className="rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <Link2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Tautan Khusus Portal Monitoring
              </div>
              <div className="font-mono-code font-bold text-xs sm:text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                {monitoringUrl}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void copyText('portal_url', monitoringUrl, 'Tautan Portal Monitoring')}
            className="btn-secondary !min-h-0 h-9 px-3.5 text-xs font-bold shrink-0"
          >
            {copiedKey === 'portal_url' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedKey === 'portal_url' ? 'Tersalin' : 'Salin Link'}</span>
          </button>
        </div>

        {/* Global Switches + Default Password */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Switch 1: Portal Enabled */}
          <div
            className="lg:col-span-3 rounded-2xl border p-3.5 flex items-start justify-between gap-2.5"
            style={{
              borderColor: config.enabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: config.enabled ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
            }}
          >
            <div>
              <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                Status Portal /monitoring
              </div>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {config.enabled ? 'Aktif dan bisa diakses.' : 'Dinonaktifkan sementara.'}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={config.enabled}
                onChange={(e) =>
                  void persistConfig(
                    { ...config, enabled: e.target.checked },
                    `Portal Monitoring ${e.target.checked ? 'diaktifkan' : 'dinonaktifkan'}.`
                  )
                }
              />
              <div
                className="w-10 h-5 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5"
                style={{ backgroundColor: config.enabled ? 'var(--accent-primary)' : 'var(--border-subtle)' }}
              />
            </label>
          </div>

          {/* Switch 2: Default All Ketua DPW */}
          <div
            className="lg:col-span-4 rounded-2xl border p-3.5 flex items-start justify-between gap-2.5"
            style={{
              borderColor: config.defaultDpwEnabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: config.defaultDpwEnabled ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
            }}
          >
            <div>
              <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                Akses Default Semua Ketua DPW
              </div>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                Semua Ketua DPW dari Database Master DPW otomatis dapat melihat seluruh Dai di provinsinya.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={config.defaultDpwEnabled}
                onChange={(e) =>
                  void persistConfig(
                    { ...config, defaultDpwEnabled: e.target.checked },
                    `Akses default semua Ketua DPW ${e.target.checked ? 'diaktifkan' : 'dinonaktifkan'}.`
                  )
                }
              />
              <div
                className="w-10 h-5 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5"
                style={{ backgroundColor: config.defaultDpwEnabled ? 'var(--accent-primary)' : 'var(--border-subtle)' }}
              />
            </label>
          </div>

          {/* Default Password for All Ketua DPW */}
          <div
            className="lg:col-span-5 rounded-2xl border p-3.5 space-y-2"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-xs flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <KeyRound className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>Kata Sandi Default Ketua DPW</span>
              </div>
              <span
                className="rounded px-2 py-0.5 text-[10px] font-bold"
                style={{
                  backgroundColor: config.defaultDpwPasswordSet
                    ? 'rgba(16,185,129,0.14)'
                    : 'rgba(245,158,11,0.16)',
                  color: config.defaultDpwPasswordSet ? '#047857' : '#b45309',
                }}
              >
                {config.defaultDpwPasswordSet ? 'Sudah Diatur' : 'Belum Diatur'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type={showDefaultPw ? 'text' : 'password'}
                  value={newDefaultPw}
                  onChange={(e) => setNewDefaultPw(e.target.value)}
                  placeholder={
                    config.defaultDpwPasswordSet
                      ? 'Ketik sandi baru untuk mengganti...'
                      : 'Atur sandi default Ketua DPW...'
                  }
                  className="w-full h-9 rounded-xl border pl-3 pr-9 text-xs font-mono-code"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowDefaultPw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showDefaultPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const gen = generateReadablePassword(8);
                  setNewDefaultPw(gen);
                  setShowDefaultPw(true);
                }}
                className="btn-secondary !min-h-0 h-9 px-2.5 text-[11px] font-bold shrink-0"
                title="Buat sandi acak"
              >
                Acak
              </button>
              <button
                type="button"
                disabled={saving || !newDefaultPw.trim()}
                onClick={async () => {
                  if (newDefaultPw.trim().length < 4) {
                    onToast('Kata sandi minimal 4 karakter.');
                    return;
                  }
                  const ok = await persistConfig(
                    { ...config, newDefaultDpwPassword: newDefaultPw.trim() },
                    'Kata sandi default Ketua DPW berhasil disimpan (terenkripsi di server).'
                  );
                  if (ok) setNewDefaultPw('');
                }}
                className="btn-primary !min-h-0 h-9 px-3 text-[11px] font-bold shrink-0 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Simpan</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ====================================================================
          TABS: KETUA DPW (OTOMATIS) vs PENGAWAS KHUSUS
          ==================================================================== */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center rounded-xl border p-1 gap-1"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('dpw')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-all"
              style={{
                backgroundColor: activeTab === 'dpw' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'dpw' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Daftar Ketua DPW ({effectiveDpwMasterList.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('custom')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-all"
              style={{
                backgroundColor: activeTab === 'custom' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'custom' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Pengawas Khusus ({config.customAccounts.length})</span>
            </button>
          </div>

          {activeTab === 'custom' && (
            <button
              type="button"
              onClick={() => {
                setCustomDaiSearch('');
                setCustomDaiProvFilter('ALL');
                setShowCustomPw(true);
                setEditingCustom({
                  id: `MON_${Date.now()}`,
                  nama: '',
                  jabatan: 'Pengawas Khusus',
                  wa: '',
                  active: true,
                  hasPassword: false,
                  newPassword: generateReadablePassword(8),
                  scopeMode: 'selected_dai',
                  daiIds: [],
                  provinsiList: [],
                  catatan: '',
                });
              }}
              className="btn-primary !min-h-0 h-9 px-3.5 text-xs font-bold"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Tambah Pengawas Khusus</span>
            </button>
          )}
        </div>

        {/* TAB 1: KETUA DPW */}
        {activeTab === 'dpw' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={dpwSearch}
                  onChange={(e) => setDpwSearch(e.target.value)}
                  placeholder="Cari provinsi, nama Ketua DPW, atau nomor WA..."
                  className="w-full h-9 rounded-xl border pl-8 pr-3 text-xs"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Data Ketua DPW disinkronkan otomatis dari Master DPW. Gunakan <strong>Atur</strong> untuk mengubah WA, sandi khusus, atau cakupan Dai per DPW.
              </p>
            </div>

            <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr
                    className="text-[10px] font-bold uppercase tracking-wider border-b"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="py-2.5 px-3.5">DPW / Provinsi</th>
                    <th className="py-2.5 px-3">Nama Ketua DPW</th>
                    <th className="py-2.5 px-3">Nomor WA Login</th>
                    <th className="py-2.5 px-3 text-center">Jumlah Dai</th>
                    <th className="py-2.5 px-3 text-center">Sandi</th>
                    <th className="py-2.5 px-3 text-center">Akses</th>
                    <th className="py-2.5 px-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {mergedDpwRows.map((row) => (
                    <tr key={row.master.provinsi} className="hover:bg-[var(--bg-surface-muted)]" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-2.5 px-3.5">
                        <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                          {row.master.provinsi}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {row.master.isFormed ? 'DPW Terbentuk' : 'Belum DPW'}
                          {row.override?.extraDaiIds && row.override.extraDaiIds.length > 0
                            ? ` · +${row.override.extraDaiIds.length} Dai ekstra`
                            : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {row.namaKetua || <span style={{ color: 'var(--text-muted)' }}>Belum diisi</span>}
                      </td>
                      <td className="py-2.5 px-3 font-mono-code text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {row.waKetua || <span className="text-amber-600">Belum ada WA</span>}
                      </td>
                      <td className="py-2.5 px-3 text-center font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {formatNumberId(row.daiCount)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: row.hasCustomPassword
                              ? 'var(--accent-soft)'
                              : config.defaultDpwPasswordSet
                                ? 'var(--bg-surface-muted)'
                                : 'rgba(245,158,11,0.14)',
                            color: row.hasCustomPassword
                              ? 'var(--accent-primary)'
                              : config.defaultDpwPasswordSet
                                ? 'var(--text-secondary)'
                                : '#b45309',
                          }}
                        >
                          {row.hasCustomPassword
                            ? 'Sandi Khusus'
                            : config.defaultDpwPasswordSet
                              ? 'Sandi Default'
                              : 'Belum Diatur'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleToggleDpwEnabled(row)}
                          className="rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer border transition-all"
                          style={{
                            backgroundColor: row.enabled ? '#059669' : 'var(--bg-surface)',
                            borderColor: row.enabled ? '#059669' : 'var(--border-subtle)',
                            color: row.enabled ? '#ffffff' : 'var(--text-muted)',
                          }}
                        >
                          {row.enabled ? 'AKTIF' : 'OFF'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDpwDaiSearch('');
                              setShowDpwModalPw(false);
                              setEditingDpw({
                                master: row.master,
                                namaKetua: row.namaKetua,
                                waKetua: row.waKetua,
                                enabled: row.enabled,
                                hasCustomPassword: row.hasCustomPassword,
                                newPassword: '',
                                clearCustomPassword: false,
                                extraDaiIds: row.override?.extraDaiIds || [],
                                excludedDaiIds: row.override?.excludedDaiIds || [],
                              });
                            }}
                            className="btn-secondary !min-h-0 h-7 px-2.5 text-[11px] font-bold"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Atur</span>
                          </button>
                          {row.waKetua && (
                            <button
                              type="button"
                              onClick={() =>
                                void copyText(
                                  `dpw_${row.provKey}`,
                                  `Yth. ${row.namaKetua ? (/^(ustaz|ustadz|ust\.|ketua)/i.test(row.namaKetua.trim()) ? row.namaKetua.trim() : (row.namaKetua.trim() === row.namaKetua.trim().toUpperCase() ? `USTAZ ${row.namaKetua.trim()}` : `Ustaz ${row.namaKetua.trim()}`)) : 'Ketua DPW ' + row.master.provinsi},\nBerikut akses Portal Monitoring Kinerja & Kafalah Dai DPW ${row.master.provinsi}:\nLink: ${monitoringUrl}\nNomor WA Login: ${row.waKetua}\nKata Sandi: (gunakan kata sandi yang telah diberikan Admin Lajnah Dai)`,
                                  `Info login DPW ${row.master.provinsi}`
                                )
                              }
                              className="btn-secondary !min-h-0 h-7 px-2 text-[11px]"
                              title="Salin info akses untuk dikirim ke Ketua DPW"
                            >
                              {copiedKey === `dpw_${row.provKey}` ? (
                                <Check className="h-3 w-3 text-emerald-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {mergedDpwRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada data DPW yang cocok.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: PENGAWAS KHUSUS */}
        {activeTab === 'custom' && (
          <div className="space-y-3">
            <div className="relative max-w-md">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={customSearch}
                onChange={(e) => setCustomSearch(e.target.value)}
                placeholder="Cari nama pengawas, jabatan, atau WA..."
                className="w-full h-9 rounded-xl border pl-8 pr-3 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {filteredCustomAccounts.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-8 text-center space-y-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <Users className="h-8 w-8 mx-auto opacity-40" style={{ color: 'var(--text-muted)' }} />
                <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                  Belum ada Pengawas Khusus
                </div>
                <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                  Tambahkan akun Pengawas Khusus jika ingin memberi akses kepada seseorang untuk memantau beberapa Dai tertentu atau beberapa provinsi sekaligus.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredCustomAccounts.map((acc) => {
                  const scopeLabel =
                    acc.scopeMode === 'all'
                      ? `Semua Dai (${daiOnlyUsers.length})`
                      : acc.scopeMode === 'provinsi'
                        ? `DPW: ${acc.provinsiList.join(', ') || '-'}${acc.daiIds.length > 0 ? ` + ${acc.daiIds.length} Dai` : ''}`
                        : `${acc.daiIds.length} Dai Tertentu${acc.provinsiList.length > 0 ? ` + ${acc.provinsiList.length} Prov` : ''}`;
                  return (
                    <div
                      key={acc.id}
                      className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                      style={{
                        borderColor: acc.active ? 'var(--border-subtle)' : 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-muted)',
                        opacity: acc.active ? 1 : 0.7,
                      }}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-extrabold text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                              {acc.nama}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                              {acc.jabatan} · <span className="font-mono-code">{acc.wa}</span>
                            </div>
                          </div>
                          <span
                            className="rounded px-2 py-0.5 text-[10px] font-bold shrink-0"
                            style={{
                              backgroundColor: acc.active ? 'rgba(16,185,129,0.14)' : 'var(--bg-surface)',
                              color: acc.active ? '#047857' : 'var(--text-muted)',
                            }}
                          >
                            {acc.active ? 'AKTIF' : 'NONAKTIF'}
                          </span>
                        </div>
                        <div
                          className="rounded-xl border px-3 py-2 text-[11px] font-semibold"
                          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                        >
                          Cakupan: {scopeLabel}
                        </div>
                        {acc.catatan && (
                          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Catatan: {acc.catatan}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <button
                          type="button"
                          onClick={() =>
                            void copyText(
                              `acc_${acc.id}`,
                              `Yth. ${/^(ustaz|ustadz|ust\.|ketua|admin)/i.test(acc.nama.trim()) ? acc.nama.trim() : (acc.nama.trim() === acc.nama.trim().toUpperCase() ? `USTAZ ${acc.nama.trim()}` : `Ustaz ${acc.nama.trim()}`)},\nBerikut akses Portal Monitoring SAPADAI:\nLink: ${monitoringUrl}\nNomor WA Login: ${acc.wa}\nKata Sandi: (gunakan kata sandi yang diberikan Admin Lajnah Dai)`,
                              `Info login ${acc.nama}`
                            )
                          }
                          className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px] font-bold"
                        >
                          {copiedKey === `acc_${acc.id}` ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>Salin Info</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomDaiSearch('');
                            setCustomDaiProvFilter('ALL');
                            setShowCustomPw(false);
                            setEditingCustom({ ...acc, newPassword: '' });
                          }}
                          className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px] font-bold"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDeleteCustomAccount(acc)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--status-danger, #dc2626)',
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ====================================================================
          MODAL ATUR / OVERRIDE KETUA DPW
          ==================================================================== */}
      {editingDpw && (
        <AppModal
          open={Boolean(editingDpw)}
          onClose={() => setEditingDpw(null)}
          title={`Atur Akses Ketua DPW ${editingDpw.master.provinsi}`}
          subtitle="Sesuaikan nomor WA login, kata sandi khusus DPW ini, atau tambahan Dai di luar provinsi."
          maxWidthClass="max-w-2xl"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nama Ketua DPW
                </label>
                <input
                  type="text"
                  value={editingDpw.namaKetua}
                  onChange={(e) => setEditingDpw({ ...editingDpw, namaKetua: e.target.value })}
                  className="w-full h-9 rounded-xl border px-3 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nomor WA Login
                </label>
                <input
                  type="tel"
                  value={editingDpw.waKetua}
                  onChange={(e) => setEditingDpw({ ...editingDpw, waKetua: e.target.value })}
                  placeholder="628..."
                  className="w-full h-9 rounded-xl border px-3 font-mono-code text-xs"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            <div className="rounded-xl border p-3 space-y-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Kata Sandi Khusus DPW (Opsional)
                </span>
                {editingDpw.hasCustomPassword && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer" style={{ color: 'var(--status-warning)' }}>
                    <input
                      type="checkbox"
                      checked={editingDpw.clearCustomPassword}
                      onChange={(e) =>
                        setEditingDpw({ ...editingDpw, clearCustomPassword: e.target.checked, newPassword: '' })
                      }
                    />
                    <span>Kembalikan ke Sandi Default</span>
                  </label>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type={showDpwModalPw ? 'text' : 'password'}
                    disabled={editingDpw.clearCustomPassword}
                    value={editingDpw.newPassword}
                    onChange={(e) => setEditingDpw({ ...editingDpw, newPassword: e.target.value })}
                    placeholder="Kosongkan jika ingin memakai sandi default / sandi saat ini"
                    className="w-full h-9 rounded-xl border pl-3 pr-9 font-mono-code text-xs disabled:opacity-50"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowDpwModalPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {showDpwModalPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={editingDpw.clearCustomPassword}
                  onClick={() => {
                    setEditingDpw({ ...editingDpw, newPassword: generateReadablePassword(8) });
                    setShowDpwModalPw(true);
                  }}
                  className="btn-secondary !min-h-0 h-9 px-3 text-[11px] font-bold"
                >
                  Buat Acak
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 font-bold cursor-pointer" style={{ color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={editingDpw.enabled}
                onChange={(e) => setEditingDpw({ ...editingDpw, enabled: e.target.checked })}
                className="h-4 w-4 rounded accent-[var(--accent-primary)]"
              />
              <span>Aktifkan akses monitoring untuk Ketua DPW {editingDpw.master.provinsi}</span>
            </label>

            {/* Optional Extra Dai outside province */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Tambahan Dai Ekstra (Opsional — {editingDpw.extraDaiIds.length} dipilih)
                </span>
              </div>
              <input
                type="text"
                value={dpwDaiSearch}
                onChange={(e) => setDpwDaiSearch(e.target.value)}
                placeholder="Cari nama/ID Dai untuk ditambahkan ke pantauan DPW ini..."
                className="w-full h-8 rounded-xl border px-3 text-xs"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
              />
              <div className="max-h-40 overflow-y-auto rounded-xl border divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredModalDaiForDpw.slice(0, 60).map((u) => {
                  const uid = u.id.toUpperCase();
                  const checked = editingDpw.extraDaiIds.includes(uid);
                  return (
                    <label
                      key={u.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 cursor-pointer hover:bg-[var(--bg-surface-muted)]"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...editingDpw.extraDaiIds, uid]
                              : editingDpw.extraDaiIds.filter((x) => x !== uid);
                            setEditingDpw({ ...editingDpw, extraDaiIds: next });
                          }}
                          className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                        />
                        <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {getCanonicalDaiName(u)}
                        </span>
                      </span>
                      <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {u.provinsiPenempatan || '-'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setEditingDpw(null)}
                className="btn-secondary !min-h-0 h-9 px-4 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveDpwOverrideModal()}
                className="btn-primary !min-h-0 h-9 px-4 text-xs font-bold"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan DPW'}</span>
              </button>
            </div>
          </div>
        </AppModal>
      )}

      {/* ====================================================================
          MODAL TAMBAH / EDIT PENGAWAS KHUSUS
          ==================================================================== */}
      {editingCustom && (
        <AppModal
          open={Boolean(editingCustom)}
          onClose={() => setEditingCustom(null)}
          title={editingCustom.hasPassword ? `Edit Pengawas: ${editingCustom.nama}` : 'Tambah Pengawas Khusus'}
          subtitle="Beri akses login /monitoring ke orang tertentu untuk memantau beberapa Dai pilihan atau provinsi tertentu."
          maxWidthClass="max-w-3xl"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  value={editingCustom.nama}
                  onChange={(e) => setEditingCustom({ ...editingCustom, nama: e.target.value })}
                  placeholder="Contoh: Ust. Ahmad"
                  className="w-full h-9 rounded-xl border px-3 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Jabatan / Keterangan
                </label>
                <input
                  type="text"
                  value={editingCustom.jabatan}
                  onChange={(e) => setEditingCustom({ ...editingCustom, jabatan: e.target.value })}
                  placeholder="Mis. Sekretaris DPW / Pembina"
                  className="w-full h-9 rounded-xl border px-3 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nomor WhatsApp Login *
                </label>
                <input
                  type="tel"
                  value={editingCustom.wa}
                  onChange={(e) => setEditingCustom({ ...editingCustom, wa: e.target.value })}
                  placeholder="08... / 628..."
                  className="w-full h-9 rounded-xl border px-3 font-mono-code text-xs"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Kata Sandi {editingCustom.hasPassword ? '(Kosongkan jika tidak diubah)' : '*'}
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showCustomPw ? 'text' : 'password'}
                      value={editingCustom.newPassword || ''}
                      onChange={(e) => setEditingCustom({ ...editingCustom, newPassword: e.target.value })}
                      placeholder={editingCustom.hasPassword ? 'Sandi sudah tersimpan...' : 'Masukkan sandi login'}
                      className="w-full h-9 rounded-xl border pl-3 pr-9 font-mono-code text-xs"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCustomPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {showCustomPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCustom({ ...editingCustom, newPassword: generateReadablePassword(8) });
                      setShowCustomPw(true);
                    }}
                    className="btn-secondary !min-h-0 h-9 px-2.5 text-[11px] font-bold shrink-0"
                  >
                    Acak
                  </button>
                  {editingCustom.newPassword && (
                    <button
                      type="button"
                      onClick={() => void copyText('modal_pw', editingCustom.newPassword || '', 'Kata sandi')}
                      className="btn-secondary !min-h-0 h-9 px-2.5 text-[11px]"
                      title="Salin kata sandi sebelum disimpan"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Mode Cakupan Pantauan
                </label>
                <div
                  className="grid grid-cols-3 rounded-xl border p-0.5 h-9"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  {(
                    [
                      { id: 'selected_dai', label: 'Dai Tertentu' },
                      { id: 'provinsi', label: 'Per Provinsi' },
                      { id: 'all', label: 'Semua Dai' },
                    ] as Array<{ id: MonitoringScopeMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setEditingCustom({ ...editingCustom, scopeMode: m.id })}
                      className="rounded-lg text-[11px] font-bold cursor-pointer transition-all"
                      style={{
                        backgroundColor: editingCustom.scopeMode === m.id ? 'var(--accent-primary)' : 'transparent',
                        color: editingCustom.scopeMode === m.id ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scope Picker: Provinsi */}
            {editingCustom.scopeMode === 'provinsi' && (
              <div className="space-y-2">
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Pilih Provinsi / DPW ({editingCustom.provinsiList.length} dipilih)
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border p-2.5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                  {allProvinces.map((prov) => {
                    const checked = editingCustom.provinsiList.includes(prov);
                    return (
                      <label
                        key={prov}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 cursor-pointer hover:bg-[var(--bg-surface-muted)]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...editingCustom.provinsiList, prov]
                              : editingCustom.provinsiList.filter((p) => p !== prov);
                            setEditingCustom({ ...editingCustom, provinsiList: next });
                          }}
                          className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                        />
                        <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {prov}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Scope Picker: Dai Tertentu */}
            {editingCustom.scopeMode === 'selected_dai' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    Pilih Dai yang Boleh Dipantau ({editingCustom.daiIds.length} Dai dipilih)
                  </span>
                  {editingCustom.daiIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEditingCustom({ ...editingCustom, daiIds: [] })}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Kosongkan Pilihan
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customDaiSearch}
                    onChange={(e) => setCustomDaiSearch(e.target.value)}
                    placeholder="Cari nama Dai, ID, atau kabupaten..."
                    className="h-8 rounded-xl border px-3 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                  />
                  <select
                    value={customDaiProvFilter}
                    onChange={(e) => setCustomDaiProvFilter(e.target.value)}
                    className="h-8 rounded-xl border px-2.5 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                  >
                    <option value="ALL">Semua Provinsi ({allProvinces.length})</option>
                    {allProvinces.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                <div className="max-h-56 overflow-y-auto rounded-xl border divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {filteredModalDaiForCustom.slice(0, 120).map((u) => {
                    const uid = u.id.toUpperCase();
                    const checked = editingCustom.daiIds.includes(uid);
                    return (
                      <label
                        key={u.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-[var(--bg-surface-muted)]"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...editingCustom.daiIds, uid]
                                : editingCustom.daiIds.filter((x) => x !== uid);
                              setEditingCustom({ ...editingCustom, daiIds: next });
                            }}
                            className="h-4 w-4 accent-[var(--accent-primary)]"
                          />
                          <span className="min-w-0">
                            <span className="font-bold block truncate" style={{ color: 'var(--text-primary)' }}>
                              {getCanonicalDaiName(u)}
                            </span>
                            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {u.id} · {u.kabupatenPenempatan || u.provinsiPenempatan || '-'}
                            </span>
                          </span>
                        </span>
                        {checked && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <label className="inline-flex items-center gap-2 font-bold cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={editingCustom.active}
                  onChange={(e) => setEditingCustom({ ...editingCustom, active: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
                <span>Akun Aktif (Bisa Login)</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCustom(null)}
                  className="btn-secondary !min-h-0 h-9 px-4 text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveCustomModal()}
                  className="btn-primary !min-h-0 h-9 px-4 text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{saving ? 'Menyimpan...' : 'Simpan Pengawas'}</span>
                </button>
              </div>
            </div>
          </div>
        </AppModal>
      )}
    </div>
  );
};
