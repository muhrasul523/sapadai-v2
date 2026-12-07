export interface SheetSchemaRef {
  sheetName: string;
  category: 'SAPADAI Core' | 'Super Admin Bot & AI';
  purpose: string;
  headers: string[];
}

export const GOOGLE_SHEETS_SCHEMA_REFERENCE: SheetSchemaRef[] = [
  {
    sheetName: 'Users',
    category: 'SAPADAI Core',
    purpose: 'Akun, multi-role (roles JSON), nomor WA teks 628..., SK penempatan, kode wilayah, & profil lengkap.',
    headers: [
      'id', 'namaLengkap', 'gelarDepan', 'gelarBelakang', 'role', 'roles', 'gender',
      'whatsapp', 'email', 'statusKeaktifan', 'akunTerverifikasi', 'passwordUpdatedAt',
      'nomorSK', 'tanggalSK', 'provinsiPenempatan', 'kabupatenPenempatan', 'kategoriWilayah',
      'linkSKDrive', 'idPenempatan', 'unitPenempatan', 'idWilayah', 'pulauPenempatan',
      'kecamatanPenempatan', 'kelurahanPenempatan', 'skPenempatan', 'tanggalMutasi',
      'lastUpdatePenempatan', 'tahunAngkatan', 'asalAlumni', 'profilJson',
    ],
  },
  {
    sheetName: 'Penempatan',
    category: 'SAPADAI Core',
    purpose: 'Database utama daftar Dai/Daiyah & penempatan aktif (sinkron langsung dengan format CSV Penempatan).',
    headers: [
      'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah',
      'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
      'SK_Penempatan', 'TanggalMutasi', 'LastUpdate', 'WA', 'TahunAngkatan', 'AsalAlumni',
    ],
  },
  {
    sheetName: 'Riwayat',
    category: 'SAPADAI Core',
    purpose: 'Log historis setiap SK & mutasi penempatan Dai/Daiyah (otomatis tercatat saat Mutasi/SK baru).',
    headers: [
      'ID_Riwayat', 'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit',
      'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
      'SK_Penempatan', 'TanggalMutasi',
    ],
  },
  {
    sheetName: 'Unit',
    category: 'SAPADAI Core',
    purpose: 'Master 17 kode & nama unit penempatan resmi (DPW, DPD, DPC, DPR, STIBA, Lajnah Dai, dll.).',
    headers: ['Kode', 'Unit'],
  },
  {
    sheetName: 'LaporanKinerja',
    category: 'SAPADAI Core',
    purpose: 'Laporan kinerja bulanan Dai/Daiyah, status verifikasi, nilai, & lampiran Drive.',
    headers: [
      'id', 'userId', 'namaPengirim', 'gender', 'wilayahPenempatan', 'periodeBulan',
      'tanggalKirim', 'status', 'nilaiKinerja', 'catatanVerifikator', 'verifikatorNama',
      'jumlahHalaqah', 'jumlahBinaanAktif', 'jumlahKajianUmum', 'jumlahKhutbahAtauTaklim',
      'programSosial', 'ringkasanCapaian', 'kendalaLapangan', 'usulanProgram',
      'lampiranDriveUrl', 'customAnswersJson',
    ],
  },
  {
    sheetName: 'Kafalah',
    category: 'SAPADAI Core',
    purpose: 'Rekap bulanan nilai kinerja, komponen kafalah, potongan, & status penyaluran.',
    headers: [
      'id', 'userId', 'namaPenerima', 'gender', 'wilayahPenempatan', 'periodeBulan',
      'nilaiKinerja', 'predikatKinerja', 'kafalahPokok', 'tunjanganWilayah',
      'tunjanganKinerja', 'potongan', 'totalDiterima', 'statusPenyaluran',
      'tanggalTransfer', 'catatan',
    ],
  },
  {
    sheetName: 'Perizinan',
    category: 'SAPADAI Core',
    purpose: 'Pengajuan cuti tahunan/sakit/keluarga/tugas luar beserta keputusan admin.',
    headers: [
      'id', 'userId', 'namaPemohon', 'gender', 'wilayahPenempatan', 'jenisPengajuan',
      'tanggalMulai', 'tanggalSelesai', 'alasan', 'lampiranUrl', 'tanggalPengajuan',
      'status', 'catatanKeputusan', 'diputuskanOleh',
    ],
  },
  {
    sheetName: 'Dokumen',
    category: 'SAPADAI Core',
    purpose: 'Repositori SK, regulasi, SOP kafalah, & formulir berdasarkan visibilitas role.',
    headers: [
      'id', 'judul', 'kategori', 'deskripsi', 'nomorDokumen', 'visibility',
      'fileUrl', 'formatFile', 'ukuranFile', 'updatedAt', 'diunggahOleh',
    ],
  },
  {
    sheetName: 'Narahubung',
    category: 'SAPADAI Core',
    purpose: 'Kontak resmi layanan publik, Ikhwan, Akhwat, & administrasi (WA 628...).',
    headers: ['id', 'nama', 'jabatan', 'divisi', 'whatsapp', 'jamLayanan', 'cakupan', 'publik'],
  },
  {
    sheetName: 'Settings',
    category: 'Super Admin Bot & AI',
    purpose: 'Konfigurasi global bot, kata pemicu, Grup Admin Bot terpusat, & batas RBAC WA.',
    headers: ['key', 'value', 'updatedAt'],
  },
  {
    sheetName: 'Documents',
    category: 'Super Admin Bot & AI',
    purpose: 'Daftar sumber dokumen RAG multi-format (PDF, DOCX, XLSX, Sheets, Docs, URL).',
    headers: ['doc_id', 'citation_title', 'source_type', 'source_url', 'status', 'chunk_count', 'updated_at'],
  },
  {
    sheetName: 'Chunks',
    category: 'Super Admin Bot & AI',
    purpose: 'Potongan teks dokumen (~900–1200 karakter) untuk pencarian RAG berbasis sitasi.',
    headers: ['chunk_id', 'doc_id', 'citation_title', 'chunk_index', 'content', 'updated_at'],
  },
  {
    sheetName: 'ChatLogs',
    category: 'Super Admin Bot & AI',
    purpose: 'Riwayat seluruh interaksi WA (grup/pribadi) & simulasi web_test lengkap dengan latensi.',
    headers: [
      'log_id', 'timestamp_wita', 'chat_type', 'sender_id', 'sender_name',
      'group_id', 'group_name', 'question', 'answer', 'citations',
      'status', 'response_ms', 'matched_chunks', 'error_detail',
    ],
  },
  {
    sheetName: 'RateLimits',
    category: 'Super Admin Bot & AI',
    purpose: 'Pembatas frekuensi pertanyaan & cooldown per nomor berdasarkan tier peran WA.',
    headers: ['sender_key', 'role_tier', 'window_start_ms', 'request_count', 'last_request_ms'],
  },
  {
    sheetName: 'QuotaUsage',
    category: 'Super Admin Bot & AI',
    purpose: 'Monitoring kuota request, token input/output, HTTP 429, & pesan WA harian (WITA).',
    headers: [
      'date_wita', 'model_name', 'requests_total', 'requests_success', 'requests_429',
      'requests_error', 'input_tokens', 'output_tokens', 'total_tokens',
      'wa_messages_sent', 'last_updated_wita',
    ],
  },
  {
    sheetName: 'ApiKeys',
    category: 'Super Admin Bot & AI',
    purpose: 'Pool Multi API Key Gemini dengan prioritas, health state, cooldown otomatis, & audit 429.',
    headers: [
      'key_id', 'label', 'api_key', 'priority', 'status', 'health_state',
      'cooldown_until_wita', 'usage_today', 'daily_limit', 'total_requests',
      'total_429', 'last_used_wita', 'last_error', 'notes',
    ],
  },
];

