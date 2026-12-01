<?php

require __DIR__ . '/db.php';

$u = requireUser();

if ($u['role'] !== 'admin') {
    fail('Akses ditolak.', 403);
}

$year  = $_GET['year'] ?? date('Y');   // 'semua' atau angka tahun (misal 2026)
$month = $_GET['month'] ?? 'semua';    // 'semua' atau 1..12
$day   = $_GET['day'] ?? 'semua';      // 'semua' atau 1..31
$dow   = $_GET['dow'] ?? 'semua';      // 'semua' atau 1..7 (MySQL DAYOFWEEK: 1=Minggu, 2=Senin, ..., 7=Sabtu)

// Rentang tahun lengkap seperti kalender (1950 - 2050)
$currentYear = (int) date('Y');
$availableYears = range(max(2050, $currentYear + 10), 1950);

// Susun kondisi WHERE dinamis berdasarkan kombinasi Tahun, Bulan, Tanggal, dan Hari
$conds  = ['1=1'];
$params = [];

if ($year !== 'semua' && $year !== '') {
    $conds[]  = 'YEAR(created_at) = ?';
    $params[] = (int) $year;
}
if ($month !== 'semua' && $month !== '') {
    $conds[]  = 'MONTH(created_at) = ?';
    $params[] = (int) $month;
}
if ($day !== 'semua' && $day !== '') {
    $conds[]  = 'DAY(created_at) = ?';
    $params[] = (int) $day;
}
if ($dow !== 'semua' && $dow !== '') {
    $conds[]  = 'DAYOFWEEK(created_at) = ?';
    $params[] = (int) $dow;
}

$where = implode(' AND ', $conds);

// 1. Ambil status pembayaran sesuai filter
$stmt = pdo()->prepare("SELECT payment_status FROM bookings WHERE $where ORDER BY created_at ASC");
$stmt->execute($params);
$statuses = array_column($stmt->fetchAll(), 'payment_status');

// 2. Hitung penghasilan kotor (transaksi lunas), alokasi gaji mitra (80%), dan penghasilan bersih (20%)
$revStmt = pdo()->prepare("
    SELECT COALESCE(SUM(total_harga), 0) AS kotor
    FROM bookings
    WHERE $where AND LOWER(payment_status) IN ('settlement', 'capture', 'paid', 'success')
");
$revStmt->execute($params);
$kotor = (int) $revStmt->fetchColumn();

$persenMitra = 0.80; // 80% untuk Mitra, 20% untuk CleanHome
$gajiMitra   = (int) round($kotor * $persenMitra);
$bersih      = $kotor - $gajiMitra;

// 3. Hitung layanan terlaris sesuai filter
$topStmt = pdo()->prepare("
    SELECT nama_layanan, COUNT(*) AS total_pesanan, SUM(total_harga) AS total_pendapatan
    FROM bookings
    WHERE $where
    GROUP BY nama_layanan
    ORDER BY total_pesanan DESC
");
$topStmt->execute($params);
$topServices = $topStmt->fetchAll();

// 4. Data Grafik Tren Pesanan & Omzet (Otomatis menyesuaikan rincian waktu yang dipilih)
$trends = [];
$namaBulan = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

if ($day !== 'semua' && $day !== '') {
    // Rincian per Jam (00:00 - 23:00) jika tanggal spesifik dipilih
    $tStmt = pdo()->prepare("
        SELECT CONCAT(LPAD(HOUR(created_at), 2, '0'), ':00') AS label,
               COUNT(*) AS jumlah,
               COALESCE(SUM(CASE WHEN LOWER(payment_status) IN ('settlement','capture','paid','success') THEN total_harga ELSE 0 END), 0) AS omzet
        FROM bookings
        WHERE $where
        GROUP BY HOUR(created_at)
        ORDER BY HOUR(created_at) ASC
    ");
    $tStmt->execute($params);
    $trends = $tStmt->fetchAll();
} elseif ($month !== 'semua' && $month !== '') {
    // Rincian per Tanggal di bulan tersebut
    $tStmt = pdo()->prepare("
        SELECT DATE_FORMAT(created_at, '%d %b') AS label,
               DATE(created_at) AS tgl_urut,
               COUNT(*) AS jumlah,
               COALESCE(SUM(CASE WHEN LOWER(payment_status) IN ('settlement','capture','paid','success') THEN total_harga ELSE 0 END), 0) AS omzet
        FROM bookings
        WHERE $where
        GROUP BY DATE(created_at)
        ORDER BY tgl_urut ASC
    ");
    $tStmt->execute($params);
    $trends = $tStmt->fetchAll();
} elseif ($year !== 'semua' && $year !== '') {
    // Rincian per Bulan (Jan - Des) dalam tahun terpilih
    $tStmt = pdo()->prepare("
        SELECT MONTH(created_at) AS bln,
               COUNT(*) AS jumlah,
               COALESCE(SUM(CASE WHEN LOWER(payment_status) IN ('settlement','capture','paid','success') THEN total_harga ELSE 0 END), 0) AS omzet
        FROM bookings
        WHERE $where
        GROUP BY MONTH(created_at)
        ORDER BY bln ASC
    ");
    $tStmt->execute($params);
    $map = [];
    foreach ($tStmt->fetchAll() as $r) {
        $map[(int) $r['bln']] = $r;
    }
    for ($m = 1; $m <= 12; $m++) {
        $trends[] = [
            'label'  => $namaBulan[$m],
            'jumlah' => isset($map[$m]) ? (int) $map[$m]['jumlah'] : 0,
            'omzet'  => isset($map[$m]) ? (int) $map[$m]['omzet'] : 0,
        ];
    }
} else {
    // Rincian per Tahun jika "Semua Tahun" dipilih
    $tStmt = pdo()->prepare("
        SELECT YEAR(created_at) AS label,
               COUNT(*) AS jumlah,
               COALESCE(SUM(CASE WHEN LOWER(payment_status) IN ('settlement','capture','paid','success') THEN total_harga ELSE 0 END), 0) AS omzet
        FROM bookings
        WHERE $where
        GROUP BY YEAR(created_at)
        ORDER BY label ASC
    ");
    $tStmt->execute($params);
    $trends = $tStmt->fetchAll();
}

out([
    'available_years' => $availableYears,
    'statuses'        => $statuses,
    'revenue'         => [
        'kotor'      => $kotor,
        'gaji_mitra' => $gajiMitra,
        'bersih'     => $bersih,
    ],
    'top_services'    => $topServices,
    'trends'          => $trends,
]);