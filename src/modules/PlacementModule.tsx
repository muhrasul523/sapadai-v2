import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SyariAvatar } from '../components/BrandMark';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { SmartLoader } from '../components/SmartLoader';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { SearchableSelect, WilayahPicker } from '../components/WilayahPicker';
import {
  computePlacementIds,
  generateAutoSkPenempatan,
  getUnitLocationMode,
  getUnitsForGender,
  inferUnitFromCodeLevel,
  OFFICIAL_UNITS,
  parseWilayahCodeInput,
  sortProvinsiByCode,
  sortPulauByCode,
  wilayahService,
  type WilayahMaster,
  type WilayahSelection,
} from '../services/wilayahService';
import type {
  AuthRole,
  DpwDpdMasterSyncData,
  GenderCode,
  KeaktifanStatus,
  PlacementHistoryItem,
  PlacementUnitItem,
  UserAccount,
} from '../types/sapadai';
import { createDpwDpdMasterLookup } from '../utils/dpwDpdAggregation';
import { formatDateId } from '../utils/formatters';
import { StatusText } from './DashboardModule';

interface PlacementModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  allUsers: UserAccount[];
  scopedUsers: UserAccount[];
  units: PlacementUnitItem[];
  placementHistory: PlacementHistoryItem[];
  dpwDpdMaster?: DpwDpdMasterSyncData | null;
  isLoading?: boolean;
  onSavePlacement: (params: {
    user: UserAccount;
    previousId?: string;
    recordHistory: boolean;
  }) => Promise<void>;
  onBatchImportPlacements: (
    rows: UserAccount[]
  ) => Promise<{ added: number; updated: number }>;
  onSaveUnit: (unit: PlacementUnitItem) => Promise<void>;
  onDeleteUnit: (unitName: string) => Promise<void>;
  onToast: (msg: string) => void;
}

type SortKey =
  | 'namaLengkap'
  | 'id'
  | 'unitPenempatan'
  | 'provinsiPenempatan'
  | 'skPenempatan';
type RekapTab = 'Unit' | 'Pulau' | 'Provinsi' | 'Kabupaten';

interface PlacementImportPreviewRow {
  rowNumber: number;
  idDai: string;
  namaLengkap: string;
  gender: GenderCode;
  rawKodeWilayah: string;
  idWilayah: string;
  idPenempatan: string;
  unitPenempatan: string;
  pulau: string;
  provinsi: string;
  kabupaten: string;
  kecamatan: string;
  kelurahan: string;
  statusKeaktifan: KeaktifanStatus;
  skPenempatan: string;
  tanggalMutasi: string;
  status: 'update' | 'new' | 'invalid';
  note: string;
  payload?: UserAccount;
}

function isStatusAktif(status: string | undefined): boolean {
  return (status || '').trim().toLowerCase() === 'aktif';
}

function normalizeHeaderKey(key: string): string {
  return String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function pickCellValue(row: Record<string, unknown>, aliases: string[]): string {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const target = normalizeHeaderKey(alias);
    for (const [k, v] of entries) {
      if (normalizeHeaderKey(k) === target) {
        const val = String(v ?? '').trim();
        if (val !== '') return val;
      }
    }
  }
  return '';
}

function parseExcelStatusAktif(raw: string): KeaktifanStatus {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return 'Aktif';
  if (
    clean === 'tidak aktif' ||
    clean === 'nonaktif' ||
    clean === 'non-aktif' ||
    clean === 'non aktif' ||
    clean === 'inactive' ||
    clean === '0' ||
    clean === 'tidak' ||
    clean === 'no' ||
    clean === 'n' ||
    clean === 'false'
  ) {
    return 'Tidak Aktif';
  }
  return 'Aktif';
}

