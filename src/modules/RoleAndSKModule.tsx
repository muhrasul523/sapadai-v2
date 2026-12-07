import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import * as XLSX from 'xlsx';
import {
  ArrowDownUp,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileBadge,
  FileSpreadsheet,
  History,
  MapPin,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { ROLE_LABELS } from '../components/AppShell';
import { SyariAvatar } from '../components/BrandMark';
import { SmartLoader } from '../components/SmartLoader';
import { SMOOTH_EASE } from '../components/SmoothTransition';
import { SearchableSelect, WilayahPicker } from '../components/WilayahPicker';
import {
  computePlacementIds,
  OFFICIAL_UNITS,
  wilayahService,
  type WilayahMaster,
  type WilayahSelection,
} from '../services/wilayahService';
import type {
  AuthRole,
  GenderCode,
  KeaktifanStatus,
  PlacementHistoryItem,
  PlacementUnitItem,
  UserAccount,
} from '../types/sapadai';
import { formatDateId, formatWhatsAppDisplay, normalizeWhatsApp } from '../utils/formatters';
import { StatusText } from './DashboardModule';

interface RoleAndSKModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  allUsers: UserAccount[];
  scopedUsers: UserAccount[];
  units: PlacementUnitItem[];
  placementHistory: PlacementHistoryItem[];
  onSaveUser: (user: UserAccount) => Promise<void>;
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

type SortKey = 'namaLengkap' | 'pulauPenempatan' | 'provinsiPenempatan' | 'kabupatenPenempatan' | 'unitPenempatan' | 'tanggalMutasi';
type RekapTab = 'Unit' | 'Pulau' | 'Provinsi' | 'Kabupaten';
type RekapSortKey = 'originalIndex' | 'aktif' | 'tidakAktif' | 'total';

interface RekapRow {
  name: string;
  aktif: number;
  tidakAktif: number;
  total: number;
  originalIndex: number;
}

const ALL_AUTH_ROLES: AuthRole[] = ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'];
const ROWS_PER_PAGE = 50;

function isStatusAktif(status: string | undefined): boolean {
  return (status || '').trim().toLowerCase() === 'aktif';
}

function generateSdiId(allUsers: UserAccount[], gender: GenderCode): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  const prefix = gender === 'P' ? `SDY${dd}${mm}${yyyy}` : `SDI${dd}${mm}${yyyy}`;
  let maxSeq = 100;
  for (const u of allUsers) {
    const m = u.id.match(/(\d{4})$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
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
        <td>${escapeHtml(r.provinsiPenempatan || '-')}<br/><span style="color:#555;">${escapeHtml(r.kabupatenPenempatan || '-')}</span></td>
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
            <th style="text-align:center;">Kategori</th>
            <th style="text-align:center;">Status</th>
            <th>Unit</th>
            <th>Provinsi / Kabupaten</th>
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

export const RoleAndSKModule: React.FC<RoleAndSKModuleProps> = ({
  role,
  currentUser,
  allUsers,
  scopedUsers,
  units,
  placementHistory,
  onSaveUser,
  onSavePlacement,
  onBatchImportPlacements,
  onSaveUnit,
  onDeleteUnit,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const isDaiSelf = role === 'dai' || role === 'daiyah';
  const unitList = units.length > 0 ? units : OFFICIAL_UNITS;

  // Wilayah Master JSON (pulau, provinsi, kabupaten)
  const [wilayahMaster, setWilayahMaster] = useState<WilayahMaster | null>(null);
  const [wilayahError, setWilayahError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    wilayahService
      .loadMaster()
      .then((m) => {
        if (active) setWilayahMaster(m);
      })
      .catch((err) => {
        if (active) setWilayahError(String(err?.message || err));
      });
    return () => {
      active = false;
    };
  }, []);

  // Main tabs (Super Admin has 3 tabs; Admin/Admin Muslimah only see Dai/Daiyah directory)
  const [activeTab, setActiveTab] = useState<'penempatan' | 'multi_role' | 'units'>('penempatan');

  // Filter & Sort & Pagination states
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGender, setFilterGender] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterPulau, setFilterPulau] = useState<string>('');
  const [filterProvinsi, setFilterProvinsi] = useState<string>('');
  const [filterUnit, setFilterUnit] = useState<string>('');
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; asc: boolean }>({
    key: 'namaLengkap',
    asc: true,
  });
  const [currentPage, setCurrentPage] = useState(1);

  // Modals
  const [placementModalMode, setPlacementModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingOriginalId, setEditingOriginalId] = useState<string | undefined>(undefined);
  const [riwayatTarget, setRiwayatTarget] = useState<{ id: string; nama: string } | null>(null);
  const [showRekapModal, setShowRekapModal] = useState(false);
  const [rekapTab, setRekapTab] = useState<RekapTab>('Unit');
  const [rekapProvFilter, setRekapProvFilter] = useState('');
  const [rekapSort, setRekapSort] = useState<{ key: RekapSortKey; asc: boolean }>({
    key: 'originalIndex',
    asc: true,
  });
  const [editingRolesUser, setEditingRolesUser] = useState<UserAccount | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<AuthRole[]>([]);

  // Import CSV/Excel Modal (Super Admin)
  const [showImportModal, setShowImportModal] = useState(false);
  const [importGenderDefault, setImportGenderDefault] = useState<GenderCode>('L');
  const [importingBusy, setImportingBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Unit form (Super Admin)
  const [newUnitKode, setNewUnitKode] = useState('');
  const [newUnitNama, setNewUnitNama] = useState('');

  // Placement / Dai Create & Edit Form State
  const [formIdDai, setFormIdDai] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formGender, setFormGender] = useState<GenderCode>('L');
  const [formRoles, setFormRoles] = useState<AuthRole[]>(['dai']);
  const [formWa, setFormWa] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formStatus, setFormStatus] = useState<KeaktifanStatus>('Aktif');
  const [formUnit, setFormUnit] = useState('DPD');
  const [formWilayah, setFormWilayah] = useState<WilayahSelection>({
    pulau: '',
    provinsi: '',
    kabupaten: '',
  });
  const [formSkPenempatan, setFormSkPenempatan] = useState('');
  const [formNomorSk, setFormNomorSk] = useState('');
  const [formTanggalMutasi, setFormTanggalMutasi] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [formTahunAngkatan, setFormTahunAngkatan] = useState('2026');
  const [formAsalAlumni, setFormAsalAlumni] = useState('IAI STIBA Makassar');
  const [formKategoriWilayah, setFormKategoriWilayah] =
    useState<UserAccount['kategoriWilayah']>('Reguler');
  const [formLinkSkDrive, setFormLinkSkDrive] = useState('');
  const [formRecordHistory, setFormRecordHistory] = useState(true);
  const [savingPlacement, setSavingPlacement] = useState(false);
  const [editingBaseUser, setEditingBaseUser] = useState<UserAccount | null>(null);

  // Live computed ID_Wilayah & ID_Penempatan
  const selectedUnitObj = useMemo(
    () => unitList.find((u) => u.unit === formUnit),
    [unitList, formUnit]
  );

  const computedIds = useMemo(
    () => computePlacementIds(selectedUnitObj?.kode || '', formUnit, formWilayah),
    [selectedUnitObj?.kode, formUnit, formWilayah]
  );

  // Base Dai/Daiyah dataset scoped strictly by role
  const baseDaiList = useMemo(() => {
    if (isDaiSelf) return scopedUsers;
    if (isSuperAdmin) {
      // Include everyone who has dai/daiyah role OR is in the Penempatan database
      return allUsers.filter(
        (u) =>
          u.role === 'dai' ||
          u.role === 'daiyah' ||
          u.roles?.includes('dai') ||
          u.roles?.includes('daiyah') ||
          Boolean(u.idPenempatan)
      );
    }
    return scopedUsers;
  }, [allUsers, scopedUsers, isSuperAdmin, isDaiSelf]);

  // History count map per ID_Dai
  const historyCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const h of placementHistory) {
      if (h.idDai) map[h.idDai] = (map[h.idDai] || 0) + 1;
    }
    return map;
  }, [placementHistory]);

  // Dropdown options from Kode Wilayah JSON
  const pulauOptions = useMemo(() => {
    if (!wilayahMaster) return [];
    return wilayahMaster.pulau.map((p) => ({ value: p.nama, label: p.nama, sublabel: p.id }));
  }, [wilayahMaster]);

  const provinsiFilterOptions = useMemo(() => {
    if (!wilayahMaster) return [];
    const list = filterPulau
      ? wilayahMaster.provinsi.filter((p) => p.pulau === filterPulau)
      : wilayahMaster.provinsi;
    return list.map((p) => ({ value: p.nama, label: p.nama, sublabel: p.id }));
  }, [wilayahMaster, filterPulau]);

  const unitOptions = useMemo(
    () => unitList.map((u) => ({ value: u.unit, label: u.unit, sublabel: `Kode ${u.kode}` })),
    [unitList]
  );

  // Filtered & sorted rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const res = baseDaiList.filter((u) => {
      if (isSuperAdmin && filterGender !== 'ALL' && u.gender !== filterGender) return false;
      if (filterStatus) {
        if (filterStatus === 'Aktif' && !isStatusAktif(u.statusKeaktifan)) return false;
        if (filterStatus === 'Tidak Aktif' && isStatusAktif(u.statusKeaktifan)) return false;
      }
      if (filterPulau && (u.pulauPenempatan || '') !== filterPulau) return false;
      if (filterProvinsi && (u.provinsiPenempatan || '') !== filterProvinsi) return false;
      if (filterUnit && (u.unitPenempatan || '') !== filterUnit) return false;
      if (q) {
        const hay = [
          u.namaLengkap,
          u.id,
          u.kabupatenPenempatan,
          u.provinsiPenempatan,
          u.skPenempatan,
          u.nomorSK,
          u.unitPenempatan,
          u.whatsapp,
          u.idPenempatan,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    res.sort((a, b) => {
      const vA = String(a[sortConfig.key] || '').toLowerCase();
      const vB = String(b[sortConfig.key] || '').toLowerCase();
      if (vA < vB) return sortConfig.asc ? -1 : 1;
      if (vA > vB) return sortConfig.asc ? 1 : -1;
      return 0;
    });
    return res;
  }, [
    baseDaiList,
    isSuperAdmin,
    filterGender,
    filterStatus,
    filterPulau,
    filterProvinsi,
    filterUnit,
    searchQuery,
    sortConfig,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterGender, filterStatus, filterPulau, filterProvinsi, filterUnit]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / ROWS_PER_PAGE));
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * ROWS_PER_PAGE;
    return filteredRows.slice(start, start + ROWS_PER_PAGE);
  }, [filteredRows, currentPage]);

  // Metrics (based on scoped baseDaiList so Admin Ikhwan sees Dai totals, Admin Muslimah sees Daiyah totals, Super Admin sees All)
  const metrics = useMemo(() => {
    const total = baseDaiList.length;
    const aktif = baseDaiList.filter((u) => isStatusAktif(u.statusKeaktifan)).length;
    const nonAktif = total - aktif;
    const provCount = new Set(baseDaiList.map((u) => u.provinsiPenempatan).filter(Boolean)).size;
    return { total, aktif, nonAktif, provCount };
  }, [baseDaiList]);

  // Rekapitulasi computation (exact logic adopted from z - FRONTED.txt)
  const rekapRows = useMemo<RekapRow[]>(() => {
    const source = baseDaiList;
    const map: Record<string, RekapRow> = {};

    const resolveOrderIndex = (type: RekapTab, key: string): number => {
      if (type === 'Unit') {
        const idx = unitList.findIndex((u) => u.unit === key);
        return idx >= 0 ? idx : 999999;
      }
      if (!wilayahMaster) return 999999;
      if (type === 'Pulau') {
        const idx = wilayahMaster.pulau.findIndex((p) => p.nama === key);
        return idx >= 0 ? idx : 999999;
      }
      if (type === 'Provinsi') {
        const idx = wilayahMaster.provinsi.findIndex((p) => p.nama === key);
        return idx >= 0 ? idx : 999999;
      }
      const kMatch = wilayahMaster.kabupaten.find((k) => k.nama === key);
      return kMatch ? kMatch.originalIndex : 999999;
    };

    const items =
      rekapTab === 'Kabupaten'
        ? rekapProvFilter
          ? source.filter((d) => d.provinsiPenempatan === rekapProvFilter)
          : []
        : source;

    for (const d of items) {
      const rawKey =
        rekapTab === 'Unit'
          ? d.unitPenempatan
          : rekapTab === 'Pulau'
            ? d.pulauPenempatan
            : rekapTab === 'Provinsi'
              ? d.provinsiPenempatan
              : d.kabupatenPenempatan;
      const key = (rawKey || '').trim() || 'Belum Ditentukan';
      if (!map[key]) {
        map[key] = {
          name: key,
          aktif: 0,
          tidakAktif: 0,
          total: 0,
          originalIndex: resolveOrderIndex(rekapTab, key),
        };
      }
      map[key].total += 1;
      if (isStatusAktif(d.statusKeaktifan)) map[key].aktif += 1;
      else map[key].tidakAktif += 1;
    }

    const list = Object.values(map);
    list.sort((a, b) => {
      const vA = a[rekapSort.key];
      const vB = b[rekapSort.key];
      if (vA < vB) return rekapSort.asc ? -1 : 1;
      if (vA > vB) return rekapSort.asc ? 1 : -1;
      return 0;
    });
    return list;
  }, [baseDaiList, rekapTab, rekapProvFilter, rekapSort, unitList, wilayahMaster]);

  const rekapTotals = useMemo(
    () =>
      rekapRows.reduce(
        (acc, r) => ({
          aktif: acc.aktif + r.aktif,
          tidakAktif: acc.tidakAktif + r.tidakAktif,
          total: acc.total + r.total,
        }),
        { aktif: 0, tidakAktif: 0, total: 0 }
      ),
    [rekapRows]
  );

  // Handlers
  const handleSort = (key: SortKey) => {
    setSortConfig((prev) => ({ key, asc: prev.key === key ? !prev.asc : true }));
  };

  const handleRekapSort = (key: RekapSortKey) => {
    setRekapSort((prev) => ({ key, asc: prev.key === key ? !prev.asc : true }));
  };

  const openCreateModal = () => {
    const defaultGender: GenderCode = 'L';
    setPlacementModalMode('create');
    setEditingOriginalId(undefined);
    setEditingBaseUser(null);
    setFormGender(defaultGender);
    setFormIdDai(generateSdiId(allUsers, defaultGender));
    setFormNama('');
    setFormRoles(['dai']);
    setFormWa('');
    setFormEmail('');
    setFormStatus('Aktif');
    setFormUnit('DPD');
    setFormWilayah({ pulau: '', provinsi: '', kabupaten: '' });
    setFormSkPenempatan('');
    setFormNomorSk('');
    setFormTanggalMutasi(new Date().toISOString().slice(0, 10));
    setFormTahunAngkatan(String(new Date().getFullYear()));
    setFormAsalAlumni('IAI STIBA Makassar');
    setFormKategoriWilayah('Reguler');
    setFormLinkSkDrive('');
    setFormRecordHistory(true);
  };

  const openEditModal = (u: UserAccount) => {
    setPlacementModalMode('edit');
    setEditingOriginalId(u.id);
    setEditingBaseUser(u);
    setFormIdDai(u.id);
    setFormNama(u.namaLengkap);
    setFormGender(u.gender);
    setFormRoles(u.roles?.length ? [...u.roles] : [u.role]);
    setFormWa(u.whatsapp || '');
    setFormEmail(u.email || '');
    setFormStatus(isStatusAktif(u.statusKeaktifan) ? 'Aktif' : 'Tidak Aktif');
    setFormUnit(u.unitPenempatan || 'DPD');

    // Hydrate WilayahSelection cleanly from Kode Wilayah Master JSON
    let resolved: WilayahSelection = {
      pulau: u.pulauPenempatan || '',
      provinsi: u.provinsiPenempatan || '',
      kabupaten: u.kabupatenPenempatan || '',
      kecamatan: u.kecamatanPenempatan || '',
      kelurahan: u.kelurahanPenempatan || '',
    };
    if (wilayahMaster) {
      const byCode = wilayahService.findByWilayahCode(wilayahMaster, u.idWilayah);
      const byKab = !byCode.kabId
        ? wilayahService.findKabupatenByName(wilayahMaster, u.kabupatenPenempatan, u.provinsiPenempatan)
        : undefined;
      const byProv = !byCode.provId && !byKab
        ? wilayahService.findProvinsiByName(wilayahMaster, u.provinsiPenempatan)
        : undefined;

      if (byCode.kabId) {
        resolved = {
          ...resolved,
          pulauId: byCode.pulauId,
          pulau: byCode.pulau || resolved.pulau,
          provId: byCode.provId,
          provinsi: byCode.provinsi || resolved.provinsi,
          kabId: byCode.kabId,
          kabupaten: byCode.kabupaten || resolved.kabupaten,
        };
      } else if (byKab) {
        resolved = {
          ...resolved,
          pulauId: byKab.pulauId,
          pulau: byKab.pulau,
          provId: byKab.provId,
          provinsi: byKab.prov,
          kabId: byKab.id,
          kabupaten: byKab.nama,
        };
      } else if (byCode.provId || byProv) {
        const pId = byCode.provId || byProv?.id;
        resolved = {
          ...resolved,
          pulauId: byCode.pulauId || byProv?.pulauId,
          pulau: byCode.pulau || byProv?.pulau || resolved.pulau,
          provId: pId,
          provinsi: byCode.provinsi || byProv?.nama || resolved.provinsi,
          kabId: '',
          kabupaten: '',
        };
      }
    }

    setFormWilayah(resolved);
    setFormSkPenempatan(u.skPenempatan || u.nomorSK || '');
    setFormNomorSk(u.nomorSK || '');
    setFormTanggalMutasi(u.tanggalMutasi || u.tanggalSK || new Date().toISOString().slice(0, 10));
    setFormTahunAngkatan(u.tahunAngkatan || u.profil?.tahunTugasMulai || '');
    setFormAsalAlumni(u.asalAlumni || u.profil?.almamater || '');
    setFormKategoriWilayah(u.kategoriWilayah || 'Reguler');
    setFormLinkSkDrive(u.linkSKDrive || '');
    setFormRecordHistory(true);
  };

  const handleSubmitPlacement = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = formIdDai.trim();
    const cleanNama = formNama.trim();
    if (!cleanId || !cleanNama) {
      onToast('ID Dai dan Nama Lengkap wajib diisi.');
      return;
    }
    if (!formUnit || !computedIds.idPenempatan) {
      onToast('Pastikan Unit dan Wilayah (Kode Wilayah resmi) telah dipilih dengan benar.');
      return;
    }
    if (
      placementModalMode === 'create' &&
      allUsers.some((u) => u.id.toLowerCase() === cleanId.toLowerCase())
    ) {
      onToast(`ID Dai ${cleanId} sudah terdaftar. Gunakan ID lain.`);
      return;
    }

    setSavingPlacement(true);
    try {
      const normalizedRoles: AuthRole[] =
        formRoles.length > 0
          ? formRoles
          : [formGender === 'P' ? 'daiyah' : 'dai'];
      const primaryRole: AuthRole = normalizedRoles[0];
      const finalKab = formUnit === 'DPW' ? '' : formWilayah.kabupaten;

      const userPayload: UserAccount = {
        ...(editingBaseUser || {
          akunTerverifikasi: true,
          passwordUpdatedAt: new Date().toISOString().slice(0, 10),
          profil: {
            tempatLahir: '',
            tanggalLahir: '',
            nik: '',
            statusPernikahan: 'Menikah',
            jumlahTanggungan: 0,
            pendidikanTerakhir: '',
            almamater: formAsalAlumni.trim(),
            tahunTugasMulai: formTahunAngkatan.trim(),
            alamatDomisili: finalKab || formWilayah.provinsi,
            kompetensiDakwah: '',
            kontakDaruratNama: '',
            kontakDaruratWa: '',
          },
        }),
        id: cleanId,
        namaLengkap: cleanNama,
        gender: formGender,
        role: primaryRole,
        roles: normalizedRoles,
        whatsapp: normalizeWhatsApp(formWa),
        email:
          formEmail.trim() ||
          editingBaseUser?.email ||
          `${cleanId.toLowerCase()}@sapadai.wahdah.or.id`,
        statusKeaktifan: formStatus,
        nomorSK: formNomorSk.trim() || formSkPenempatan.trim(),
        tanggalSK: formTanggalMutasi,
        idPenempatan: computedIds.idPenempatan,
        unitPenempatan: formUnit,
        idWilayah: computedIds.idWilayah,
        pulauPenempatan: formWilayah.pulau,
        provinsiPenempatan: formWilayah.provinsi,
        kabupatenPenempatan: finalKab,
        kecamatanPenempatan: formWilayah.kecamatan || '',
        kelurahanPenempatan: formWilayah.kelurahan || '',
        skPenempatan: formSkPenempatan.trim(),
        tanggalMutasi: formTanggalMutasi,
        tahunAngkatan: formTahunAngkatan.trim(),
        asalAlumni: formAsalAlumni.trim(),
        kategoriWilayah: formKategoriWilayah,
        linkSKDrive: formLinkSkDrive.trim(),
        profil: {
          ...(editingBaseUser?.profil || {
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
          }),
          almamater: formAsalAlumni.trim() || editingBaseUser?.profil?.almamater || '',
          tahunTugasMulai: formTahunAngkatan.trim() || editingBaseUser?.profil?.tahunTugasMulai || '',
        },
      };

      await onSavePlacement({
        user: userPayload,
        previousId: editingOriginalId,
        recordHistory: formRecordHistory,
      });

      setPlacementModalMode(null);
      onToast(
        placementModalMode === 'create'
          ? `${formGender === 'P' ? 'Daiyah' : 'Dai'} baru ${cleanNama} (${cleanId}) berhasil ditambahkan.`
          : `Data penempatan & keaktifan ${cleanNama} (${cleanId}) berhasil diperbarui${formRecordHistory ? ' dan dicatat ke Riwayat' : ''}.`
      );
    } finally {
      setSavingPlacement(false);
    }
  };

  // Import CSV / XLSX Penempatan (compatible directly with user's "10 - PENEMPATAN DAI - Penempatan.csv")
  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: '',
        raw: false,
      });

      const importedUsers: UserAccount[] = [];
      for (const row of rawRows) {
        const getVal = (...keys: string[]) => {
          for (const k of keys) {
            const matchKey = Object.keys(row).find(
              (rk) => rk.trim().toLowerCase() === k.toLowerCase()
            );
            if (matchKey && String(row[matchKey] || '').trim()) {
              return String(row[matchKey]).trim();
            }
          }
          return '';
        };

        const idDai = getVal('ID_Dai', 'ID Dai', 'id');
        const nama = getVal('Nama', 'Nama Lengkap', 'namaLengkap');
        if (!idDai || !nama) continue;

        const rawGender = getVal('Gender', 'JK', 'Jenis Kelamin').toUpperCase();
        const gender: GenderCode =
          rawGender === 'P' || rawGender === 'PEREMPUAN' || rawGender === 'AKHWAT' || rawGender === 'DAIYAH'
            ? 'P'
            : rawGender === 'L' || rawGender === 'LAKI-LAKI' || rawGender === 'IKHWAN' || rawGender === 'DAI'
              ? 'L'
              : importGenderDefault;

        const statusRaw = getVal('Status', 'Status Keaktifan', 'statusKeaktifan');
        const status: KeaktifanStatus =
          statusRaw.toLowerCase() === 'tidak aktif' || statusRaw.toLowerCase() === 'nonaktif'
            ? 'Tidak Aktif'
            : 'Aktif';

        const idPenempatan = getVal('ID_Penempatan', 'ID Penempatan');
        const unit = getVal('Unit', 'Unit Penempatan') || 'DPD';
        const idWilayah = getVal('ID_Wilayah', 'ID Wilayah');
        let pulau = getVal('Pulau');
        let provinsi = getVal('Provinsi');
        let kabupaten = getVal('Kabupaten');
        const kecamatan = getVal('Kecamatan');
        const kelurahan = getVal('Kelurahan');

        // Auto-enrich from official Kode Wilayah JSON if code/name matches
        if (wilayahMaster && (!pulau || !provinsi)) {
          const matched = wilayahService.findByWilayahCode(wilayahMaster, idWilayah);
          if (matched.pulau && !pulau) pulau = matched.pulau;
          if (matched.provinsi && !provinsi) provinsi = matched.provinsi;
          if (matched.kabupaten && !kabupaten) kabupaten = matched.kabupaten;
        }

        const skPenempatan = getVal('SK_Penempatan', 'SK Penempatan');
        const tanggalMutasi = getVal('TanggalMutasi', 'Tanggal Mutasi', 'Tanggal SK');
        const lastUpdate = getVal('LastUpdate', 'Last Update');
        const wa = normalizeWhatsApp(getVal('WA', 'WhatsApp', 'No WA', 'Nomor WA'));
        const email = getVal('Email');

        // Extra trailing unnamed columns from CSV (e.g. Tahun Angkatan & Asal Alumni)
        const extraKeys = Object.keys(row).filter((k) => k.startsWith('__EMPTY'));
        let tahunAngkatan = getVal('TahunAngkatan', 'Angkatan', 'Tahun');
        let asalAlumni = getVal('AsalAlumni', 'Almamater', 'Asal');
        for (const ek of extraKeys) {
          const v = String(row[ek] || '').trim();
          if (!v || v === '#REF!' || v === '#N/A') continue;
          if (/^(19|20)\d{2}$/.test(v) && !tahunAngkatan) tahunAngkatan = v;
          else if (!asalAlumni && v.length > 3 && !['DPD', 'DPW', 'Calon DPD'].includes(v)) {
            asalAlumni = v;
          }
        }

        const defaultRole: AuthRole = gender === 'P' ? 'daiyah' : 'dai';
        importedUsers.push({
          id: idDai,
          namaLengkap: nama,
          role: defaultRole,
          roles: [defaultRole],
          gender,
          whatsapp: wa,
          email: email || `${idDai.toLowerCase()}@sapadai.wahdah.or.id`,
          statusKeaktifan: status,
          akunTerverifikasi: true,
          passwordUpdatedAt: new Date().toISOString().slice(0, 10),
          nomorSK: skPenempatan || '-',
          tanggalSK: tanggalMutasi || '',
          idPenempatan,
          unitPenempatan: unit,
          idWilayah,
          pulauPenempatan: pulau,
          provinsiPenempatan: provinsi,
          kabupatenPenempatan: kabupaten,
          kecamatanPenempatan: kecamatan,
          kelurahanPenempatan: kelurahan,
          skPenempatan,
          tanggalMutasi,
          lastUpdatePenempatan: lastUpdate,
          tahunAngkatan,
          asalAlumni,
          kategoriWilayah: 'Reguler',
          profil: {
            tempatLahir: '',
            tanggalLahir: '',
            nik: '',
            statusPernikahan: 'Menikah',
            jumlahTanggungan: 0,
            pendidikanTerakhir: '',
            almamater: asalAlumni,
            tahunTugasMulai: tahunAngkatan,
            alamatDomisili: [kabupaten, provinsi].filter(Boolean).join(', '),
            kompetensiDakwah: '',
            kontakDaruratNama: '',
            kontakDaruratWa: '',
          },
        });
      }

      if (importedUsers.length === 0) {
        onToast('Tidak ditemukan baris valid (pastikan ada kolom ID_Dai dan Nama).');
      } else {
        const res = await onBatchImportPlacements(importedUsers);
        setShowImportModal(false);
        onToast(
          `Import selesai: ${res.added} data baru ditambahkan, ${res.updated} data diperbarui (Total ${importedUsers.length} baris diproses).`
        );
      }
    } catch (err) {
      onToast(`Gagal membaca file CSV/Excel: ${String((err as Error)?.message || err)}`);
    } finally {
      setImportingBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Export Excel (.xlsx)
  const handleExportExcel = () => {
    if (filteredRows.length === 0) {
      onToast('Tidak ada data untuk diekspor.');
      return;
    }
    const rowsToExport = filteredRows.map((d, idx) => ({
      No: idx + 1,
      ID_Dai: d.id,
      Nama: d.namaLengkap,
      Gender: d.gender === 'P' ? 'Daiyah (P)' : 'Dai (L)',
      Status: d.statusKeaktifan,
      ID_Penempatan: d.idPenempatan || '',
      Unit: d.unitPenempatan || '',
      ID_Wilayah: d.idWilayah || '',
      Pulau: d.pulauPenempatan || '',
      Provinsi: d.provinsiPenempatan || '',
      Kabupaten: d.kabupatenPenempatan || '',
      Kecamatan: d.kecamatanPenempatan || '',
      Kelurahan: d.kelurahanPenempatan || '',
      SK_Penempatan: d.skPenempatan || d.nomorSK || '',
      TanggalMutasi: d.tanggalMutasi || d.tanggalSK || '',
      LastUpdate: d.lastUpdatePenempatan || '',
      WA: d.whatsapp || '',
      TahunAngkatan: d.tahunAngkatan || '',
      AsalAlumni: d.asalAlumni || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rowsToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Penempatan');
    XLSX.writeFile(wb, `SAPADAI_Penempatan_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onToast(`Berhasil mengekspor ${filteredRows.length} data penempatan ke Excel.`);
  };

  // Multi-role save (Super Admin)
  const openMultiRoleEditor = (u: UserAccount) => {
    setEditingRolesUser(u);
    setSelectedRoles(u.roles?.length ? [...u.roles] : [u.role]);
  };

  const handleSaveMultiRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRolesUser || selectedRoles.length === 0) return;
    await onSaveUser({
      ...editingRolesUser,
      role: selectedRoles[0],
      roles: selectedRoles,
    });
    setEditingRolesUser(null);
    onToast(`Multi-role akun ${editingRolesUser.id} berhasil diperbarui (${selectedRoles.length} peran).`);
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitKode.trim() || !newUnitNama.trim()) return;
    await onSaveUnit({ kode: newUnitKode.trim(), unit: newUnitNama.trim() });
    setNewUnitKode('');
    setNewUnitNama('');
    onToast(`Unit "${newUnitNama.trim()}" (Kode ${newUnitKode.trim()}) disimpan.`);
  };

  // ============================================================================
  // VIEW 1: PERSONAL READ-ONLY VIEW FOR DAI / DAIYAH
  // ============================================================================
  if (isDaiSelf) {
    const myHistory = placementHistory
      .filter((h) => h.idDai === currentUser.id)
      .sort((a, b) => (a.tanggalMutasi < b.tanggalMutasi ? 1 : -1));

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Penempatan, Status & Riwayat SK Saya
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Data penempatan resmi Anda sesuai database Lajnah Dai Pusat (hanya baca — perubahan diatur oleh Super Admin).
          </p>
        </div>

        {/* Personal Placement Summary Card */}
        <div className="surface-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-3.5">
              <SyariAvatar name={currentUser.namaLengkap} gender={currentUser.gender} size="lg" />
              <div>
                <h2 className="text-lg font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {currentUser.namaLengkap}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  <span className="font-mono-code font-semibold" style={{ color: 'var(--accent-primary)' }}>
                    {currentUser.id}
                  </span>
                  <span>·</span>
                  <span>{currentUser.gender === 'P' ? 'Daiyah Utusan' : 'Dai Utusan'}</span>
                  <span>·</span>
                  <StatusText status={currentUser.statusKeaktifan} />
                </div>
              </div>
            </div>
            {currentUser.linkSKDrive && (
              <a
                href={currentUser.linkSKDrive}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap self-start sm:self-center"
              >
                <FileBadge className="h-4 w-4" />
                <span>Buka File SK</span>
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="surface-muted p-3.5 space-y-1">
              <div style={{ color: 'var(--text-muted)' }}>Unit Penempatan</div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {currentUser.unitPenempatan || '-'}
              </div>
              <div className="font-mono-code text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                ID Penempatan: {currentUser.idPenempatan || '-'}
              </div>
            </div>
            <div className="surface-muted p-3.5 space-y-1">
              <div style={{ color: 'var(--text-muted)' }}>Wilayah Tugas</div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {currentUser.kabupatenPenempatan || currentUser.provinsiPenempatan || '-'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {[currentUser.provinsiPenempatan, currentUser.pulauPenempatan].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="surface-muted p-3.5 space-y-1">
              <div style={{ color: 'var(--text-muted)' }}>Kode Wilayah Resmi</div>
              <div className="font-mono-code text-sm font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {currentUser.idWilayah || '-'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {[currentUser.kecamatanPenempatan, currentUser.kelurahanPenempatan].filter(Boolean).join(', ') || currentUser.kategoriWilayah}
              </div>
            </div>
            <div className="surface-muted p-3.5 space-y-1">
              <div style={{ color: 'var(--text-muted)' }}>Tanggal SK / Mutasi</div>
              <div className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatDateId(currentUser.tanggalMutasi || currentUser.tanggalSK)}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Update: {currentUser.lastUpdatePenempatan || '-'}
              </div>
            </div>
          </div>

          <div className="pt-2">
            <div className="text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              Teks SK Penempatan Saat Ini
            </div>
            <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {currentUser.skPenempatan || currentUser.nomorSK || '-'}
            </div>
          </div>
        </div>

        {/* Personal History Table */}
        <div className="surface-card overflow-hidden">
          <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Riwayat SK & Mutasi Penempatan ({myHistory.length})
              </h3>
            </div>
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
                  <th className="py-3 px-5 font-semibold">Tanggal SK</th>
                  <th className="py-3 px-4 font-semibold">SK Penempatan</th>
                  <th className="py-3 px-4 font-semibold">Unit & Lokasi</th>
                  <th className="py-3 px-5 font-semibold">Kode Penempatan</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {myHistory.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                      Belum ada catatan riwayat mutasi tambahan.
                    </td>
                  </tr>
                ) : (
                  myHistory.map((h, idx) => (
                    <tr key={h.idRiwayat}>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="font-semibold tabular-nums" style={{ color: idx === 0 ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                          {formatDateId(h.tanggalMutasi)}
                        </div>
                        {idx === 0 && (
                          <div className="text-[11px] font-semibold" style={{ color: 'var(--status-success)' }}>
                            SK Saat Ini
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-medium" style={{ color: 'var(--text-primary)' }}>
                        {h.skPenempatan}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {h.unit} · {h.kabupaten || h.provinsi || '-'}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {[h.pulau, h.provinsi, h.kecamatan, h.kelurahan].filter(Boolean).join(' / ')}
                        </div>
                      </td>
                      <td className="py-3.5 px-5 font-mono-code tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {h.idPenempatan || h.idWilayah || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: SUPER ADMIN (FULL CRUD) & ADMIN / ADMIN MUSLIMAH (READ-ONLY)
  // ============================================================================
  const riwayatModalList = useMemo(() => {
    if (!riwayatTarget) return [];
    return placementHistory
      .filter((h) => h.idDai === riwayatTarget.id)
      .sort((a, b) => (a.tanggalMutasi < b.tanggalMutasi ? 1 : -1));
  }, [placementHistory, riwayatTarget]);

  const roleHeaderTitle = isSuperAdmin
    ? 'Pengaturan Dai, Daiyah & Penempatan'
    : role === 'admin_muslimah'
      ? 'Daftar Daiyah & Penempatan Wilayah'
      : 'Daftar Dai & Penempatan Wilayah';

  const roleHeaderDesc = isSuperAdmin
    ? 'Kelola ID Dai/Daiyah, tambah & edit data, mutasi penempatan berbasis Kode Wilayah resmi, status keaktifan, serta hak akses multi-role.'
    : role === 'admin_muslimah'
      ? 'Tampilan baca daftar lengkap Daiyah Utusan, sebaran wilayah, rekapitulasi, dan riwayat SK (perubahan data diatur oleh Super Admin).'
      : 'Tampilan baca daftar lengkap Dai Utusan (Ikhwan), sebaran wilayah, rekapitulasi, dan riwayat SK (perubahan data diatur oleh Super Admin).';

  return (
    <div className="space-y-6">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {roleHeaderTitle}
          </h1>
          <p className="mt-1 text-sm max-w-3xl" style={{ color: 'var(--text-secondary)' }}>
            {roleHeaderDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setRekapSort({ key: 'originalIndex', asc: true });
              setShowRekapModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            <BarChart3 className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <span>Rekapitulasi</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
            title="Unduh Excel (.xlsx)"
          >
            <FileSpreadsheet className="h-4 w-4" style={{ color: 'var(--status-success)' }} />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerCleanPrint(
                roleHeaderTitle,
                `SAPADAI Wahdah Islamiyah · ${ROLE_LABELS[role]}`,
                filteredRows
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
            title="Cetak / Simpan PDF"
          >
            <Printer className="h-4 w-4" style={{ color: 'var(--status-danger)' }} />
            <span>PDF</span>
          </button>

          {isSuperAdmin && (
            <>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <Upload className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <span>Import CSV/Excel</span>
              </button>

              <button
                type="button"
                onClick={openCreateModal}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4" />
                <span>Tambah Dai / Daiyah</span>
              </button>
            </>
          )}
        </div>
      </div>

      {wilayahError && (
        <div
          className="surface-card p-3.5 text-xs flex items-center justify-between gap-3"
          style={{ color: 'var(--status-danger)' }}
        >
          <span>Peringatan Kode Wilayah JSON: {wilayahError}</span>
        </div>
      )}

      {/* Summary KPI Strip (4 columns, tabular-nums, clean flat elevation) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Total {role === 'admin_muslimah' ? 'Daiyah' : isSuperAdmin ? 'Dai & Daiyah' : 'Dai'}
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {metrics.total.toLocaleString('id-ID')}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Terfilter: {filteredRows.length.toLocaleString('id-ID')} data
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Status Aktif
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--status-success)' }}>
            {metrics.aktif.toLocaleString('id-ID')}
          </div>
          <div className="mt-1 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {metrics.total > 0 ? Math.round((metrics.aktif / metrics.total) * 100) : 0}% dari total
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Tidak Aktif / Nonaktif
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--status-danger)' }}>
            {metrics.nonAktif.toLocaleString('id-ID')}
          </div>
          <div className="mt-1 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {metrics.total > 0 ? Math.round((metrics.nonAktif / metrics.total) * 100) : 0}% dari total
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Sebaran Provinsi
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {metrics.provCount.toLocaleString('id-ID')}
          </div>
          <div className="mt-1 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Basis {wilayahMaster ? `${wilayahMaster.counts.provinsi} prov · ${wilayahMaster.counts.kabupaten} kab` : 'Kode Wilayah JSON'}
          </div>
        </div>
      </div>

      {/* Super Admin Sub-Navigation Tabs */}
      {isSuperAdmin && (
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('penempatan')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
            style={{
              backgroundColor: activeTab === 'penempatan' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Daftar Dai & Penempatan ({baseDaiList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('multi_role')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
            style={{
              backgroundColor: activeTab === 'multi_role' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Hak Akses Multi-Role ({allUsers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('units')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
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

      {/* TAB 1: DAFTAR DAI & PENEMPATAN */}
      {activeTab === 'penempatan' && (
        <div className="space-y-4">
          {/* Search & Cascading Wilayah Filter Bar */}
          <div className="surface-card p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Cari Nama, ID Dai, Kabupaten, SK, atau WA
                </label>
                <div className="relative">
                  <Search
                    className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ketik nama, SDI..., kota, atau SK..."
                    className="input-field w-full pl-8 pr-3 py-2 text-xs"
                  />
                </div>
              </div>

              {isSuperAdmin && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    Kategori
                  </label>
                  <select
                    value={filterGender}
                    onChange={(e) => setFilterGender(e.target.value as 'ALL' | 'L' | 'P')}
                    className="input-field w-full px-3 py-2 text-xs"
                  >
                    <option value="ALL">Semua (Dai & Daiyah)</option>
                    <option value="L">Dai (Laki-laki)</option>
                    <option value="P">Daiyah (Perempuan)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Status Keaktifan
                </label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="input-field w-full px-3 py-2 text-xs"
                >
                  <option value="">Semua Status</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Tidak Aktif">Tidak Aktif</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Pulau
                </label>
                <SearchableSelect
                  value={filterPulau}
                  onChange={(val) => {
                    setFilterPulau(val);
                    setFilterProvinsi('');
                  }}
                  options={pulauOptions}
                  placeholder="Semua Pulau"
                  loading={!wilayahMaster}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Provinsi
                </label>
                <SearchableSelect
                  value={filterProvinsi}
                  onChange={setFilterProvinsi}
                  options={provinsiFilterOptions}
                  placeholder="Semua Provinsi"
                  loading={!wilayahMaster}
                />
              </div>

              {!isSuperAdmin && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    Unit
                  </label>
                  <SearchableSelect
                    value={filterUnit}
                    onChange={setFilterUnit}
                    options={unitOptions}
                    placeholder="Semua Unit"
                  />
                </div>
              )}
            </div>

            {/* Extra Unit filter row for Super Admin + Quick Reset */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {isSuperAdmin ? (
                <div className="w-full sm:w-64">
                  <SearchableSelect
                    value={filterUnit}
                    onChange={setFilterUnit}
                    options={unitOptions}
                    placeholder="Filter Unit Penempatan (Semua)"
                  />
                </div>
              ) : (
                <div />
              )}

              {(searchQuery || filterStatus || filterPulau || filterProvinsi || filterUnit || filterGender !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterStatus('');
                    setFilterPulau('');
                    setFilterProvinsi('');
                    setFilterUnit('');
                    setFilterGender('ALL');
                  }}
                  className="text-xs font-semibold underline cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Reset semua filter
                </button>
              )}
            </div>
          </div>

          {/* Main Data Table */}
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
                    <th className="py-3 px-4 font-semibold text-center w-12">No</th>
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSort('namaLengkap')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                      >
                        <span>Nama, ID Dai & Status</span>
                        <ArrowDownUp className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSort('unitPenempatan')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                      >
                        <span>Unit & Kode</span>
                        <ArrowDownUp className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSort('provinsiPenempatan')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                      >
                        <span>Pulau & Provinsi</span>
                        <ArrowDownUp className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSort('kabupatenPenempatan')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                      >
                        <span>Kabupaten / Kota</span>
                        <ArrowDownUp className="h-3 w-3 opacity-60" />
                      </button>
                    </th>
                    <th className="py-3 px-4 font-semibold">SK Penempatan & Riwayat</th>
                    <th className="py-3 px-4 font-semibold text-right">
                      {isSuperAdmin ? 'Aksi' : 'Riwayat'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada data yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((u, i) => {
                      const rowNum = (currentPage - 1) * ROWS_PER_PAGE + i + 1;
                      const rCount = historyCountMap[u.id] || 0;
                      const aktif = isStatusAktif(u.statusKeaktifan);

                      return (
                        <tr key={u.id} className="hover:opacity-95 transition-opacity">
                          <td
                            className="py-3.5 px-4 text-center font-mono-code tabular-nums"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {rowNum}
                          </td>
                          <td className="py-3.5 px-4 min-w-[230px]">
                            <div className="flex items-start gap-2.5">
                              <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                              <div className="min-w-0">
                                <div className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {u.namaLengkap}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] mt-0.5">
                                  <span className="font-mono-code" style={{ color: 'var(--text-muted)' }}>
                                    {u.id}
                                  </span>
                                  <span style={{ color: 'var(--text-muted)' }}>·</span>
                                  <span
                                    className="inline-flex items-center gap-1 font-semibold"
                                    style={{ color: aktif ? 'var(--status-success)' : 'var(--status-danger)' }}
                                  >
                                    {aktif ? (
                                      <CheckCircle2 className="h-3 w-3" />
                                    ) : (
                                      <XCircle className="h-3 w-3" />
                                    )}
                                    <span>{u.statusKeaktifan}</span>
                                  </span>
                                  {isSuperAdmin && (
                                    <>
                                      <span style={{ color: 'var(--text-muted)' }}>·</span>
                                      <span style={{ color: 'var(--text-muted)' }}>
                                        {u.gender === 'P' ? 'Daiyah' : 'Dai'}
                                      </span>
                                    </>
                                  )}
                                </div>
                                {u.whatsapp && (
                                  <div className="font-mono-code text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                    {formatWhatsAppDisplay(u.whatsapp)}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {u.unitPenempatan || '-'}
                            </div>
                            <div className="font-mono-code text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {u.idPenempatan || u.idWilayah || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {u.provinsiPenempatan || '-'}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {u.pulauPenempatan || '-'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                              {u.kabupatenPenempatan || '-'}
                            </div>
                            {(u.kecamatanPenempatan || u.kelurahanPenempatan) && (
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {[u.kecamatanPenempatan, u.kelurahanPenempatan].filter(Boolean).join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 max-w-[280px]">
                            <div className="font-medium leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {u.skPenempatan || u.nomorSK || '-'}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                              {u.tanggalMutasi && (
                                <span className="tabular-nums">Tgl: {formatDateId(u.tanggalMutasi)}</span>
                              )}
                              {rCount > 0 && (
                                <>
                                  {u.tanggalMutasi && <span>·</span>}
                                  <button
                                    type="button"
                                    onClick={() => setRiwayatTarget({ id: u.id, nama: u.namaLengkap })}
                                    className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
                                    style={{ color: 'var(--accent-primary)' }}
                                  >
                                    <Clock className="h-3 w-3" />
                                    <span>{rCount} riwayat</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setRiwayatTarget({ id: u.id, nama: u.namaLengkap })}
                                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                                title="Lihat Riwayat Mutasi SK"
                              >
                                <History className="h-3.5 w-3.5" />
                                {!isSuperAdmin && <span>Riwayat</span>}
                              </button>
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(u)}
                                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                                  style={{
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--accent-primary)',
                                  }}
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  <span>Atur</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div
              className="px-4 py-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {filteredRows.length === 0
                  ? 'Menampilkan 0 data'
                  : `Menampilkan ${((currentPage - 1) * ROWS_PER_PAGE + 1).toLocaleString('id-ID')} - ${Math.min(
                      currentPage * ROWS_PER_PAGE,
                      filteredRows.length
                    ).toLocaleString('id-ID')} dari ${filteredRows.length.toLocaleString('id-ID')} data`}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-40 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    aria-label="Halaman sebelumnya"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-3 font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    Hal {currentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border disabled:opacity-40 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    aria-label="Halaman berikutnya"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-ROLE ACCESS MANAGEMENT (SUPER ADMIN ONLY) */}
      {isSuperAdmin && activeTab === 'multi_role' && (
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
                  <th className="py-3 px-5 font-semibold">Akun & ID</th>
                  <th className="py-3 px-4 font-semibold">Daftar Peran Dimiliki (Multi-Role)</th>
                  <th className="py-3 px-4 font-semibold">WhatsApp</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-5 font-semibold text-right">Atur Multi-Role</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {allUsers.slice(0, 100).map((u) => {
                  const list = u.roles?.length ? u.roles : [u.role];
                  return (
                    <tr key={u.id}>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                          <div>
                            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {u.namaLengkap}
                            </div>
                            <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {u.id} · {u.gender === 'P' ? 'Perempuan' : 'Laki-laki'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {list.map((r) => ROLE_LABELS[r]).join(' · ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                        {formatWhatsAppDisplay(u.whatsapp)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusText status={u.statusKeaktifan} />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openMultiRoleEditor(u)}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Atur Peran</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {allUsers.length > 100 && (
            <div className="px-5 py-3 text-xs border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
              Menampilkan 100 akun teratas. Untuk mengubah peran Dai tertentu, gunakan pencarian pada tab Daftar Dai & Penempatan lalu klik &quot;Atur&quot;.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MASTER UNIT PENEMPATAN (SUPER ADMIN ONLY) */}
      {isSuperAdmin && activeTab === 'units' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddUnit} className="surface-card p-5 space-y-4 text-xs self-start">
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Tambah / Perbarui Unit Penempatan
              </h3>
              <p className="mt-1" style={{ color: 'var(--text-muted)' }}>
                Kode 3 digit digunakan sebagai awalan otomatis <span className="font-mono-code">ID_Penempatan</span> (contoh: 103 untuk DPD, 102 untuk DPW).
              </p>
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Kode Unit (3 Digit)
              </label>
              <input
                type="text"
                required
                value={newUnitKode}
                onChange={(e) => setNewUnitKode(e.target.value)}
                placeholder="Contoh: 195"
                className="input-field w-full px-3 py-2 font-mono-code"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Unit
              </label>
              <input
                type="text"
                required
                value={newUnitNama}
                onChange={(e) => setNewUnitNama(e.target.value)}
                placeholder="Contoh: Lajnah Dai"
                className="input-field w-full px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="btn-primary w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Simpan Unit</span>
            </button>
          </form>

          <div className="lg:col-span-2 surface-card overflow-hidden">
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
                    <th className="py-3 px-5 font-semibold w-28">Kode</th>
                    <th className="py-3 px-4 font-semibold">Nama Unit (Sheet Unit)</th>
                    <th className="py-3 px-5 font-semibold text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {unitList.map((u, idx) => (
                    <tr key={`${u.kode}-${u.unit}-${idx}`}>
                      <td className="py-3 px-5 font-mono-code font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                        {u.kode}
                      </td>
                      <td className="py-3 px-4 font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {u.unit}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteUnit(u.unit);
                            onToast(`Unit "${u.unit}" dihapus.`);
                          }}
                          className="inline-flex items-center justify-center p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                          style={{ color: 'var(--status-danger)' }}
                          title="Hapus Unit"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: TAMBAH / EDIT & MUTASI DAI / DAIYAH (SUPER ADMIN ONLY)
         ===================================================================== */}
      <AnimatePresence>
        {isSuperAdmin && placementModalMode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: SMOOTH_EASE }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs overflow-y-auto"
          >
            <motion.form
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              onSubmit={handleSubmitPlacement}
              className="surface-card w-full max-w-2xl p-6 my-6 space-y-5 text-xs"
            >
              <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <h3 className="text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    {placementModalMode === 'create'
                      ? 'Tambah Dai / Daiyah & Penempatan Baru'
                      : 'Pengaturan & Mutasi Penempatan Dai / Daiyah'}
                  </h3>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Semua pilihan wilayah menggunakan database Kode Wilayah resmi (JSON).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlacementModalMode(null)}
                  className="p-1 rounded-lg cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Identitas & Status Keaktifan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    ID Dai / Daiyah *
                  </label>
                  <input
                    type="text"
                    required
                    value={formIdDai}
                    onChange={(e) => setFormIdDai(e.target.value)}
                    placeholder="Contoh: SDI140420260912"
                    className="input-field w-full px-3 py-2 font-mono-code"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Kategori (Gender) *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['L', 'P'] as GenderCode[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setFormGender(g);
                          if (placementModalMode === 'create') {
                            setFormIdDai(generateSdiId(allUsers, g));
                            setFormRoles([g === 'P' ? 'daiyah' : 'dai']);
                          }
                        }}
                        className="rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          borderColor: formGender === g ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: formGender === g ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                          color: formGender === g ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {g === 'L' ? 'Dai (Laki-laki)' : 'Daiyah (Perempuan)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={formNama}
                    onChange={(e) => setFormNama(e.target.value)}
                    placeholder="Nama lengkap Dai / Daiyah"
                    className="input-field w-full px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Status Keaktifan *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['Aktif', 'Tidak Aktif'] as KeaktifanStatus[]).map((st) => {
                      const active = formStatus === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setFormStatus(st)}
                          className="rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors"
                          style={{
                            borderColor: active
                              ? st === 'Aktif'
                                ? 'var(--status-success)'
                                : 'var(--status-danger)'
                              : 'var(--border-subtle)',
                            backgroundColor: active ? 'var(--bg-surface)' : 'var(--bg-surface-muted)',
                            color:
                              st === 'Aktif' ? 'var(--status-success)' : 'var(--status-danger)',
                          }}
                        >
                          {st}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Nomor WhatsApp (otomatis 628...)
                  </label>
                  <input
                    type="text"
                    value={formWa}
                    onChange={(e) => setFormWa(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="input-field w-full px-3 py-2 font-mono-code"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Tahun Angkatan / Mulai Tugas
                  </label>
                  <input
                    type="text"
                    value={formTahunAngkatan}
                    onChange={(e) => setFormTahunAngkatan(e.target.value)}
                    placeholder="2026"
                    className="input-field w-full px-3 py-2 font-mono-code"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Asal / Almamater
                  </label>
                  <input
                    type="text"
                    value={formAsalAlumni}
                    onChange={(e) => setFormAsalAlumni(e.target.value)}
                    placeholder="IAI STIBA Makassar / Sekolah Dai Pusat"
                    className="input-field w-full px-3 py-2"
                  />
                </div>
              </div>

              {/* Lokasi & SK Penempatan (Kode Wilayah JSON) */}
              <div className="pt-3 border-t space-y-3.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                  Penempatan Wilayah & SK
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Tanggal SK / Mutasi *
                    </label>
                    <input
                      type="date"
                      required
                      value={formTanggalMutasi}
                      onChange={(e) => setFormTanggalMutasi(e.target.value)}
                      className="input-field w-full px-3 py-2"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Teks SK Penempatan *
                    </label>
                    <input
                      type="text"
                      required
                      value={formSkPenempatan}
                      onChange={(e) => setFormSkPenempatan(e.target.value)}
                      placeholder="Contoh: Dewan Pimpinan Daerah Wahdah Islamiyah Kab. Merauke, Papua Selatan"
                      className="input-field w-full px-3 py-2"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Pilih Unit Penempatan *
                  </label>
                  <SearchableSelect
                    value={formUnit}
                    onChange={(val) => {
                      setFormUnit(val);
                      if (val === 'DPW') {
                        setFormWilayah((prev) => ({
                          ...prev,
                          kabId: '',
                          kabupaten: '',
                          kecId: '',
                          kecamatan: '',
                          kelId: '',
                          kelurahan: '',
                        }));
                      }
                    }}
                    options={unitOptions}
                    placeholder="Pilih Unit..."
                    clearable={false}
                  />
                </div>

                <WilayahPicker
                  master={wilayahMaster}
                  value={formWilayah}
                  onChange={setFormWilayah}
                  mode="unit_placement"
                  unitName={formUnit}
                  showDetailLevels
                />

                {/* Live Computed ID_Penempatan & ID_Wilayah Preview */}
                <div
                  className="surface-muted p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
                >
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>ID Penempatan: </span>
                    <span className="font-mono-code font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                      {computedIds.idPenempatan || '-'}
                    </span>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>ID Wilayah: </span>
                    <span className="font-mono-code font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {computedIds.idWilayah || '-'}
                    </span>
                  </div>
                </div>

                {/* Multi-role selection inside create/edit for Super Admin */}
                <div className="surface-muted p-3 space-y-2">
                  <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Hak Akses Multi-Role untuk ID ini
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {ALL_AUTH_ROLES.map((r) => (
                      <label key={r} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formRoles.includes(r)}
                          onChange={() =>
                            setFormRoles((prev) =>
                              prev.includes(r)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== r)
                                  : prev
                                : [...prev, r]
                            )
                          }
                        />
                        <span style={{ color: 'var(--text-secondary)' }}>{ROLE_LABELS[r]}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formRecordHistory}
                    onChange={(e) => setFormRecordHistory(e.target.checked)}
                  />
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Catat otomatis ke Sheet <strong>Riwayat</strong> (arsip mutasi SK)
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setPlacementModalMode(null)}
                  className="rounded-xl border px-4 py-2 font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingPlacement}
                  className="btn-primary rounded-xl px-5 py-2 font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingPlacement ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =====================================================================
          MODAL 2: REKAPITULASI DATA (UNIT, PULAU, PROVINSI, KABUPATEN)
         ===================================================================== */}
      <AnimatePresence>
        {showRekapModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: SMOOTH_EASE }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="surface-card w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden text-xs"
            >
              <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <h3 className="text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Rekapitulasi Penempatan
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRekapModal(false)}
                  className="p-1 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="px-6 pt-3 pb-2 border-b flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="flex items-center gap-1">
                  {(['Unit', 'Pulau', 'Provinsi', 'Kabupaten'] as RekapTab[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setRekapTab(t);
                        setRekapSort({ key: 'originalIndex', asc: true });
                      }}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
                      style={{
                        backgroundColor: rekapTab === t ? 'var(--bg-surface)' : 'transparent',
                        color: rekapTab === t ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {rekapTab === 'Kabupaten' && (
                  <div className="w-full sm:w-56">
                    <SearchableSelect
                      value={rekapProvFilter}
                      onChange={setRekapProvFilter}
                      options={
                        wilayahMaster?.provinsi.map((p) => ({
                          value: p.nama,
                          label: p.nama,
                          sublabel: p.id,
                        })) || []
                      }
                      placeholder="-- Pilih Provinsi --"
                    />
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b sticky top-0"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-muted)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <th className="py-3 px-5 font-semibold">
                        <button
                          type="button"
                          onClick={() => handleRekapSort('originalIndex')}
                          className="inline-flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <span>Nama {rekapTab}</span>
                          <ArrowDownUp className="h-3 w-3 opacity-60" />
                        </button>
                      </th>
                      <th className="py-3 px-4 font-semibold text-center w-24">
                        <button
                          type="button"
                          onClick={() => handleRekapSort('aktif')}
                          className="inline-flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <span>Aktif</span>
                          <ArrowDownUp className="h-3 w-3 opacity-60" />
                        </button>
                      </th>
                      <th className="py-3 px-4 font-semibold text-center w-28">
                        <button
                          type="button"
                          onClick={() => handleRekapSort('tidakAktif')}
                          className="inline-flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <span>Tdk Aktif</span>
                          <ArrowDownUp className="h-3 w-3 opacity-60" />
                        </button>
                      </th>
                      <th className="py-3 px-5 font-semibold text-center w-24">
                        <button
                          type="button"
                          onClick={() => handleRekapSort('total')}
                          className="inline-flex items-center gap-1 font-semibold cursor-pointer"
                        >
                          <span>Total</span>
                          <ArrowDownUp className="h-3 w-3 opacity-60" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {rekapTab === 'Kabupaten' && !rekapProvFilter ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                          Silakan pilih provinsi untuk melihat rekapitulasi kabupaten/kota.
                        </td>
                      </tr>
                    ) : rekapRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                          Belum ada data rekapitulasi.
                        </td>
                      </tr>
                    ) : (
                      <>
                        {rekapRows.map((r) => (
                          <tr key={r.name}>
                            <td className="py-2.5 px-5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {r.name}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold tabular-nums" style={{ color: 'var(--status-success)' }}>
                              {r.aktif.toLocaleString('id-ID')}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold tabular-nums" style={{ color: 'var(--status-danger)' }}>
                              {r.tidakAktif.toLocaleString('id-ID')}
                            </td>
                            <td className="py-2.5 px-5 text-center font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                              {r.total.toLocaleString('id-ID')}
                            </td>
                          </tr>
                        ))}
                        <tr style={{ backgroundColor: 'var(--accent-soft)' }}>
                          <td className="py-3 px-5 font-extrabold" style={{ color: 'var(--accent-primary)' }}>
                            TOTAL KESELURUHAN
                          </td>
                          <td className="py-3 px-4 text-center font-extrabold tabular-nums" style={{ color: 'var(--status-success)' }}>
                            {rekapTotals.aktif.toLocaleString('id-ID')}
                          </td>
                          <td className="py-3 px-4 text-center font-extrabold tabular-nums" style={{ color: 'var(--status-danger)' }}>
                            {rekapTotals.tidakAktif.toLocaleString('id-ID')}
                          </td>
                          <td className="py-3 px-5 text-center font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                            {rekapTotals.total.toLocaleString('id-ID')}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =====================================================================
          MODAL 3: RIWAYAT MUTASI SK PER DAI / DAIYAH
         ===================================================================== */}
      <AnimatePresence>
        {riwayatTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: SMOOTH_EASE }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="surface-card w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden text-xs"
            >
              <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <h3 className="text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Riwayat SK & Mutasi: {riwayatTarget.nama}
                  </h3>
                  <div className="font-mono-code text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                    ID: {riwayatTarget.id}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRiwayatTarget(null)}
                  className="p-1 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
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
                      <th className="py-3 px-5 font-semibold">Tanggal SK</th>
                      <th className="py-3 px-4 font-semibold">SK Penempatan</th>
                      <th className="py-3 px-5 font-semibold">Unit & Lokasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {riwayatModalList.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                          Belum ada riwayat mutasi tercatat di Sheet Riwayat.
                        </td>
                      </tr>
                    ) : (
                      riwayatModalList.map((log, idx) => (
                        <tr
                          key={log.idRiwayat}
                          style={{ backgroundColor: idx === 0 ? 'var(--accent-soft)' : 'transparent' }}
                        >
                          <td className="py-3 px-5 whitespace-nowrap">
                            <div className="font-bold tabular-nums" style={{ color: idx === 0 ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                              {formatDateId(log.tanggalMutasi)}
                            </div>
                            {idx === 0 && (
                              <div className="text-[10px] font-bold" style={{ color: 'var(--status-success)' }}>
                                SK SAAT INI
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-medium" style={{ color: 'var(--text-primary)' }}>
                            {log.skPenempatan}
                          </td>
                          <td className="py-3 px-5">
                            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {log.unit} · {log.kabupaten || log.provinsi || '-'}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {[log.pulau, log.provinsi, log.kecamatan, log.kelurahan].filter(Boolean).join(' › ')}
                            </div>
                            <div className="font-mono-code text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {log.idPenempatan || log.idWilayah}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =====================================================================
          MODAL 4: IMPORT CSV / EXCEL PENEMPATAN (SUPER ADMIN ONLY)
         ===================================================================== */}
      <AnimatePresence>
        {isSuperAdmin && showImportModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: SMOOTH_EASE }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="surface-card w-full max-w-lg p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Import CSV / Excel Database Penempatan
                </h3>
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p style={{ color: 'var(--text-secondary)' }}>
                Unggah file <span className="font-mono-code">.csv</span> atau <span className="font-mono-code">.xlsx</span> dari sheet <strong>Penempatan</strong> (kolom <span className="font-mono-code">ID_Dai, Nama, Status, ID_Penempatan, Unit, ID_Wilayah, Pulau, Provinsi, Kabupaten, SK_Penempatan, TanggalMutasi, LastUpdate, WA</span>). Nomor WA otomatis dinormalisasi ke <span className="font-mono-code">628...</span> dan data digabung berdasarkan <span className="font-mono-code">ID_Dai</span> tanpa duplikat.
              </p>

              <div>
                <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Kategori Default (jika file tidak memiliki kolom Gender)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['L', 'P'] as GenderCode[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setImportGenderDefault(g)}
                      className="rounded-lg border px-3 py-2 font-semibold cursor-pointer"
                      style={{
                        borderColor: importGenderDefault === g ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: importGenderDefault === g ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                        color: importGenderDefault === g ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {g === 'L' ? 'Dai (Laki-laki)' : 'Daiyah (Perempuan)'}
                    </button>
                  ))}
                </div>
              </div>

              {importingBusy ? (
                <div className="py-6 flex justify-center">
                  <SmartLoader
                    userId={currentUser.id}
                    context="network"
                    size="md"
                    label="Memproses & menyinkronkan data CSV Penempatan..."
                  />
                </div>
              ) : (
                <div className="surface-muted p-4 text-center space-y-3 border border-dashed" style={{ borderColor: 'var(--border-subtle)' }}>
                  <Download className="h-6 w-6 mx-auto" style={{ color: 'var(--accent-primary)' }} />
                  <div style={{ color: 'var(--text-secondary)' }}>
                    Pilih file <strong>Penempatan (.csv / .xlsx)</strong> dari perangkat Anda
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={handleFileImport}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary rounded-xl px-5 py-2 font-semibold cursor-pointer"
                  >
                    Pilih File & Import
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =====================================================================
          MODAL 5: MULTI-ROLE EDITOR (SUPER ADMIN ONLY)
         ===================================================================== */}
      <AnimatePresence>
        {isSuperAdmin && editingRolesUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: SMOOTH_EASE }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          >
            <motion.form
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              onSubmit={handleSaveMultiRoles}
              className="surface-card w-full max-w-md p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    Atur Multi-Role Akun
                  </h3>
                  <p className="font-mono-code text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                    {editingRolesUser.id} · {editingRolesUser.namaLengkap}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingRolesUser(null)}
                  className="cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p style={{ color: 'var(--text-secondary)' }}>
                Centang satu atau beberapa peran untuk ID ini agar mudah berpindah akses tanpa logout.
              </p>
              <div className="space-y-2">
                {ALL_AUTH_ROLES.map((r) => {
                  const checked = selectedRoles.includes(r);
                  return (
                    <label
                      key={r}
                      className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 cursor-pointer"
                      style={{
                        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                      }}
                    >
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {ROLE_LABELS[r]}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedRoles((prev) =>
                            prev.includes(r)
                              ? prev.length > 1
                                ? prev.filter((x) => x !== r)
                                : prev
                              : [...prev, r]
                          )
                        }
                      />
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRolesUser(null)}
                  className="rounded-lg border px-4 py-2 font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  Batal
                </button>
                <button type="submit" className="btn-primary rounded-lg px-5 py-2 font-semibold cursor-pointer">
                  Simpan Peran
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
