<?php

require __DIR__ . '/db.php';

$u = requireUser();
$in = input();

$service = $in['service'] ?? '';
if (!isset(SERVICES[$service])) {
    fail('Layanan tidak valid.');
}

foreach (['name', 'phone', 'address', 'date', 'time'] as $f) {
    if (empty(trim($in[$f] ?? ''))) {
        fail("Field $f wajib diisi.");
    }
}

if (!preg_match('/^[0-9]{10,15}$/', $in['phone'])) {
    fail('Nomor telepon tidak valid.');
}

if ($in['date'] < date('Y-m-d')) {
    fail('Tanggal tidak boleh di masa lalu.');
}

$total = SERVICES[$service]; // harga selalu dari server, bukan dari browser[cite: 15]
$db = pdo();

// Pastikan order_id & invoice_no benar-benar unik dan tidak bertabrakan[cite: 16]
$orderId = 'CH-' . date('YmdHis') . '-' . strtoupper(bin2hex(random_bytes(2)));
do {
    $invoice = 'INV-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
    $chk = $db->prepare('SELECT 1 FROM bookings WHERE invoice_no = ? LIMIT 1');
    $chk->execute([$invoice]);
} while ($chk->fetchColumn());

$db->prepare(
    'INSERT INTO bookings (user_id,nama_pelanggan,nomor_hp,nama_layanan,alamat,tanggal,waktu,catatan,total_harga,order_id,invoice_no)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)'
)->execute([
    $u['id'],
    trim($in['name']),
    trim($in['phone']),
    $service,
    trim($in['address']),
    $in['date'],
    $in['time'],
    trim($in['notes'] ?? ''),
    $total,
    $orderId,
    $invoice,
]);

// Kirim notifikasi ke database (jika tabel notifications sudah dimigrasi)[cite: 17]
try {
    $notifStmt = $db->prepare(
        'INSERT INTO notifications (user_id, judul, pesan, link_tab) VALUES (?, ?, ?, ?)'
    );
    // Notifikasi untuk Pelanggan
    $notifStmt->execute([
        $u['id'],
        'Pesanan & Invoice Dibuat',
        "Pesanan $service ($invoice) berhasil dibuat. Silakan selesaikan pembayaran.",
        'invoice',
    ]);

    // Notifikasi untuk seluruh Admin[cite: 17]
    $admins = $db->query("SELECT id FROM profiles WHERE role = 'admin'")->fetchAll(PDO::FETCH_COLUMN);
    foreach ($admins as $admId) {
        $notifStmt->execute([
            (int)$admId,
            'Pesanan Baru Masuk',
            "{$in['name']} memesan layanan $service ($invoice) untuk tanggal {$in['date']}.",
            'orders',
        ]);
    }
} catch (Throwable $e) {
    // Tetap lanjutkan proses pembayaran meski tabel notifications belum dijalankan
}

$payload = [
    'transaction_details' => [
        'order_id'     => $orderId,
        'gross_amount' => $total,
    ],
    'item_details' => [
        [
            'id'       => $service,
            'price'    => $total,
            'quantity' => 1,
            'name'     => $service,
        ],
    ],
    'customer_details' => [
        'first_name' => trim($in['name']),
        'email'      => $u['email'],
        'phone'      => trim($in['phone']),
    ],
];

$ch = curl_init(MIDTRANS_SNAP_URL);
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => [
        'Content-Type: application/json',
        'Accept: application/json',
        'Authorization: Basic ' . base64_encode(MIDTRANS_SERVER_KEY . ':'),
    ],
    CURLOPT_POSTFIELDS     => json_encode($payload),
]);

$res = json_decode(curl_exec($ch), true);
$code = curl_getinfo($ch, CURLINFO_HTTP_CODE);

if ($code >= 300 || empty($res['redirect_url'])) {
    $db->prepare("UPDATE bookings SET payment_status='failed' WHERE order_id=?")
        ->execute([$orderId]);
    fail('Gagal membuat pembayaran Midtrans.', 500);
}

out([
    'redirect_url' => $res['redirect_url'],
    'order_id'     => $orderId,
    'invoice_no'   => $invoice,
]);