function parseExcelDateIso(raw: string, fallbackIso: string): string {
  const s = String(raw || '').trim();
  if (!s) return fallbackIso;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const num = Number(s);
  if (!Number.isNaN(num) && num > 25000 && num < 80000) {
    const dt = new Date(Math.round((num - 25569) * 86400 * 1000));
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  return fallbackIso;
}

function triggerCleanPrint(title: string, subtitle: string, rows: UserAccount[]) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const escapeHtml = (str: string) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const trs = rows
    .map(
      (r, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td style="font-family:monospace;">${escapeHtml(r.id)}</td>
        <td><strong>${escapeHtml(r.namaLengkap)}</strong></td>
        <td style="text-align:center;">${r.gender === 'P' ? 'Daiyah' : 'Dai'}</td>
        <td style="text-align:center;">${escapeHtml(r.statusKeaktifan)}</td>
        <td>${escapeHtml(r.unitPenempatan || '-')}</td>
        <td>${escapeHtml(
          [r.kelurahanPenempatan, r.kecamatanPenempatan, r.kabupatenPenempatan, r.provinsiPenempatan]
            .filter(Boolean)
            .join(', ') || '-'
        )}</td>
        <td>${escapeHtml(r.skPenempatan || r.nomorSK || '-')}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(title)}</title>
      <style>
        body { font-family: 'Montserrat', Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11px; }
        h1 { font-size: 16px; margin: 0 0 4px 0; color: #016a5c; }
        p { margin: 0 0 14px 0; color: #475569; font-size: 11px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
        th { background: #016a5c; color: #ffffff; font-size: 10px; }
        tr:nth-child(even) td { background: #f8fafc; }
        @page { size: landscape; margin: 12mm; }
      </style>
    </head>
    <body>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(subtitle)} · Total: ${rows.length} data · Dicetak: ${new Date().toLocaleString('id-ID')}</p>
      <table>
        <thead>
          <tr>
            <th style="width:36px;text-align:center;">No</th>
            <th>ID Dai</th>
            <th>Nama Lengkap</th>
            <th style="text-align:center;">Jenis Kelamin</th>
            <th style="text-align:center;">Status</th>
            <th>Unit</th>
            <th>Wilayah Penempatan</th>
            <th>SK Penempatan</th>
          </tr>
        </thead>
        <tbody>${trs}</tbody>
      </table>
    </body>
  </html>`;

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => {
      if (document.body.contains(iframe)) document.body.removeChild(iframe);
    }, 1000);
  }, 250);
}

export const PlacementModule: React.FC<PlacementModuleProps> = ({
  role,
  currentUser,
  allUsers,
  scopedUsers,
  units,
  placementHistory,
  dpwDpdMaster = null,
  isLoading = false,
  onSavePlacement,
  onBatchImportPlacements,
  onSaveUnit,
  onDeleteUnit,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const isDaiSelf = role === 'dai' || role === 'daiyah';
  const unitList = units.length > 0 ? units : OFFICIAL_UNITS;

  const dpwDpdLookup = useMemo(
    () => createDpwDpdMasterLookup(dpwDpdMaster),
    [dpwDpdMaster]
  );

  // Resolves live DPW/Non DPW or DPD/Non DPD formation status strictly for DPW/MWW & DPD/MWD units.
  // All other placement units (Ponpes, STIBA, WIZ, DPP, Eksternal, etc.) return null and stay untouched.
  const resolveLiveDpwDpdStatus = (
    unitName?: string | null,
    provinsi?: string | null,
    kabupaten?: string | null,
    idWilayah?: string | null
  ): {
    kind: 'dpw' | 'dpd';
    isFormed: boolean;
    namaKetua: string;
    namaSekretaris: string;
  } | null => {
    if (!dpwDpdLookup.hasMaster) return null;
    const norm = String(unitName || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, ' ');
    if (!norm) return null;
    if (norm === 'DPW' || norm === 'MWW') {
      const entry = dpwDpdLookup.lookupDpw(provinsi, idWilayah);
      if (!entry) return null;
      return {
        kind: 'dpw',
        isFormed: entry.isFormed,
        namaKetua: entry.namaKetua || '',
        namaSekretaris: entry.namaSekretaris || '',
      };
    }
    if (
      norm === 'DPD' ||
      norm === 'MWD' ||
      norm === 'DPC' ||
      norm === 'MWC' ||
      norm === 'DPR' ||
      norm === 'MWR'
    ) {
      const entry = dpwDpdLookup.lookupDpd(provinsi, kabupaten, idWilayah);
      if (!entry) return null;
      return {
        kind: 'dpd',
        isFormed: entry.isFormed,
        namaKetua: entry.namaKetua || '',
        namaSekretaris: entry.namaSekretaris || '',
      };
    }
    return null;
  };

  const [wilayahMaster, setWilayahMaster] = useState<WilayahMaster | null>(null);
  useEffect(() => {
    wilayahService
      .loadMaster()
      .then((m) => setWilayahMaster(m))
      .catch(() => {});
  }, []);

  const [activeTab, setActiveTab] = useState<'penempatan' | 'units'>('penempatan');

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGender, setFilterGender] = useState<'ALL' | GenderCode>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Aktif' | 'Tidak Aktif'>('Aktif');
  const [filterPulau, setFilterPulau] = useState('');
  const [filterProvinsiList, setFilterProvinsiList] = useState<string[]>([]);
  const [filterUnitList, setFilterUnitList] = useState<string[]>([]);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [formStatus, setFormStatus] = useState<KeaktifanStatus>('Aktif');
  const [formUnit, setFormUnit] = useState('DPD');
  const [formWilayah, setFormWilayah] = useState<WilayahSelection>({
    provId: '',
    provinsi: '',
    pulau: '',
    kabId: '',
    kabupaten: '',
    kecId: '',
    kecamatan: '',
    kelId: '',
    kelurahan: '',
  });
  const getTodayLocalIsoDate = (): string => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const [formSk, setFormSk] = useState('');
  const [skManuallyEdited, setSkManuallyEdited] = useState(false);
  const [formTanggalMutasi, setFormTanggalMutasi] = useState(() => getTodayLocalIsoDate());
  const [formRecordHistory, setFormRecordHistory] = useState(true);
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');
  const [formError, setFormError] = useState('');

  const [riwayatTarget, setRiwayatTarget] = useState<{ id: string; nama: string } | null>(null);
  const [showRekapModal, setShowRekapModal] = useState(false);
  const [rekapTab, setRekapTab] = useState<RekapTab>('Unit');

  // Master Unit form
  const [newUnitKode, setNewUnitKode] = useState('');
  const [newUnitNama, setNewUnitNama] = useState('');
  const [unitSaveState, setUnitSaveState] = useState<SaveVisualState>('idle');

  // Bulk Excel Import Penempatan state
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importParsing, setImportParsing] = useState(false);
  const [importParseStatus, setImportParseStatus] = useState('');
  const [importRows, setImportRows] = useState<PlacementImportPreviewRow[]>([]);
  const [importFilterMode, setImportFilterMode] = useState<'all' | 'valid' | 'invalid'>('all');
  const [importError, setImportError] = useState('');
  const [importSaveState, setImportSaveState] = useState<SaveVisualState>('idle');
  const [isDraggingImportFile, setIsDraggingImportFile] = useState(false);

  const visibleList = useMemo(() => {
    const base = scopedUsers;
    return base.filter((u) => {
      if (isSuperAdmin && filterGender !== 'ALL' && u.gender !== filterGender) return false;
      if (filterStatus === 'Aktif' && !isStatusAktif(u.statusKeaktifan)) return false;
      if (filterStatus === 'Tidak Aktif' && isStatusAktif(u.statusKeaktifan)) return false;
      if (filterPulau && (u.pulauPenempatan || '') !== filterPulau) return false;
      if (
        filterProvinsiList.length > 0 &&
        !filterProvinsiList.includes(u.provinsiPenempatan || '')
      ) {
        return false;
      }
      if (filterUnitList.length > 0 && !filterUnitList.includes(u.unitPenempatan || '')) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        u.namaLengkap.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.unitPenempatan || '').toLowerCase().includes(q) ||
        (u.kabupatenPenempatan || '').toLowerCase().includes(q) ||
        (u.provinsiPenempatan || '').toLowerCase().includes(q) ||
        (u.kecamatanPenempatan || '').toLowerCase().includes(q) ||
        (u.kelurahanPenempatan || '').toLowerCase().includes(q) ||
        (u.skPenempatan || u.nomorSK || '').toLowerCase().includes(q)
      );
    });
  }, [
    scopedUsers,
    isSuperAdmin,
    filterGender,
    filterStatus,
    filterPulau,
    filterProvinsiList,
    filterUnitList,
    searchQuery,
  ]);

  const placementTable = useDataTable<UserAccount, SortKey>({
    items: visibleList,
    initialSortKey: 'namaLengkap',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (u, key) => {
      switch (key) {
        case 'namaLengkap':
          return u.namaLengkap;
        case 'id':
          return u.id || '';
        case 'unitPenempatan':
          return u.unitPenempatan || '';
        case 'provinsiPenempatan':
          return `${u.provinsiPenempatan || ''} ${u.kabupatenPenempatan || ''}`.trim();
        case 'skPenempatan':
          return u.skPenempatan || u.nomorSK || '';
      }
    },
  });

  const sortedList = placementTable.sortedItems;
  const paginatedRows = placementTable.paginatedItems;

  const unitTable = useDataTable<PlacementUnitItem, 'kode' | 'unit'>({
    items: unitList,
    initialSortKey: 'kode',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (u, key) => (key === 'kode' ? u.kode : u.unit),
  });

  const distinctPulau = useMemo(
    () =>
      sortPulauByCode(
        Array.from(
          new Set(scopedUsers.map((u) => u.pulauPenempatan).filter((v): v is string => Boolean(v)))
        )
      ),
    [scopedUsers]
  );

  const distinctProvinsi = useMemo(
    () =>
      sortProvinsiByCode(
        Array.from(
          new Set(
            scopedUsers
              .filter((u) => !filterPulau || u.pulauPenempatan === filterPulau)
              .map((u) => u.provinsiPenempatan)
              .filter((v): v is string => Boolean(v))
          )
        )
      ),
    [scopedUsers, filterPulau]
  );

  const stats = useMemo(() => {
    const base = scopedUsers;
    const aktif = base.filter((u) => isStatusAktif(u.statusKeaktifan)).length;
    const provCount = new Set(base.map((u) => u.provinsiPenempatan).filter(Boolean)).size;
    const kabCount = new Set(base.map((u) => u.kabupatenPenempatan).filter(Boolean)).size;
    return { total: base.length, aktif, provCount, kabCount };
  }, [scopedUsers]);

  // Currently selected SDM inside placement modal
  const selectedUserObj = useMemo(
    () => allUsers.find((u) => u.id === selectedUserId) || null,
    [allUsers, selectedUserId]
  );

  const genderFilteredUnits = useMemo(
    () => getUnitsForGender(selectedUserObj?.gender || 'L', unitList),
    [selectedUserObj?.gender, unitList]
  );

  const sdmSelectOptions = useMemo(
    () =>
      allUsers.map((u) => ({
        value: u.id,
        label: `${u.namaLengkap} (${u.gender === 'P' ? 'Daiyah' : 'Dai'})`,
        sublabel: `${u.id} · ${u.unitPenempatan ? `${u.unitPenempatan} - ${u.kabupatenPenempatan || u.provinsiPenempatan}` : 'Belum ditempatkan'}`,
      })),
    [allUsers]
  );

  const buildLiveAutoSk = (unitName: string, wilayah: WilayahSelection): string => {
    const unitKode = unitList.find((u) => u.unit === unitName)?.kode || '';
    const ids = computePlacementIds(unitKode, unitName, wilayah);
    const liveStatus = resolveLiveDpwDpdStatus(
      unitName,
      wilayah.provinsi,
      wilayah.kabupaten,
      ids.idWilayah
    );
    return generateAutoSkPenempatan(unitName, wilayah, {
      isFormed: liveStatus ? liveStatus.isFormed : undefined,
    });
  };

  const loadUserIntoModal = (u: UserAccount) => {
    const allowedUnits = getUnitsForGender(u.gender, unitList);
    const defaultUnit = u.gender === 'P' ? 'MWD' : 'DPD';
    const currentUnit =
      u.unitPenempatan && allowedUnits.some((x) => x.unit === u.unitPenempatan)
        ? u.unitPenempatan
        : defaultUnit;

    const wilayah: WilayahSelection = {
      provId: '',
      provinsi: u.provinsiPenempatan || '',
      pulau: u.pulauPenempatan || '',
      kabId: '',
      kabupaten: u.kabupatenPenempatan || '',
      kecId: '',
      kecamatan: u.kecamatanPenempatan || '',
      kelId: '',
      kelurahan: u.kelurahanPenempatan || '',
    };

    // Match provId / kabId from wilayahMaster if available
    if (wilayahMaster && u.provinsiPenempatan) {
      const pMatch = wilayahMaster.provinsi.find(
        (p) => p.nama.toLowerCase() === u.provinsiPenempatan.toLowerCase()
      );
      if (pMatch) {
        wilayah.provId = pMatch.id;
        wilayah.pulau = wilayah.pulau || pMatch.pulau;
        if (u.kabupatenPenempatan) {
          const kMatch = wilayahMaster.kabupaten.find(
            (k) =>
              k.provId === pMatch.id &&
              k.nama.toLowerCase() === u.kabupatenPenempatan.toLowerCase()
          );
          if (kMatch) wilayah.kabId = kMatch.id;
        }
      }
    }

    setSelectedUserId(u.id);
    setFormStatus(isStatusAktif(u.statusKeaktifan) ? 'Aktif' : 'Tidak Aktif');
    setFormUnit(currentUnit);
    setFormWilayah(wilayah);
    const existingSk = u.skPenempatan || (u.nomorSK !== '-' ? u.nomorSK : '');
    setFormSk(existingSk || buildLiveAutoSk(currentUnit, wilayah));
    // Mulai dalam mode sinkron otomatis: jika Unit atau Wilayah diubah, SK langsung menyesuaikan otomatis (kecuali user mengedit kolom SK secara manual)
    setSkManuallyEdited(false);
    // Tanggal mutasi selalu terisi otomatis sesuai tanggal hari ini (tetap bisa diubah manual)
    setFormTanggalMutasi(getTodayLocalIsoDate());
    setFormRecordHistory(true);
    setFormError('');
    setSaveState('idle');
  };

  const openModalForNewPlacement = () => {
    const candidate =
      allUsers.find((u) => !u.unitPenempatan) || allUsers[0];
    if (!candidate) {
      onToast('Tambahkan data SDM terlebih dahulu di menu SDM.');
      return;
    }
    loadUserIntoModal(candidate);
    setModalOpen(true);
  };

  const openModalForUser = (u: UserAccount) => {
    loadUserIntoModal(u);
    setModalOpen(true);
  };

  const handleUnitChange = (nextUnit: string) => {
    const prevMode = getUnitLocationMode(formUnit);
    const nextMode = getUnitLocationMode(nextUnit);
    setFormUnit(nextUnit);
    // Jika tingkat wilayah sama (mis. DPD <-> Non DPD atau DPW <-> Non DPW), pertahankan wilayah yang sudah dipilih
    if (prevMode === nextMode) {
      if (!skManuallyEdited) {
        setFormSk(buildLiveAutoSk(nextUnit, formWilayah));
      }
      return;
    }
    // Reset deeper wilayah fields cleanly when changing unit level
    const cleared: WilayahSelection = {
      provId: '',
      provinsi: '',
      pulau: '',
      kabId: '',
      kabupaten: '',
      kecId: '',
      kecamatan: '',
      kelId: '',
      kelurahan: '',
    };
    setFormWilayah(cleared);
    if (!skManuallyEdited) {
      setFormSk(buildLiveAutoSk(nextUnit, cleared));
    }
  };

  const handleWilayahChange = (nextWilayah: WilayahSelection) => {
    setFormWilayah(nextWilayah);
    if (!skManuallyEdited) {
      setFormSk(buildLiveAutoSk(formUnit, nextWilayah));
    }
  };

  const computedIds = useMemo(() => {
    const unitKode = unitList.find((u) => u.unit === formUnit)?.kode || '';
    return computePlacementIds(unitKode, formUnit, formWilayah);
  }, [formUnit, unitList, formWilayah]);

  const handleSavePlacement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!selectedUserObj) {
      setFormError('Pilih SDM Dai / Daiyah terlebih dahulu.');
      return;
    }
    if (!formUnit) {
      setFormError('Pilih Unit Penempatan.');
      return;
    }

    const finalSk =
      formSk.trim() || buildLiveAutoSk(formUnit, formWilayah) || `${formUnit}`;

    setSaveState('saving');
    try {
      const updatedUser: UserAccount = {
        ...selectedUserObj,
        statusKeaktifan: formStatus,
        unitPenempatan: formUnit,
        idPenempatan: computedIds.idPenempatan,
        idWilayah: computedIds.idWilayah,
        pulauPenempatan: formWilayah.pulau,
        provinsiPenempatan: formWilayah.provinsi,
        kabupatenPenempatan: formWilayah.kabupaten,
        kecamatanPenempatan: formWilayah.kecamatan,
        kelurahanPenempatan: formWilayah.kelurahan,
        skPenempatan: finalSk,
        nomorSK: finalSk,
        tanggalMutasi: formTanggalMutasi,
        tanggalSK: formTanggalMutasi,
      };
      await onSavePlacement({
        user: updatedUser,
        previousId: selectedUserObj.id,
        recordHistory: formRecordHistory,
      });
      setSaveState('saved');
      window.setTimeout(() => {
        setSaveState('idle');
        setModalOpen(false);
      }, 450);
      onToast(`Penempatan ${updatedUser.namaLengkap} (${formUnit}) berhasil disimpan.`);
    } catch {
      setSaveState('idle');
      setFormError('Gagal menyimpan penempatan.');
    }
  };

  const handleExportExcel = () => {
    const data = sortedList.map((r, i) => ({
      No: i + 1,
      ID_Dai: r.id,
      Nama: r.namaLengkap,
      Jenis_Kelamin: r.gender === 'P' ? 'Perempuan (Daiyah)' : 'Laki-laki (Dai)',
      Status: r.statusKeaktifan,
      ID_Penempatan: r.idPenempatan || '',
      Unit: r.unitPenempatan || '',
      ID_Wilayah: r.idWilayah || '',
      Pulau: r.pulauPenempatan || '',
      Provinsi: r.provinsiPenempatan || '',
      Kabupaten: r.kabupatenPenempatan || '',
      Kecamatan: r.kecamatanPenempatan || '',
      Kelurahan: r.kelurahanPenempatan || '',
      SK_Penempatan: r.skPenempatan || r.nomorSK || '',
      Tanggal_Mutasi: r.tanggalMutasi || '',
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Penempatan');
    XLSX.writeFile(wb, `Penempatan_Dai_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onToast(`Berhasil ekspor ${data.length} data penempatan ke Excel.`);
  };

  const handleDownloadPlacementTemplate = () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const sampleRows = [
      {
        'ID Dai': allUsers[0]?.id || 'SDI140420260101',
        'Kode Wilayah': '73.71',
        'Status Aktif': 'Aktif',
        'SK Penempatan': 'Dewan Pimpinan Daerah Wahdah Islamiyah Kota Makassar',
        'Unit Penempatan (Opsional)': 'DPD',
        'Tanggal Mutasi (Opsional)': todayIso,
      },
      {
        'ID Dai': allUsers[1]?.id || 'SDA140420260102',
        'Kode Wilayah': '73.06.00.0000',
        'Status Aktif': 'Aktif',
        'SK Penempatan': 'Muslimah Wahdah Daerah Kab. Gowa',
        'Unit Penempatan (Opsional)': 'MWD',
        'Tanggal Mutasi (Opsional)': todayIso,
      },
      {
        'ID Dai': 'SDI140420260103',
        'Kode Wilayah': '73.00.00.0000',
        'Status Aktif': 'Aktif',
        'SK Penempatan': 'Dewan Pimpinan Wilayah Wahdah Islamiyah Sulawesi Selatan',
        'Unit Penempatan (Opsional)': 'DPW',
        'Tanggal Mutasi (Opsional)': todayIso,
      },
      {
        'ID Dai': 'SDI140420260104',
        'Kode Wilayah': '73.71.01',
        'Status Aktif': 'Aktif',
        'SK Penempatan': '',
        'Unit Penempatan (Opsional)': '',
        'Tanggal Mutasi (Opsional)': todayIso,
      },
      {
        'ID Dai': 'SDI140420260105',
        'Kode Wilayah': '99.99.99.9999',
        'Status Aktif': 'Tidak Aktif',
        'SK Penempatan': 'Dewan Pimpinan Pusat Wahdah Islamiyah',
        'Unit Penempatan (Opsional)': 'DPP',
        'Tanggal Mutasi (Opsional)': todayIso,
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleRows, {
      header: [
        'ID Dai',
        'Kode Wilayah',
        'Status Aktif',
        'SK Penempatan',
        'Unit Penempatan (Opsional)',
        'Tanggal Mutasi (Opsional)',
      ],
    });
    ws['!cols'] = [
      { wch: 20 },
      { wch: 18 },
      { wch: 14 },
      { wch: 48 },
      { wch: 26 },
      { wch: 24 },
    ];

    // Paksa format teks pada kolom ID Dai (A), Kode Wilayah (B), dan Tanggal Mutasi (F)
    // agar Excel tidak menghilangkan nol di depan atau mengubah kode bertitik menjadi angka.
    const refRange = XLSX.utils.decode_range(ws['!ref'] || 'A1:F6');
    for (let r = 1; r <= refRange.e.r; r++) {
      for (const colIdx of [0, 1, 5]) {
        const addr = XLSX.utils.encode_cell({ r, c: colIdx });
        const cell = ws[addr];
        if (cell) {
          cell.t = 's';
          cell.z = '@';
          cell.v = String(cell.v ?? '');
        }
      }
    }

    const guideRows = [
      {
        Kolom: 'ID Dai',
        Wajib: 'Ya',
        Keterangan:
          'ID resmi SDM yang sudah terdaftar di Menu SDM (contoh: SDI140420260101 atau SDA140420260102).',
      },
      {
        Kolom: 'Kode Wilayah',
        Wajib: 'Ya',
        Keterangan:
          'Kode wilayah Kemendagri: 2 digit Provinsi (73 / 73.00.00.0000), 4 digit Kab/Kota (73.71 / 73.71.00.0000), 6 digit Kecamatan (73.71.01), 10 digit Kelurahan (73.71.01.1001), Pusat (99.99.99.9999), atau ID Penempatan 5 segmen (103.73.71.00.0000). Pulau, Provinsi, Kab/Kota, Kecamatan & Kelurahan terisi OTOMATIS!',
      },
      {
        Kolom: 'Status Aktif',
        Wajib: 'Ya',
        Keterangan: 'Isi "Aktif" atau "Tidak Aktif" (kosong dianggap Aktif).',
      },
      {
        Kolom: 'SK Penempatan',
        Wajib: 'Disarankan',
        Keterangan:
          'Nomor/Teks SK Penempatan. Jika dikosongkan, akan terisi otomatis sesuai Unit & Wilayah terdeteksi.',
      },
      {
        Kolom: 'Unit Penempatan (Opsional)',
        Wajib: 'Opsional',
        Keterangan:
          'Nama Unit (DPP, DPW, DPD, DPC, DPR, MWP, MWW, MWD, MWC, MWR, STIBA, WIZ, dll) atau Kode Unit 3 digit. Jika dikosongkan, otomatis ditentukan dari tingkat Kode Wilayah & Jenis Kelamin SDM. Status DPW/Non DPW & DPD/Non DPD disinkronkan otomatis dari database DPW/DPD.',
      },
      {
        Kolom: 'Tanggal Mutasi (Opsional)',
        Wajib: 'Opsional',
        Keterangan: 'Format YYYY-MM-DD (contoh: 2026-07-01). Jika kosong, otomatis memakai tanggal hari ini.',
      },
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 26 }, { wch: 12 }, { wch: 92 }];

    const unitSheetRows = unitList.map((u) => ({
      Kode_Unit: u.kode,
      Nama_Unit: u.unit,
    }));
    const wsUnits = XLSX.utils.json_to_sheet(unitSheetRows);
    wsUnits['!cols'] = [{ wch: 14 }, { wch: 32 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Penempatan');
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk');
    XLSX.utils.book_append_sheet(wb, wsUnits, 'Daftar_Unit');
    XLSX.writeFile(wb, 'Template_Import_Penempatan_SAPADAI.xlsx');
    onToast('Template Excel Penempatan berhasil diunduh.');
  };

  const openImportModal = () => {
    setImportFileName('');
    setImportRows([]);
    setImportError('');
    setImportParseStatus('');
    setImportFilterMode('all');
    setImportSaveState('idle');
    setImportParsing(false);
    setImportModalOpen(true);
  };

  const processPlacementExcelFile = async (file: File) => {
    setImportError('');
    setImportRows([]);
    setImportFileName(file.name);
    setImportParsing(true);
    setImportParseStatus('Membaca file Excel / CSV...');

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', raw: false });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setImportError('File Excel tidak memiliki lembar data yang dapat dibaca.');
        return;
      }
      const ws = wb.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
        defval: '',
        raw: false,
      });

      if (rawRows.length === 0) {
        setImportError('Lembar pertama kosong. Pastikan data dimulai pada baris ke-2 di bawah judul kolom.');
        return;
      }

      setImportParseStatus('Memuat daftar wilayah resmi...');
      const master = wilayahMaster || (await wilayahService.loadMaster());
      if (!wilayahMaster) setWilayahMaster(master);

      // Deteksi apakah ada baris yang memakai kode kecamatan (6 digit) atau kelurahan (10 digit)
      let needsKecIndex = false;
      let needsKelIndex = false;
      const preParsed = rawRows.map((row) => {
        const rawKode = pickCellValue(row, [
          'Kode Wilayah',
          'Kode_Wilayah',
          'ID_Wilayah',
          'ID Wilayah',
          'ID_Penempatan',
          'ID Penempatan',
          'Kode Kemendagri',
          'Kode',
        ]);
        const parsed = parseWilayahCodeInput(rawKode);
        if (parsed.level === 'kecamatan' || parsed.level === 'kelurahan') needsKecIndex = true;
        if (parsed.level === 'kelurahan') needsKelIndex = true;
        return { row, rawKode, parsed };
      });

      if (needsKecIndex || needsKelIndex) {
        setImportParseStatus(
          needsKelIndex
            ? 'Memuat daftar resmi Kecamatan & Kelurahan Kemendagri...'
            : 'Memuat daftar resmi Kecamatan Kemendagri...'
        );
      }

      const [kecList, kelList] = await Promise.all([
        needsKecIndex ? wilayahService.loadKecamatanIndex() : Promise.resolve([]),
        needsKelIndex ? wilayahService.loadKelurahanIndex() : Promise.resolve([]),
      ]);

      const provMap = new Map(master.provinsi.map((p) => [p.id, p]));
      const kabMap = new Map(master.kabupaten.map((k) => [k.id, k]));
      const kecMap = new Map(kecList.map((k) => [k.id, k]));
      const kelMap = new Map(kelList.map((k) => [k.id, k]));
      const existingById = new Map(allUsers.map((u) => [u.id.trim().toUpperCase(), u]));
      const seenIdsInFile = new Set<string>();
      const todayIso = new Date().toISOString().slice(0, 10);

      const preview: PlacementImportPreviewRow[] = [];

      preParsed.forEach(({ row, rawKode, parsed }, idx) => {
        const rowNumber = idx + 2;
        const idDai = pickCellValue(row, [
          'ID Dai',
          'ID_Dai',
          'ID Dai / Daiyah',
          'ID',
          'Kode Dai',
        ]).toUpperCase();
        const rawStatus = pickCellValue(row, [
          'Status Aktif',
          'Status_Aktif',
          'Status Keaktifan',
          'Status',
          'Keaktifan',
        ]);
        const rawSk = pickCellValue(row, [
          'SK Penempatan',
          'SK_Penempatan',
          'Teks SK Penempatan',
          'Nomor SK',
          'Nomor_SK',
          'SK',
        ]);
        const rawUnit = pickCellValue(row, [
          'Unit Penempatan (Opsional)',
          'Unit Penempatan',
          'Unit_Penempatan',
          'Unit',
          'Kode Unit',
        ]);
        const rawTanggal = pickCellValue(row, [
          'Tanggal Mutasi (Opsional)',
          'Tanggal Mutasi',
          'Tanggal_Mutasi',
          'Tanggal SK',
          'Tanggal_SK',
          'Tanggal',
        ]);
        const rawNama = pickCellValue(row, ['Nama Lengkap', 'Nama_Lengkap', 'Nama']);
        const rawGender = pickCellValue(row, ['Jenis Kelamin', 'Jenis_Kelamin', 'Gender']);
        const rawProvText = pickCellValue(row, ['Provinsi', 'Provinsi_Penempatan']);
        const rawKabText = pickCellValue(row, ['Kabupaten', 'Kabupaten_Penempatan', 'Kab/Kota']);

        // Lewati baris kosong total
        if (!idDai && !rawKode && !rawSk && !rawUnit && !rawNama) {
          return;
        }

        const statusKeaktifan = parseExcelStatusAktif(rawStatus);
        const tanggalMutasi = parseExcelDateIso(rawTanggal, todayIso);
        const existingUser = idDai ? existingById.get(idDai) : undefined;

        const gender: GenderCode = existingUser
          ? existingUser.gender
          : rawGender.toUpperCase().startsWith('P') ||
              rawGender.toUpperCase().includes('DAIYAH') ||
              idDai.startsWith('SDA')
            ? 'P'
            : 'L';

        const namaLengkap = existingUser?.namaLengkap || rawNama || '';

        if (!idDai) {
          preview.push({
            rowNumber,
            idDai: '-',
            namaLengkap: namaLengkap || '-',
            gender,
            rawKodeWilayah: rawKode,
            idWilayah: '',
            idPenempatan: '',
            unitPenempatan: rawUnit,
            pulau: '',
            provinsi: '',
            kabupaten: '',
            kecamatan: '',
            kelurahan: '',
            statusKeaktifan,
            skPenempatan: rawSk,
            tanggalMutasi,
            status: 'invalid',
            note: 'ID Dai kosong',
          });
          return;
        }

        if (seenIdsInFile.has(idDai)) {
          preview.push({
            rowNumber,
            idDai,
            namaLengkap: namaLengkap || '(Duplikat)',
            gender,
            rawKodeWilayah: rawKode,
            idWilayah: '',
            idPenempatan: '',
            unitPenempatan: rawUnit,
            pulau: '',
            provinsi: '',
            kabupaten: '',
            kecamatan: '',
            kelurahan: '',
            statusKeaktifan,
            skPenempatan: rawSk,
            tanggalMutasi,
            status: 'invalid',
            note: 'ID Dai duplikat di file Excel',
          });
          return;
        }
        seenIdsInFile.add(idDai);

        if (!existingUser && !namaLengkap) {
          preview.push({
            rowNumber,
            idDai,
            namaLengkap: '(Tidak ditemukan di SDM)',
            gender,
            rawKodeWilayah: rawKode,
            idWilayah: '',
            idPenempatan: '',
            unitPenempatan: rawUnit,
            pulau: '',
            provinsi: '',
            kabupaten: '',
            kecamatan: '',
            kelurahan: '',
            statusKeaktifan,
            skPenempatan: rawSk,
            tanggalMutasi,
            status: 'invalid',
            note: 'ID Dai belum terdaftar di Menu SDM',
          });
          return;
        }

        // Resolusi Wilayah dari Kode Wilayah (dengan fallback nama Kab/Prov jika kode kosong)
        const wilayahSel: WilayahSelection = {
          provId: '',
          provinsi: '',
          pulau: '',
          kabId: '',
          kabupaten: '',
          kecId: '',
          kecamatan: '',
          kelId: '',
          kelurahan: '',
        };

        let wilayahError = '';
        let resolvedLevel = parsed.level;

        if (rawKode) {
          if (parsed.level === 'pusat') {
            wilayahSel.pulau = 'Nasional';
            wilayahSel.provinsi = 'Pusat';
          } else if (parsed.level === 'provinsi' && parsed.provId) {
            const p = provMap.get(parsed.provId);
            if (!p) {
              wilayahError = `Kode provinsi "${rawKode}" tidak ditemukan`;
            } else {
              wilayahSel.provId = p.id;
              wilayahSel.provinsi = p.nama;
              wilayahSel.pulau = p.pulau;
            }
          } else if (parsed.level === 'kabupaten' && parsed.kabId) {
            const k = kabMap.get(parsed.kabId);
            if (!k) {
              wilayahError = `Kode kab/kota "${rawKode}" tidak ditemukan`;
            } else {
              wilayahSel.provId = k.provId;
              wilayahSel.provinsi = k.prov;
              wilayahSel.pulau = k.pulau;
              wilayahSel.kabId = k.id;
              wilayahSel.kabupaten = k.nama;
            }
          } else if (parsed.level === 'kecamatan' && parsed.kecId) {
            const kc = kecMap.get(parsed.kecId);
            const k = parsed.kabId ? kabMap.get(parsed.kabId) : undefined;
            if (!kc || !k) {
              wilayahError = `Kode kecamatan "${rawKode}" tidak ditemukan`;
            } else {
              wilayahSel.provId = k.provId;
              wilayahSel.provinsi = k.prov;
              wilayahSel.pulau = k.pulau;
              wilayahSel.kabId = k.id;
              wilayahSel.kabupaten = k.nama;
              wilayahSel.kecId = kc.id;
              wilayahSel.kecamatan = kc.nama;
            }
          } else if (parsed.level === 'kelurahan' && parsed.kelId) {
            const kl = kelMap.get(parsed.kelId);
            const kc = parsed.kecId ? kecMap.get(parsed.kecId) : undefined;
            const k = parsed.kabId ? kabMap.get(parsed.kabId) : undefined;
            if (!kl || !kc || !k) {
              wilayahError = `Kode kelurahan "${rawKode}" tidak ditemukan`;
            } else {
              wilayahSel.provId = k.provId;
              wilayahSel.provinsi = k.prov;
              wilayahSel.pulau = k.pulau;
              wilayahSel.kabId = k.id;
              wilayahSel.kabupaten = k.nama;
              wilayahSel.kecId = kc.id;
              wilayahSel.kecamatan = kc.nama;
              wilayahSel.kelId = kl.id;
              wilayahSel.kelurahan = kl.nama;
            }
          } else {
            wilayahError = `Format kode wilayah "${rawKode}" tidak valid`;
          }
        } else if (rawKabText || rawProvText) {
          const kMatch = rawKabText
            ? wilayahService.findKabupatenByName(master, rawKabText, rawProvText)
            : undefined;
          if (kMatch) {
            wilayahSel.provId = kMatch.provId;
            wilayahSel.provinsi = kMatch.prov;
            wilayahSel.pulau = kMatch.pulau;
            wilayahSel.kabId = kMatch.id;
            wilayahSel.kabupaten = kMatch.nama;
            resolvedLevel = 'kabupaten';
          } else if (rawProvText) {
            const pMatch = wilayahService.findProvinsiByName(master, rawProvText);
            if (pMatch) {
              wilayahSel.provId = pMatch.id;
              wilayahSel.provinsi = pMatch.nama;
              wilayahSel.pulau = pMatch.pulau;
              resolvedLevel = 'provinsi';
            } else {
              wilayahError = 'Kode Wilayah kosong & nama wilayah tidak cocok';
            }
          } else {
            wilayahError = 'Kode Wilayah kosong & nama wilayah tidak cocok';
          }
        } else {
          wilayahError = 'Kode Wilayah wajib diisi';
        }

        if (wilayahError) {
          preview.push({
            rowNumber,
            idDai,
            namaLengkap,
            gender,
            rawKodeWilayah: rawKode,
            idWilayah: '',
            idPenempatan: '',
            unitPenempatan: rawUnit,
            pulau: '',
            provinsi: '',
            kabupaten: '',
            kecamatan: '',
            kelurahan: '',
            statusKeaktifan,
            skPenempatan: rawSk,
            tanggalMutasi,
            status: 'invalid',
            note: wilayahError,
          });
          return;
        }

        // Tentukan Unit Penempatan (dari kolom Excel jika ada, atau otomatis dari kode wilayah + gender)
        let resolvedUnit = '';
        if (rawUnit) {
          const cleanUnit = rawUnit.trim().toLowerCase();
          const matchedUnit = unitList.find(
            (u) => u.unit.toLowerCase() === cleanUnit || u.kode.toLowerCase() === cleanUnit
          );
          resolvedUnit = matchedUnit ? matchedUnit.unit : rawUnit.trim();
        } else {
          resolvedUnit = inferUnitFromCodeLevel(
            resolvedLevel,
            gender,
            parsed.extractedUnitCode,
            unitList
          );
        }

        const unitKode =
          unitList.find((u) => u.unit.toLowerCase() === resolvedUnit.toLowerCase())?.kode ||
          parsed.extractedUnitCode ||
          '';

        const ids = computePlacementIds(unitKode, resolvedUnit, wilayahSel);
        const finalIdWilayah = ids.idWilayah || parsed.normalizedIdWilayah || '';
        const finalIdPenempatan =
          ids.idPenempatan ||
          (unitKode && finalIdWilayah ? `${unitKode}.${finalIdWilayah}` : '');
        const liveImportStatus = resolveLiveDpwDpdStatus(
          resolvedUnit,
          wilayahSel.provinsi,
          wilayahSel.kabupaten,
          finalIdWilayah
        );
        const finalSk =
          rawSk ||
          generateAutoSkPenempatan(resolvedUnit, wilayahSel, {
            isFormed: liveImportStatus ? liveImportStatus.isFormed : undefined,
          }) ||
          resolvedUnit;

        const baseAccount: UserAccount = existingUser
          ? {
              ...existingUser,
              statusKeaktifan,
              unitPenempatan: resolvedUnit,
              idPenempatan: finalIdPenempatan,
              idWilayah: finalIdWilayah,
              pulauPenempatan: wilayahSel.pulau,
              provinsiPenempatan: wilayahSel.provinsi,
              kabupatenPenempatan: wilayahSel.kabupaten,
              kecamatanPenempatan: wilayahSel.kecamatan,
              kelurahanPenempatan: wilayahSel.kelurahan,
              skPenempatan: finalSk,
              nomorSK: finalSk,
              tanggalMutasi,
              tanggalSK: tanggalMutasi,
            }
          : {
              id: idDai,
              namaLengkap,
              role: gender === 'P' ? 'daiyah' : 'dai',
              roles: [gender === 'P' ? 'daiyah' : 'dai'],
              gender,
              whatsapp: '',
              email: '',
              statusKeaktifan,
              akunTerverifikasi: true,
              passwordUpdatedAt: todayIso,
              nomorSK: finalSk,
              tanggalSK: tanggalMutasi,
              idPenempatan: finalIdPenempatan,
              unitPenempatan: resolvedUnit,
              idWilayah: finalIdWilayah,
              pulauPenempatan: wilayahSel.pulau,
              provinsiPenempatan: wilayahSel.provinsi,
              kabupatenPenempatan: wilayahSel.kabupaten,
              kecamatanPenempatan: wilayahSel.kecamatan,
              kelurahanPenempatan: wilayahSel.kelurahan,
              skPenempatan: finalSk,
              tanggalMutasi,
              kategoriWilayah: 'Reguler',
              profil: {
                tempatLahir: '',
                tanggalLahir: '',
                nik: '',
                statusPernikahan: 'Menikah',
                jumlahTanggungan: 0,
                pendidikanTerakhir: '',
                almamater: '',
                tahunTugasMulai: '',
                alamatDomisili: '',
                kompetensiDakwah: '',
                kontakDaruratNama: '',
                kontakDaruratWa: '',
              },
              tanggungan: [],
            };

        preview.push({
          rowNumber,
          idDai,
          namaLengkap,
          gender,
          rawKodeWilayah: rawKode,
          idWilayah: finalIdWilayah,
          idPenempatan: finalIdPenempatan,
          unitPenempatan: resolvedUnit,
          pulau: wilayahSel.pulau || '',
          provinsi: wilayahSel.provinsi || '',
          kabupaten: wilayahSel.kabupaten || '',
          kecamatan: wilayahSel.kecamatan || '',
          kelurahan: wilayahSel.kelurahan || '',
          statusKeaktifan,
          skPenempatan: finalSk,
          tanggalMutasi,
          status: existingUser ? 'update' : 'new',
          note: existingUser ? 'Siap perbarui penempatan' : 'SDM baru + penempatan',
          payload: baseAccount,
        });
      });

      if (preview.length === 0) {
        setImportError(
          'Tidak ditemukan baris data. Pastikan kolom "ID Dai" dan "Kode Wilayah" terisi pada lembar pertama berkas.'
        );
      } else {
        setImportRows(preview);
      }
    } catch {
      setImportError('Gagal membaca file Excel/CSV. Pastikan format file valid (.xlsx / .xls / .csv).');
    } finally {
      setImportParsing(false);
      setImportParseStatus('');
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const importSummary = useMemo(() => {
    let readyUpdate = 0;
    let readyNew = 0;
    let invalid = 0;
    for (const r of importRows) {
      if (r.status === 'update') readyUpdate += 1;
      else if (r.status === 'new') readyNew += 1;
      else invalid += 1;
    }
    return {
      total: importRows.length,
      readyUpdate,
      readyNew,
      readyTotal: readyUpdate + readyNew,
      invalid,
    };
  }, [importRows]);

  const filteredImportPreviewRows = useMemo(() => {
    if (importFilterMode === 'valid') {
      return importRows.filter((r) => r.status === 'update' || r.status === 'new');
    }
    if (importFilterMode === 'invalid') {
      return importRows.filter((r) => r.status === 'invalid');
    }
    return importRows;
  }, [importRows, importFilterMode]);

  const handleCommitPlacementImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const validPayloads = importRows
      .filter((r) => (r.status === 'update' || r.status === 'new') && r.payload)
      .map((r) => r.payload as UserAccount);

    if (validPayloads.length === 0) {
      setImportError('Belum ada baris valid yang siap diimpor.');
      return;
    }

    setImportSaveState('saving');
    setImportError('');
    try {
      const res = await onBatchImportPlacements(validPayloads);
      setImportSaveState('saved');
      window.setTimeout(() => {
        setImportSaveState('idle');
        setImportModalOpen(false);
      }, 500);
      onToast(
        `Import penempatan selesai: ${res.updated} SDM diperbarui${res.added > 0 ? `, ${res.added} baru ditambahkan` : ''}.`
      );
    } catch {
      setImportSaveState('idle');
      setImportError('Gagal menyimpan data import penempatan. Silakan coba lagi.');
    }
  };

  const [rekapSort, setRekapSort] = useState<{ key: 'name' | 'aktif' | 'tidakAktif' | 'total'; dir: 'asc' | 'desc' }>({
    key: 'total',
    dir: 'desc',
  });
  const toggleRekapSort = (key: 'name' | 'aktif' | 'tidakAktif' | 'total') => {
    setRekapSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }
    );
  };

  const [riwayatSort, setRiwayatSort] = useState<{ key: 'tanggal' | 'unit' | 'wilayah' | 'sk' | 'status'; dir: 'asc' | 'desc' }>({
    key: 'tanggal',
    dir: 'desc',
  });
  const toggleRiwayatSort = (key: 'tanggal' | 'unit' | 'wilayah' | 'sk' | 'status') => {
    setRiwayatSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'tanggal' ? 'desc' : 'asc' }
    );
  };

  const rekapRows = useMemo(() => {
    const map = new Map<string, { name: string; aktif: number; tidakAktif: number; total: number }>();
    for (const u of visibleList) {
      const key =
        rekapTab === 'Unit'
          ? u.unitPenempatan || 'Belum Diatur'
          : rekapTab === 'Pulau'
            ? u.pulauPenempatan || 'Belum Diatur'
            : rekapTab === 'Provinsi'
              ? u.provinsiPenempatan || 'Belum Diatur'
              : u.kabupatenPenempatan || 'Belum Diatur';
      const cur = map.get(key) || { name: key, aktif: 0, tidakAktif: 0, total: 0 };
      if (isStatusAktif(u.statusKeaktifan)) cur.aktif += 1;
      else cur.tidakAktif += 1;
      cur.total += 1;
      map.set(key, cur);
    }
    const factor = rekapSort.dir === 'asc' ? 1 : -1;
    return Array.from(map.values()).sort((a, b) => {
      if (rekapSort.key === 'name') {
        return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }) * factor;
      }
      return (a[rekapSort.key] - b[rekapSort.key]) * factor;
    });
  }, [visibleList, rekapTab, rekapSort]);

  const targetRiwayatList = useMemo(() => {
    const targetId = isDaiSelf ? currentUser.id : riwayatTarget?.id;
    if (!targetId) return [];
    const list = placementHistory.filter((h) => h.idDai === targetId);
    const factor = riwayatSort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (riwayatSort.key) {
        case 'tanggal':
          cmp = String(a.tanggalMutasi || '').localeCompare(String(b.tanggalMutasi || ''));
          break;
        case 'unit':
          cmp = String(a.unit || '').localeCompare(String(b.unit || ''), 'id', { sensitivity: 'base' });
          break;
        case 'wilayah': {
          const wa = [a.kelurahan, a.kecamatan, a.kabupaten, a.provinsi].filter(Boolean).join(', ');
          const wb = [b.kelurahan, b.kecamatan, b.kabupaten, b.provinsi].filter(Boolean).join(', ');
          cmp = wa.localeCompare(wb, 'id', { sensitivity: 'base' });
          break;
        }
        case 'sk':
          cmp = String(a.skPenempatan || '').localeCompare(String(b.skPenempatan || ''), 'id', { sensitivity: 'base' });
          break;
        case 'status':
          cmp = String(a.status || '').localeCompare(String(b.status || ''), 'id', { sensitivity: 'base' });
          break;
      }
      return cmp * factor;
    });
  }, [placementHistory, isDaiSelf, currentUser.id, riwayatTarget, riwayatSort]);

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitKode.trim() || !newUnitNama.trim()) return;
    setUnitSaveState('saving');
    try {
      await onSaveUnit({ kode: newUnitKode.trim(), unit: newUnitNama.trim() });
      setNewUnitKode('');
      setNewUnitNama('');
      setUnitSaveState('saved');
      window.setTimeout(() => setUnitSaveState('idle'), 1500);
      onToast(`Unit "${newUnitNama.trim()}" berhasil disimpan.`);
    } catch {
      setUnitSaveState('idle');
    }
  };

  /* -------------------- DAI / DAIYAH SELF-SERVICE VIEW -------------------- */
  if (isDaiSelf) {
    const wilayahText = [
      currentUser.kelurahanPenempatan,
      currentUser.kecamatanPenempatan,
      currentUser.kabupatenPenempatan,
      currentUser.provinsiPenempatan,
      currentUser.pulauPenempatan,
    ]
      .filter(Boolean)
      .join(', ');

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Penempatan Saya
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Informasi SK, unit penempatan aktif, wilayah tugas resmi, dan riwayat mutasi penugasan Anda.
          </p>
        </div>

        <div className="surface-card p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <SyariAvatar
                name={currentUser.namaLengkap}
                gender={currentUser.gender}
                photoUrl={currentUser.profil?.fotoWajahUrl}
                size="lg"
              />
              <div className="min-w-0">
                <h2 className="text-base font-bold break-words" style={{ color: 'var(--text-primary)' }}>
                  {currentUser.namaLengkap}
                </h2>
                <p className="font-mono-code text-xs mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                  {currentUser.id}
                </p>
              </div>
            </div>
            <StatusText status={currentUser.statusKeaktifan} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              ['Unit Penempatan', currentUser.unitPenempatan || '-'],
              ['ID Penempatan', currentUser.idPenempatan || '-'],
              ['Nomor Wilayah Resmi', currentUser.idWilayah || '-'],
              ['Wilayah Penugasan', wilayahText || '-'],
              ['SK Penempatan', currentUser.skPenempatan || currentUser.nomorSK || '-'],
              ['Tanggal Mutasi / SK', formatDateId(currentUser.tanggalMutasi || currentUser.tanggalSK)],
            ].map(([label, val]) => (
              <div key={label} className="surface-muted p-3.5">
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {label}
                </div>
                <div className="mt-1 font-bold" style={{ color: 'var(--text-primary)' }}>
                  {val}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card overflow-hidden">
          <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Riwayat Mutasi Penempatan ({targetRiwayatList.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <SortableHeader label="Tanggal" sortKey="tanggal" activeKey={riwayatSort.key} direction={riwayatSort.dir} onToggle={toggleRiwayatSort} className="py-3 px-4 font-semibold" />
                  <SortableHeader label="Unit" sortKey="unit" activeKey={riwayatSort.key} direction={riwayatSort.dir} onToggle={toggleRiwayatSort} className="py-3 px-4 font-semibold" />
                  <SortableHeader label="Wilayah" sortKey="wilayah" activeKey={riwayatSort.key} direction={riwayatSort.dir} onToggle={toggleRiwayatSort} className="py-3 px-4 font-semibold" />
                  <SortableHeader label="SK Penempatan" sortKey="sk" activeKey={riwayatSort.key} direction={riwayatSort.dir} onToggle={toggleRiwayatSort} className="py-3 px-4 font-semibold" />
                  <SortableHeader label="Status" sortKey="status" activeKey={riwayatSort.key} direction={riwayatSort.dir} onToggle={toggleRiwayatSort} className="py-3 px-4 font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {targetRiwayatList.map((h) => (
                  <tr key={h.idRiwayat}>
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums">{formatDateId(h.tanggalMutasi)}</td>
                    <td className="py-3 px-4 font-semibold">{h.unit}</td>
                    <td className="py-3 px-4">
                      {[h.kelurahan, h.kecamatan, h.kabupaten, h.provinsi].filter(Boolean).join(', ') || '-'}
                    </td>
                    <td className="py-3 px-4">{h.skPenempatan || '-'}</td>
                    <td className="py-3 px-4">
                      <StatusText status={h.status} />
                    </td>
                  </tr>
                ))}
                {targetRiwayatList.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                      Belum ada riwayat mutasi tercatat.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  /* -------------------- SUPER ADMIN & ADMIN DIRECTORY VIEW -------------------- */
  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Penempatan Dai &amp; Daiyah
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            {isSuperAdmin
              ? 'Atur penempatan wilayah, keaktifan, unit (DPP–DPR / MWP–MWR), dan SK SDM.'
              : role === 'admin_muslimah'
                ? 'Pantau penempatan Daiyah & riwayat mutasi (mode lihat saja).'
                : 'Pantau penempatan Dai & riwayat mutasi (mode lihat saja).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowRekapModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Rekap</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() =>
              triggerCleanPrint(
                'Daftar Penempatan Dai & Daiyah',
                'SAPADAI Wahdah Islamiyah',
                sortedList
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak</span>
          </button>
          {isSuperAdmin && (
            <>
              <button
                type="button"
                onClick={handleDownloadPlacementTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <Download className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>Template</span>
              </button>
              <button
                type="button"
                onClick={openImportModal}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>Impor</span>
              </button>
              <button
                type="button"
                onClick={openModalForNewPlacement}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Atur Penempatan</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-4">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Total SDM</span>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {stats.total}
          </div>
        </div>
        <div className="surface-card p-4">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Status Aktif</span>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--status-success)' }}>
            {stats.aktif}
          </div>
        </div>
        <div className="surface-card p-4">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Sebaran Provinsi</span>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {stats.provCount}
          </div>
        </div>
        <div className="surface-card p-4">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Sebaran Kab / Kota</span>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
            {stats.kabCount}
          </div>
        </div>
      </div>

      {/* Super Admin Tabs: Penempatan vs Master Unit */}
      {isSuperAdmin && (
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('penempatan')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: activeTab === 'penempatan' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Daftar Penempatan ({sortedList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('units')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: activeTab === 'units' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Master Unit ({unitList.length})</span>
          </button>
        </div>
      )}

      {activeTab === 'penempatan' ? (
        <div className="space-y-4">
          {/* Filters — Direct-click buttons for 2–3 choices */}
          <UnifiedFilterBar
            searchValue={searchQuery}
            onSearchChange={(val) => {
              setSearchQuery(val);
              placementTable.setPage(1);
            }}
            searchPlaceholder="Cari nama, ID, unit, wilayah, atau SK..."
            enableKelompokFilter
            fields={[
              {
                type: 'segmented',
                id: 'pl-status',
                label: 'Status',
                value: filterStatus,
                defaultValue: 'Aktif',
                placement: 'inline',
                options: [
                  { value: 'Aktif', label: 'Aktif' },
                  { value: 'ALL', label: 'Semua' },
                  { value: 'Tidak Aktif', label: 'Nonaktif' },
                ],
                onChange: (v) => {
                  setFilterStatus(v as 'ALL' | 'Aktif' | 'Tidak Aktif');
                  placementTable.setPage(1);
                },
              },
              {
                type: 'segmented',
                id: 'pl-gender',
                label: 'Kategori (Dai / Daiyah)',
                value: filterGender,
                defaultValue: 'ALL',
                placement: 'popover',
                hidden: !isSuperAdmin,
                options: [
                  { value: 'ALL', label: 'Semua' },
                  { value: 'L', label: 'Laki-laki (Dai)' },
                  { value: 'P', label: 'Perempuan (Daiyah)' },
                ],
                onChange: (v) => {
                  setFilterGender(v as 'ALL' | GenderCode);
                  placementTable.setPage(1);
                },
              },
              {
                type: 'select',
                id: 'pl-pulau',
                label: 'Pulau',
                value: filterPulau,
                defaultValue: '',
                placement: 'popover',
                options: [
                  { value: '', label: 'Semua Pulau' },
                  ...distinctPulau
                    .filter((p): p is string => Boolean(p))
                    .map((p) => ({ value: p, label: p })),
                ],
                onChange: (v) => {
                  setFilterPulau(v);
                  setFilterProvinsiList([]);
                  placementTable.setPage(1);
                },
              },
              {
                type: 'multiselect',
                id: 'pl-unit',
                label: 'Unit Penempatan',
                values: filterUnitList,
                options: unitList.map((u) => ({
                  value: u.unit,
                  label: `${u.unit} (${u.kode})`,
                })),
                onChange: (vals) => {
                  setFilterUnitList(vals);
                  placementTable.setPage(1);
                },
              },
              {
                type: 'multiselect',
                id: 'pl-provinsi',
                label: 'Provinsi',
                values: filterProvinsiList,
                options: distinctProvinsi.map((p) => ({ value: p, label: p })),
                onChange: (vals) => {
                  setFilterProvinsiList(vals);
                  placementTable.setPage(1);
                },
              },
            ]}
            sort={{
              sortKey: placementTable.sortKey,
              sortDir: placementTable.sortDir,
              options: [
                { value: 'namaLengkap', label: 'Urut: Nama' },
                { value: 'id', label: 'Urut: ID Dai' },
                { value: 'unitPenempatan', label: 'Urut: Unit' },
                { value: 'provinsiPenempatan', label: 'Urut: Wilayah' },
                { value: 'skPenempatan', label: 'Urut: SK' },
              ],
              onChangeKey: (k) => placementTable.setSort(k as SortKey, 'asc'),
              onToggleDir: () => placementTable.toggleSort(placementTable.sortKey),
            }}
            resultCount={visibleList.length}
            totalCount={scopedUsers.length}
            resultLabel="Dai"
            onResetAll={() => {
              setSearchQuery('');
              setFilterGender('ALL');
              setFilterStatus('Aktif');
              setFilterPulau('');
              setFilterProvinsiList([]);
              setFilterUnitList([]);
              placementTable.setPage(1);
            }}
            resetKelompokOnReset
          />

          {/* Placement Table */}
          <div className="surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="py-3 px-4 font-semibold w-10 text-center">No</th>
                    <th className="py-3 px-4 font-semibold">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => placementTable.toggleSort('namaLengkap')}
                          className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                          style={{
                            color: placementTable.sortKey === 'namaLengkap' ? 'var(--accent-primary)' : 'var(--text-muted)',
                          }}
                        >
                          <span>Nama & Status</span>
                          <span className="text-[10px]">
                            {placementTable.sortKey === 'namaLengkap' ? (placementTable.sortDir === 'asc' ? '↑' : '↓') : '↕'}
                          </span>
                        </button>
                        <span className="opacity-35">·</span>
                        <button
                          type="button"
                          onClick={() => placementTable.toggleSort('id')}
                          className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                          style={{
                            color: placementTable.sortKey === 'id' ? 'var(--accent-primary)' : 'var(--text-muted)',
                          }}
                          title="Urutkan berdasarkan ID Dai"
                        >
                          <span>ID Dai</span>
                          <span className="text-[10px]">
                            {placementTable.sortKey === 'id' ? (placementTable.sortDir === 'asc' ? '↑' : '↓') : '↕'}
                          </span>
                        </button>
                      </div>
                    </th>
                    <SortableHeader
                      label="Unit & Kode"
                      sortKey="unitPenempatan"
                      activeKey={placementTable.sortKey}
                      direction={placementTable.sortDir}
                      onToggle={placementTable.toggleSort}
                    />
                    <SortableHeader
                      label="Wilayah Penempatan"
                      sortKey="provinsiPenempatan"
                      activeKey={placementTable.sortKey}
                      direction={placementTable.sortDir}
                      onToggle={placementTable.toggleSort}
                    />
                    <SortableHeader
                      label="SK Penempatan"
                      sortKey="skPenempatan"
                      activeKey={placementTable.sortKey}
                      direction={placementTable.sortDir}
                      onToggle={placementTable.toggleSort}
                    />
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {isLoading && paginatedRows.length === 0 ? (
                    <TableSkeletonRows rows={6} columns={6} />
                  ) : (
                    <>
                      {paginatedRows.map((u, idx) => {
                        const rowNo = placementTable.startIndex + idx + 1;
                        const detailWilayah = [
                          u.kelurahanPenempatan,
                          u.kecamatanPenempatan,
                          u.kabupatenPenempatan,
                        ]
                          .filter(Boolean)
                          .join(', ');

                        return (
                          <tr key={u.id} className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]">
                            <td className="py-3.5 px-4 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {rowNo}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <SyariAvatar
                                  name={u.namaLengkap}
                                  gender={u.gender}
                                  photoUrl={u.profil?.fotoWajahUrl}
                                  size="sm"
                                />
                                <div>
                                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                    {u.namaLengkap}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] mt-0.5">
                                    <span className="font-mono-code" style={{ color: 'var(--accent-primary)' }}>
                                      {u.id}
                                    </span>
                                    <span style={{ color: 'var(--text-muted)' }}>·</span>
                                    <StatusText status={u.statusKeaktifan} />
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex flex-wrap items-center gap-1.5 font-bold" style={{ color: 'var(--text-primary)' }}>
                                <span>
                                  {u.unitPenempatan || <span style={{ color: 'var(--text-muted)' }}>Belum diatur</span>}
                                </span>
                                {(() => {
                                  const liveStatus = resolveLiveDpwDpdStatus(
                                    u.unitPenempatan,
                                    u.provinsiPenempatan,
                                    u.kabupatenPenempatan,
                                    u.idWilayah
                                  );
                                  if (!liveStatus || liveStatus.isFormed) return null;
                                  const label = liveStatus.kind === 'dpd' ? 'Non DPD' : 'Non DPW';
                                  return (
                                    <span
                                      className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold border"
                                      style={{
                                        backgroundColor:
                                          liveStatus.kind === 'dpd'
                                            ? 'rgba(245, 158, 11, 0.14)'
                                            : 'rgba(225, 29, 72, 0.11)',
                                        color: liveStatus.kind === 'dpd' ? '#b45309' : '#be123c',
                                        borderColor:
                                          liveStatus.kind === 'dpd'
                                            ? 'rgba(245, 158, 11, 0.34)'
                                            : 'rgba(225, 29, 72, 0.28)',
                                      }}
                                      title={`Status realtime dari database DPW/DPD: Wilayah ini tercatat belum terbentuk sebagai ${liveStatus.kind.toUpperCase()} resmi.`}
                                    >
                                      {label}
                                    </span>
                                  );
                                })()}
                              </div>
                              {u.idPenempatan && (
                                <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  {u.idPenempatan}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {detailWilayah || u.provinsiPenempatan || '-'}
                              </div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {[u.provinsiPenempatan, u.pulauPenempatan].filter(Boolean).join(' · ') || '-'}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 max-w-xs">
                              <div className="font-medium line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                                {u.skPenempatan || u.nomorSK || '-'}
                              </div>
                              {u.tanggalMutasi && (
                                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                  Mutasi: {formatDateId(u.tanggalMutasi)}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setRiwayatTarget({ id: u.id, nama: u.namaLengkap })}
                                  title="Riwayat Mutasi"
                                  className="p-1.5 rounded-lg border cursor-pointer"
                                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                >
                                  <History className="h-3.5 w-3.5" />
                                </button>
                                {isSuperAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => openModalForUser(u)}
                                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    <span>Atur</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {paginatedRows.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                            Tidak ada data penempatan yang sesuai filter.
                          </td>
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              page={placementTable.page}
              totalPages={placementTable.totalPages}
              pageSize={placementTable.pageSize}
              totalItems={placementTable.totalItems}
              startIndex={placementTable.startIndex}
              endIndex={placementTable.endIndex}
              onPageChange={placementTable.setPage}
              onPageSizeChange={placementTable.setPageSize}
              itemLabel="penempatan"
            />
          </div>
        </div>
      ) : (
        /* Master Unit Tab (Super Admin only) */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleAddUnit} className="surface-card p-5 space-y-3 text-xs h-fit">
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Tambah / Perbarui Master Unit
            </h3>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Kode Unit (3 digit)
              </label>
              <input
                type="text"
                value={newUnitKode}
                onChange={(e) => setNewUnitKode(e.target.value)}
                placeholder="Contoh: 115"
                className="input-field w-full px-3 py-2 font-mono-code"
                required
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Unit Penempatan
              </label>
              <input
                type="text"
                value={newUnitNama}
                onChange={(e) => setNewUnitNama(e.target.value)}
                placeholder="Contoh: DPD / MWD / Pondok Pesantren..."
                className="input-field w-full px-3 py-2"
                required
              />
            </div>
            <SaveButton
              type="submit"
              state={unitSaveState}
              label="Simpan Unit"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
              icon={<Plus className="h-3.5 w-3.5" />}
            />
          </form>

          <div className="surface-card overflow-hidden lg:col-span-2">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="py-3 px-3 w-11 text-center font-semibold">No.</th>
                    <SortableHeader
                      label="Kode"
                      sortKey="kode"
                      activeKey={unitTable.sortKey}
                      direction={unitTable.sortDir}
                      onToggle={unitTable.toggleSort}
                    />
                    <SortableHeader
                      label="Nama Unit"
                      sortKey="unit"
                      activeKey={unitTable.sortKey}
                      direction={unitTable.sortDir}
                      onToggle={unitTable.toggleSort}
                    />
                    <th className="py-3 px-4 font-semibold text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {unitTable.paginatedItems.map((u, idx) => (
                    <tr key={`${u.kode}-${u.unit}`}>
                      <td className="py-2.5 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {unitTable.startIndex + idx + 1}
                      </td>
                      <td className="py-2.5 px-4 font-mono-code font-bold">{u.kode}</td>
                      <td className="py-2.5 px-4 font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {u.unit}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteUnit(u.unit);
                            onToast(`Unit "${u.unit}" dihapus.`);
                          }}
                          className="p-1.5 rounded-lg border cursor-pointer text-red-600 dark:text-red-400"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={unitTable.page}
              totalPages={unitTable.totalPages}
              pageSize={unitTable.pageSize}
              totalItems={unitTable.totalItems}
              startIndex={unitTable.startIndex}
              endIndex={unitTable.endIndex}
              onPageChange={unitTable.setPage}
              onPageSizeChange={unitTable.setPageSize}
              itemLabel="unit"
            />
          </div>
        </div>
      )}

      {/* Placement Editor Modal — NO role selector, gender-aware DPP/MWP + smart reverse-lookup Wilayah + Auto SK */}
      <AppModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-2xl"
        title="Atur Penempatan Dai / Daiyah"
        subtitle="Pilih SDM, status keaktifan, unit (DPP–DPR untuk Dai / MWP–MWR untuk Daiyah), dan wilayah resmi."
        onSubmit={handleSavePlacement}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={saveState}
              label="Simpan Penempatan"
              savingLabel="Menyimpan..."
              savedLabel="Penempatan Tersimpan!"
            />
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {/* 1. Pilih SDM */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Pilih SDM (Dai / Daiyah) <span className="text-red-500">*</span>
            </label>
            <SearchableSelect
              value={selectedUserId}
              options={sdmSelectOptions}
              placeholder="Pilih SDM Dai / Daiyah..."
              searchPlaceholder="Ketik nama atau ID Dai (SDI/SDA)..."
              onChange={(val) => {
                const found = allUsers.find((u) => u.id === val);
                if (found) loadUserIntoModal(found);
              }}
            />
          </div>

          {/* 2. Status Keaktifan + Tanggal Mutasi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Status Keaktifan <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['Aktif', 'Tidak Aktif'] as KeaktifanStatus[]).map((st) => {
                  const active = formStatus === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setFormStatus(st)}
                      className="rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-all"
                      style={{
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Tanggal SK / Mutasi
              </label>
              <input
                type="date"
                value={formTanggalMutasi}
                onChange={(e) => setFormTanggalMutasi(e.target.value)}
                className="input-field w-full px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* 3. Unit Penempatan (Auto-filtered by Gender: DPP-DPR vs MWP-MWR) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                Unit Penempatan ({selectedUserObj?.gender === 'P' ? 'Muslimah · MWP–MWR' : 'Ikhwan · DPP–DPR'}){' '}
                <span className="text-red-500">*</span>
              </label>
            </div>
            <select
              value={formUnit}
              onChange={(e) => handleUnitChange(e.target.value)}
              className="input-field w-full px-3.5 py-2.5 text-xs font-semibold"
              required
            >
              {genderFilteredUnits.map((u) => (
                <option key={`${u.kode}-${u.unit}`} value={u.unit}>
                  {u.unit} (Kode {u.kode})
                </option>
              ))}
            </select>
          </div>

          {/* 4. Smart Reverse-Lookup Wilayah Picker */}
          <div className="surface-muted p-3.5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
              Wilayah Penempatan (Kode Wilayah Kemendagri)
            </div>
            <WilayahPicker
              master={wilayahMaster}
              mode="unit_placement"
              unitName={formUnit}
              value={formWilayah}
              onChange={handleWilayahChange}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
              <span>ID Penempatan: {computedIds.idPenempatan || '-'}</span>
              <span>ID Wilayah: {computedIds.idWilayah || '-'}</span>
            </div>
            {(() => {
              const liveStatus = resolveLiveDpwDpdStatus(
                formUnit,
                formWilayah.provinsi,
                formWilayah.kabupaten,
                computedIds.idWilayah
              );
              if (!liveStatus) return null;
              const formedLabel = liveStatus.kind === 'dpd' ? 'DPD Terbentuk' : 'DPW Terbentuk';
              const unformedLabel = liveStatus.kind === 'dpd' ? 'Non DPD (Belum Terbentuk)' : 'Non DPW (Belum Terbentuk)';
              return (
                <div
                  className="mt-1.5 rounded-lg border px-2.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-1.5"
                  style={{
                    backgroundColor: liveStatus.isFormed
                      ? 'rgba(16, 185, 129, 0.10)'
                      : 'rgba(245, 158, 11, 0.12)',
                    borderColor: liveStatus.isFormed
                      ? 'rgba(16, 185, 129, 0.28)'
                      : 'rgba(245, 158, 11, 0.34)',
                    color: liveStatus.isFormed ? '#047857' : '#b45309',
                  }}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    {liveStatus.isFormed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>
                      Status Realtime DB: {liveStatus.isFormed ? formedLabel : unformedLabel}
                    </span>
                  </div>
                  <span className="text-[10.5px] font-medium">
                    {liveStatus.isFormed && liveStatus.namaKetua
                      ? `Ketua: ${liveStatus.namaKetua}`
                      : !liveStatus.isFormed
                        ? `Tetap pilih unit ${formUnit} — rekap otomatis mengikuti update DB`
                        : 'Tersinkron otomatis'}
                  </span>
                </div>
              );
            })()}
          </div>

          {/* 5. SK Penempatan (Auto-filled based on Unit + Wilayah, freely editable) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                Teks SK Penempatan (Otomatis &amp; Dapat Diedit)
              </label>
              <button
                type="button"
                onClick={() => {
                  setSkManuallyEdited(false);
                  setFormSk(buildLiveAutoSk(formUnit, formWilayah));
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                <RefreshCw className="h-3 w-3" />
                <span>Isi Otomatis</span>
              </button>
            </div>
            <input
              type="text"
              value={formSk}
              onChange={(e) => {
                const nextVal = e.target.value;
                setFormSk(nextVal);
                setSkManuallyEdited(nextVal.trim().length > 0);
              }}
              placeholder="Contoh: Dewan Pimpinan Daerah Wahdah Islamiyah Kab. Gowa, Sulawesi Selatan"
              className="input-field w-full px-3.5 py-2.5 text-xs"
            />
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={formRecordHistory}
              onChange={(e) => setFormRecordHistory(e.target.checked)}
              className="rounded accent-teal-700"
            />
            <span>Catat perubahan ini ke daftar riwayat mutasi SK</span>
          </label>

          {formError && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">{formError}</p>
          )}
        </div>
      </AppModal>

      {/* Riwayat Mutasi Modal */}
      <AppModal
        open={Boolean(riwayatTarget)}
        onClose={() => setRiwayatTarget(null)}
        maxWidthClass="max-w-2xl"
        title={riwayatTarget ? `Riwayat Mutasi · ${riwayatTarget.nama}` : 'Riwayat Mutasi'}
        subtitle={riwayatTarget ? `ID: ${riwayatTarget.id}` : undefined}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-2.5 px-3 font-semibold">Tanggal</th>
                <th className="py-2.5 px-3 font-semibold">Unit</th>
                <th className="py-2.5 px-3 font-semibold">Wilayah</th>
                <th className="py-2.5 px-3 font-semibold">SK</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {targetRiwayatList.map((h) => (
                <tr key={h.idRiwayat}>
                  <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">{formatDateId(h.tanggalMutasi)}</td>
                  <td className="py-2.5 px-3 font-bold">{h.unit}</td>
                  <td className="py-2.5 px-3">
                    {[h.kelurahan, h.kecamatan, h.kabupaten, h.provinsi].filter(Boolean).join(', ') || '-'}
                  </td>
                  <td className="py-2.5 px-3">{h.skPenempatan || '-'}</td>
                </tr>
              ))}
              {targetRiwayatList.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada catatan riwayat mutasi untuk akun ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AppModal>

      {/* Rekap Modal */}
      <AppModal
        open={showRekapModal}
        onClose={() => setShowRekapModal(false)}
        maxWidthClass="max-w-2xl"
        title="Rekapitulasi Sebaran Penempatan"
        subtitle={`Berdasarkan ${visibleList.length} data yang tampil saat ini`}
      >
        <div className="space-y-4">
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {(['Unit', 'Pulau', 'Provinsi', 'Kabupaten'] as RekapTab[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setRekapTab(t)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: rekapTab === t ? 'var(--accent-primary)' : 'transparent',
                  color: rekapTab === t ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                Per {t}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto border rounded-xl" style={{ borderColor: 'var(--border-subtle)' }}>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <SortableHeader label={rekapTab} sortKey="name" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} className="py-2.5 px-4 font-semibold" />
                  <SortableHeader label="Aktif" sortKey="aktif" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} align="right" className="py-2.5 px-3 font-semibold" />
                  <SortableHeader label="Tidak Aktif" sortKey="tidakAktif" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} align="right" className="py-2.5 px-3 font-semibold" />
                  <SortableHeader label="Total" sortKey="total" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} align="right" className="py-2.5 px-4 font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {rekapRows.map((row) => (
                  <tr key={row.name}>
                    <td className="py-2.5 px-4 font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {row.name}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                      {row.aktif}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {row.tidakAktif}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums font-extrabold">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </AppModal>

      {/* Bulk Excel Import Penempatan Modal */}
      <AppModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        maxWidthClass="max-w-4xl"
        title="Import Massal Penempatan Dai & Daiyah"
        subtitle="Unggah Excel (.xlsx / .xls / .csv) berisi ID Dai, Kode Wilayah, Status Aktif, dan SK Penempatan. Pulau sampai Kelurahan otomatis terisi dari Kode Wilayah resmi."
        onSubmit={handleCommitPlacementImport}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {importRows.length > 0
                ? `${importSummary.readyTotal} dari ${importSummary.total} baris valid siap disimpan ke Penempatan.`
                : 'Unduh template terlebih dahulu bila ingin menyesuaikan format kolom Excel.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <SaveButton
                type="submit"
                disabled={importParsing || importSummary.readyTotal === 0}
                state={importSaveState}
                label={
                  importSummary.readyTotal > 0
                    ? `Import ${importSummary.readyTotal} Penempatan`
                    : 'Import Penempatan'
                }
                savingLabel="Menyimpan..."
                savedLabel="Berhasil Diimpor!"
              />
            </div>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Step 1: Download Template */}
          <div
            className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="space-y-0.5">
              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                1. Unduh Template Excel Penempatan (.xlsx)
              </div>
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                Kolom utama: <span className="font-semibold">ID Dai</span>,{' '}
                <span className="font-semibold">Kode Wilayah</span> (mis.{' '}
                <span className="font-mono-code">73.71</span>,{' '}
                <span className="font-mono-code">73.71.00.0000</span>,{' '}
                <span className="font-mono-code">73.71.01</span>,{' '}
                <span className="font-mono-code">99.99.99.9999</span>),{' '}
                <span className="font-semibold">Status Aktif</span>, &amp;{' '}
                <span className="font-semibold">SK Penempatan</span>. Kolom Unit &amp; Tanggal Mutasi bersifat opsional.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadPlacementTemplate}
              className="btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
            >
              <Download className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Unduh Template (.xlsx)</span>
            </button>
          </div>

          {/* Step 2: Upload Excel Dropzone */}
          <div>
            <div className="font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              2. Unggah File Excel / CSV Penempatan Anda
            </div>
            <input
              ref={importInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void processPlacementExcelFile(f);
              }}
              className="hidden"
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => importInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  importInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingImportFile(true);
              }}
              onDragLeave={() => setIsDraggingImportFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingImportFile(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void processPlacementExcelFile(dropped);
              }}
              className="rounded-xl border-2 border-dashed p-5 text-center transition-all cursor-pointer"
              style={{
                borderColor: isDraggingImportFile ? 'var(--accent-primary)' : 'var(--border-subtle)',
                backgroundColor: isDraggingImportFile ? 'var(--accent-soft)' : 'var(--bg-surface)',
              }}
            >
              {importParsing ? (
                <div className="flex flex-col items-center gap-2 py-1">
                  <SmartLoader
                    size="sm"
                    context="placement-import"
                    label={importParseStatus || 'Memproses file Excel...'}
                  />
                </div>
              ) : (
                <>
                  <Upload
                    className="h-6 w-6 mx-auto mb-2"
                    style={{ color: 'var(--accent-primary)' }}
                  />
                  {importFileName ? (
                    <div className="space-y-1">
                      <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                        {importFileName}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                        Klik atau seret file lain ke sini untuk mengganti file
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                        Klik untuk memilih file Excel atau seret file ke area ini
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Mendukung format .xlsx, .xls, dan .csv · Data SDM lama (WA/Email/Nama) tetap aman terjaga
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {importError && (
            <div
              className="rounded-xl border p-3 flex items-start gap-2 text-xs font-medium"
              style={{
                borderColor: 'var(--status-danger)',
                color: 'var(--status-danger)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{importError}</span>
            </div>
          )}

          {/* Step 3: Live Preview & Validation Summary */}
          {importRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  3. Pratinjau Hasil Deteksi Kode Wilayah &amp; Validasi
                </span>
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-xl border self-start"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {(
                    [
                      ['all', `Semua (${importSummary.total})`],
                      ['valid', `Siap Import (${importSummary.readyTotal})`],
                      ['invalid', `Perlu Cek (${importSummary.invalid})`],
                    ] as const
                  ).map(([val, label]) => {
                    const active = importFilterMode === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setImportFilterMode(val)}
                        className="rounded-lg px-3 py-1 text-[11px] font-semibold cursor-pointer transition-all"
                        style={{
                          backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                          color: active ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4 Summary Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Total Baris</div>
                  <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {importSummary.total}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Siap Update SDM</div>
                  <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--status-success)' }}>
                    {importSummary.readyUpdate}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>SDM Baru</div>
                  <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                    {importSummary.readyNew}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Error / Perlu Cek</div>
                  <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--status-danger)' }}>
                    {importSummary.invalid}
                  </div>
                </div>
              </div>

              {/* Preview Table (capped to first 200 rows for smooth rendering) */}
              <div
                className="rounded-xl border overflow-hidden"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 z-10">
                      <tr
                        className="border-b"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-popover-muted)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <th className="py-2 px-2.5 font-semibold w-10 text-center">Brs</th>
                        <th className="py-2 px-2.5 font-semibold">ID Dai &amp; Nama</th>
                        <th className="py-2 px-2.5 font-semibold">Unit &amp; Kode</th>
                        <th className="py-2 px-2.5 font-semibold">Wilayah Terdeteksi</th>
                        <th className="py-2 px-2.5 font-semibold">Status</th>
                        <th className="py-2 px-2.5 font-semibold">SK Penempatan</th>
                        <th className="py-2 px-2.5 font-semibold">Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {filteredImportPreviewRows.slice(0, 200).map((r) => {
                        const wilayahLine = [r.kelurahan, r.kecamatan, r.kabupaten, r.provinsi]
                          .filter(Boolean)
                          .join(', ');
                        const validationColor =
                          r.status === 'update'
                            ? 'var(--status-success)'
                            : r.status === 'new'
                              ? 'var(--accent-primary)'
                              : 'var(--status-danger)';
                        return (
                          <tr key={`${r.rowNumber}-${r.idDai}`}>
                            <td className="py-2 px-2.5 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {r.rowNumber}
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-mono-code font-bold whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                                {r.idDai}
                              </div>
                              <div className="font-semibold truncate max-w-[160px]" style={{ color: 'var(--text-primary)' }}>
                                {r.namaLengkap}
                              </div>
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {r.unitPenempatan || '-'}
                              </div>
                              <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {r.idWilayah || r.rawKodeWilayah || '-'}
                              </div>
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-medium line-clamp-2 max-w-[190px]" style={{ color: 'var(--text-primary)' }}>
                                {wilayahLine || '-'}
                              </div>
                              {r.pulau && (
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  {r.pulau}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap">
                              <StatusText status={r.statusKeaktifan} />
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="line-clamp-2 max-w-[180px]" style={{ color: 'var(--text-secondary)' }}>
                                {r.skPenempatan || '-'}
                              </div>
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap font-semibold" style={{ color: validationColor }}>
                              <span className="inline-flex items-center gap-1">
                                {r.status === 'invalid' ? (
                                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span>{r.note}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredImportPreviewRows.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                            Tidak ada baris pada filter ini.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {filteredImportPreviewRows.length > 200 && (
                  <div
                    className="px-3 py-2 text-[11px] border-t"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    Menampilkan 200 dari {filteredImportPreviewRows.length} baris. Seluruh{' '}
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {importSummary.readyTotal} baris valid
                    </span>{' '}
                    tetap akan diproses saat tombol Import diklik.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </AppModal>
    </div>
  );
};
