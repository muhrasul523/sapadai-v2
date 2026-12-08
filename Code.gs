/**
 * ============================================================================
 * SAPADAI — Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan
 * Wahdah Islamiyah | Google Apps Script Backend API (Ramping 7 Sheet Terpadu)
 * ============================================================================
 * Arsitektur 7 Sheet Ramping:
 * 1. SDM             : Akun SDM Dai/Daiyah & Pengurus (ID SDI/SDA, Nama, WA, Gender, Role, Profil, Tanggungan)
 * 2. Penempatan      : Master Penempatan Aktif Dai & Daiyah (DPP–DPR / MWP–MWR, Wilayah Kemendagri, SK)
 * 3. Riwayat         : Arsip Riwayat SK & Mutasi Penempatan
 * 4. LaporanKinerja  : Laporan Kinerja Bulanan Dai/Daiyah
 * 5. Kafalah         : Rekap Kinerja & Penyaluran Kafalah
 * 6. Perizinan       : Pengajuan Izin & Cuti
 * 7. InformasiPublik : Terpadu untuk Dokumen, Narahubung, Master Unit, & Identitas/Logo Aplikasi
 *
 * Cara Deploy / Pembaruan:
 * 1. Buka Google Spreadsheet SAPADAI -> Extensions -> Apps Script.
 * 2. Tempel seluruh isi Code.gs ini lalu klik Save.
 * 3. Pilih fungsi `setupSheets` lalu klik Run (membuat 7 sheet inti, migrasi data
 *    Users/Unit lama bila ada, dan memicu izin Gmail + UrlFetch).
 * 4. (Opsional) Jalankan fungsi `cleanupUnusedSheets` untuk menghapus sheet lama
 *    yang sudah tidak dipakai agar Spreadsheet ringan & cepat.
 * 5. Deploy -> Manage deployments -> Edit -> New version -> Deploy (Execute as: Me,
 *    Who has access: Anyone).
 * 6. Masukkan URL Web App (/exec) di SAPADAI -> Pengaturan -> Backend & Data Live.
 */

var SAPADAI_SHEETS = {
  SDM: [
    'id', 'namaLengkap', 'role', 'roles', 'gender', 'whatsapp', 'email',
    'akunTerverifikasi', 'passwordUpdatedAt', 'kategoriWilayah', 'linkSKDrive',
    'profilJson', 'tanggunganJson'
  ],
  Penempatan: [
    'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah',
    'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
    'SK_Penempatan', 'TanggalMutasi', 'LastUpdate'
  ],
  Riwayat: [
    'ID_Riwayat', 'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit',
    'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
    'SK_Penempatan', 'TanggalMutasi'
  ],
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
  InformasiPublik: [
    'id', 'tipe', 'judulAtauNama', 'kategoriAtauJabatan', 'deskripsiAtauDivisi',
    'nomorAtauWa', 'visibilityAtauJam', 'fileUrlAtauCakupan', 'formatFile',
    'ukuranFile', 'updatedAt', 'publikAtauPengunggah'
  ]
};

var OFFICIAL_UNITS_SEED = [
  ['193', 'DPP'],
  ['102', 'DPW'],
  ['103', 'DPD'],
  ['104', 'DPC'],
  ['105', 'DPR'],
  ['193', 'MWP'],
  ['102', 'MWW'],
  ['103', 'MWD'],
  ['104', 'MWC'],
  ['105', 'MWR'],
  ['106', 'Pendidikan/Ponpes WI'],
  ['106', 'Internal lainnya'],
  ['191', 'STIBA'],
  ['192', 'Sekolah Dai'],
  ['192', 'Sekolah Daiyah'],
  ['194', 'DPP lainnya'],
  ['195', 'Lajnah Dai'],
  ['196', 'WIZ'],
  ['197', 'Sekolah Pusat'],
  ['198', 'Lainnya'],
  ['199', 'Eksternal']
];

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

function formatDateIso_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Makassar', 'yyyy-MM-dd');
  }
  return String(val).trim();
}

