CREATE DATABASE IF NOT EXISTS cleanhome
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE cleanhome;

CREATE TABLE IF NOT EXISTS profiles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    nomor_hp VARCHAR(20) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('pelanggan', 'mitra', 'admin') NOT NULL DEFAULT 'pelanggan',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    mitra_id INT NULL,
    nama_pelanggan VARCHAR(150) NOT NULL,
    nomor_hp VARCHAR(20) NOT NULL,
    nama_layanan VARCHAR(100) NOT NULL,
    alamat TEXT NOT NULL,
    tanggal DATE NOT NULL,
    waktu TIME NOT NULL,
    catatan TEXT,
    total_harga INT NOT NULL,
    order_id VARCHAR(60) NOT NULL UNIQUE,
    invoice_no VARCHAR(60),
    payment_status VARCHAR(20) NOT NULL DEFAULT 'pending',
    payment_method VARCHAR(50) NULL,
    work_status ENUM('menunggu', 'diproses', 'selesai') NOT NULL DEFAULT 'menunggu',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
    FOREIGN KEY (mitra_id) REFERENCES profiles(id) ON DELETE SET NULL
);

-- Akun bawaan untuk pengujian (Password: 123456)
INSERT INTO profiles (nama, email, nomor_hp, password_hash, role) VALUES
('Admin CleanHome', 'admin@cleanhome.id', '081111111111', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin'),
('Budi Santoso (Mitra)', 'mitra@cleanhome.id', '082222222222', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'mitra');