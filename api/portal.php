<?php
session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

if (!isset($_SESSION['user']) || empty($_SESSION['user']['id'])) {
    http_response_code(401);
    echo json_encode(['message' => 'Silakan login terlebih dahulu.']);
    exit;
}

$user = $_SESSION['user'];
$uid  = (int)$user['id'];
$role = $user['role'];

if (!in_array($role, ['pelanggan', 'mitra', 'admin'], true)) {
    http_response_code(403);
    echo json_encode(['message' => 'Role tidak valid.']);
    exit;
}

$input  = json_decode(file_get_contents('php://input'), true) ?: [];
$action = $_GET['action'] ?? ($input['action'] ?? '');

function createNotification(PDO $pdo, int $targetUserId, string $judul, string $pesan, string $linkTab = 'dashboard'): void {
    $stmt = $pdo->prepare("INSERT INTO notifications (user_id, judul, pesan, link_tab) VALUES (?, ?, ?, ?)");
    $stmt->execute([$targetUserId, $judul, $pesan, $linkTab]);
}

function appendDateFilters(string $alias, string $year, string $month, string $day, array &$params): array {
    $conds = [];
    if ($year !== '' && $year !== 'semua') {
        $conds[]  = "YEAR($alias.tanggal) = ?";
        $params[] = (int)$year;
    }
    if ($month !== '' && $month !== 'semua') {
        $conds[]  = "MONTH($alias.tanggal) = ?";
        $params[] = (int)$month;
    }
    if ($day !== '' && $day !== 'semua') {
        $conds[]  = "DAY($alias.tanggal) = ?";
        $params[] = (int)$day;
    }
    return $conds;
}