function normalizeWhatsApp_(raw) {
  var digits = String(raw || '').replace(/\D/g, '');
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

function inferGenderFromId_(idVal, rawGender) {
  var g = String(rawGender || '').trim().toUpperCase();
  if (g === 'P' || g.indexOf('PEREMPUAN') === 0 || g.indexOf('DAIYAH') !== -1) return 'P';
  if (g === 'L' || g.indexOf('LAKI') === 0) return 'L';
  var idUpper = String(idVal || '').trim().toUpperCase();
  if (
    idUpper.indexOf('SDA') === 0 ||
    idUpper.indexOf('SDY') === 0 ||
    idUpper.indexOf('DYH') === 0 ||
    idUpper.indexOf('DYT') === 0
  ) {
    return 'P';
  }
  return 'L';
}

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

/**
 * Jalankan SEKALI di editor Apps Script.
 * Membuat 7 sheet inti, migrasi data lama Users -> SDM (jika SDM kosong),
 * membersihkan 3 kolom lama di Penempatan, dan memicu izin Gmail + UrlFetch.
 */
function setupSheets() {
  var ss = getSpreadsheet_();
  Object.keys(SAPADAI_SHEETS).forEach(function(name) {
    ensureSheetWithHeaders_(ss, name, SAPADAI_SHEETS[name]);
  });

  // Migrasi aman dari sheet lama "Users" ke "SDM" jika SDM masih kosong
  var sdmSheet = ss.getSheetByName('SDM');
  var oldUsers = readSheetObjects_('Users', false);
  if (sdmSheet && sdmSheet.getLastRow() < 2 && oldUsers.length > 0) {
    var sdmHm = getHeaderMap_(sdmSheet);
    oldUsers.forEach(function(u) {
      var prep = Object.assign({}, u);
      if (prep.whatsapp) prep.whatsapp = asSheetTextPhone_(prep.whatsapp);
      if (Array.isArray(prep.roles)) prep.roles = JSON.stringify(prep.roles);
      if (prep.profil && !prep.profilJson) prep.profilJson = JSON.stringify(prep.profil);
      if (prep.tanggungan && !prep.tanggunganJson) prep.tanggunganJson = JSON.stringify(prep.tanggungan);
      writeRowByHeaderMap_(sdmSheet, sdmHm, -1, prep);
    });
  }

  // Hapus 3 kolom tidak dipakai (WA, TahunAngkatan, AsalAlumni) dari Sheet Penempatan
  var penSheet = ss.getSheetByName('Penempatan');
  if (penSheet && penSheet.getLastColumn() > 0) {
    var headers = penSheet.getRange(1, 1, 1, penSheet.getLastColumn()).getValues()[0];
    var dropNames = ['WA', 'TahunAngkatan', 'AsalAlumni'];
    for (var col = headers.length; col >= 1; col--) {
      var hName = String(headers[col - 1] || '').trim();
      if (dropNames.indexOf(hName) !== -1) {
        penSheet.deleteColumn(col);
      }
    }
  }

  // Picu otorisasi Gmail & UrlFetch langsung
  var gmailAliases = [];
  try {
    gmailAliases = GmailApp.getAliases();
  } catch (e) {
    gmailAliases = ['(Perlu otorisasi ulang GmailApp)'];
  }

  return {
    ok: true,
    sheets: Object.keys(SAPADAI_SHEETS).length,
    gmailAliases: gmailAliases,
    timestamp: nowWita_()
  };
}

/**
 * Opsional: menghapus sheet lama yang tidak dipakai agar Spreadsheet ramping (7 sheet saja).
 */
function cleanupUnusedSheets() {
  var ss = getSpreadsheet_();
  var unused = [
    'Settings', 'Documents', 'Chunks', 'ChatLogs',
    'RateLimits', 'QuotaUsage', 'ApiKeys',
    'Users', 'Unit', 'Dokumen', 'Narahubung'
  ];
  var removed = [];
  unused.forEach(function(name) {
    var sh = ss.getSheetByName(name);
    if (sh && ss.getSheets().length > 1) {
      ss.deleteSheet(sh);
      removed.push(name);
    }
  });
  return { ok: true, removed: removed, remainingSheets: ss.getSheets().length };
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

function readSheetObjects_(sheetName, createIfMissing) {
  var ss = getSpreadsheet_();
  var sheet = createIfMissing === false
    ? ss.getSheetByName(sheetName)
    : ensureSheetWithHeaders_(ss, sheetName, SAPADAI_SHEETS[sheetName] || ['id']);
  if (!sheet) return [];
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
      if (key === 'tanggunganJson' && typeof val === 'string' && val) {
        try { obj.tanggungan = JSON.parse(val); } catch (e) {}
      }
      if (key === 'customAnswersJson' && typeof val === 'string' && val) {
        try { obj.customAnswers = JSON.parse(val); } catch (e) {}
      }
      obj[key] = val;
    });
    return obj;
  });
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
    if (Array.isArray(prepared.tanggungan)) prepared.tanggunganJson = JSON.stringify(prepared.tanggungan);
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

    writeRowByHeaderMap_(sheet, hm, foundRow, prepared);
    return { ok: true, id: targetId };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   PENGATURAN SDM, PENEMPATAN, RIWAYAT SK, UNIT, BRANDING & INFORMASI PUBLIK
   ============================================================================ */