export const GAS_CODE_GS_TEMPLATE = `/**
 * ============================================================================
 * SAPADAI — Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan
 * Wahdah Islamiyah | Google Apps Script Backend API (Wapisender + AI RAG)
 * ============================================================================
 * Cara Penggunaan:
 * 1. Buat Google Spreadsheet baru -> Extensions -> Apps Script.
 * 2. Tempel seluruh isi Code.gs ini lalu jalankan fungsi setupSheets() sekali.
 * 3. Isi Script Properties (Project Settings -> Script Properties):
 *    - SPREADSHEET_ID        : ID Google Spreadsheet Anda
 *    - DRIVE_FOLDER_ID       : ID Folder Google Drive lampiran SAPADAI
 *    - ADMIN_TOKEN           : Token rahasia akses panel Super Admin
 *    - WAPISENDER_API_KEY    : API Key akun Wapisender Anda
 *    - WAPISENDER_DEVICE_KEY : Device Key perangkat WA di Wapisender
 *    - GEMINI_API_KEY        : Fallback API Key Gemini (opsional jika Pool ApiKeys diisi)
 * 4. Deploy -> New Deployment -> Web App:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Salin URL Web App (/exec) ke SAPADAI -> Pusat Kendali Super Admin -> Gateway, Bot & Code.gs
 *    dan daftarkan URL yang sama sebagai Webhook di dashboard Wapisender.
 */

var SAPADAI_SHEETS = {
  Users: [
    'id', 'namaLengkap', 'gelarDepan', 'gelarBelakang', 'role', 'roles', 'gender',
    'whatsapp', 'email', 'statusKeaktifan', 'akunTerverifikasi', 'passwordUpdatedAt',
    'nomorSK', 'tanggalSK', 'provinsiPenempatan', 'kabupatenPenempatan', 'kategoriWilayah',
    'linkSKDrive', 'idPenempatan', 'unitPenempatan', 'idWilayah', 'pulauPenempatan',
    'kecamatanPenempatan', 'kelurahanPenempatan', 'skPenempatan', 'tanggalMutasi',
    'lastUpdatePenempatan', 'tahunAngkatan', 'asalAlumni', 'profilJson'
  ],
  Penempatan: [
    'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah',
    'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
    'SK_Penempatan', 'TanggalMutasi', 'LastUpdate', 'WA', 'TahunAngkatan', 'AsalAlumni'
  ],
  Riwayat: [
    'ID_Riwayat', 'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit',
    'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
    'SK_Penempatan', 'TanggalMutasi'
  ],
  Unit: ['Kode', 'Unit'],
  LaporanKinerja: [
    'id', 'userId', 'namaPengirim', 'gender', 'wilayahPenempatan', 'periodeBulan',
    'tanggalKirim', 'status', 'nilaiKinerja', 'catatanVerifikator', 'verifikatorNama',
    'jumlahHalaqah', 'jumlahBinaanAktif', 'jumlahKajianUmum', 'jumlahKhutbahAtauTaklim',
    'programSosial', 'ringkasanCapaian', 'kendalaLapangan', 'usulanProgram',
    'lampiranDriveUrl', 'customAnswersJson'
  ],
  Kafalah: [
    'id', 'userId', 'namaPenerima', 'gender', 'wilayahPenempatan', 'periodeBulan',
    'nilaiKinerja', 'predikatKinerja', 'kafalahPokok', 'tunjanganWilayah',
    'tunjanganKinerja', 'potongan', 'totalDiterima', 'statusPenyaluran',
    'tanggalTransfer', 'catatan'
  ],
  Perizinan: [
    'id', 'userId', 'namaPemohon', 'gender', 'wilayahPenempatan', 'jenisPengajuan',
    'tanggalMulai', 'tanggalSelesai', 'alasan', 'lampiranUrl', 'tanggalPengajuan',
    'status', 'catatanKeputusan', 'diputuskanOleh'
  ],
  Dokumen: [
    'id', 'judul', 'kategori', 'deskripsi', 'nomorDokumen', 'visibility',
    'fileUrl', 'formatFile', 'ukuranFile', 'updatedAt', 'diunggahOleh'
  ],
  Narahubung: [
    'id', 'nama', 'jabatan', 'divisi', 'whatsapp', 'jamLayanan', 'cakupan', 'publik'
  ],
  // === SUPER ADMIN BOT, WAPISENDER & AI RAG SHEETS ===
  Settings: ['key', 'value', 'updatedAt'],
  Documents: ['doc_id', 'citation_title', 'source_type', 'source_url', 'status', 'chunk_count', 'updated_at'],
  Chunks: ['chunk_id', 'doc_id', 'citation_title', 'chunk_index', 'content', 'updated_at'],
  ChatLogs: [
    'log_id', 'timestamp_wita', 'chat_type', 'sender_id', 'sender_name',
    'group_id', 'group_name', 'question', 'answer', 'citations',
    'status', 'response_ms', 'matched_chunks', 'error_detail'
  ],
  RateLimits: ['sender_key', 'role_tier', 'window_start_ms', 'request_count', 'last_request_ms'],
  QuotaUsage: [
    'date_wita', 'model_name', 'requests_total', 'requests_success', 'requests_429',
    'requests_error', 'input_tokens', 'output_tokens', 'total_tokens',
    'wa_messages_sent', 'last_updated_wita'
  ],
  ApiKeys: [
    'key_id', 'label', 'api_key', 'priority', 'status', 'health_state',
    'cooldown_until_wita', 'usage_today', 'daily_limit', 'total_requests',
    'total_429', 'last_used_wita', 'last_error', 'notes'
  ]
};

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function getProp_(key, fallback) {
  var v = PropertiesService.getScriptProperties().getProperty(key);
  return v !== null && v !== '' ? v : (fallback || '');
}

function nowWita_() {
  return Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss') + ' WITA';
}

function todayWita_() {
  return Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
}

function normalizeWhatsApp_(raw) {
  var digits = String(raw || '').replace(/\\D/g, '');
  if (!digits) return '';
  if (digits.indexOf('0') === 0) return '62' + digits.slice(1);
  if (digits.indexOf('8') === 0) return '62' + digits;
  return digits;
}

function asSheetTextPhone_(raw) {
  var norm = normalizeWhatsApp_(raw);
  return norm ? "'" + norm : '';
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Pemetaan kolom dinamis berdasarkan nama header + auto-migrasi kolom baru.
 */
function ensureSheetWithHeaders_(ss, sheetName, expectedHeaders) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim();
  });
  var missing = [];
  for (var i = 0; i < expectedHeaders.length; i++) {
    if (currentHeaders.indexOf(expectedHeaders[i]) === -1) {
      missing.push(expectedHeaders[i]);
    }
  }
  if (missing.length > 0) {
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  }
  return sheet;
}

var OFFICIAL_UNITS_SEED = [
  ['102', 'DPW'],
  ['103', 'DPD'],
  ['104', 'DPC'],
  ['105', 'DPR'],
  ['106', 'Pendidikan/Ponpes WI'],
  ['106', 'Internal lainnya'],
  ['191', 'STIBA'],
  ['192', 'Sekolah Dai'],
  ['192', 'Sekolah Daiyah'],
  ['193', 'DPP'],
  ['193', 'MWP'],
  ['198', 'Lainnya'],
  ['199', 'Eksternal'],
  ['196', 'WIZ'],
  ['197', 'Sekolah Pusat'],
  ['194', 'DPP lainnya'],
  ['195', 'Lajnah Dai']
];

function setupSheets() {
  var ss = getSpreadsheet_();
  Object.keys(SAPADAI_SHEETS).forEach(function(name) {
    ensureSheetWithHeaders_(ss, name, SAPADAI_SHEETS[name]);
  });
  var unitSheet = ss.getSheetByName('Unit');
  if (unitSheet && unitSheet.getLastRow() < 2) {
    unitSheet.getRange(2, 1, OFFICIAL_UNITS_SEED.length, 2).setValues(OFFICIAL_UNITS_SEED);
  }
  return { ok: true, sheets: Object.keys(SAPADAI_SHEETS).length, timestamp: nowWita_() };
}

function getHeaderMap_(sheet) {
  var headers = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || '').trim();
    if (key) map[key] = i;
  }
  return { headers: headers, map: map };
}

function readSheetObjects_(sheetName) {
  var ss = getSpreadsheet_();
  var sheet = ensureSheetWithHeaders_(ss, sheetName, SAPADAI_SHEETS[sheetName] || ['id']);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var hm = getHeaderMap_(sheet);
  var values = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getValues();
  return values.map(function(row) {
    var obj = {};
    hm.headers.forEach(function(h, idx) {
      var key = String(h || '').trim();
      if (!key) return;
      var val = row[idx];
      if (key === 'whatsapp') val = normalizeWhatsApp_(val);
      if (key === 'roles' && typeof val === 'string' && val) {
        try { val = JSON.parse(val); } catch (e) { val = val.split(',').map(function(s) { return s.trim(); }); }
      }
      if (key === 'profilJson' && typeof val === 'string' && val) {
        try { obj.profil = JSON.parse(val); } catch (e) {}
      }
      if (key === 'customAnswersJson' && typeof val === 'string' && val) {
        try { obj.customAnswers = JSON.parse(val); } catch (e) {}
      }
      obj[key] = val;
    });
    return obj;
  });
}

function upsertById_(sheetName, idKey, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, sheetName, SAPADAI_SHEETS[sheetName] || [idKey]);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map[idKey];
    if (idCol === undefined) throw new Error('Kolom ID ' + idKey + ' tidak ditemukan di ' + sheetName);

    var prepared = Object.assign({}, payload);
    if (prepared.whatsapp) prepared.whatsapp = asSheetTextPhone_(prepared.whatsapp);
    if (Array.isArray(prepared.roles)) prepared.roles = JSON.stringify(prepared.roles);
    if (prepared.profil) prepared.profilJson = JSON.stringify(prepared.profil);
    if (prepared.customAnswers) prepared.customAnswersJson = JSON.stringify(prepared.customAnswers);

    var targetId = String(prepared[idKey] || '');
    var lastRow = sheet.getLastRow();
    var foundRow = -1;
    if (lastRow >= 2 && targetId) {
      var ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
      for (var r = 0; r < ids.length; r++) {
        if (String(ids[r][0]) === targetId) {
          foundRow = r + 2;
          break;
        }
      }
    }

    var rowValues = hm.headers.map(function(h) {
      var k = String(h || '').trim();
      var v = prepared[k];
      return v === undefined || v === null ? '' : v;
    });

    if (foundRow > 0) {
      sheet.getRange(foundRow, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }
    return { ok: true, id: targetId };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   PENGATURAN DAI, PENEMPATAN, RIWAYAT SK & MASTER UNIT
   ============================================================================ */

function formatDateIso_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Makassar', 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function readUnitsForApp_() {
  var rows = readSheetObjects_('Unit');
  var out = [];
  rows.forEach(function(r) {
    var kode = String(r.Kode || r.kode || '').trim();
    var unit = String(r.Unit || r.unit || '').trim();
    if (kode && unit) out.push({ kode: kode, unit: unit });
  });
  if (out.length === 0) {
    return OFFICIAL_UNITS_SEED.map(function(pair) {
      return { kode: pair[0], unit: pair[1] };
    });
  }
  return out;
}

function readPlacementHistoryForApp_() {
  var rows = readSheetObjects_('Riwayat');
  return rows.map(function(r, idx) {
    var rawGender = String(r.Gender || r.gender || '').toUpperCase();
    var idDai = String(r.ID_Dai || r.idDai || '').trim();
    var inferredGender = rawGender === 'P' || idDai.indexOf('SDY') === 0 || idDai.indexOf('DYH') === 0 ? 'P' : 'L';
    return {
      idRiwayat: String(r.ID_Riwayat || r.idRiwayat || ('RWY-' + (idx + 1))),
      idDai: idDai,
      nama: String(r.Nama || r.nama || '').trim(),
      gender: inferredGender,
      status: String(r.Status || r.status || 'Aktif').trim() || 'Aktif',
      idPenempatan: String(r.ID_Penempatan || r.idPenempatan || '').trim(),
      unit: String(r.Unit || r.unit || '').trim(),
      idWilayah: String(r.ID_Wilayah || r.idWilayah || '').trim(),
      pulau: String(r.Pulau || r.pulau || '').trim(),
      provinsi: String(r.Provinsi || r.provinsi || '').trim(),
      kabupaten: String(r.Kabupaten || r.kabupaten || '').trim(),
      kecamatan: String(r.Kecamatan || r.kecamatan || '').trim(),
      kelurahan: String(r.Kelurahan || r.kelurahan || '').trim(),
      skPenempatan: String(r.SK_Penempatan || r.skPenempatan || '').trim(),
      tanggalMutasi: formatDateIso_(r.TanggalMutasi || r.tanggalMutasi)
    };
  }).filter(function(item) { return Boolean(item.idDai); });
}

function mergeUsersAndPenempatan_() {
  var users = readSheetObjects_('Users');
  var penempatan = readSheetObjects_('Penempatan');
  var byId = {};
  var merged = [];

  users.forEach(function(u) {
    var uid = String(u.id || '').trim();
    if (!uid) return;
    if (!u.profil || typeof u.profil !== 'object') {
      u.profil = {
        tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'Menikah',
        jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: String(u.asalAlumni || ''),
        tahunTugasMulai: String(u.tahunAngkatan || ''), alamatDomisili: '',
        kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
      };
    }
    byId[uid] = u;
    merged.push(u);
  });

  penempatan.forEach(function(p) {
    var pid = String(p.ID_Dai || p.id || '').trim();
    if (!pid) return;
    var nama = String(p.Nama || '').trim();
    var rawStatus = String(p.Status || 'Aktif').trim() || 'Aktif';
    var wa = normalizeWhatsApp_(p.WA || p.whatsapp || '');
    var rawGender = String(p.Gender || '').trim().toUpperCase();
    var gender = rawGender === 'P' || pid.indexOf('SDY') === 0 || pid.indexOf('DYH') === 0 ? 'P' : 'L';
    var sk = String(p.SK_Penempatan || '').trim();
    var tglMutasi = formatDateIso_(p.TanggalMutasi);
    var lastUpd = String(p.LastUpdate || '').trim();
    var tahunAngkatan = String(p.TahunAngkatan || '').trim();
    var asalAlumni = String(p.AsalAlumni || '').trim();

    if (byId[pid]) {
      var u = byId[pid];
      if (nama) u.namaLengkap = nama;
      if (rawStatus) u.statusKeaktifan = rawStatus;
      if (wa && !u.whatsapp) u.whatsapp = wa;
      u.idPenempatan = String(p.ID_Penempatan || u.idPenempatan || '').trim();
      u.unitPenempatan = String(p.Unit || u.unitPenempatan || '').trim();
      u.idWilayah = String(p.ID_Wilayah || u.idWilayah || '').trim();
      u.pulauPenempatan = String(p.Pulau || u.pulauPenempatan || '').trim();
      u.provinsiPenempatan = String(p.Provinsi || u.provinsiPenempatan || '').trim();
      u.kabupatenPenempatan = String(p.Kabupaten || u.kabupatenPenempatan || '').trim();
      u.kecamatanPenempatan = String(p.Kecamatan || u.kecamatanPenempatan || '').trim();
      u.kelurahanPenempatan = String(p.Kelurahan || u.kelurahanPenempatan || '').trim();
      u.skPenempatan = sk || u.skPenempatan || u.nomorSK || '';
      if (sk) u.nomorSK = sk;
      u.tanggalMutasi = tglMutasi || u.tanggalMutasi || '';
      if (tglMutasi) u.tanggalSK = tglMutasi;
      u.lastUpdatePenempatan = lastUpd || u.lastUpdatePenempatan || '';
      if (tahunAngkatan) u.tahunAngkatan = tahunAngkatan;
      if (asalAlumni) u.asalAlumni = asalAlumni;
    } else {
      var defaultRole = gender === 'P' ? 'daiyah' : 'dai';
      var created = {
        id: pid,
        namaLengkap: nama || pid,
        gelarDepan: '',
        gelarBelakang: '',
        role: defaultRole,
        roles: [defaultRole],
        gender: gender,
        whatsapp: wa,
        email: '',
        statusKeaktifan: rawStatus,
        akunTerverifikasi: true,
        passwordUpdatedAt: tglMutasi || todayWita_(),
        nomorSK: sk,
        tanggalSK: tglMutasi,
        provinsiPenempatan: String(p.Provinsi || '').trim(),
        kabupatenPenempatan: String(p.Kabupaten || '').trim(),
        kategoriWilayah: 'Reguler',
        linkSKDrive: '',
        idPenempatan: String(p.ID_Penempatan || '').trim(),
        unitPenempatan: String(p.Unit || '').trim(),
        idWilayah: String(p.ID_Wilayah || '').trim(),
        pulauPenempatan: String(p.Pulau || '').trim(),
        kecamatanPenempatan: String(p.Kecamatan || '').trim(),
        kelurahanPenempatan: String(p.Kelurahan || '').trim(),
        skPenempatan: sk,
        tanggalMutasi: tglMutasi,
        lastUpdatePenempatan: lastUpd,
        tahunAngkatan: tahunAngkatan,
        asalAlumni: asalAlumni,
        profil: {
          tempatLahir: '',
          tanggalLahir: '',
          nik: '',
          statusPernikahan: 'Menikah',
          jumlahTanggungan: 0,
          pendidikanTerakhir: '',
          almamater: asalAlumni,
          tahunTugasMulai: tahunAngkatan,
          alamatDomisili: '',
          kompetensiDakwah: '',
          kontakDaruratNama: '',
          kontakDaruratWa: ''
        }
      };
      byId[pid] = created;
      merged.push(created);
    }
  });

  return merged;
}

function buildPenempatanRowObj_(user) {
  return {
    ID_Dai: String(user.id || '').trim(),
    Nama: String(user.namaLengkap || '').trim(),
    Gender: user.gender === 'P' ? 'P' : 'L',
    Status: String(user.statusKeaktifan || 'Aktif').trim(),
    ID_Penempatan: String(user.idPenempatan || '').trim(),
    Unit: String(user.unitPenempatan || '').trim(),
    ID_Wilayah: String(user.idWilayah || '').trim(),
    Pulau: String(user.pulauPenempatan || '').trim(),
    Provinsi: String(user.provinsiPenempatan || '').trim(),
    Kabupaten: String(user.kabupatenPenempatan || '').trim(),
    Kecamatan: String(user.kecamatanPenempatan || '').trim(),
    Kelurahan: String(user.kelurahanPenempatan || '').trim(),
    SK_Penempatan: String(user.skPenempatan || user.nomorSK || '').trim(),
    TanggalMutasi: String(user.tanggalMutasi || user.tanggalSK || '').trim(),
    LastUpdate: String(user.lastUpdatePenempatan || nowWita_()).trim(),
    WA: asSheetTextPhone_(user.whatsapp || ''),
    TahunAngkatan: String(user.tahunAngkatan || (user.profil && user.profil.tahunTugasMulai) || '').trim(),
    AsalAlumni: String(user.asalAlumni || (user.profil && user.profil.almamater) || '').trim()
  };
}

function writeRowByHeaderMap_(sheet, hm, rowNumber, dataObj) {
  var rowValues = hm.headers.map(function(h) {
    var k = String(h || '').trim();
    var v = dataObj[k];
    return v === undefined || v === null ? '' : v;
  });
  if (rowNumber > 0) {
    sheet.getRange(rowNumber, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
}

function saveMutasi_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var user = payload.user || {};
    var newId = String(user.id || '').trim();
    var prevId = String(payload.previousId || newId).trim();
    if (!newId) return { ok: false, error: 'ID_Dai wajib diisi' };

    var ss = getSpreadsheet_();
    var penSheet = ensureSheetWithHeaders_(ss, 'Penempatan', SAPADAI_SHEETS.Penempatan);
    var penHm = getHeaderMap_(penSheet);
    var idColPen = penHm.map.ID_Dai;
    var foundPenRow = -1;
    var penLast = penSheet.getLastRow();
    if (penLast >= 2 && idColPen !== undefined) {
      var penIds = penSheet.getRange(2, idColPen + 1, penLast - 1, 1).getValues();
      for (var r = 0; r < penIds.length; r++) {
        var cur = String(penIds[r][0] || '').trim();
        if (cur === prevId || cur === newId) {
          foundPenRow = r + 2;
          break;
        }
      }
    }
    writeRowByHeaderMap_(penSheet, penHm, foundPenRow, buildPenempatanRowObj_(user));

    // Sync Users sheet (preserve ID rename if previousId !== newId)
    var userSheet = ensureSheetWithHeaders_(ss, 'Users', SAPADAI_SHEETS.Users);
    var userHm = getHeaderMap_(userSheet);
    var idColUser = userHm.map.id;
    var foundUserRow = -1;
    var userLast = userSheet.getLastRow();
    if (userLast >= 2 && idColUser !== undefined) {
      var userIds = userSheet.getRange(2, idColUser + 1, userLast - 1, 1).getValues();
      for (var uIdx = 0; uIdx < userIds.length; uIdx++) {
        var uCur = String(userIds[uIdx][0] || '').trim();
        if (uCur === prevId || uCur === newId) {
          foundUserRow = uIdx + 2;
          break;
        }
      }
    }
    var preparedUser = Object.assign({}, user);
    if (preparedUser.whatsapp) preparedUser.whatsapp = asSheetTextPhone_(preparedUser.whatsapp);
    if (Array.isArray(preparedUser.roles)) preparedUser.roles = JSON.stringify(preparedUser.roles);
    if (preparedUser.profil) preparedUser.profilJson = JSON.stringify(preparedUser.profil);
    writeRowByHeaderMap_(userSheet, userHm, foundUserRow, preparedUser);

    // Update Riwayat sheet if ID_Dai was renamed and/or recordHistory is true
    var riwSheet = ensureSheetWithHeaders_(ss, 'Riwayat', SAPADAI_SHEETS.Riwayat);
    var riwHm = getHeaderMap_(riwSheet);
    if (prevId !== newId && riwSheet.getLastRow() >= 2 && riwHm.map.ID_Dai !== undefined) {
      var riwRange = riwSheet.getRange(2, riwHm.map.ID_Dai + 1, riwSheet.getLastRow() - 1, 1);
      var riwVals = riwRange.getValues();
      var changed = false;
      for (var k = 0; k < riwVals.length; k++) {
        if (String(riwVals[k][0] || '').trim() === prevId) {
          riwVals[k][0] = newId;
          changed = true;
        }
      }
      if (changed) riwRange.setValues(riwVals);
    }

    if (payload.recordHistory) {
      var h = payload.historyEntry || {};
      writeRowByHeaderMap_(riwSheet, riwHm, -1, {
        ID_Riwayat: String(h.idRiwayat || ('RWY-' + Date.now())),
        ID_Dai: newId,
        Nama: String(user.namaLengkap || '').trim(),
        Gender: user.gender === 'P' ? 'P' : 'L',
        Status: String(user.statusKeaktifan || 'Aktif').trim(),
        ID_Penempatan: String(user.idPenempatan || '').trim(),
        Unit: String(user.unitPenempatan || '').trim(),
        ID_Wilayah: String(user.idWilayah || '').trim(),
        Pulau: String(user.pulauPenempatan || '').trim(),
        Provinsi: String(user.provinsiPenempatan || '').trim(),
        Kabupaten: String(user.kabupatenPenempatan || '').trim(),
        Kecamatan: String(user.kecamatanPenempatan || '').trim(),
        Kelurahan: String(user.kelurahanPenempatan || '').trim(),
        SK_Penempatan: String(user.skPenempatan || user.nomorSK || '').trim(),
        TanggalMutasi: String(user.tanggalMutasi || user.tanggalSK || todayWita_()).trim()
      });
    }

    return { ok: true, id: newId, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function batchImportPenempatan_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (rows.length === 0) return { ok: true, added: 0, updated: 0 };

    var ss = getSpreadsheet_();
    var penSheet = ensureSheetWithHeaders_(ss, 'Penempatan', SAPADAI_SHEETS.Penempatan);
    var penHm = getHeaderMap_(penSheet);
    var idCol = penHm.map.ID_Dai;
    var existingMap = {};
    var lastRow = penSheet.getLastRow();
    if (lastRow >= 2 && idCol !== undefined) {
      var ids = penSheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        var key = String(ids[i][0] || '').trim();
        if (key) existingMap[key] = i + 2;
      }
    }

    var added = 0;
    var updated = 0;
    var toAppend = [];

    rows.forEach(function(u) {
      var uid = String(u.id || '').trim();
      if (!uid) return;
      var rowObj = buildPenempatanRowObj_(u);
      var rowArr = penHm.headers.map(function(h) {
        var k = String(h || '').trim();
        var v = rowObj[k];
        return v === undefined || v === null ? '' : v;
      });
      if (existingMap[uid]) {
        penSheet.getRange(existingMap[uid], 1, 1, rowArr.length).setValues([rowArr]);
        updated++;
      } else {
        toAppend.push(rowArr);
        existingMap[uid] = lastRow + toAppend.length;
        added++;
      }
    });

    if (toAppend.length > 0) {
      penSheet.getRange(penSheet.getLastRow() + 1, 1, toAppend.length, penHm.headers.length).setValues(toAppend);
    }

    return { ok: true, added: added, updated: updated, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function upsertUnit_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var kode = String(payload.kode || '').trim();
    var unit = String(payload.unit || '').trim();
    if (!kode || !unit) return { ok: false, error: 'Kode dan Nama Unit wajib diisi' };

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'Unit', SAPADAI_SHEETS.Unit);
    var hm = getHeaderMap_(sheet);
    var unitCol = hm.map.Unit;
    var foundRow = -1;
    if (sheet.getLastRow() >= 2 && unitCol !== undefined) {
      var vals = sheet.getRange(2, unitCol + 1, sheet.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < vals.length; i++) {
        if (String(vals[i][0] || '').trim().toLowerCase() === unit.toLowerCase()) {
          foundRow = i + 2;
          break;
        }
      }
    }
    writeRowByHeaderMap_(sheet, hm, foundRow, { Kode: kode, Unit: unit });
    return { ok: true, kode: kode, unit: unit };
  } finally {
    lock.releaseLock();
  }
}

function deleteUnit_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var unit = String(payload.unit || '').trim();
    if (!unit) return { ok: false, error: 'Nama Unit wajib diisi' };
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'Unit', SAPADAI_SHEETS.Unit);
    var hm = getHeaderMap_(sheet);
    var unitCol = hm.map.Unit;
    if (sheet.getLastRow() >= 2 && unitCol !== undefined) {
      var vals = sheet.getRange(2, unitCol + 1, sheet.getLastRow() - 1, 1).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        if (String(vals[i][0] || '').trim().toLowerCase() === unit.toLowerCase()) {
          sheet.deleteRow(i + 2);
          return { ok: true, deleted: unit };
        }
      }
    }
    return { ok: true, deleted: '' };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   WAPISENDER GATEWAY CLIENT (ONLY WAPISENDER - NO RECHAT)
   ============================================================================ */

function wapisenderApiRequest_(method, path, bodyObj) {
  var baseUrl = getProp_('WAPISENDER_BASE_URL', 'https://wapisender.id/api').replace(/\\/+$/, '');
  var apiKey = getProp_('WAPISENDER_API_KEY', '');
  var deviceKey = getProp_('WAPISENDER_DEVICE_KEY', '');
  if (!apiKey) return { ok: false, status: 0, error: 'WAPISENDER_API_KEY belum diset di Script Properties' };

  var url = baseUrl + path;
  var payload = bodyObj ? Object.assign({}, bodyObj) : {};
  if (deviceKey && !payload.device_key) payload.device_key = deviceKey;

  var maxAttempts = 3;
  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    var options = {
      method: method.toLowerCase(),
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'x-api-key': apiKey,
        'Content-Type': 'application/json'
      },
      muteHttpExceptions: true
    };
    if (method.toUpperCase() !== 'GET') {
      options.payload = JSON.stringify(payload);
    }

    var res = UrlFetchApp.fetch(url, options);
    var code = res.getResponseCode();
    var text = res.getContentText() || '';
    var parsed = null;
    try { parsed = JSON.parse(text); } catch (e) {}

    if (code >= 200 && code < 300) {
      return { ok: true, status: code, data: parsed || text };
    }

    // HTTP 429 backoff (3s -> 6s)
    if (code === 429 && attempt < maxAttempts) {
      Utilities.sleep(attempt * 3000);
      continue;
    }

    // Transient 5xx retry once (3.5s)
    if (code >= 500 && attempt === 1) {
      Utilities.sleep(3500);
      continue;
    }

    return { ok: false, status: code, error: text.slice(0, 300), data: parsed };
  }
  return { ok: false, status: 500, error: 'Gagal menghubungi Wapisender setelah retry' };
}

function sendWapisenderMessage_(to, message, quotedId, quotedParticipant) {
  var body = { to: to, message: message };
  if (quotedId) body.quoted_id = quotedId;
  if (quotedParticipant) body.quoted_participant = quotedParticipant;

  var res = wapisenderApiRequest_('POST', '/message/send', body);
  // Fallback minimal payload if non-429 error occurred with quoted fields
  if (!res.ok && res.status !== 429 && (quotedId || quotedParticipant)) {
    res = wapisenderApiRequest_('POST', '/message/send', { to: to, message: message });
  }
  return res;
}

function sendWapisenderReaction_(chatJid, messageId, emoji) {
  if (!chatJid || !messageId) return { ok: false };
  return wapisenderApiRequest_('POST', '/message/reaction', {
    to: chatJid,
    message_id: messageId,
    emoji: emoji // '' clears the reaction
  });
}

/**
 * Validasi nomor WA massal: WAJIB mengirim array \`phones: [...]\`
 * (pengiriman parameter tunggal \`phone\` memicu HTTP 500 pada Wapisender).
 */
function validateWapisenderPhones_(phonesArray) {
  var list = Array.isArray(phonesArray) ? phonesArray : [phonesArray];
  var normalized = list.map(normalizeWhatsApp_).filter(Boolean);
  if (normalized.length === 0) return { ok: true, results: {} };

  var res = wapisenderApiRequest_('POST', '/device/validate', { phones: normalized });
  if (!res.ok) return res;

  var results = {};
  var items = (res.data && (res.data.data || res.data.results || res.data)) || [];
  if (Array.isArray(items)) {
    items.forEach(function(item) {
      var p = normalizeWhatsApp_(item.phone || item.number || item.jid || '');
      var active = Boolean(item.exists || item.registered || item.valid || item.is_whatsapp);
      if (p) results[p] = active ? 'Aktif' : 'Tidak Aktif';
    });
  }
  return { ok: true, results: results };
}

/**
 * Detail Grup WA: kirim groupJid mentah (JANGAN di-encode %40).
 */
function getWapisenderGroupDetail_(groupJid) {
  var rawJid = String(groupJid || '').trim();
  if (!rawJid) return { ok: false, error: 'groupJid wajib diisi' };
  return wapisenderApiRequest_('GET', '/groups/' + rawJid, null);
}

/**
 * Auto-clear reaksi ✅ 2 menit setelah penanya membalas pesan baru.
 */
function cleanupExpiredCheckmarkReactions_() {
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty('PENDING_CHECKMARK_CLEARS');
  if (!raw) return;
  try {
    var list = JSON.parse(raw);
    var now = Date.now();
    var remaining = [];
    list.forEach(function(item) {
      if (now >= item.clearAtMs) {
        sendWapisenderReaction_(item.chatJid, item.messageId, '');
      } else {
        remaining.push(item);
      }
    });
    props.setProperty('PENDING_CHECKMARK_CLEARS', JSON.stringify(remaining));
  } catch (e) {}
}

/* ============================================================================
   GEMINI MULTI-KEY POOL & RAG ENGINE
   ============================================================================ */

function getReadyApiKeys_() {
  var keys = readSheetObjects_('ApiKeys').filter(function(k) {
    return String(k.status).toUpperCase() === 'ACTIVE' &&
      String(k.health_state).toUpperCase() === 'READY' &&
      String(k.api_key || '').trim() !== '';
  });
  keys.sort(function(a, b) { return Number(a.priority || 99) - Number(b.priority || 99); });
  if (keys.length === 0 && getProp_('GEMINI_API_KEY', '')) {
    keys.push({ key_id: 'PROP-DEFAULT', label: 'Script Property Key', api_key: getProp_('GEMINI_API_KEY', ''), priority: 1 });
  }
  return keys;
}

function searchRagChunks_(question, maxChunks) {
  var chunks = readSheetObjects_('Chunks');
  var tokens = String(question || '').toLowerCase().replace(/[^a-z0-9\\s]/g, ' ').split(/\\s+/).filter(function(t) {
    return t.length >= 3;
  });
  var scored = [];
  chunks.forEach(function(ch) {
    var hay = (String(ch.citation_title || '') + ' ' + String(ch.content || '')).toLowerCase();
    var score = 0;
    tokens.forEach(function(tok) { if (hay.indexOf(tok) !== -1) score += 2; });
    if (score > 0) scored.push({ chunk: ch, score: score });
  });
  scored.sort(function(a, b) { return b.score - a.score; });
  return scored.slice(0, maxChunks || 3).map(function(s) { return s.chunk; });
}

function callGeminiWithKeyPool_(question, matchedChunks, modelName) {
  var keys = getReadyApiKeys_();
  if (keys.length === 0) {
    return { ok: false, quotaExhausted: true, error: 'Semua API Key Gemini sedang cooldown/nonaktif' };
  }
  var contextText = matchedChunks.map(function(c, idx) {
    return '[Dokumen #' + (idx + 1) + ' - ' + c.citation_title + ']\\n' + c.content;
  }).join('\\n\\n');

  var prompt =
    'Anda adalah asisten informasi resmi SAPADAI Wahdah Islamiyah. ' +
    'Jawab HANYA berdasarkan konteks dokumen berikut. Jangan mengarang fakta di luar dokumen. ' +
    'Sertakan daftar "*Sumber Referensi:*" di bagian akhir.\\n\\nKONTEKS:\\n' +
    contextText + '\\n\\nPERTANYAAN:\\n' + question;

  var model = modelName || 'gemini-2.5-flash';
  for (var i = 0; i < keys.length; i++) {
    var slot = keys[i];
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(slot.api_key);
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 700 }
      })
    });
    var code = res.getResponseCode();
    if (code >= 200 && code < 300) {
      var data = JSON.parse(res.getContentText());
      var answer = (((data.candidates || [])[0] || {}).content || {}).parts ? data.candidates[0].content.parts[0].text : '';
      return { ok: true, answer: answer, keyId: slot.key_id };
    }
    if (code === 429) {
      // Mark key COOLDOWN and rotate to next priority key
      if (slot.key_id && slot.key_id !== 'PROP-DEFAULT') {
        upsertById_('ApiKeys', 'key_id', Object.assign({}, slot, {
          health_state: 'COOLDOWN',
          cooldown_until_wita: '16:00 WITA',
          total_429: Number(slot.total_429 || 0) + 1,
          last_error: 'HTTP 429 RESOURCE_EXHAUSTED'
        }));
      }
      continue;
    }
  }
  return { ok: false, quotaExhausted: true, error: 'Seluruh key dalam pool gagal / 429' };
}

function saveDiagnosticChannel_(channelKey, traceObj) {
  PropertiesService.getScriptProperties().setProperty(channelKey, JSON.stringify(traceObj));
}

/* ============================================================================
   WEB APP ENDPOINTS (doGet & doPost)
   ============================================================================ */

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
  if (action === 'ping') {
    return jsonOut_({
      ok: true,
      app: 'SAPADAI GAS API (Wapisender + AI RAG)',
      timestamp: nowWita_()
    });
  }
  if (action === 'bootstrap') {
    return jsonOut_({
      ok: true,
      data: {
        users: mergeUsersAndPenempatan_(),
        units: readUnitsForApp_(),
        placementHistory: readPlacementHistoryForApp_(),
        reports: readSheetObjects_('LaporanKinerja'),
        kafalah: readSheetObjects_('Kafalah'),
        leaves: readSheetObjects_('Perizinan'),
        documents: readSheetObjects_('Dokumen'),
        contacts: readSheetObjects_('Narahubung')
      },
      timestamp: nowWita_()
    });
  }
  return jsonOut_({ ok: false, error: 'Action GET tidak dikenal: ' + action });
}

function doPost(e) {
  var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
  var body = {};
  try { body = JSON.parse(rawBody); } catch (err) {
    return jsonOut_({ ok: false, error: 'JSON payload tidak valid' });
  }

  // 1. Jalur Webhook Masuk dari Wapisender
  if (body.event || body.message || body.from || body.sender) {
    return handleWapisenderWebhook_(body);
  }

  // 2. Jalur API Panel Frontend SAPADAI
  var action = String(body.action || '');
  var adminToken = getProp_('ADMIN_TOKEN', '');
  var protectedActions = ['validatePhones', 'groupDetail', 'testQuery', 'setupSheets'];
  if (protectedActions.indexOf(action) !== -1 && adminToken && body.adminToken !== adminToken) {
    return jsonOut_({ ok: false, error: 'Unauthorized: adminToken tidak cocok' });
  }

  if (action === 'setupSheets') return jsonOut_(setupSheets());
  if (action === 'upsertUser') return jsonOut_(upsertById_('Users', 'id', body.payload));
  if (action === 'saveMutasi') return jsonOut_(saveMutasi_(body.payload || {}));
  if (action === 'batchImportPenempatan') return jsonOut_(batchImportPenempatan_(body.payload || {}));
  if (action === 'upsertUnit') return jsonOut_(upsertUnit_(body.payload || {}));
  if (action === 'deleteUnit') return jsonOut_(deleteUnit_(body.payload || {}));
  if (action === 'upsertReport') return jsonOut_(upsertById_('LaporanKinerja', 'id', body.payload));
  if (action === 'upsertKafalah') return jsonOut_(upsertById_('Kafalah', 'id', body.payload));
  if (action === 'upsertLeave') return jsonOut_(upsertById_('Perizinan', 'id', body.payload));
  if (action === 'upsertDocument') return jsonOut_(upsertById_('Dokumen', 'id', body.payload));
  if (action === 'upsertContact') return jsonOut_(upsertById_('Narahubung', 'id', body.payload));

  if (action === 'validatePhones') {
    return jsonOut_(validateWapisenderPhones_((body.payload || {}).phones || []));
  }
  if (action === 'groupDetail') {
    return jsonOut_(getWapisenderGroupDetail_((body.payload || {}).groupJid));
  }
  if (action === 'requestPasswordToken') {
    return jsonOut_(requestPasswordToken_(body.payload || {}));
  }
  if (action === 'verifyPasswordToken') {
    return jsonOut_(verifyPasswordToken_(body.payload || {}));
  }
  if (action === 'sendDualNotification') {
    return jsonOut_(sendDualNotification_(body.payload || {}));
  }
  if (action === 'testQuery') {
    var q = String((body.payload || {}).question || '').trim();
    var matched = searchRagChunks_(q, 3);
    if (matched.length === 0) {
      return jsonOut_({
        ok: true,
        answer: 'Mohon maaf, informasi tersebut belum tersedia pada dokumen resmi SAPADAI yang terindeks.',
        citations: [],
        matchedChunks: 0
      });
    }
    var ai = callGeminiWithKeyPool_(q, matched, 'gemini-2.5-flash');
    var cites = matched.map(function(m) { return m.citation_title; });
    return jsonOut_({
      ok: ai.ok,
      answer: ai.ok ? ai.answer : ai.error,
      citations: cites,
      matchedChunks: matched.length
    });
  }

  return jsonOut_({ ok: false, error: 'Action POST tidak dikenal: ' + action });
}

/* ============================================================================
   EMAIL NOTIFICATION (ALIAS lajnahdai.dpp@gmail.com) & 5-MINUTE OTP TOKEN
   ============================================================================ */

function sendSapadaiEmail_(toEmail, subject, plainText, htmlBody, aliasOverride, senderNameOverride) {
  if (!toEmail || String(toEmail).indexOf('@') === -1) {
    return { ok: false, error: 'Alamat email penerima tidak valid' };
  }
  var alias = aliasOverride || getProp_('EMAIL_SENDER_ALIAS', 'lajnahdai.dpp@gmail.com');
  var senderName = senderNameOverride || getProp_('EMAIL_SENDER_NAME', 'SAPADAI — Lajnah Dai Utusan DPP Wahdah Islamiyah');
  var options = {
    name: senderName,
    replyTo: alias,
    htmlBody: htmlBody || plainText.replace(/\\n/g, '<br>')
  };
  try {
    // Coba kirim menggunakan alias Send-As Gmail (lajnahdai.dpp@gmail.com)
    var aliases = GmailApp.getAliases();
    if (aliases.indexOf(alias) !== -1) {
      options.from = alias;
    }
    GmailApp.sendEmail(toEmail, subject, plainText, options);
    return { ok: true, usedAlias: options.from || alias };
  } catch (err) {
    try {
      MailApp.sendEmail({
        to: toEmail,
        subject: subject,
        body: plainText,
        htmlBody: options.htmlBody,
        name: senderName,
        replyTo: alias
      });
      return { ok: true, usedAlias: alias, fallbackMailApp: true };
    } catch (err2) {
      return { ok: false, error: String(err2) };
    }
  }
}

function requestPasswordToken_(payload) {
  var userId = String(payload.userId || '').trim();
  var wa = normalizeWhatsApp_(payload.whatsapp || '');
  var email = String(payload.email || '').trim();
  var nama = String(payload.namaLengkap || 'Dai Utusan');
  var ttlMinutes = Math.max(1, Number(payload.ttlMinutes || 5));
  var ttlSeconds = ttlMinutes * 60; // Default 300 detik = 5 menit
  if (!userId) return { ok: false, error: 'userId wajib diisi' };

  var code = String(Math.floor(100000 + Math.random() * 900000));
  var cache = CacheService.getScriptCache();
  cache.put('OTP_' + userId, JSON.stringify({
    code: code,
    expiresAtMs: Date.now() + ttlSeconds * 1000,
    wa: wa,
    email: email
  }), ttlSeconds);

  var waMsg =
    '*[SAPADAI — KODE KEAMANAN]*\\n' +
    'Assalamualaikum ' + nama + ',\\n\\n' +
    'Kode Token Ganti/Reset Kata Sandi Anda:\\n' +
    '*' + code + '*\\n\\n' +
    'Berlaku selama *' + ttlMinutes + ' menit* saja (sekali pakai).\\n' +
    'Jangan berikan kode ini kepada siapa pun.';

  var subject = '[SAPADAI] Kode Token Keamanan Kata Sandi (Berlaku ' + ttlMinutes + ' Menit)';
  var htmlBody =
    '<div style="font-family:Montserrat,Arial,sans-serif;max-width:520px;padding:24px;border:1px solid #d5e2df;border-radius:14px;">' +
    '<h2 style="color:#016a5c;margin:0 0 12px;">SAPADAI — Verifikasi Kata Sandi</h2>' +
    '<p style="color:#334155;font-size:14px;">Assalamualaikum <strong>' + nama + '</strong>,</p>' +
    '<p style="color:#334155;font-size:14px;">Gunakan kode token berikut untuk menyelesaikan pergantian kata sandi akun Anda:</p>' +
    '<div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#016a5c;background:#f0f7f6;padding:14px;text-align:center;border-radius:10px;margin:16px 0;">' + code + '</div>' +
    '<p style="color:#64748b;font-size:12px;">Token ini <strong>hanya berlaku selama ' + ttlMinutes + ' menit</strong> dan otomatis hangus setelah digunakan. Dikirim resmi oleh Lajnah Dai Utusan DPP Wahdah Islamiyah.</p>' +
    '</div>';

  var waRes = wa ? sendWapisenderMessage_(wa, waMsg) : { ok: false };
  var emailRes = email ? sendSapadaiEmail_(email, subject, waMsg, htmlBody, payload.emailAlias, payload.senderName) : { ok: false };

  return {
    ok: true,
    ttlSeconds: ttlSeconds,
    waSent: waRes.ok,
    emailSent: emailRes.ok
  };
}

function verifyPasswordToken_(payload) {
  var userId = String(payload.userId || '').trim();
  var token = String(payload.token || '').trim();
  if (!userId || !token) return { ok: false, error: 'userId dan token wajib diisi' };

  var cache = CacheService.getScriptCache();
  var raw = cache.get('OTP_' + userId);
  if (!raw) {
    return { ok: false, expired: true, error: 'Token tidak ditemukan atau sudah kedaluwarsa (batas 5 menit).' };
  }
  var parsed = JSON.parse(raw);
  if (Date.now() > Number(parsed.expiresAtMs || 0)) {
    cache.remove('OTP_' + userId);
    return { ok: false, expired: true, error: 'Token sudah kedaluwarsa setelah 5 menit.' };
  }
  if (String(parsed.code) !== token) {
    return { ok: false, error: 'Kode token tidak cocok.' };
  }
  // Sekali pakai: hapus segera dari cache
  cache.remove('OTP_' + userId);
  return { ok: true, verifiedAt: nowWita_() };
}

function sendDualNotification_(payload) {
  var wa = normalizeWhatsApp_(payload.recipientWa || '');
  var email = String(payload.recipientEmail || '').trim();
  var subject = String(payload.subject || '[SAPADAI] Notifikasi Resmi');
  var bodyText = String(payload.bodyText || '');
  var waRes = wa ? sendWapisenderMessage_(wa, '*' + subject + '*\\n\\n' + bodyText) : { ok: false };
  var emailRes = email ? sendSapadaiEmail_(email, subject, bodyText, '', payload.emailAlias, payload.senderName) : { ok: false };
  return { ok: waRes.ok || emailRes.ok, waSent: waRes.ok, emailSent: emailRes.ok };
}

function handleWapisenderWebhook_(payload) {
  cleanupExpiredCheckmarkReactions_();
  var keysStr = Object.keys(payload || {}).join(', ');

  // Pisahkan Event Status / Ack agar tidak menimpa jejak pesan masuk (3 Jalur Diagnostik)
  if (payload.event && /ack|status|receipt|presence/i.test(String(payload.event))) {
    saveDiagnosticChannel_('LAST_STATUS_WEBHOOK', {
      timestampWita: nowWita_(),
      status: String(payload.event),
      reason: 'Event status sistem dipisahkan dari jalur pesan masuk',
      payloadKeys: keysStr
    });
    return jsonOut_({ ok: true, ignored: true, channel: 'status' });
  }

  var text = String(payload.message || payload.text || (payload.data && payload.data.message) || '').trim();
  var fromJid = String(payload.from || payload.chat_id || (payload.data && payload.data.from) || '');
  var senderJid = String(payload.sender || payload.participant || fromJid);
  var messageId = String(payload.message_id || payload.id || '');
  var isGroup = fromJid.indexOf('@g.us') !== -1;

  saveDiagnosticChannel_('LAST_WEBHOOK', {
    timestampWita: nowWita_(),
    status: 'RECEIVED',
    chatType: isGroup ? 'group' : 'private',
    senderId: normalizeWhatsApp_(senderJid.split('@')[0]),
    groupId: isGroup ? fromJid : '-',
    textPreview: text.slice(0, 120),
    payloadKeys: keysStr
  });

  if (!text || !fromJid) return jsonOut_({ ok: true, ignored: true });

  var lower = text.toLowerCase();
  // Perintah cepat Cek Kuota (0-Token) di Grup Admin Bot
  if (/^(cek kuota|kuota|status kuota|sisa kuota)$/i.test(lower)) {
    var readyCount = getReadyApiKeys_().length;
    var reportMsg = '*STATUS KUOTA BOT SAPADAI*\\nTanggal: ' + todayWita_() +
      '\\nAPI Key Siap: ' + readyCount + '\\nReset Kuota: 16:00 WITA';
    var sentQuota = sendWapisenderMessage_(fromJid, reportMsg, messageId, senderJid);
    return jsonOut_({ ok: sentQuota.ok, command: 'cek_kuota' });
  }

  // Reaksi pintar ⏳ saat mulai memproses AI
  sendWapisenderReaction_(fromJid, messageId, '⏳');

  var matched = searchRagChunks_(text, 3);
  var answerText = '';
  var statusLog = 'SENT';
  if (matched.length === 0) {
    answerText = 'Mohon maaf, informasi tersebut belum ditemukan pada dokumen resmi SAPADAI.';
    statusLog = 'NOT_FOUND';
  } else {
    var aiRes = callGeminiWithKeyPool_(text, matched, 'gemini-2.5-flash');
    if (aiRes.ok) {
      answerText = aiRes.answer;
    } else {
      answerText = 'Mohon maaf, kuota AI harian sedang penuh dan akan reset pukul 16:00 WITA.';
      statusLog = 'QUOTA_EXHAUSTED';
    }
  }

  var sendRes = sendWapisenderMessage_(fromJid, answerText, messageId, senderJid);
  if (sendRes.ok) {
    Utilities.sleep(1200);
    sendWapisenderReaction_(fromJid, messageId, '✅');
  } else {
    sendWapisenderReaction_(fromJid, messageId, '');
  }

  saveDiagnosticChannel_('LAST_WEBHOOK_TRACE', {
    timestampWita: nowWita_(),
    status: statusLog,
    sendOk: sendRes.ok,
    sendError: sendRes.error || '',
    textPreview: text.slice(0, 100)
  });

  return jsonOut_({ ok: sendRes.ok, status: statusLog });
}`;
