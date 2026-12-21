<?php
require_once "koneksi.php";
header("Content-Type: application/json");

$sql = "SELECT 
            k.id_kos, k.id_pemilik, k.nama_kos, k.alamat_lengkap, k.jenis_kos, k.deskripsi, k.status_kos,
            u.nama AS nama_pemilik,
            MIN(km.id_kamar) AS id_kamar,
            MIN(km.tipe_kamar) AS tipe_kamar,
            MIN(km.harga) AS harga,
            MIN(km.benefit) AS benefit,
            COUNT(CASE WHEN km.status_kamar = 'tersedia' THEN 1 END) AS jumlah_tersedia,
            (SELECT nama_file FROM foto_kamar fk WHERE fk.id_kamar = MIN(km.id_kamar) LIMIT 1) AS foto
        FROM kos k
        JOIN users u ON k.id_pemilik = u.id_user
        JOIN kamar km ON k.id_kos = km.id_kos
        WHERE k.status_kos = 'aktif'
        GROUP BY k.id_kos
        ORDER BY k.id_kos DESC";

$result = mysqli_query($conn, $sql);
$data = [];

while ($row = mysqli_fetch_assoc($result)) {
    $gender_js = 'Campuran';
    if ($row['jenis_kos'] === 'cewe') $gender_js = 'Putri';
    elseif ($row['jenis_kos'] === 'cowo') $gender_js = 'Putra';

    $data[] = [
        "id"          => (string)$row['id_kos'],
        "ownerId"     => (string)$row['id_pemilik'],
        "owner"       => $row['nama_pemilik'],
        "name"        => $row['nama_kos'],
        "street"      => $row['alamat_lengkap'],
        "gender"      => $gender_js,
        "type"        => $row['tipe_kamar'],
        "price"       => (float)$row['harga'],
        "rooms"       => (int)$row['jumlah_tersedia'],
        "benefits"    => $row['benefit'],
        "description" => $row['deskripsi'],
        "photo"       => $row['foto'] ? "uploads/" . $row['foto'] : "",
        "active"      => true
    ];
}

echo json_encode($data);
mysqli_close($conn);
?>