function readPlacementHistoryForApp_() {
  var rows = readSheetObjects_('Riwayat');
  return rows.map(function(r, idx) {
    var idDai = String(r.ID_Dai || r.idDai || '').trim();
    var inferredGender = inferGenderFromId_(idDai, r.Gender || r.gender);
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

function mergeSdmAndPenempatan_() {
  var sdmList = readSheetObjects_('SDM');
  // Fallback baca sheet Users lama bila SDM masih kosong
  if (sdmList.length === 0) {
    sdmList = readSheetObjects_('Users', false);
  }
  var penempatan = readSheetObjects_('Penempatan');
  var byId = {};
  var merged = [];

  sdmList.forEach(function(u) {
    var uid = String(u.id || '').trim();
    if (!uid) return;
    if (!u.profil || typeof u.profil !== 'object') {
      u.profil = {
        tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'Menikah',
        jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
        tahunTugasMulai: '', alamatDomisili: '',
        kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
      };
    }
    if (!Array.isArray(u.tanggungan)) u.tanggungan = [];
    u.gender = inferGenderFromId_(uid, u.gender);
    byId[uid] = u;
    merged.push(u);
  });

  penempatan.forEach(function(p) {
    var pid = String(p.ID_Dai || p.id || '').trim();
    if (!pid) return;
    var nama = String(p.Nama || '').trim();
    var rawStatus = String(p.Status || 'Aktif').trim() || 'Aktif';
    var gender = inferGenderFromId_(pid, p.Gender);
    var sk = String(p.SK_Penempatan || '').trim();
    var tglMutasi = formatDateIso_(p.TanggalMutasi);
    var lastUpd = String(p.LastUpdate || '').trim();

    if (byId[pid]) {
      var u = byId[pid];
      if (nama) u.namaLengkap = nama;
      if (rawStatus) u.statusKeaktifan = rawStatus;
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
    } else {
      var defaultRole = gender === 'P' ? 'daiyah' : 'dai';
      var created = {
        id: pid,
        namaLengkap: nama || pid,
        role: defaultRole,
        roles: [defaultRole],
        gender: gender,
        whatsapp: '',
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
        profil: {
          tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'Menikah',
          jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
          tahunTugasMulai: '', alamatDomisili: '',
          kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
        },
        tanggungan: []
      };
      byId[pid] = created;
      merged.push(created);
    }
  });

  return merged;
}

function readInformasiPublikForApp_() {
  var rows = readSheetObjects_('InformasiPublik');
  var docs = [];
  var contacts = [];
  var customUnits = [];
  var branding = null;

  rows.forEach(function(r) {
    var tipe = String(r.tipe || '').toUpperCase();
    if (tipe === 'DOKUMEN') {
      docs.push({
        id: String(r.id || ''),
        judul: String(r.judulAtauNama || ''),
        kategori: String(r.kategoriAtauJabatan || 'Panduan Pelaporan'),
        deskripsi: String(r.deskripsiAtauDivisi || ''),
        nomorDokumen: String(r.nomorAtauWa || ''),
        visibility: String(r.visibilityAtauJam || 'Publik'),
        fileUrl: String(r.fileUrlAtauCakupan || ''),
        formatFile: String(r.formatFile || 'PDF'),
        ukuranFile: String(r.ukuranFile || ''),
        updatedAt: formatDateIso_(r.updatedAt),
        diunggahOleh: String(r.publikAtauPengunggah || '')
      });
    } else if (tipe === 'NARAHUBUNG') {
      contacts.push({
        id: String(r.id || ''),
        nama: String(r.judulAtauNama || ''),
        jabatan: String(r.kategoriAtauJabatan || ''),
        divisi: String(r.deskripsiAtauDivisi || ''),
        whatsapp: normalizeWhatsApp_(r.nomorAtauWa || ''),
        jamLayanan: String(r.visibilityAtauJam || ''),
        cakupan: String(r.fileUrlAtauCakupan || 'Publik & Umum'),
        publik: String(r.publikAtauPengunggah).toLowerCase() !== 'false'
      });
    } else if (tipe === 'UNIT') {
      var kode = String(r.kategoriAtauJabatan || '').trim();
      var unit = String(r.judulAtauNama || '').trim();
      if (kode && unit) customUnits.push({ kode: kode, unit: unit });
    } else if (tipe === 'BRANDING') {
      try {
        branding = JSON.parse(String(r.deskripsiAtauDivisi || '{}'));
      } catch (e) {}
    }
  });

  // Fallback baca sheet lama Dokumen / Narahubung / Unit jika belum migrasi
  if (docs.length === 0) {
    var oldDocs = readSheetObjects_('Dokumen', false);
    if (oldDocs.length > 0) docs = oldDocs;
  }
  if (contacts.length === 0) {
    var oldContacts = readSheetObjects_('Narahubung', false);
    if (oldContacts.length > 0) contacts = oldContacts;
  }
  if (customUnits.length === 0) {
    var oldUnits = readSheetObjects_('Unit', false);
    oldUnits.forEach(function(u) {
      var k = String(u.Kode || u.kode || '').trim();
      var n = String(u.Unit || u.unit || '').trim();
      if (k && n) customUnits.push({ kode: k, unit: n });
    });
  }
  if (customUnits.length === 0) {
    customUnits = OFFICIAL_UNITS_SEED.map(function(pair) {
      return { kode: pair[0], unit: pair[1] };
    });
  }

  return { documents: docs, contacts: contacts, units: customUnits, branding: branding };
}

function upsertInformasiPublik_(tipe, payload) {
  if (tipe === 'DOKUMEN') {
    return upsertById_('InformasiPublik', 'id', {
      id: payload.id,
      tipe: 'DOKUMEN',
      judulAtauNama: payload.judul || '',
      kategoriAtauJabatan: payload.kategori || 'Panduan Pelaporan',
      deskripsiAtauDivisi: payload.deskripsi || '',
      nomorAtauWa: payload.nomorDokumen || '',
      visibilityAtauJam: payload.visibility || 'Publik',
      fileUrlAtauCakupan: payload.fileUrl || '',
      formatFile: payload.formatFile || 'PDF',
      ukuranFile: payload.ukuranFile || '',
      updatedAt: payload.updatedAt || todayWita_(),
      publikAtauPengunggah: payload.diunggahOleh || ''
    });
  }
  if (tipe === 'BRANDING') {
    return upsertById_('InformasiPublik', 'id', {
      id: 'APP_BRANDING',
      tipe: 'BRANDING',
      judulAtauNama: String(payload.appName || 'SAPADAI'),
      kategoriAtauJabatan: String(payload.appShortName || 'SAPADAI'),
      deskripsiAtauDivisi: JSON.stringify(payload || {}),
      nomorAtauWa: '',
      visibilityAtauJam: String(payload.themeColor || '#016a5c'),
      fileUrlAtauCakupan: String(payload.ogImagePublicUrl || ''),
      formatFile: 'JSON',
      ukuranFile: '',
      updatedAt: todayWita_(),
      publikAtauPengunggah: 'true'
    });
  }
  if (tipe === 'UNIT') {
    var unitName = String(payload.unit || '').trim();
    var kode = String(payload.kode || '').trim();
    if (!kode || !unitName) return { ok: false, error: 'Kode dan Nama Unit wajib diisi' };
    return upsertById_('InformasiPublik', 'id', {
      id: 'UNIT-' + unitName.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
      tipe: 'UNIT',
      judulAtauNama: unitName,
      kategoriAtauJabatan: kode,
      deskripsiAtauDivisi: 'Master Unit Penempatan',
      nomorAtauWa: '',
      visibilityAtauJam: '',
      fileUrlAtauCakupan: '',
      formatFile: '',
      ukuranFile: '',
      updatedAt: todayWita_(),
      publikAtauPengunggah: 'true'
    });
  }
  return upsertById_('InformasiPublik', 'id', {
    id: payload.id,
    tipe: 'NARAHUBUNG',
    judulAtauNama: payload.nama || '',
    kategoriAtauJabatan: payload.jabatan || '',
    deskripsiAtauDivisi: payload.divisi || '',
    nomorAtauWa: asSheetTextPhone_(payload.whatsapp || ''),
    visibilityAtauJam: payload.jamLayanan || '',
    fileUrlAtauCakupan: payload.cakupan || 'Publik & Umum',
    formatFile: '',
    ukuranFile: '',
    updatedAt: todayWita_(),
    publikAtauPengunggah: payload.publik === false ? 'false' : 'true'
  });
}

function deleteUnit_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var unit = String(payload.unit || '').trim();
    if (!unit) return { ok: false, error: 'Nama Unit wajib diisi' };
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'InformasiPublik', SAPADAI_SHEETS.InformasiPublik);
    var hm = getHeaderMap_(sheet);
    var tipeCol = hm.map.tipe;
    var nameCol = hm.map.judulAtauNama;
    if (sheet.getLastRow() >= 2 && tipeCol !== undefined && nameCol !== undefined) {
      var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        if (
          String(vals[i][tipeCol] || '').toUpperCase() === 'UNIT' &&
          String(vals[i][nameCol] || '').trim().toLowerCase() === unit.toLowerCase()
        ) {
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

function upsertSdm_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var user = payload.user || payload || {};
    var newId = String(user.id || '').trim();
    var prevId = String(payload.previousId || newId).trim();
    if (!newId) return { ok: false, error: 'ID Dai/Daiyah wajib diisi' };

    var ss = getSpreadsheet_();
    var sdmSheet = ensureSheetWithHeaders_(ss, 'SDM', SAPADAI_SHEETS.SDM);
    var sdmHm = getHeaderMap_(sdmSheet);
    var idCol = sdmHm.map.id;
    var foundRow = -1;
    if (sdmSheet.getLastRow() >= 2 && idCol !== undefined) {
      var ids = sdmSheet.getRange(2, idCol + 1, sdmSheet.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        var cur = String(ids[i][0] || '').trim();
        if (cur === prevId || cur === newId) {
          foundRow = i + 2;
          break;
        }
      }
    }

    var gender = inferGenderFromId_(newId, user.gender);
    var defaultRole = gender === 'P' ? 'daiyah' : 'dai';
    var rolesArr = Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role || defaultRole];
    writeRowByHeaderMap_(sdmSheet, sdmHm, foundRow, {
      id: newId,
      namaLengkap: String(user.namaLengkap || '').trim(),
      role: user.role || defaultRole,
      roles: JSON.stringify(rolesArr),
      gender: gender,
      whatsapp: user.whatsapp ? asSheetTextPhone_(user.whatsapp) : '',
      email: String(user.email || '').trim(),
      akunTerverifikasi: user.akunTerverifikasi !== false,
      passwordUpdatedAt: String(user.passwordUpdatedAt || todayWita_()),
      kategoriWilayah: String(user.kategoriWilayah || 'Reguler'),
      linkSKDrive: String(user.linkSKDrive || ''),
      profilJson: user.profil ? JSON.stringify(user.profil) : '',
      tanggunganJson: Array.isArray(user.tanggungan) ? JSON.stringify(user.tanggungan) : '[]'
    });

    // Jika SDM sudah ada di Sheet Penempatan, perbarui ID/Nama/Gender agar tetap sinkron
    var penSheet = ss.getSheetByName('Penempatan');
    if (penSheet && penSheet.getLastRow() >= 2) {
      var penHm = getHeaderMap_(penSheet);
      if (penHm.map.ID_Dai !== undefined) {
        var pIds = penSheet.getRange(2, penHm.map.ID_Dai + 1, penSheet.getLastRow() - 1, 1).getValues();
        for (var p = 0; p < pIds.length; p++) {
          if (String(pIds[p][0] || '').trim() === prevId) {
            penSheet.getRange(p + 2, penHm.map.ID_Dai + 1).setValue(newId);
            if (penHm.map.Nama !== undefined) {
              penSheet.getRange(p + 2, penHm.map.Nama + 1).setValue(String(user.namaLengkap || '').trim());
            }
            if (penHm.map.Gender !== undefined) {
              penSheet.getRange(p + 2, penHm.map.Gender + 1).setValue(gender);
            }
            break;
          }
        }
      }
    }

    return { ok: true, id: newId, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function batchImportSdm_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (rows.length === 0) return { ok: true, added: 0, updated: 0 };

    var ss = getSpreadsheet_();
    var sdmSheet = ensureSheetWithHeaders_(ss, 'SDM', SAPADAI_SHEETS.SDM);
    var sdmHm = getHeaderMap_(sdmSheet);
    var idCol = sdmHm.map.id;
    var existingMap = {};
    var existingRowsById = {};
    var lastRow = sdmSheet.getLastRow();

    if (lastRow >= 2 && idCol !== undefined) {
      var allVals = sdmSheet.getRange(2, 1, lastRow - 1, sdmHm.headers.length).getValues();
      for (var i = 0; i < allVals.length; i++) {
        var key = String(allVals[i][idCol] || '').trim();
        if (key) {
          existingMap[key] = i + 2;
          var obj = {};
          for (var c = 0; c < sdmHm.headers.length; c++) {
            obj[String(sdmHm.headers[c] || '').trim()] = allVals[i][c];
          }
          existingRowsById[key] = obj;
        }
      }
    }

    var added = 0;
    var updated = 0;
    var toAppend = [];

    rows.forEach(function(u) {
      var uid = String(u.id || '').trim();
      var nama = String(u.namaLengkap || '').trim();
      if (!uid || !nama) return;

      var gender = inferGenderFromId_(uid, u.gender);
      var defaultRole = gender === 'P' ? 'daiyah' : 'dai';
      var existing = existingRowsById[uid] || null;
      var rolesArr = Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role || defaultRole];

      var rowObj = {
        id: uid,
        namaLengkap: nama,
        role: existing && existing.role ? String(existing.role) : (u.role || defaultRole),
        roles: existing && existing.roles ? String(existing.roles) : JSON.stringify(rolesArr),
        gender: gender,
        whatsapp: u.whatsapp ? asSheetTextPhone_(u.whatsapp) : (existing && existing.whatsapp ? asSheetTextPhone_(existing.whatsapp) : ''),
        email: existing && existing.email ? String(existing.email) : String(u.email || '').trim(),
        akunTerverifikasi: existing && existing.akunTerverifikasi !== '' && existing.akunTerverifikasi !== undefined ? existing.akunTerverifikasi : (u.akunTerverifikasi !== false),
        passwordUpdatedAt: existing && existing.passwordUpdatedAt ? String(existing.passwordUpdatedAt) : String(u.passwordUpdatedAt || todayWita_()),
        kategoriWilayah: existing && existing.kategoriWilayah ? String(existing.kategoriWilayah) : String(u.kategoriWilayah || 'Reguler'),
        linkSKDrive: existing && existing.linkSKDrive ? String(existing.linkSKDrive) : String(u.linkSKDrive || ''),
        profilJson: existing && existing.profilJson ? String(existing.profilJson) : (u.profil ? JSON.stringify(u.profil) : ''),
        tanggunganJson: existing && existing.tanggunganJson ? String(existing.tanggunganJson) : (Array.isArray(u.tanggungan) ? JSON.stringify(u.tanggungan) : '[]')
      };

      var rowArr = sdmHm.headers.map(function(h) {
        var k = String(h || '').trim();
        var v = rowObj[k];
        return v === undefined || v === null ? '' : v;
      });

      if (existingMap[uid]) {
        sdmSheet.getRange(existingMap[uid], 1, 1, rowArr.length).setValues([rowArr]);
        updated++;
      } else {
        toAppend.push(rowArr);
        existingMap[uid] = lastRow + toAppend.length;
        existingRowsById[uid] = rowObj;
        added++;
      }
    });

    if (toAppend.length > 0) {
      sdmSheet.getRange(sdmSheet.getLastRow() + 1, 1, toAppend.length, sdmHm.headers.length).setValues(toAppend);
    }

    return { ok: true, added: added, updated: updated, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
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
    LastUpdate: String(user.lastUpdatePenempatan || nowWita_()).trim()
  };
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

    // Sinkronkan juga ke Sheet SDM
    var sdmSheet = ensureSheetWithHeaders_(ss, 'SDM', SAPADAI_SHEETS.SDM);
    var sdmHm = getHeaderMap_(sdmSheet);
    var idColSdm = sdmHm.map.id;
    var foundSdmRow = -1;
    var sdmLast = sdmSheet.getLastRow();
    if (sdmLast >= 2 && idColSdm !== undefined) {
      var sdmIds = sdmSheet.getRange(2, idColSdm + 1, sdmLast - 1, 1).getValues();
      for (var uIdx = 0; uIdx < sdmIds.length; uIdx++) {
        var uCur = String(sdmIds[uIdx][0] || '').trim();
        if (uCur === prevId || uCur === newId) {
          foundSdmRow = uIdx + 2;
          break;
        }
      }
    }
    var preparedSdm = {
      id: newId,
      namaLengkap: String(user.namaLengkap || '').trim(),
      role: user.role || (user.gender === 'P' ? 'daiyah' : 'dai'),
      roles: JSON.stringify(Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role || 'dai']),
      gender: user.gender === 'P' ? 'P' : 'L',
      whatsapp: user.whatsapp ? asSheetTextPhone_(user.whatsapp) : '',
      email: String(user.email || '').trim(),
      akunTerverifikasi: user.akunTerverifikasi !== false,
      passwordUpdatedAt: String(user.passwordUpdatedAt || todayWita_()),
      kategoriWilayah: String(user.kategoriWilayah || 'Reguler'),
      linkSKDrive: String(user.linkSKDrive || ''),
      profilJson: user.profil ? JSON.stringify(user.profil) : '',
      tanggunganJson: Array.isArray(user.tanggungan) ? JSON.stringify(user.tanggungan) : '[]'
    };
    writeRowByHeaderMap_(sdmSheet, sdmHm, foundSdmRow, preparedSdm);

    // Perbarui ID_Dai di Sheet Riwayat jika ID diubah, dan catat mutasi baru bila dicentang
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

/* ============================================================================
   SIMPAN KONFIGURASI GATEWAY KE SCRIPT PROPERTIES
   ============================================================================ */

function saveGatewayConfig_(payload) {
  var props = PropertiesService.getScriptProperties();
  var updates = {};
  if (payload.wapisenderBaseUrl) updates.WAPISENDER_BASE_URL = String(payload.wapisenderBaseUrl).trim().replace(/\/+$/, '');
  if (payload.wapisenderApiKey) updates.WAPISENDER_API_KEY = String(payload.wapisenderApiKey).trim();
  if (payload.wapisenderDeviceKey) updates.WAPISENDER_DEVICE_KEY = String(payload.wapisenderDeviceKey).trim();
  if (payload.emailSenderAlias) updates.EMAIL_SENDER_ALIAS = String(payload.emailSenderAlias).trim();
  if (payload.emailSenderName) updates.EMAIL_SENDER_NAME = String(payload.emailSenderName).trim();
  if (payload.driveFolderId) updates.DRIVE_FOLDER_ID = String(payload.driveFolderId).trim();
  if (Object.keys(updates).length > 0) {
    props.setProperties(updates, false);
  }
  return { ok: true, savedKeys: Object.keys(updates), timestamp: nowWita_() };
}

/* ============================================================================
   WAPISENDER GATEWAY CLIENT
   ============================================================================ */

function wapisenderApiRequest_(method, path, bodyObj, overrideCreds) {
  var creds = overrideCreds || {};
  var baseUrl = String(creds.wapisenderBaseUrl || getProp_('WAPISENDER_BASE_URL', 'https://wapisender.id/api')).replace(/\/+$/, '');
  var apiKey = String(creds.wapisenderApiKey || getProp_('WAPISENDER_API_KEY', '')).trim();
  var deviceKey = String(creds.wapisenderDeviceKey || getProp_('WAPISENDER_DEVICE_KEY', '')).trim();

  if (!apiKey) {
    return { ok: false, status: 0, error: 'WAPISENDER_API_KEY belum diisi.' };
  }
  if (!deviceKey) {
    return { ok: false, status: 0, error: 'WAPISENDER_DEVICE_KEY belum diisi.' };
  }

  var url = baseUrl + path;
  var payload = bodyObj ? Object.assign({}, bodyObj) : {};
  payload.api_key = apiKey;
  payload.device_key = deviceKey;

  var maxAttempts = 2;
  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    var options = {
      method: method.toLowerCase(),
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'x-api-key': apiKey,
        Accept: 'application/json',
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
      if (parsed && (parsed.status === false || parsed.ok === false || parsed.success === false)) {
        return {
          ok: false,
          status: code,
          error: String(parsed.message || parsed.error || text.slice(0, 220)),
          data: parsed
        };
      }
      return { ok: true, status: code, data: parsed || text };
    }

    if (code === 429 && attempt < maxAttempts) {
      Utilities.sleep(3000);
      continue;
    }
    if (code >= 500 && attempt === 1) {
      Utilities.sleep(2500);
      continue;
    }

    var errMsg = (parsed && (parsed.message || parsed.error)) ? String(parsed.message || parsed.error) : text.slice(0, 240);
    return { ok: false, status: code, error: 'HTTP ' + code + ': ' + errMsg, data: parsed };
  }
  return { ok: false, status: 500, error: 'Gagal menghubungi Wapisender setelah retry.' };
}

function sendWapisenderMessage_(to, message, overrideCreds) {
  var cleanTo = normalizeWhatsApp_(to);
  if (!cleanTo) return { ok: false, error: 'Nomor WhatsApp tujuan kosong/tidak valid.' };
  return wapisenderApiRequest_('POST', '/message/send', {
    to: cleanTo,
    message: message
  }, overrideCreds);
}

/* ============================================================================
   NOTIFIKASI EMAIL & TOKEN SANDI 5 MENIT
   ============================================================================ */

function sendSapadaiEmail_(toEmail, subject, plainText, htmlBody, aliasOverride, senderNameOverride) {
  if (!toEmail || String(toEmail).indexOf('@') === -1) {
    return { ok: false, error: 'Alamat email penerima tidak valid.' };
  }
  var alias = String(aliasOverride || getProp_('EMAIL_SENDER_ALIAS', 'lajnahdai.dpp@gmail.com')).trim();
  var senderName = String(senderNameOverride || getProp_('EMAIL_SENDER_NAME', 'SAPADAI — Lajnah Dai Utusan DPP Wahdah Islamiyah')).trim();
  var html = htmlBody || String(plainText || '').replace(/\n/g, '<br>');

  var options = {
    name: senderName,
    replyTo: alias,
    htmlBody: html
  };

  try {
    var aliases = GmailApp.getAliases();
    if (aliases.indexOf(alias) !== -1) {
      options.from = alias;
    }
    GmailApp.sendEmail(toEmail, subject, plainText, options);
    return {
      ok: true,
      usedAlias: options.from || (Session.getActiveUser().getEmail() + ' (Reply-To: ' + alias + ')')
    };
  } catch (err) {
    try {
      MailApp.sendEmail({
        to: toEmail,
        subject: subject,
        body: plainText,
        htmlBody: html,
        name: senderName,
        replyTo: alias
      });
      return {
        ok: true,
        usedAlias: alias + ' (via MailApp Reply-To)',
        fallbackMailApp: true
      };
    } catch (err2) {
      return {
        ok: false,
        error: 'Gagal mengirim email (' + String(err2) + '). Jalankan setupSheets() di editor Apps Script untuk otorisasi Gmail.'
      };
    }
  }
}

function requestPasswordToken_(payload) {
  var userId = String(payload.userId || '').trim();
  var wa = normalizeWhatsApp_(payload.whatsapp || '');
  var email = String(payload.email || '').trim();
  var nama = String(payload.namaLengkap || 'Dai Utusan');
  var ttlMinutes = Math.max(1, Number(payload.ttlMinutes || 5));
  var ttlSeconds = ttlMinutes * 60;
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
    '*[SAPADAI — KODE KEAMANAN]*\n' +
    'Assalamualaikum ' + nama + ',\n\n' +
    'Kode Token Ganti/Reset Kata Sandi Anda:\n' +
    '*' + code + '*\n\n' +
    'Berlaku selama *' + ttlMinutes + ' menit* saja (sekali pakai).\n' +
    'Jangan berikan kode ini kepada siapa pun.';

  var subject = '[SAPADAI] Kode Token Keamanan Kata Sandi (Berlaku ' + ttlMinutes + ' Menit)';
  var htmlBody =
    '<div style="font-family:Montserrat,Arial,sans-serif;max-width:520px;padding:24px;border:1px solid #d5e2df;border-radius:14px;">' +
    '<h2 style="color:#016a5c;margin:0 0 12px;">SAPADAI — Verifikasi Kata Sandi</h2>' +
    '<p style="color:#334155;font-size:14px;">Assalamualaikum <strong>' + nama + '</strong>,</p>' +
    '<p style="color:#334155;font-size:14px;">Gunakan kode token berikut untuk menyelesaikan pergantian kata sandi akun Anda:</p>' +
    '<div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#016a5c;background:#f0f7f6;padding:14px;text-align:center;border-radius:10px;margin:16px 0;">' + code + '</div>' +
    '<p style="color:#64748b;font-size:12px;">Token ini <strong>hanya berlaku selama ' + ttlMinutes + ' menit</strong> dan otomatis hangus setelah digunakan.</p>' +
    '</div>';

  var waRes = wa ? sendWapisenderMessage_(wa, waMsg, payload) : { ok: false, error: 'Nomor WA kosong' };
  var emailRes = email ? sendSapadaiEmail_(email, subject, waMsg, htmlBody, payload.emailAlias, payload.senderName) : { ok: false, error: 'Alamat email kosong' };

  return {
    ok: waRes.ok || emailRes.ok,
    ttlSeconds: ttlSeconds,
    waSent: waRes.ok,
    waError: waRes.error || '',
    emailSent: emailRes.ok,
    emailError: emailRes.error || '',
    usedAlias: emailRes.usedAlias || ''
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
  cache.remove('OTP_' + userId);
  return { ok: true, verifiedAt: nowWita_() };
}

function sendDualNotification_(payload) {
  var channelMode = String(payload.channelMode || 'both');
  var wa = channelMode === 'email' ? '' : normalizeWhatsApp_(payload.recipientWa || '');
  var email = channelMode === 'wa' ? '' : String(payload.recipientEmail || '').trim();
  var subject = String(payload.subject || '[SAPADAI] Notifikasi Resmi');
  var bodyText = String(payload.bodyText || '');

  var waRes = channelMode === 'email'
    ? { ok: false, error: '' }
    : (wa ? sendWapisenderMessage_(wa, '*' + subject + '*\n\n' + bodyText, payload) : { ok: false, error: 'Nomor WA tujuan belum diisi.' });

  var emailRes = channelMode === 'wa'
    ? { ok: false, error: '' }
    : (email ? sendSapadaiEmail_(email, subject, bodyText, '', payload.emailAlias, payload.senderName) : { ok: false, error: 'Alamat email tujuan belum diisi.' });

  return {
    ok: channelMode === 'wa' ? waRes.ok : (channelMode === 'email' ? emailRes.ok : (waRes.ok || emailRes.ok)),
    waSent: waRes.ok,
    waError: waRes.error || '',
    emailSent: emailRes.ok,
    emailError: emailRes.error || '',
    usedAlias: emailRes.usedAlias || ''
  };
}

/* ============================================================================
   WEB APP ENDPOINTS (doGet & doPost)
   ============================================================================ */

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
  if (action === 'ping') {
    return jsonOut_({
      ok: true,
      app: 'SAPADAI GAS API (7 Sheet Ramping)',
      timestamp: nowWita_()
    });
  }
  if (action === 'bootstrap') {
    var pub = readInformasiPublikForApp_();
    return jsonOut_({
      ok: true,
      data: {
        users: mergeSdmAndPenempatan_(),
        units: pub.units,
        placementHistory: readPlacementHistoryForApp_(),
        reports: readSheetObjects_('LaporanKinerja'),
        kafalah: readSheetObjects_('Kafalah'),
        leaves: readSheetObjects_('Perizinan'),
        documents: pub.documents,
        contacts: pub.contacts,
        branding: pub.branding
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

  var action = String(body.action || '');
  var adminToken = getProp_('ADMIN_TOKEN', '');
  var protectedActions = ['setupSheets', 'saveGatewayConfig', 'cleanupUnusedSheets'];
  if (protectedActions.indexOf(action) !== -1 && adminToken && body.adminToken !== adminToken && body.token !== adminToken) {
    return jsonOut_({ ok: false, error: 'Unauthorized: adminToken tidak cocok' });
  }

  if (action === 'setupSheets') return jsonOut_(setupSheets());
  if (action === 'cleanupUnusedSheets') return jsonOut_(cleanupUnusedSheets());
  if (action === 'saveGatewayConfig') return jsonOut_(saveGatewayConfig_(body.payload || {}));
  if (action === 'upsertSdm') return jsonOut_(upsertSdm_(body.payload || {}));
  if (action === 'batchImportSdm') return jsonOut_(batchImportSdm_(body.payload || {}));
  if (action === 'upsertUser') return jsonOut_(upsertById_('SDM', 'id', body.payload));
  if (action === 'saveMutasi') return jsonOut_(saveMutasi_(body.payload || {}));
  if (action === 'batchImportPenempatan') return jsonOut_(batchImportPenempatan_(body.payload || {}));
  if (action === 'upsertUnit') return jsonOut_(upsertInformasiPublik_('UNIT', body.payload || {}));
  if (action === 'deleteUnit') return jsonOut_(deleteUnit_(body.payload || {}));
  if (action === 'saveBranding') return jsonOut_(upsertInformasiPublik_('BRANDING', body.payload || {}));
  if (action === 'upsertReport') return jsonOut_(upsertById_('LaporanKinerja', 'id', body.payload));
  if (action === 'upsertKafalah') return jsonOut_(upsertById_('Kafalah', 'id', body.payload));
  if (action === 'upsertLeave') return jsonOut_(upsertById_('Perizinan', 'id', body.payload));
  if (action === 'upsertDocument') return jsonOut_(upsertInformasiPublik_('DOKUMEN', body.payload || {}));
  if (action === 'upsertContact') return jsonOut_(upsertInformasiPublik_('NARAHUBUNG', body.payload || {}));
  if (action === 'requestPasswordToken') return jsonOut_(requestPasswordToken_(body.payload || {}));
  if (action === 'verifyPasswordToken') return jsonOut_(verifyPasswordToken_(body.payload || {}));
  if (action === 'sendDualNotification') return jsonOut_(sendDualNotification_(body.payload || {}));

  return jsonOut_({ ok: false, error: 'Action POST tidak dikenal: ' + action });
}
