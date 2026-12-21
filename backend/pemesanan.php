<?php
require_once "koneksi.php";
header("Content-Type: application/json");

$aksi = $_GET['aksi'] ?? $_POST['aksi'] ?? 'get';

if ($aksi === 'buat') {
    $id_user  = $_POST['tenantId'] ?? '';
    $id_kos   = $_POST['listingId'] ?? '';
    $durasi   = (int)($_POST['months'] ?? 1);
    $total    = (float)($_POST['total'] ?? 0);
    $metode   = $_POST['method'] ?? 'TRANSFER';

    // Cari 1 kamar yang masih tersedia di kos tersebut
    $q_km = mysqli_query($conn, "SELECT id_kamar FROM kamar WHERE id_kos = '$id_kos' AND status_kamar = 'tersedia' LIMIT 1");
    $row_km = mysqli_fetch_assoc($q_km);
    if (!$row_km) {
        echo json_encode(["status" => "error", "pesan" => "Maaf, kamar sudah penuh."]);
        exit;
    }
    $id_kamar = $row_km['id_kamar'];

    $tgl_mulai   = date('Y-m-d');
    $tgl_selesai = date('Y-m-d', strtotime("+$durasi months"));

    // 1. Simpan ke tabel pemesanan
    $q_pesan = "INSERT INTO pemesanan (id_user, id_kamar, tanggal_pesan, tanggal_mulai, tanggal_selesai, durasi_sewa, total_harga) 
                VALUES (?, ?, NOW(), ?, ?, ?, ?)";
    $stmt = mysqli_prepare($conn, $q_pesan);
    mysqli_stmt_bind_param($stmt, "iissid", $id_user, $id_kamar, $tgl_mulai, $tgl_selesai, $durasi, $total);
    
    if (!mysqli_stmt_execute($stmt)) {
        echo json_encode(["status" => "error", "pesan" => "Gagal pesan: " . mysqli_error($conn)]);
        exit;
    }
    $id_pemesanan = mysqli_insert_id($conn);

    // Ubah status kamar jadi disewa
    mysqli_query($conn, "UPDATE kamar SET status_kamar = 'disewa' WHERE id_kamar = '$id_kamar'");

        // 2. Buat tagihan otomatis jika tabel tagihan ada
    $id_tagihan = $id_pemesanan;
    $cek_tagihan = mysqli_query($conn, "SHOW TABLES LIKE 'tagihan'");
    if (mysqli_num_rows($cek_tagihan) > 0) {
        $ins_t = @mysqli_query($conn, "INSERT INTO tagihan (id_pemesanan, total_tagihan, status_tagihan) VALUES ('$id_pemesanan', '$total', 'belum_lunas')");
        if ($ins_t) {
            $id_tagihan = mysqli_insert_id($conn) ?: $id_pemesanan;
        }
    }


    // 3. Simpan ke tabel pembayaran
    $q_bayar = "INSERT INTO pembayaran (id_tagihan, tanggal_bayar, jumlah_bayar, metode, bukti_pembayaran, status_vertifikasi, catatan_pemilik) 
                VALUES (?, NOW(), ?, ?, '-', 'menunggu', '')";
    $stmt_b = mysqli_prepare($conn, $q_bayar);
    mysqli_stmt_bind_param($stmt_b, "ids", $id_tagihan, $total, $metode);
    mysqli_stmt_execute($stmt_b);

    echo json_encode(["status" => "success", "pesan" => "Pesanan berhasil diajukan!"]);

} elseif ($aksi === 'verifikasi' || $aksi === 'tolak') {
    $id_pemesanan = $_POST['id'] ?? '';
    $status_baru  = ($aksi === 'verifikasi') ? 'terverifikasi' : 'ditolak';

    mysqli_query($conn, "UPDATE pembayaran SET status_vertifikasi = '$status_baru' WHERE id_tagihan = '$id_pemesanan' OR id_pembayaran = '$id_pemesanan'");

    if ($aksi === 'tolak') {
        $q_k = mysqli_query($conn, "SELECT id_kamar FROM pemesanan WHERE id_pemesanan = '$id_pemesanan'");
        if ($r_k = mysqli_fetch_assoc($q_k)) {
            mysqli_query($conn, "UPDATE kamar SET status_kamar = 'tersedia' WHERE id_kamar = '{$r_k['id_kamar']}'");
        }
    }
    echo json_encode(["status" => "success"]);

} else {
    // Ambil semua data pesanan untuk ditampilkan di tabel
    $sql = "SELECT p.id_pemesanan, p.id_user, p.durasi_sewa, p.total_harga,
                   km.id_kos, u.nama AS nama_penyewa,
                   pb.status_vertifikasi
            FROM pemesanan p
            JOIN kamar km ON p.id_kamar = km.id_kamar
            JOIN users u ON p.id_user = u.id_user
            LEFT JOIN pembayaran pb ON (pb.id_tagihan = p.id_pemesanan OR pb.id_pembayaran = p.id_pemesanan)
            ORDER BY p.id_pemesanan DESC";
    $res = mysqli_query($conn, $sql);
    $orders = [];
    while ($r = mysqli_fetch_assoc($res)) {
        $st_ver = $r['status_vertifikasi'] ?? 'menunggu';
        $status_order = 'Menunggu pemilik';
        $status_bayar = 'Menunggu verifikasi';

        if ($st_ver === 'terverifikasi' || $st_ver === 'lunas') {
            $status_order = 'Terkonfirmasi';
            $status_bayar = 'Lunas';
        } elseif ($st_ver === 'ditolak') {
            $status_order = 'Dibatalkan';
            $status_bayar = 'Ditolak';
        }

        $orders[] = [
            "id"        => (string)$r['id_pemesanan'],
            "listingId" => (string)$r['id_kos'],
            "tenantId"  => (string)$r['id_user'],
            "tenantName"=> $r['nama_penyewa'],
            "months"    => (int)$r['durasi_sewa'],
            "total"     => (float)$r['total_harga'],
            "status"    => $status_order,
            "payment"   => $status_bayar
        ];
    }
    echo json_encode($orders);
}
mysqli_close($conn);
?>