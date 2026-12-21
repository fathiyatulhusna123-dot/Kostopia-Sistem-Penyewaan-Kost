<?php
require_once "koneksi.php";
header("Content-Type: application/json");

$email = $_POST['email'] ?? '';
$password = $_POST['password'] ?? '';

if ($email == '' || $password == '') {
    echo json_encode(["status" => "error", "pesan" => "Email dan kata sandi wajib diisi."]);
    exit;
}

$query = "SELECT id_user, nama, email, password, role FROM users WHERE email = ?";
$stmt = mysqli_prepare($conn, $query);
mysqli_stmt_bind_param($stmt, "s", $email);
mysqli_stmt_execute($stmt);
$result = mysqli_stmt_get_result($stmt);

if ($row = mysqli_fetch_assoc($result)) {
    if (password_verify($password, $row['password'])) {
        // Mengubah role dari database (pemilik/penyewa) ke format app.js (owner/tenant)
        $role_js = ($row['role'] === 'pemilik') ? 'owner' : 'tenant';
        
        echo json_encode([
            "status" => "success",
            "user" => [
                "id" => (string)$row['id_user'],
                "name" => $row['nama'],
                "email" => $row['email'],
                "role" => $role_js
            ]
        ]);
    } else {
        echo json_encode(["status" => "error", "pesan" => "Kata sandi salah."]);
    }
} else {
    echo json_encode(["status" => "error", "pesan" => "Email tidak ditemukan."]);
}

mysqli_stmt_close($stmt);
mysqli_close($conn);
?>