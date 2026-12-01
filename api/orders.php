<?php

require __DIR__ . '/db.php';

$u = requireUser();
$db = pdo();
$role = $u['role'] ?? 'pelanggan';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $in = input();
    $action = $in['action'] ?? '';
    $id = (int)($in['id'] ?? 0);

    if ($id <= 0) {
        fail('ID pesanan tidak valid.');
    }

    // 1. Admin menugaskan Mitra ke pesanan
    if ($action === 'assign_mitra') {
        if ($role !== 'admin') {
            fail('Hanya admin yang dapat menugaskan mitra.', 403);
        }

        $mitraId = !empty($in['mitra_id']) ? (int)$in['mitra_id'] : null;

        if ($mitraId !== null) {
            $chk = $db->prepare("SELECT id, nama FROM profiles WHERE id = ? AND role = 'mitra' LIMIT 1");
            $chk->execute([$mitraId]);
            $mitra = $chk->fetch();
            if (!$mitra) {
                fail('Mitra tidak ditemukan.');
            }
        }

        $db->prepare('UPDATE bookings SET mitra_id = ? WHERE id = ?')
            ->execute([$mitraId, $id]);

        // Kirim notifikasi ke Pelanggan & Mitra jika tabel notifications tersedia
        try {
            $bkStmt = $db->prepare('SELECT user_id, nama_layanan, order_id, invoice_no, tanggal, waktu FROM bookings WHERE id = ? LIMIT 1');
            $bkStmt->execute([$id]);
            if ($bk = $bkStmt->fetch()) {
                $ref = $bk['invoice_no'] ?: $bk['order_id'];
                $notif = $db->prepare('INSERT INTO notifications (user_id, judul, pesan, link_tab) VALUES (?, ?, ?, ?)');

                if ($mitraId !== null) {
                    $notif->execute([
                        (int)$bk['user_id'],
                        'Mitra Kebersihan Ditugaskan',
                        "Mitra {$mitra['nama']} telah ditugaskan untuk pesanan {$bk['nama_layanan']} ($ref).",
                        'riwayat',
                    ]);
                    $notif->execute([
                        $mitraId,
                        'Tugas Kebersihan Baru',
                        "Anda mendapat penugasan {$bk['nama_layanan']} ($ref) pada {$bk['tanggal']} " . substr($bk['waktu'], 0, 5) . ".",
                        'tugas',
                    ]);
                }
            }
        } catch (Throwable $e) {
            // Tetap lanjutkan jika tabel notifications belum dimigrasi
        }

        out(['message' => 'Penugasan mitra berhasil disimpan.']);
    }

    // 2. Mitra / Admin memperbarui status pekerjaan (menunggu, diproses, selesai)
    if ($action === 'update_work') {
        if (!in_array($role, ['mitra', 'admin'], true)) {
            fail('Akses ditolak.', 403);
        }

        $workStatus = $in['work_status'] ?? '';
        if (!in_array($workStatus, ['menunggu', 'diproses', 'selesai'], true)) {
            fail('Status pekerjaan tidak valid.');
        }

        if ($role === 'mitra') {
            $stmt = $db->prepare('UPDATE bookings SET work_status = ? WHERE id = ? AND mitra_id = ?');
            $stmt->execute([$workStatus, $id, $u['id']]);
            if ($stmt->rowCount() === 0) {
                // Cek apakah memang milik mitra ini namun statusnya sama
                $own = $db->prepare('SELECT 1 FROM bookings WHERE id = ? AND mitra_id = ?');
                $own->execute([$id, $u['id']]);
                if (!$own->fetchColumn()) {
                    fail('Anda tidak berhak mengubah tugas ini.', 403);
                }
            }
        } else {
            $db->prepare('UPDATE bookings SET work_status = ? WHERE id = ?')
                ->execute([$workStatus, $id]);
        }

        // Kirim notifikasi perubahan status ke Pelanggan & Admin
        try {
            $bkStmt = $db->prepare('SELECT user_id, nama_layanan, order_id, invoice_no FROM bookings WHERE id = ? LIMIT 1');
            $bkStmt->execute([$id]);
            if ($bk = $bkStmt->fetch()) {
                $ref = $bk['invoice_no'] ?: $bk['order_id'];
                $label = [
                    'menunggu' => 'Menunggu',
                    'diproses' => 'Sedang Dikerjakan',
                    'selesai'  => 'Selesai',
                ][$workStatus];

                $notif = $db->prepare('INSERT INTO notifications (user_id, judul, pesan, link_tab) VALUES (?, ?, ?, ?)');
                $notif->execute([
                    (int)$bk['user_id'],
                    'Pembaruan Status Pekerjaan',
                    "Pesanan {$bk['nama_layanan']} ($ref) kini berstatus: $label.",
                    'riwayat',
                ]);
            }
        } catch (Throwable $e) {
            // Tetap lanjutkan jika tabel notifications belum dimigrasi
        }

        out(['message' => 'Status pekerjaan diperbarui.']);
    }

    fail('Aksi tidak valid.');
}

// GET: Ambil daftar bookings sesuai hak akses role
$selectCols = 'b.id, b.user_id, b.mitra_id, b.nama_pelanggan, b.nomor_hp, b.nama_layanan, b.alamat,
               b.tanggal, b.waktu, b.catatan, b.total_harga, b.order_id, b.invoice_no,
               b.payment_status, b.payment_method, b.work_status, b.created_at,
               m.nama AS nama_mitra';

if ($role === 'admin') {
    $s = $db->query(
        "SELECT $selectCols
         FROM bookings b
         LEFT JOIN profiles m ON b.mitra_id = m.id
         ORDER BY b.created_at DESC"
    );
    out(['orders' => $s->fetchAll()]);
}

if ($role === 'mitra') {
    $s = $db->prepare(
        "SELECT $selectCols
         FROM bookings b
         LEFT JOIN profiles m ON b.mitra_id = m.id
         WHERE b.mitra_id = ?
         ORDER BY b.tanggal ASC, b.waktu ASC"
    );
    $s->execute([$u['id']]);
    out(['orders' => $s->fetchAll()]);
}

// Role pelanggan: hanya mengembalikan pesanan milik user_id yang sedang login
$s = $db->prepare(
    "SELECT $selectCols
     FROM bookings b
     LEFT JOIN profiles m ON b.mitra_id = m.id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC"
);
$s->execute([$u['id']]);

out(['orders' => $s->fetchAll()]);