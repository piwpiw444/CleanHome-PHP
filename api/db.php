<?php

require __DIR__ . '/config.php';

session_start();
header('Content-Type: application/json; charset=utf-8');

function pdo(): PDO
{
    static $pdo;

    return $pdo ??= new PDO(
        'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
        DB_USER,
        DB_PASS,
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );
}

function input(): array
{
    return json_decode(file_get_contents('php://input'), true) ?? [];
}

function out(array $data, int $code = 200): never
{
    http_response_code($code);
    echo json_encode($data);
    exit;
}

function fail(string $msg, int $code = 400): never
{
    out(['message' => $msg], $code);
}

function user(): ?array
{
    if (empty($_SESSION['uid'])) {
        return null;
    }

    $s = pdo()->prepare('SELECT id,nama,email,nomor_hp,role FROM profiles WHERE id=?');
    $s->execute([$_SESSION['uid']]);

    return $s->fetch() ?: null;
}

function requireUser(): array
{
    return user() ?? fail('Silakan login terlebih dahulu.', 401);
}