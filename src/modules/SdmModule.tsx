import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  MessageCircle,
  Search,
  Upload,
  UserPlus,
  Users,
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
import { generateSdmId } from '../services/wilayahService';
import type { AuthRole, GenderCode, UserAccount } from '../types/sapadai';
import {
  formatWhatsAppDisplay,
  getWhatsAppUrl,
  normalizeWhatsApp,
} from '../utils/formatters';
import { StatusText } from './DashboardModule';
import { getGenderTerms } from '../utils/genderLabels';

interface SdmModuleProps {
  role: AuthRole;
  allUsers: UserAccount[];
  scopedUsers: UserAccount[];
  isLoading?: boolean;
  onSaveSdm: (user: UserAccount, previousId?: string) => Promise<void>;
  onBatchImportSdm: (rows: UserAccount[]) => Promise<{ added: number; updated: number }>;
  onToast: (msg: string) => void;
}

type DuplicatePolicy = 'skip' | 'update';

interface RawImportRow {
  rowNumber: number;
  rawId: string;
  nama: string;
  rawWa: string;
  gender: GenderCode;
}

interface ParsedPreviewRow {
  rowNumber: number;
  id: string;
  nama: string;
  wa: string;
  gender: GenderCode;
  status: 'new' | 'update' | 'skip_duplicate' | 'invalid';
  note: string;
  matchedUserId?: string;
}

function normalizeHeaderKey(key: string): string {
  return String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseGenderValue(raw: unknown): GenderCode {
  const val = String(raw || '').trim().toLowerCase();
  if (!val) return 'L';
  if (
    val === 'p' ||
    val === 'pr' ||
    val === 'f' ||
    val === 'w' ||
    val.includes('perempuan') ||
    val.includes('akhwat') ||
    val.includes('daiyah') ||
    val.includes('wanita') ||
    val.includes('muslimah') ||
    val.includes('female')
  ) {
    return 'P';
  }
  return 'L';
}

function extractRawPhone(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Handle numeric Excel cells safely without scientific notation
    return Math.trunc(raw).toFixed(0);
  }
  const str = String(raw).trim();
  if (/^\d+(\.\d+)?e\+\d+$/i.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num)) return Math.trunc(num).toFixed(0);
  }
  return str.replace(/^'+/, '');
}

function getMaxSdmSequence(users: Pick<UserAccount, 'id'>[]): number {
  let maxSeq = 100; // sehingga urutan pertama selalu 0101
  for (const u of users) {
    const id = String(u.id || '').trim().toUpperCase();
    if (/^(SDI|SDA|SDY)/.test(id)) {
      const m = id.match(/(\d{4})$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n) && n > maxSeq) maxSeq = n;
      }
    }
  }
  return maxSeq;
}

function buildNewSdmUser(id: string, nama: string, wa: string, gender: GenderCode): UserAccount {
  const autoDaiRole: AuthRole = gender === 'P' ? 'daiyah' : 'dai';
  const today = new Date().toISOString().slice(0, 10);
  return {
    id,
    namaLengkap: nama,
    role: autoDaiRole,
    roles: [autoDaiRole],
    gender,
    whatsapp: wa,
    email: '',
    statusKeaktifan: 'Aktif',
    akunTerverifikasi: true,
    passwordUpdatedAt: today,
    nomorSK: '-',
    tanggalSK: today,
    idPenempatan: '',
    unitPenempatan: '',
    idWilayah: '',
    pulauPenempatan: '',
    provinsiPenempatan: '',
    kabupatenPenempatan: '',
    kecamatanPenempatan: '',
    kelurahanPenempatan: '',
    skPenempatan: '',
    tanggalMutasi: '',
    kategoriWilayah: 'Reguler',
    profil: {
      tempatLahir: '',
      tanggalLahir: '',
      nik: '',
      statusPernikahan: 'Menikah',
      jumlahTanggungan: 0,
      pendidikanTerakhir: '',
      almamater: '',
      tahunTugasMulai: String(new Date().getFullYear()),
      alamatDomisili: '',
      kompetensiDakwah: '',
      kontakDaruratNama: '',
      kontakDaruratWa: '',
    },
    tanggungan: [],
  };
}

