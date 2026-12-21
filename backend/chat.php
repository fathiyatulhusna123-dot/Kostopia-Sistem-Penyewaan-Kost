<?php
require_once "koneksi.php";
header("Content-Type: application/json");

$aksi = $_GET['aksi'] ?? $_POST['aksi'] ?? 'get';

if ($aksi === 'kirim') {
    $dari   = $_POST['from'] ?? '';
    $ke     = $_POST['to'] ?? '';
    $isi    = $_POST['text'] ?? '';
    $role   = $_POST['role'] ?? 'tenant';

    $id_pemilik = ($role === 'owner') ? $dari : $ke;
    $id_penyewa = ($role === 'tenant') ? $dari : $ke;

    // 1. Cari atau buat percakapan baru
    $q_cek = mysqli_query($conn, "SELECT id_percakapan FROM percakapan WHERE id_pemilik = '$id_pemilik' AND id_penyewa = '$id_penyewa' LIMIT 1");
    if ($row = mysqli_fetch_assoc($q_cek)) {
        $id_percakapan = $row['id_percakapan'];
    } else {
        $q_kos = mysqli_query($conn, "SELECT id_kos FROM kos WHERE id_pemilik = '$id_pemilik' LIMIT 1");
        $id_kos = mysqli_fetch_assoc($q_kos)['id_kos'] ?? 1;
        mysqli_query($conn, "INSERT INTO percakapan (id_pemilik, id_penyewa, id_kos, created_at) VALUES ('$id_pemilik', '$id_penyewa', '$id_kos', NOW())");
        $id_percakapan = mysqli_insert_id($conn);
    }

    // 2. Simpan ke tabel pesan
    $stmt = mysqli_prepare($conn, "INSERT INTO pesan (id_percakapan, id_pengirim, isi_pesan, waktu_kirim, status_baca) VALUES (?, ?, ?, NOW(), 'belum')");
    mysqli_stmt_bind_param($stmt, "iis", $id_percakapan, $dari, $isi);
    mysqli_stmt_execute($stmt);

    echo json_encode(["status" => "success"]);

} else {
    // Ambil daftar semua user untuk kontak chat & semua riwayat pesan
    $users = [];
    $q_u = mysqli_query($conn, "SELECT id_user, nama, role FROM users");
    while ($u = mysqli_fetch_assoc($q_u)) {
        $users[] = [
            "id"   => (string)$u['id_user'],
            "name" => $u['nama'],
            "role" => ($u['role'] === 'pemilik') ? 'owner' : 'tenant'
        ];
    }

    $msgs = [];
    $q_m = mysqli_query($conn, "SELECT p.id_pesan, p.id_pengirim, p.isi_pesan, p.waktu_kirim, p.status_baca, c.id_pemilik, c.id_penyewa 
                                FROM pesan p 
                                JOIN percakapan c ON p.id_percakapan = c.id_percakapan 
                                ORDER BY p.id_pesan ASC");
    while ($m = mysqli_fetch_assoc($q_m)) {
        $penerima = ($m['id_pengirim'] == $m['id_pemilik']) ? $m['id_penyewa'] : $m['id_pemilik'];
        $msgs[] = [
            "id"   => (int)$m['id_pesan'],
            "from" => (string)$m['id_pengirim'],
            "to"   => (string)$penerima,
            "text" => $m['isi_pesan'],
            "time" => strtotime($m['waktu_kirim']) * 1000,
            "read" => ($m['status_baca'] === 'dibaca')
        ];
    }

    echo json_encode(["users" => $users, "messages" => $msgs]);
}
mysqli_close($conn);
?>