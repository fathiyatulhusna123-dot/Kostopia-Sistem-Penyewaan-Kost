<?php
require_once "koneksi.php";
header("Content-Type: application/json");

$id_pemilik = $_POST['ownerId'] ?? '';
$nama_kos   = $_POST['name'] ?? '';
$nama_jalan = $_POST['street'] ?? '';
$gender_js  = $_POST['gender'] ?? 'Campuran';
$tipe_kamar = $_POST['type'] ?? 'Standard';
$harga      = $_POST['price'] ?? 0;
$jumlah     = (int)($_POST['rooms'] ?? 1);
$benefit    = $_POST['benefits'] ?? '';
$deskripsi  = $_POST['description'] ?? '';

if (!$id_pemilik || !$nama_kos || !$harga) {
    echo json_encode(["status" => "error", "pesan" => "Data kos belum lengkap."]);
    exit;
}

// 1. Ubah jenis kos agar cocok dengan ENUM('cewe','cowo','campuran')
$jenis_kos = 'campuran';
if ($gender_js === 'Putri') $jenis_kos = 'cewe';
elseif ($gender_js === 'Putra') $jenis_kos = 'cowo';

// 2. Cek atau buat data di tabel jalan (asumsi kolom: id_jalan, nama_jalan)
$id_jalan = 1;
$cek_jalan = mysqli_query($conn, "SELECT * FROM jalan LIMIT 1");
if ($cek_jalan) {
    $kolom_jalan = mysqli_fetch_field_direct($cek_jalan, 1)->name; // Ambil nama kolom ke-2
    $stmt_j = mysqli_prepare($conn, "SELECT id_jalan FROM jalan WHERE $kolom_jalan = ?");
    mysqli_stmt_bind_param($stmt_j, "s", $nama_jalan);
    mysqli_stmt_execute($stmt_j);
    $res_j = mysqli_stmt_get_result($stmt_j);
    if ($row_j = mysqli_fetch_assoc($res_j)) {
        $id_jalan = $row_j['id_jalan'];
    } else {
        $ins_j = mysqli_prepare($conn, "INSERT INTO jalan ($kolom_jalan) VALUES (?)");
        mysqli_stmt_bind_param($ins_j, "s", $nama_jalan);
        mysqli_stmt_execute($ins_j);
        $id_jalan = mysqli_insert_id($conn);
    }
}

// 3. Simpan ke tabel kos
$q_kos = "INSERT INTO kos (id_pemilik, id_jalan, nama_kos, alamat_lengkap, jenis_kos, deskripsi, fasilitas_umum, status_kos) 
          VALUES (?, ?, ?, ?, ?, ?, ?, 'aktif')";
$stmt_kos = mysqli_prepare($conn, $q_kos);
mysqli_stmt_bind_param($stmt_kos, "iisssss", $id_pemilik, $id_jalan, $nama_kos, $nama_jalan, $jenis_kos, $deskripsi, $benefit);

if (!mysqli_stmt_execute($stmt_kos)) {
    echo json_encode(["status" => "error", "pesan" => "Gagal simpan kos: " . mysqli_error($conn)]);
    exit;
}
$id_kos = mysqli_insert_id($conn);

// 4. Upload foto jika ada
$nama_file_foto = "";
if (isset($_FILES['photo']) && $_FILES['photo']['error'] === UPLOAD_ERR_OK) {
    $ext = pathinfo($_FILES['photo']['name'], PATHINFO_EXTENSION);
    $nama_file_foto = "kamar_" . time() . "_" . rand(100,999) . "." . $ext;
    move_uploaded_file($_FILES['photo']['tmp_name'], "../uploads/" . $nama_file_foto);
}

// 5. Simpan kamar sejumlah input 'rooms' ke tabel kamar & foto_kamar
for ($i = 1; $i <= $jumlah; $i++) {
    $no_kamar = "K-" . $i;
    $q_kamar = "INSERT INTO kamar (id_kos, nomor_kamar, tipe_kamar, harga, benefit, status_kamar) 
                VALUES (?, ?, ?, ?, ?, 'tersedia')";
    $stmt_kamar = mysqli_prepare($conn, $q_kamar);
    mysqli_stmt_bind_param($stmt_kamar, "issds", $id_kos, $no_kamar, $tipe_kamar, $harga, $benefit);
    mysqli_stmt_execute($stmt_kamar);
    $id_kamar = mysqli_insert_id($conn);

    if ($nama_file_foto !== "") {
        $q_foto = "INSERT INTO foto_kamar (id_kamar, nama_file) VALUES (?, ?)";
        $stmt_foto = mysqli_prepare($conn, $q_foto);
        mysqli_stmt_bind_param($stmt_foto, "is", $id_kamar, $nama_file_foto);
        mysqli_stmt_execute($stmt_foto);
    }
}

echo json_encode(["status" => "success", "pesan" => "Kos dan kamar berhasil ditambahkan!"]);
mysqli_close($conn);
?>