export const SdmModule: React.FC<SdmModuleProps> = ({
  role,
  allUsers,
  scopedUsers,
  isLoading = false,
  onSaveSdm,
  onBatchImportSdm,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';

  const [search, setSearch] = useState('');
  const [filterGender, setFilterGender] = useState<'ALL' | GenderCode>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Aktif' | 'Tidak Aktif'>('ALL');

  // Single Add / Edit Modal state (strictly 4 fields: ID, Jenis Kelamin, Nama Lengkap, Nomor WA)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOriginalId, setEditingOriginalId] = useState<string | undefined>(undefined);
  const [editingBaseUser, setEditingBaseUser] = useState<UserAccount | null>(null);
  const [formId, setFormId] = useState('');
  const [formGender, setFormGender] = useState<GenderCode>('L');
  const [formNama, setFormNama] = useState('');
  const [formWa, setFormWa] = useState('');
  const [idManuallyEdited, setIdManuallyEdited] = useState(false);
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');
  const [formError, setFormError] = useState('');

  // Bulk Excel Import Modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [rawImportRows, setRawImportRows] = useState<RawImportRow[]>([]);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('skip');
  const [importError, setImportError] = useState('');
  const [importSaveState, setImportSaveState] = useState<SaveVisualState>('idle');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const gTerms = useMemo(() => getGenderTerms(role, filterGender), [role, filterGender]);

  const sdmList = useMemo(() => {
    const base = isSuperAdmin ? allUsers : scopedUsers;
    return base.filter((u) => {
      if (isSuperAdmin && filterGender !== 'ALL' && u.gender !== filterGender) return false;
      const isAktif = (u.statusKeaktifan || 'Aktif').trim().toLowerCase() === 'aktif';
      if (filterStatus === 'Aktif' && !isAktif) return false;
      if (filterStatus === 'Tidak Aktif' && isAktif) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        u.namaLengkap.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.whatsapp || '').includes(q)
      );
    });
  }, [allUsers, scopedUsers, isSuperAdmin, filterGender, filterStatus, search]);

  const sdmTable = useDataTable<
    UserAccount,
    'id' | 'namaLengkap' | 'gender' | 'whatsapp' | 'statusKeaktifan'
  >({
    items: sdmList,
    initialSortKey: 'id',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (u, key) => {
      switch (key) {
        case 'id':
          return u.id;
        case 'namaLengkap':
          return u.namaLengkap;
        case 'gender':
          return u.gender;
        case 'whatsapp':
          return u.whatsapp || '';
        case 'statusKeaktifan':
          return u.statusKeaktifan || '';
      }
    },
  });

  const stats = useMemo(() => {
    const base = isSuperAdmin ? allUsers : scopedUsers;
    const total = base.length;
    const laki = base.filter((u) => u.gender === 'L').length;
    const perempuan = base.filter((u) => u.gender === 'P').length;
    return { total, laki, perempuan };
  }, [allUsers, scopedUsers, isSuperAdmin]);

  // Compute live preview rows with sequential auto-ID & duplicate detection
  const importPreview = useMemo(() => {
    const existingById = new Map<string, UserAccount>();
    const existingByWa = new Map<string, UserAccount>();
    for (const u of allUsers) {
      if (u.id) existingById.set(u.id.trim().toUpperCase(), u);
      const normWa = normalizeWhatsApp(u.whatsapp || '');
      if (normWa.length >= 10) existingByWa.set(normWa, u);
    }

    const seenFileIds = new Set<string>();
    const seenFileWas = new Set<string>();
    let nextSeq = getMaxSdmSequence(allUsers);
    const yyyy = String(new Date().getFullYear());

    const rows: ParsedPreviewRow[] = [];

    for (const r of rawImportRows) {
      const cleanNama = r.nama.trim();
      const cleanWa = normalizeWhatsApp(r.rawWa);
      const explicitId = r.rawId.trim().toUpperCase();

      if (!cleanNama) {
        rows.push({
          rowNumber: r.rowNumber,
          id: explicitId || '-',
          nama: '(Kosong)',
          wa: cleanWa || '-',
          gender: r.gender,
          status: 'invalid',
          note: 'Nama lengkap kosong',
        });
        continue;
      }

      if (!cleanWa || cleanWa.length < 10) {
        rows.push({
          rowNumber: r.rowNumber,
          id: explicitId || '-',
          nama: cleanNama,
          wa: r.rawWa || '-',
          gender: r.gender,
          status: 'invalid',
          note: 'Nomor WA tidak valid (min. 10 digit)',
        });
        continue;
      }

      // Check duplicate within uploaded file first
      if (seenFileWas.has(cleanWa) || (explicitId && seenFileIds.has(explicitId))) {
        rows.push({
          rowNumber: r.rowNumber,
          id: explicitId || '-',
          nama: cleanNama,
          wa: cleanWa,
          gender: r.gender,
          status: 'skip_duplicate',
          note: 'Duplikat di dalam file Excel',
        });
        continue;
      }

      // Check existing database by ID or WhatsApp
      const matchedExisting =
        (explicitId ? existingById.get(explicitId) : undefined) || existingByWa.get(cleanWa);

      if (matchedExisting) {
        seenFileWas.add(cleanWa);
        seenFileIds.add(matchedExisting.id.toUpperCase());
        if (duplicatePolicy === 'update') {
          rows.push({
            rowNumber: r.rowNumber,
            id: matchedExisting.id,
            nama: cleanNama,
            wa: cleanWa,
            gender: r.gender,
            status: 'update',
            note: `Perbarui data ${matchedExisting.namaLengkap}`,
            matchedUserId: matchedExisting.id,
          });
        } else {
          rows.push({
            rowNumber: r.rowNumber,
            id: matchedExisting.id,
            nama: cleanNama,
            wa: cleanWa,
            gender: r.gender,
            status: 'skip_duplicate',
            note: `Sudah terdaftar (${matchedExisting.id})`,
            matchedUserId: matchedExisting.id,
          });
        }
        continue;
      }

      // Assign auto sequential ID if explicit ID is empty
      let assignedId = explicitId;
      if (!assignedId) {
        nextSeq += 1;
        const prefix = r.gender === 'P' ? 'SDA' : 'SDI';
        assignedId = `${prefix}1404${yyyy}${String(nextSeq).padStart(4, '0')}`;
      }

      seenFileIds.add(assignedId);
      seenFileWas.add(cleanWa);

      rows.push({
        rowNumber: r.rowNumber,
        id: assignedId,
        nama: cleanNama,
        wa: cleanWa,
        gender: r.gender,
        status: 'new',
        note: explicitId ? 'Siap ditambahkan (ID manual)' : 'Siap ditambahkan (ID otomatis)',
      });
    }

    const counts = {
      total: rows.length,
      readyNew: rows.filter((x) => x.status === 'new').length,
      readyUpdate: rows.filter((x) => x.status === 'update').length,
      skipped: rows.filter((x) => x.status === 'skip_duplicate').length,
      invalid: rows.filter((x) => x.status === 'invalid').length,
    };

    return { rows, counts };
  }, [rawImportRows, allUsers, duplicatePolicy]);

  const openCreateModal = () => {
    const defaultGender: GenderCode = 'L';
    setEditingOriginalId(undefined);
    setEditingBaseUser(null);
    setFormGender(defaultGender);
    setFormId(generateSdmId(allUsers, defaultGender));
    setFormNama('');
    setFormWa('');
    setIdManuallyEdited(false);
    setFormError('');
    setSaveState('idle');
    setModalOpen(true);
  };

  const openEditModal = (user: UserAccount) => {
    setEditingOriginalId(user.id);
    setEditingBaseUser(user);
    setFormId(user.id);
    setFormGender(user.gender);
    setFormNama(user.namaLengkap);
    setFormWa(user.whatsapp || '');
    setIdManuallyEdited(true);
    setFormError('');
    setSaveState('idle');
    setModalOpen(true);
  };

  const handleToggleGender = (nextGender: GenderCode) => {
    setFormGender(nextGender);
    if (!editingOriginalId) {
      if (!idManuallyEdited) {
        setFormId(generateSdmId(allUsers, nextGender));
      } else if (/^(SDI|SDA)/i.test(formId)) {
        const prefix = nextGender === 'P' ? 'SDA' : 'SDI';
        setFormId(prefix + formId.slice(3));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanId = formId.trim().toUpperCase();
    const cleanNama = formNama.trim();
    const cleanWa = normalizeWhatsApp(formWa);

    if (!cleanId) {
      setFormError('ID Dai / Daiyah wajib diisi.');
      return;
    }
    if (!cleanNama) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    if (!cleanWa || cleanWa.length < 10) {
      setFormError('Nomor WhatsApp tidak valid (minimal 10 digit).');
      return;
    }

    const duplicate = allUsers.find(
      (u) => u.id.toLowerCase() === cleanId.toLowerCase() && u.id !== editingOriginalId
    );
    if (duplicate) {
      setFormError(`ID ${cleanId} sudah digunakan oleh ${duplicate.namaLengkap}.`);
      return;
    }

    setSaveState('saving');
    try {
      const autoDaiRole: AuthRole = formGender === 'P' ? 'daiyah' : 'dai';
      let finalPrimaryRole: AuthRole = autoDaiRole;
      let finalRoles: AuthRole[] = [autoDaiRole];

      if (editingBaseUser) {
        const existingElevated = (editingBaseUser.roles || [editingBaseUser.role]).filter(
          (r) => r === 'super_admin' || r === 'admin' || r === 'admin_muslimah'
        );
        finalRoles = Array.from(new Set([...existingElevated, autoDaiRole]));
        finalPrimaryRole =
          existingElevated.length > 0 ? editingBaseUser.role : autoDaiRole;
      }

      const nextUser: UserAccount = editingBaseUser
        ? {
            ...editingBaseUser,
            id: cleanId,
            namaLengkap: cleanNama,
            whatsapp: cleanWa,
            gender: formGender,
            role: finalPrimaryRole,
            roles: finalRoles,
          }
        : buildNewSdmUser(cleanId, cleanNama, cleanWa, formGender);

      await onSaveSdm(nextUser, editingOriginalId);
      setSaveState('saved');
      window.setTimeout(() => {
        setSaveState('idle');
        setModalOpen(false);
      }, 450);
      onToast(
        editingOriginalId
          ? `Data SDM ${cleanNama} (${cleanId}) berhasil diperbarui.`
          : `Akun SDM ${cleanNama} (${cleanId}) berhasil ditambahkan.`
      );
    } catch {
      setSaveState('idle');
      setFormError('Gagal menyimpan data SDM. Silakan coba lagi.');
    }
  };

  // Download clean formatted Excel Template (.xlsx)
  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();

    const templateData = [
      ['Nama Lengkap', 'Nomor WA', 'Jenis Kelamin', 'ID Dai (Opsional)'],
      ['Ust. Ahmad Fauzan', '081234567890', 'Laki-laki', ''],
      ['Ustadzah Fathimah Az-Zahra', '082198765432', 'Perempuan', ''],
      ['Ust. Muhammad Arifuddin', '6285211223344', 'L', ''],
    ];
    const wsTemplate = XLSX.utils.aoa_to_sheet(templateData);

    // Force Nomor WA cells as explicit text format so Excel preserves leading zero
    for (let r = 1; r < templateData.length; r++) {
      const cellRef = XLSX.utils.encode_cell({ r, c: 1 });
      if (wsTemplate[cellRef]) {
        wsTemplate[cellRef].t = 's';
        wsTemplate[cellRef].z = '@';
      }
    }

    wsTemplate['!cols'] = [
      { wch: 30 },
      { wch: 20 },
      { wch: 18 },
      { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, wsTemplate, 'Template_SDM');

    const guideData = [
      ['Kolom', 'Wajib?', 'Aturan Pengisian'],
      ['Nama Lengkap', 'Wajib', 'Isi nama lengkap Dai atau Daiyah.'],
      [
        'Nomor WA',
        'Wajib',
        'Boleh diawali 08... atau 628... Aplikasi otomatis merapikan menjadi format 628...',
      ],
      [
        'Jenis Kelamin',
        'Wajib',
        'Isi L / Laki-laki / Dai untuk Dai (SDI), atau P / Perempuan / Daiyah / Akhwat untuk Daiyah (SDA). Jika kosong otomatis Laki-laki.',
      ],
      [
        'ID Dai (Opsional)',
        'Opsional',
        'Biarkan KOSONG agar nomor ID dibuat otomatis berurutan (SDI/SDA) melanjutkan nomor terakhir pada daftar SDM.',
      ],
    ];
    const wsGuide = XLSX.utils.aoa_to_sheet(guideData);
    wsGuide['!cols'] = [{ wch: 22 }, { wch: 12 }, { wch: 76 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk');

    XLSX.writeFile(wb, 'Template_Import_SDM_SAPADAI.xlsx');
    onToast('Template Excel SDM berhasil diunduh.');
  };

  const openImportModal = () => {
    setImportFileName('');
    setRawImportRows([]);
    setDuplicatePolicy('skip');
    setImportError('');
    setImportSaveState('idle');
    setImportModalOpen(true);
  };

  const processExcelFile = async (file: File) => {
    setImportError('');
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', raw: false });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setImportError('File Excel tidak memiliki lembar data yang dapat dibaca.');
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        raw: false,
      });

      if (jsonRows.length === 0) {
        setImportError('Lembar pertama kosong. Pastikan data dimulai di bawah baris judul kolom.');
        return;
      }

      // Detect flexible column names
      const sampleKeys = Object.keys(jsonRows[0]);
      const findKey = (candidates: string[]) =>
        sampleKeys.find((k) => {
          const nk = normalizeHeaderKey(k);
          return candidates.some((c) => nk === c || nk.includes(c));
        });

      const namaKey = findKey(['namalengkap', 'namadai', 'namadaiyah', 'nama', 'name']);
      const waKey = findKey([
        'nomorwa',
        'nowa',
        'whatsapp',
        'nohp',
        'nomorhp',
        'telepon',
        'telp',
        'phone',
        'wa',
        'hp',
      ]);
      const genderKey = findKey(['jeniskelamin', 'gender', 'kelamin', 'jk', 'kategori']);
      const idKey = findKey(['iddai', 'idsdm', 'id', 'kode']);

      if (!namaKey || !waKey) {
        setImportError(
          'Kolom wajib "Nama Lengkap" dan "Nomor WA" tidak ditemukan. Gunakan Template Excel yang disediakan agar format kolom sesuai.'
        );
        return;
      }

      const parsed: RawImportRow[] = [];
      jsonRows.forEach((row, idx) => {
        const nama = String(row[namaKey] ?? '').trim();
        const rawWa = extractRawPhone(row[waKey]);
        const rawGender = genderKey ? row[genderKey] : 'L';
        const rawId = idKey ? String(row[idKey] ?? '').trim() : '';

        // Skip completely empty trailing rows
        if (!nama && !rawWa && !rawId) return;

        parsed.push({
          rowNumber: idx + 2,
          rawId,
          nama,
          rawWa,
          gender: parseGenderValue(rawGender),
        });
      });

      if (parsed.length === 0) {
        setImportError('Tidak ada baris data SDM yang terisi di file tersebut.');
        return;
      }

      setImportFileName(file.name);
      setRawImportRows(parsed);
    } catch {
      setImportError('Gagal membaca file Excel/CSV. Pastikan format file valid (.xlsx, .xls, atau .csv).');
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processExcelFile(file);
    }
    e.target.value = '';
  };

  const handleCommitBatchImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError('');

    const actionable = importPreview.rows.filter(
      (r) => r.status === 'new' || r.status === 'update'
    );
    if (actionable.length === 0) {
      setImportError('Tidak ada baris valid yang siap diimpor.');
      return;
    }

    setImportSaveState('saving');
    try {
      const existingById = new Map(allUsers.map((u) => [u.id.toUpperCase(), u]));
      const payloadUsers: UserAccount[] = actionable.map((row) => {
        const existing = existingById.get(row.id.toUpperCase());
        if (existing) {
          const autoDaiRole: AuthRole = row.gender === 'P' ? 'daiyah' : 'dai';
          const elevated = (existing.roles || [existing.role]).filter(
            (r) => r === 'super_admin' || r === 'admin' || r === 'admin_muslimah'
          );
          return {
            ...existing,
            namaLengkap: row.nama,
            gender: row.gender,
            whatsapp: row.wa,
            role: elevated.length > 0 ? existing.role : autoDaiRole,
            roles: Array.from(new Set([...elevated, autoDaiRole])),
          };
        }
        return buildNewSdmUser(row.id, row.nama, row.wa, row.gender);
      });

      const res = await onBatchImportSdm(payloadUsers);
      setImportSaveState('saved');
      window.setTimeout(() => {
        setImportSaveState('idle');
        setImportModalOpen(false);
      }, 500);
      onToast(
        `Import massal selesai: ${res.added} SDM baru ditambahkan${res.updated > 0 ? `, ${res.updated} data diperbarui` : ''}.`
      );
    } catch {
      setImportSaveState('idle');
      setImportError('Gagal menyimpan hasil import massal. Silakan coba lagi.');
    }
  };

  const readyToImportCount = importPreview.counts.readyNew + importPreview.counts.readyUpdate;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            SDM {gTerms.daiLong}
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {isSuperAdmin
              ? 'Pendaftaran SDM dan pembuatan akun Dai/Daiyah secara satuan maupun import massal Excel dengan format ID otomatis (SDI / SDA).'
              : role === 'admin_muslimah'
                ? 'Daftar akun SDM Daiyah (Perempuan) — mode lihat saja.'
                : 'Daftar akun SDM Dai (Laki-laki) — mode lihat saja.'}
          </p>
        </div>

        {isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2 self-start">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>Template Excel</span>
            </button>
            <button
              type="button"
              onClick={openImportModal}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>Import Massal Excel</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              <span>Tambah SDM &amp; Akun</span>
            </button>
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Total SDM Terdaftar
            </span>
            <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {stats.total}
          </div>
        </div>
        <div className="surface-card p-5">
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Dai (Laki-laki · SDI)
          </span>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {stats.laki}
          </div>
        </div>
        <div className="surface-card p-5">
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Daiyah (Perempuan · SDA)
          </span>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
            {stats.perempuan}
          </div>
        </div>
      </div>

      {/* Filter Bar (Instant-click gender & status toggles + Search) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <div
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {(
                [
                  ['ALL', 'Semua'],
                  ['L', 'Laki-laki (Dai)'],
                  ['P', 'Perempuan (Daiyah)'],
                ] as const
              ).map(([val, label]) => {
                const active = filterGender === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setFilterGender(val);
                      sdmTable.setPage(1);
                    }}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all whitespace-nowrap"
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
          )}

          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {(['ALL', 'Aktif', 'Tidak Aktif'] as const).map((st) => {
              const active = filterStatus === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setFilterStatus(st);
                    sdmTable.setPage(1);
                  }}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {st === 'ALL' ? 'Semua Status' : st}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              sdmTable.setPage(1);
            }}
            placeholder="Cari nama, ID SDI/SDA, atau nomor WA..."
            className="input-field w-full pl-10 pr-4 py-2 text-xs"
          />
        </div>
      </div>

      {/* SDM Table */}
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
                <th className="py-3 px-4 font-semibold w-12 text-center">No</th>
                <SortableHeader
                  label={`ID ${gTerms.dai}`}
                  sortKey="id"
                  activeKey={sdmTable.sortKey}
                  direction={sdmTable.sortDir}
                  onToggle={sdmTable.toggleSort}
                />
                <SortableHeader
                  label="Nama Lengkap"
                  sortKey="namaLengkap"
                  activeKey={sdmTable.sortKey}
                  direction={sdmTable.sortDir}
                  onToggle={sdmTable.toggleSort}
                />
                <SortableHeader
                  label="Jenis Kelamin"
                  sortKey="gender"
                  activeKey={sdmTable.sortKey}
                  direction={sdmTable.sortDir}
                  onToggle={sdmTable.toggleSort}
                />
                <SortableHeader
                  label="Nomor WhatsApp"
                  sortKey="whatsapp"
                  activeKey={sdmTable.sortKey}
                  direction={sdmTable.sortDir}
                  onToggle={sdmTable.toggleSort}
                />
                <SortableHeader
                  label="Status"
                  sortKey="statusKeaktifan"
                  activeKey={sdmTable.sortKey}
                  direction={sdmTable.sortDir}
                  onToggle={sdmTable.toggleSort}
                />
                {isSuperAdmin && <th className="py-3 px-5 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && sdmTable.paginatedItems.length === 0 ? (
                <TableSkeletonRows rows={6} columns={isSuperAdmin ? 7 : 6} />
              ) : (
                <>
                  {sdmTable.paginatedItems.map((u, idx) => (
                    <tr key={u.id} className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {sdmTable.startIndex + idx + 1}
                      </td>
                      <td className="py-3.5 px-4 font-mono-code font-bold whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                        {u.id}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {u.namaLengkap}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                        {u.gender === 'P' ? 'Perempuan (Daiyah)' : 'Laki-laki (Dai)'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {u.whatsapp ? (
                          <a
                            href={getWhatsAppUrl(u.whatsapp)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-mono-code hover:underline"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <MessageCircle className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                            <span>{formatWhatsAppDisplay(u.whatsapp)}</span>
                          </a>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusText status={u.statusKeaktifan} />
                      </td>
                      {isSuperAdmin && (
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {sdmTable.paginatedItems.length === 0 && (
                    <tr>
                      <td colSpan={isSuperAdmin ? 7 : 6} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                        Belum ada data SDM yang sesuai dengan filter.
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={sdmTable.page}
          totalPages={sdmTable.totalPages}
          pageSize={sdmTable.pageSize}
          totalItems={sdmTable.totalItems}
          startIndex={sdmTable.startIndex}
          endIndex={sdmTable.endIndex}
          onPageChange={sdmTable.setPage}
          onPageSizeChange={sdmTable.setPageSize}
          itemLabel="SDM"
        />
      </div>

      {/* Add / Edit SDM Modal — STRICTLY 4 FIELDS ONLY */}
      <AppModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
        title={editingOriginalId ? 'Edit Data SDM' : 'Tambah SDM & Buat Akun Baru'}
        subtitle="Akun Dai/Daiyah otomatis dibuat sesuai Jenis Kelamin. Pengaturan penempatan dilakukan di menu Penempatan Dai."
        onSubmit={handleSubmit}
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
              label={editingOriginalId ? 'Simpan Perubahan' : 'Buat Akun SDM'}
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {/* 1. Jenis Kelamin (Default Laki-laki, Instant-click) */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Jenis Kelamin <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['L', 'Laki-laki (Dai · SDI)'],
                  ['P', 'Perempuan (Daiyah · SDA)'],
                ] as const
              ).map(([code, label]) => {
                const active = formGender === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleToggleGender(code)}
                    className="rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. ID Dai / Daiyah */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                ID Dai / Daiyah <span className="text-red-500">*</span>
              </label>
              {!editingOriginalId && (
                <button
                  type="button"
                  onClick={() => {
                    setIdManuallyEdited(false);
                    setFormId(generateSdmId(allUsers, formGender));
                  }}
                  className="text-[11px] font-semibold hover:underline cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Generate Ulang Otomatis
                </button>
              )}
            </div>
            <input
              type="text"
              value={formId}
              onChange={(e) => {
                setFormId(e.target.value.toUpperCase());
                setIdManuallyEdited(true);
              }}
              placeholder="SDI140420260101"
              className="input-field w-full px-3.5 py-2.5 text-sm font-mono-code font-bold"
              required
            />
            <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Format baku: <span className="font-mono-code font-semibold">SDI1404YYYYNNNN</span> (Dai) /{' '}
              <span className="font-mono-code font-semibold">SDA1404YYYYNNNN</span> (Daiyah). Contoh:{' '}
              <span className="font-mono-code font-semibold">SDI140420260101</span>. Urutan 4 digit otomatis berlanjut.
            </p>
          </div>

          {/* 3. Nama Lengkap */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Nama Lengkap <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={formNama}
              onChange={(e) => setFormNama(e.target.value)}
              placeholder={formGender === 'P' ? 'Contoh: Ustadzah Fathimah Az-Zahra' : 'Contoh: Ust. Muhammad Arifuddin'}
              className="input-field w-full px-3.5 py-2.5 text-sm"
              required
            />
          </div>

          {/* 4. Nomor WhatsApp */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Nomor WhatsApp <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={formWa}
              onChange={(e) => setFormWa(e.target.value)}
              placeholder="0812xxxxxxxx atau 62812xxxxxxxx"
              className="input-field w-full px-3.5 py-2.5 text-sm font-mono-code"
              required
            />
            {formWa && (
              <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Otomatis tersimpan:{' '}
                <span className="font-mono-code font-bold" style={{ color: 'var(--accent-primary)' }}>
                  {normalizeWhatsApp(formWa)}
                </span>
              </p>
            )}
          </div>

          {formError && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">{formError}</p>
          )}
        </div>
      </AppModal>

      {/* Bulk Excel Import Modal */}
      <AppModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        maxWidthClass="max-w-3xl"
        title="Import Massal SDM dari Excel"
        subtitle="Unggah file Excel (.xlsx / .xls / .csv) berisi Nama Lengkap, Nomor WA, dan Jenis Kelamin. ID SDI/SDA dibuat otomatis berurutan."
        onSubmit={handleCommitBatchImport}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {rawImportRows.length > 0
                ? `${readyToImportCount} dari ${importPreview.counts.total} baris siap disimpan ke daftar SDM.`
                : 'Unduh template terlebih dahulu bila belum menyiapkan file Excel.'}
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
                disabled={readyToImportCount === 0}
                state={importSaveState}
                label={
                  readyToImportCount > 0
                    ? `Import ${readyToImportCount} SDM`
                    : 'Import SDM'
                }
                savingLabel="Mengimpor..."
                savedLabel="Berhasil Diimpor!"
              />
            </div>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Step 1: Download Template Box */}
          <div
            className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="space-y-0.5">
              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                1. Unduh Template Excel Resmi (.xlsx)
              </div>
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                Kolom: <span className="font-semibold">Nama Lengkap</span>,{' '}
                <span className="font-semibold">Nomor WA</span>,{' '}
                <span className="font-semibold">Jenis Kelamin</span> (L/P), &amp;{' '}
                <span className="font-semibold">ID Dai (Opsional)</span>. Kosongkan ID agar terisi otomatis berurutan.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
            >
              <Download className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Unduh Template (.xlsx)</span>
            </button>
          </div>

          {/* Step 2: Upload Dropzone */}
          <div>
            <div className="font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              2. Unggah File Excel / CSV Anda
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void processExcelFile(dropped);
              }}
              className="rounded-xl border-2 border-dashed p-5 text-center transition-all cursor-pointer"
              style={{
                borderColor: isDraggingFile ? 'var(--accent-primary)' : 'var(--border-subtle)',
                backgroundColor: isDraggingFile ? 'var(--accent-soft)' : 'var(--bg-surface)',
              }}
            >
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
                    Mendukung format .xlsx, .xls, dan .csv
                  </div>
                </div>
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

          {/* Step 3: Duplicate Handling & Live Preview Table */}
          {rawImportRows.length > 0 && (
            <div className="space-y-3">
              {/* Instant-click Duplicate Policy Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  3. Pratinjau Data &amp; Penanganan Duplikat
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
                      ['skip', 'Lewati Duplikat (Aman)'],
                      ['update', 'Perbarui Data Existing'],
                    ] as const
                  ).map(([val, label]) => {
                    const active = duplicatePolicy === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setDuplicatePolicy(val)}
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

              {/* Preview Summary Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Total Baris</div>
                  <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {importPreview.counts.total}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Baru Ditambahkan</div>
                  <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--status-success)' }}>
                    {importPreview.counts.readyNew}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {duplicatePolicy === 'update' ? 'Diperbarui' : 'Duplikat Dilewati'}
                  </div>
                  <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--status-warning)' }}>
                    {duplicatePolicy === 'update'
                      ? importPreview.counts.readyUpdate
                      : importPreview.counts.skipped}
                  </div>
                </div>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Tidak Valid</div>
                  <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--status-danger)' }}>
                    {importPreview.counts.invalid}
                  </div>
                </div>
              </div>

              {/* Scrollable Preview Table */}
              <div
                className="rounded-xl border overflow-hidden"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="max-h-60 overflow-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 z-10">
                      <tr
                        className="border-b"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface-muted)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <th className="py-2 px-3 font-semibold w-12 text-center">Baris</th>
                        <th className="py-2 px-3 font-semibold">ID Otomatis</th>
                        <th className="py-2 px-3 font-semibold">Nama Lengkap</th>
                        <th className="py-2 px-3 font-semibold">JK</th>
                        <th className="py-2 px-3 font-semibold">Nomor WA</th>
                        <th className="py-2 px-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {importPreview.rows.map((r) => {
                        const statusColor =
                          r.status === 'new'
                            ? 'var(--status-success)'
                            : r.status === 'update'
                              ? 'var(--accent-primary)'
                              : r.status === 'skip_duplicate'
                                ? 'var(--status-warning)'
                                : 'var(--status-danger)';
                        return (
                          <tr key={`${r.rowNumber}-${r.id}-${r.wa}`}>
                            <td className="py-2 px-3 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {r.rowNumber}
                            </td>
                            <td className="py-2 px-3 font-mono-code font-bold whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                              {r.id}
                            </td>
                            <td className="py-2 px-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {r.nama}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                              {r.gender === 'P' ? 'Perempuan' : 'Laki-laki'}
                            </td>
                            <td className="py-2 px-3 font-mono-code whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                              {r.wa}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-semibold" style={{ color: statusColor }}>
                              <span className="inline-flex items-center gap-1">
                                {r.status === 'new' || r.status === 'update' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                )}
                                <span>{r.note}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </AppModal>
    </div>
  );
};
