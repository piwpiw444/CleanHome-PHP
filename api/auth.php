<?php

require __DIR__ . '/db.php';

$action = $_GET['action'] ?? '';
$in = input();

if ($action === 'register') {
    $nama = trim($in['nama'] ?? '');
    $email = strtolower(trim($in['email'] ?? ''));
    $hp = trim($in['nomor_hp'] ?? '');
    $pass = $in['password'] ?? '';
    $role = ($in['role'] ?? 'pelanggan') === 'mitra' ? 'mitra' : 'pelanggan';

    if ($nama === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail('Nama atau email tidak valid.');
    }

    if (!preg_match('/^[0-9]{10,15}$/', $hp)) {
        fail('Nomor HP harus 10-15 digit.');
    }

    if (strlen($pass) < 6) {
        fail('Password minimal 6 karakter.');
    }

    $cek = pdo()->prepare('SELECT 1 FROM profiles WHERE email=?');
    $cek->execute([$email]);

    if ($cek->fetch()) {
        fail('Email sudah terdaftar.');
    }

    pdo()->prepare('INSERT INTO profiles (nama, email, nomor_hp, password_hash, role) VALUES (?, ?, ?, ?, ?)')
        ->execute([$nama, $email, $hp, password_hash($pass, PASSWORD_DEFAULT), $role]);

    out(['message' => 'Pendaftaran berhasil! Silakan login.']);
}

if ($action === 'login') {
    $s = pdo()->prepare('SELECT * FROM profiles WHERE email=?');
    $s->execute([strtolower(trim($in['email'] ?? ''))]);
    $u = $s->fetch();

    if (!$u || !password_verify($in['password'] ?? '', $u['password_hash'])) {
        fail('Email atau password salah.', 401);
    }

    session_regenerate_id(true);
    $_SESSION['uid'] = $u['id'];

    unset($u['password_hash']);
    out(['message' => 'ok', 'user' => $u]);
}

if ($action === 'logout') {
    session_destroy();
    out(['message' => 'ok']);
}

if ($action === 'me') {
    out(['user' => user()]);
}

if ($action === 'mitras') {
    $me = user();
    if (!$me || $me['role'] !== 'admin') {
        fail('Akses ditolak.', 403);
    }

    $stmt = pdo()->query("SELECT id, nama, email, nomor_hp FROM profiles WHERE role = 'mitra' ORDER BY nama ASC");
    out(['mitras' => $stmt->fetchAll()]);
}

if ($action === 'reset_password') {
    $email = strtolower(trim($in['email'] ?? ''));
    $hp = trim($in['nomor_hp'] ?? '');
    $pass = $in['password'] ?? '';

    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $hp === '') {
        fail('Email dan nomor HP wajib diisi.');
    }

    if (strlen($pass) < 6) {
        fail('Password baru minimal 6 karakter.');
    }

    $stmt = pdo()->prepare('SELECT id FROM profiles WHERE email = ? AND nomor_hp = ?');
    $stmt->execute([$email, $hp]);
    $u = $stmt->fetch();

    if (!$u) {
        fail('Kombinasi email dan nomor HP tidak ditemukan.');
    }

    pdo()->prepare('UPDATE profiles SET password_hash = ? WHERE id = ?')
        ->execute([password_hash($pass, PASSWORD_DEFAULT), $u['id']]);

    out(['message' => 'Password berhasil diperbarui! Silakan login dengan sandi baru.']);
}

fail('Aksi tidak dikenal.', 404);