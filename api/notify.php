<?php

// Isi "Payment Notification URL" di dashboard Midtrans dengan URL publik file ini (mis. via ngrok)
require __DIR__ . '/db.php';

$n = input();

$sig = hash(
    'sha512',
    ($n['order_id'] ?? '') .
    ($n['status_code'] ?? '') .
    ($n['gross_amount'] ?? '') .
    MIDTRANS_SERVER_KEY
);

if (!hash_equals($sig, $n['signature_key'] ?? '')) {
    fail('Signature tidak valid.', 403);
}

$orderId = $n['order_id'] ?? '';
$status  = $n['transaction_status'] ?? 'pending';
$method  = $n['payment_type'] ?? null;

$db = pdo();
$db->prepare('UPDATE bookings SET payment_status=?, payment_method=? WHERE order_id=?')
    ->execute([
        $status,
        $method,
        $orderId,
    ]);

// Kirim notifikasi perubahan status pembayaran ke Pelanggan & Admin
try {
    $stmt = $db->prepare('SELECT user_id, invoice_no, nama_layanan, nama_pelanggan FROM bookings WHERE order_id=? LIMIT 1');
    $stmt->execute([$orderId]);
    $bk = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($bk) {
        $labelStatus = in_array(strtolower($status), ['settlement', 'capture', 'paid', 'success'], true)
            ? 'LUNAS'
            : strtoupper($status);
        $ref = $bk['invoice_no'] ?: $orderId;

        $notif = $db->prepare('INSERT INTO notifications (user_id, judul, pesan, link_tab) VALUES (?, ?, ?, ?)');
        $notif->execute([
            (int)$bk['user_id'],
            'Status Pembayaran Diperbarui',
            "Pembayaran pesanan {$bk['nama_layanan']} ($ref) berstatus: $labelStatus.",
            'invoice',
        ]);

        $admins = $db->query("SELECT id FROM profiles WHERE role = 'admin'")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($admins as $admId) {
            $notif->execute([
                (int)$admId,
                'Notifikasi Pembayaran',
                "Transaksi $ref ({$bk['nama_pelanggan']}) diperbarui menjadi $labelStatus.",
                'orders',
            ]);
        }
    }
} catch (Throwable $e) {
    // Abaikan jika tabel notifications belum dimigrasi agar callback Midtrans tetap mengembalikan 200 OK
}

out(['message' => 'ok']);