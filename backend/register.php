<?php
require_once "koneksi.php";

header("Content-Type: application/json");

$nama = $_POST['nama'] ?? '';
$email = $_POST['email'] ?? '';
$password = $_POST['password'] ?? '';
$no_hp = $_POST['no_hp'] ?? '';
$role = $_POST['role'] ?? '';

if ($nama == '' || $email == '' || $password == '' || $role == '') {
    echo json_encode([
        "status" => "error",
        "pesan" => "Semua data wajib diisi."
    ]);
    exit;
}

// Mengamankan password
$password_hash = password_hash($password, PASSWORD_DEFAULT);

// Menyimpan data ke tabel users
$query = "INSERT INTO users
(nama, email, password, no_hp, role)
VALUES (?, ?, ?, ?, ?)";

$stmt = mysqli_prepare($conn, $query);

mysqli_stmt_bind_param(
    $stmt,
    "sssss",
    $nama,
    $email,
    $password_hash,
    $no_hp,
    $role
);

if (mysqli_stmt_execute($stmt)) {
    echo json_encode([
        "status" => "success",
        "pesan" => "Pendaftaran berhasil!"
    ]);
} else {
    echo json_encode([
        "status" => "error",
        "pesan" => "Pendaftaran gagal. Email mungkin sudah digunakan."
    ]);
}

mysqli_stmt_close($stmt);
mysqli_close($conn);
?>