try {
    // ================= 1. NOTIFIKASI SEMUA ROLE =================
    if ($action === 'notifications') {
        $stmt = $pdo->prepare("SELECT id, judul, pesan, link_tab, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30");
        $stmt->execute([$uid]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if (!$rows) {
            createNotification($pdo, $uid, 'Selamat Datang di CleanHome', 'Pantau pembaruan pesanan, jadwal, dan laporan Anda di panel ini.', 'dashboard');
            $stmt->execute([$uid]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        }

        echo json_encode(['notifications' => $rows]);
        exit;
    }

    if ($action === 'read_notif') {
        $nid = (int)($input['id'] ?? 0);
        if ($nid > 0) {
            $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?")->execute([$nid, $uid]);
        } else {
            $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?")->execute([$uid]);
        }
        echo json_encode(['ok' => true]);
        exit;
    }

    // ================= 2. PROFIL AKUN (profiles) =================
    if ($action === 'update_profile') {
        $nama   = trim($input['nama'] ?? $user['nama']);
        $hp     = trim($input['nomor_hp'] ?? '');
        $alamat = trim($input['alamat'] ?? '');
        $foto   = trim($input['foto'] ?? '');

        if ($nama === '') {
            http_response_code(422);
            echo json_encode(['message' => 'Nama tidak boleh kosong.']);
            exit;
        }

        $stmt = $pdo->prepare("UPDATE profiles SET nama = ?, nomor_hp = ?, alamat = ?, foto = ? WHERE id = ?");
        $stmt->execute([$nama, $hp, $alamat, $foto, $uid]);

        $_SESSION['user']['nama']     = $nama;
        $_SESSION['user']['nomor_hp'] = $hp;
        $_SESSION['user']['alamat']   = $alamat;
        $_SESSION['user']['foto']     = $foto;

        echo json_encode(['ok' => true, 'user' => $_SESSION['user']]);
        exit;
    }

    // ================= 3. MANAJEMEN PROFILES (ADMIN) =================
    if ($action === 'profiles_list') {
        if ($role !== 'admin') {
            http_response_code(403);
            echo json_encode(['message' => 'Hanya admin yang diizinkan.']);
            exit;
        }
        $targetRole = ($_GET['target_role'] ?? 'pelanggan') === 'mitra' ? 'mitra' : 'pelanggan';
        $joinCol    = $targetRole === 'mitra' ? 'b.mitra_id' : 'b.user_id';

        $stmt = $pdo->prepare("
            SELECT p.id, p.nama, p.email, p.nomor_hp, p.alamat, p.role,
                   COALESCE(p.status_akun, 'aktif') AS status_akun, p.created_at,
                   COUNT(b.id) AS jumlah_pesanan,
                   COALESCE(SUM(CASE WHEN LOWER(b.payment_status) IN ('settlement','capture','paid','success') THEN b.total_harga ELSE 0 END), 0) AS total_transaksi
            FROM profiles p
            LEFT JOIN bookings b ON $joinCol = p.id
            WHERE p.role = ?
            GROUP BY p.id
            ORDER BY p.id DESC
        ");
        $stmt->execute([$targetRole]);
        echo json_encode(['profiles' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
        exit;
    }

    if ($action === 'toggle_profile_status') {
        if ($role !== 'admin') {
            http_response_code(403);
            echo json_encode(['message' => 'Akses ditolak.']);
            exit;
        }
        $targetId = (int)($input['id'] ?? 0);
        $status   = ($input['status_akun'] ?? 'aktif') === 'nonaktif' ? 'nonaktif' : 'aktif';
        $pdo->prepare("UPDATE profiles SET status_akun = ? WHERE id = ? AND role != 'admin'")->execute([$status, $targetId]);
        echo json_encode(['ok' => true]);
        exit;
    }

    // ================= 4. DATA MITRA (ULASAN, BUKTI KERJA, BANTUAN) =================
    if ($action === 'mitra_extras') {
        if ($role !== 'mitra') {
            http_response_code(403);
            echo json_encode(['message' => 'Hanya untuk mitra.']);
            exit;
        }
        $revStmt = $pdo->prepare("
            SELECT r.id, r.bintang, r.komentar, r.created_at, p.nama AS nama_pelanggan, b.nama_layanan
            FROM reviews r
            JOIN profiles p ON r.user_id = p.id
            JOIN bookings b ON r.booking_id = b.id
            WHERE r.mitra_id = ?
            ORDER BY r.id DESC
        ");
        $revStmt->execute([$uid]);

        $tikStmt = $pdo->prepare("SELECT id, kategori, order_ref, pesan, status, created_at FROM support_tickets WHERE mitra_id = ? ORDER BY id DESC");
        $tikStmt->execute([$uid]);

        echo json_encode([
            'reviews' => $revStmt->fetchAll(PDO::FETCH_ASSOC),
            'tickets' => $tikStmt->fetchAll(PDO::FETCH_ASSOC),
        ]);
        exit;
    }

    if ($action === 'save_work_proof') {
        if ($role !== 'mitra') {
            http_response_code(403);
            echo json_encode(['message' => 'Akses ditolak.']);
            exit;
        }
        $bid     = (int)($input['id'] ?? 0);
        $sebelum = trim($input['foto_sebelum'] ?? '');
        $sesudah = trim($input['foto_sesudah'] ?? '');
        $ket     = trim($input['keterangan_kerja'] ?? '');
        $status  = in_array($input['work_status'] ?? '', ['menunggu', 'diproses', 'selesai'], true)
            ? $input['work_status']
            : 'selesai';

        $stmt = $pdo->prepare("
            UPDATE bookings
            SET foto_sebelum = ?, foto_sesudah = ?, keterangan_kerja = ?, work_status = ?,
                selesai_at = CASE WHEN ? = 'selesai' THEN NOW() ELSE selesai_at END
            WHERE id = ? AND mitra_id = ?
        ");
        $stmt->execute([$sebelum, $sesudah, $ket, $status, $status, $bid, $uid]);

        // Kirim notifikasi ke pelanggan pemilik pesanan
        $ownerStmt = $pdo->prepare("SELECT user_id, nama_layanan, order_id FROM bookings WHERE id = ? AND mitra_id = ?");
        $ownerStmt->execute([$bid, $uid]);
        if ($bk = $ownerStmt->fetch(PDO::FETCH_ASSOC)) {
            createNotification(
                $pdo,
                (int)$bk['user_id'],
                'Pembaruan Status Pekerjaan',
                "Layanan {$bk['nama_layanan']} ({$bk['order_id']}) berstatus: " . strtoupper($status) . ".",
                'riwayat'
            );
        }

        echo json_encode(['ok' => true]);
        exit;
    }

    if ($action === 'submit_ticket') {
        if ($role !== 'mitra') {
            http_response_code(403);
            echo json_encode(['message' => 'Akses ditolak.']);
            exit;
        }
        $kategori = trim($input['kategori'] ?? 'Kendala Saat Bekerja');
        $orderRef = trim($input['order_ref'] ?? '');
        $pesan    = trim($input['pesan'] ?? '');

        if ($pesan === '') {
            http_response_code(422);
            echo json_encode(['message' => 'Isi pesan pengaduan wajib diisi.']);
            exit;
        }

        $pdo->prepare("INSERT INTO support_tickets (mitra_id, kategori, order_ref, pesan) VALUES (?, ?, ?, ?)")
            ->execute([$uid, $kategori, $orderRef, $pesan]);

        // Beri tahu seluruh admin di database
        $admins = $pdo->query("SELECT id FROM profiles WHERE role = 'admin'")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($admins as $admId) {
            createNotification($pdo, (int)$admId, "Pengaduan Mitra: $kategori", "{$user['nama']}: $pesan", 'notifikasi');
        }

        echo json_encode(['ok' => true]);
        exit;
    }

    // ================= 5. INVOICE TUNGGAL (VALIDASI HAK AKSES) =================
    if ($action === 'invoice') {
        $bid = (int)($_GET['id'] ?? 0);
        $stmt = $pdo->prepare("
            SELECT b.*, m.nama AS nama_mitra
            FROM bookings b
            LEFT JOIN profiles m ON b.mitra_id = m.id
            WHERE b.id = ?
        ");
        $stmt->execute([$bid]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            http_response_code(404);
            echo json_encode(['message' => 'Data pesanan tidak ditemukan.']);
            exit;
        }

        // Hanya pemilik pesanan atau admin yang boleh mengakses invoice
        if ($role !== 'admin' && (int)$row['user_id'] !== $uid) {
            http_response_code(403);
            echo json_encode(['message' => 'Anda tidak berhak mengakses invoice ini.']);
            exit;
        }

        echo json_encode(['invoice' => $row]);
        exit;
    }

    // ================= 6. LAPORAN SESUAI ROLE & FILTER DATABASE =================
    if ($action === 'report') {
        $type   = $_GET['type'] ?? 'pesanan';
        $year   = $_GET['year'] ?? 'semua';
        $month  = $_GET['month'] ?? 'semua';
        $day    = $_GET['day'] ?? 'semua';
        $status = $_GET['status'] ?? 'semua';

        // A. PELANGGAN: hanya bookings miliknya sendiri
        if ($role === 'pelanggan') {
            $params = [$uid];
            $where  = ["b.user_id = ?"];
            $where  = array_merge($where, appendDateFilters('b', $year, $month, $day, $params));

            if ($status !== 'semua') {
                if ($status === 'berhasil') {
                    $where[] = "LOWER(b.payment_status) IN ('settlement','capture','paid','success')";
                } elseif ($status === 'gagal') {
                    $where[] = "LOWER(b.payment_status) IN ('failed','deny','expire','cancel')";
                } else {
                    $where[] = "LOWER(b.payment_status) NOT IN ('settlement','capture','paid','success','failed','deny','expire','cancel')";
                }
            }

            $stmt = $pdo->prepare("
                SELECT b.id, b.order_id, b.invoice_no, b.nama_pelanggan, b.nomor_hp, b.nama_layanan,
                       b.alamat, b.tanggal, b.waktu, b.total_harga, b.payment_method, b.payment_status,
                       b.work_status, b.created_at, m.nama AS nama_mitra
                FROM bookings b
                LEFT JOIN profiles m ON b.mitra_id = m.id
                WHERE " . implode(' AND ', $where) . "
                ORDER BY b.tanggal DESC, b.id DESC
            ");
            $stmt->execute($params);
            echo json_encode(['rows' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
            exit;
        }

        // B. MITRA: hanya bookings dengan mitra_id = $uid
        if ($role === 'mitra') {
            $params = [$uid];
            $where  = ["b.mitra_id = ?"];
            $where  = array_merge($where, appendDateFilters('b', $year, $month, $day, $params));

            if (in_array($status, ['menunggu', 'diproses', 'selesai'], true)) {
                $where[]  = "b.work_status = ?";
                $params[] = $status;
            }

            $stmt = $pdo->prepare("
                SELECT b.id, b.order_id, b.invoice_no, b.nama_pelanggan, b.nama_layanan, b.alamat,
                       b.tanggal, b.waktu, b.work_status, b.payment_status, b.total_harga,
                       COALESCE(b.payout_status, 'belum_dibayar') AS payout_status,
                       CASE
                           WHEN LOWER(b.payment_status) IN ('settlement','capture','paid','success')
                           THEN ROUND(b.total_harga * 0.8)
                           ELSE 0
                       END AS penghasilan_mitra
                FROM bookings b
                WHERE " . implode(' AND ', $where) . "
                ORDER BY b.tanggal DESC, b.id DESC
            ");
            $stmt->execute($params);
            echo json_encode(['rows' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
            exit;
        }

        // C. ADMIN: laporan pesanan, pembayaran, keuangan, mitra, pelanggan
        if ($role === 'admin') {
            if ($type === 'mitra') {
                $rows = $pdo->query("
                    SELECT p.nama AS nama_mitra,
                           COUNT(b.id) AS tugas_masuk,
                           SUM(CASE WHEN b.work_status = 'selesai' THEN 1 ELSE 0 END) AS tugas_selesai,
                           COALESCE(SUM(CASE WHEN LOWER(b.payment_status) IN ('settlement','capture','paid','success') THEN ROUND(b.total_harga * 0.8) ELSE 0 END), 0) AS total_penghasilan,
                           COALESCE(p.status_akun, 'aktif') AS status_akun
                    FROM profiles p
                    LEFT JOIN bookings b ON b.mitra_id = p.id
                    WHERE p.role = 'mitra'
                    GROUP BY p.id
                    ORDER BY total_penghasilan DESC
                ")->fetchAll(PDO::FETCH_ASSOC);
                echo json_encode(['rows' => $rows]);
                exit;
            }

            if ($type === 'pelanggan') {
                $rows = $pdo->query("
                    SELECT p.nama AS nama_pelanggan,
                           COUNT(b.id) AS jumlah_pesanan,
                           COALESCE(SUM(CASE WHEN LOWER(b.payment_status) IN ('settlement','capture','paid','success') THEN b.total_harga ELSE 0 END), 0) AS total_transaksi,
                           COALESCE(GROUP_CONCAT(DISTINCT b.nama_layanan SEPARATOR ', '), '-') AS riwayat_pemesanan
                    FROM profiles p
                    LEFT JOIN bookings b ON b.user_id = p.id
                    WHERE p.role = 'pelanggan'
                    GROUP BY p.id
                    ORDER BY total_transaksi DESC
                ")->fetchAll(PDO::FETCH_ASSOC);
                echo json_encode(['rows' => $rows]);
                exit;
            }

            $params = [];
            $where  = appendDateFilters('b', $year, $month, $day, $params);
            if ($status !== 'semua') {
                if ($status === 'berhasil') {
                    $where[] = "LOWER(b.payment_status) IN ('settlement','capture','paid','success')";
                } elseif ($status === 'gagal') {
                    $where[] = "LOWER(b.payment_status) IN ('failed','deny','expire','cancel')";
                } else {
                    $where[] = "LOWER(b.payment_status) NOT IN ('settlement','capture','paid','success','failed','deny','expire','cancel')";
                }
            }
            $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

            $stmt = $pdo->prepare("
                SELECT b.id, b.order_id, b.invoice_no, b.nama_pelanggan, b.nama_layanan,
                       b.tanggal, b.waktu, b.work_status, b.payment_method, b.payment_status,
                       b.total_harga, b.created_at, m.nama AS nama_mitra,
                       CASE WHEN LOWER(b.payment_status) IN ('settlement','capture','paid','success') THEN ROUND(b.total_harga * 0.8) ELSE 0 END AS alokasi_mitra,
                       CASE WHEN LOWER(b.payment_status) IN ('settlement','capture','paid','success') THEN ROUND(b.total_harga * 0.2) ELSE 0 END AS bagian_cleanhome
                FROM bookings b
                LEFT JOIN profiles m ON b.mitra_id = m.id
                $whereSql
                ORDER BY b.tanggal DESC, b.id DESC
            ");
            $stmt->execute($params);
            echo json_encode(['rows' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
            exit;
        }
    }

    http_response_code(400);
    echo json_encode(['message' => 'Parameter action tidak dikenal.']);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['message' => 'Terjadi kesalahan server: ' . $e->getMessage()]);
}