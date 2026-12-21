const $ = s => document.querySelector(s),
      $$ = s => [...document.querySelectorAll(s)],
      streets = ["Jalan Pembangunan", "Jalan Dr. Mansyur", "Jalan Jamin Ginting", "Jalan Susuk", "Jalan Abdul Hakim", "Jalan Sipirok", "Jalan Setia Budi"];

let listings = read("kt_list", []),
    users = read("kt_users", []),
    orders = read("kt_orders", []),
    messages = read("kt_msgs", []),
    current = read("kt_current", null),
    mode = "login",
    tab = "home",
    chatWith = null;

function read(k, d) {
    try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
}

function save() {
    for (let [k, v] of Object.entries({ kt_list: listings, kt_users: users, kt_orders: orders, kt_msgs: messages, kt_current: current })) {
        localStorage.setItem(k, JSON.stringify(v));
    }
}

function esc(s = "") {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "'" }[c]));
}

function cash(n) {
    return "Rp" + Number(n || 0).toLocaleString("id-ID");
}

function toast(t) {
    $("#toast").textContent = t;
    $("#toast").classList.add("show");
    setTimeout(() => $("#toast").classList.remove("show"), 2400);
}

function person(id) {
    return users.find(u => String(u.id) === String(id))?.name || "Pengguna";
}

function own() {
    return listings.filter(x => String(x.ownerId) === String(current.id));
}

function myorders() {
    return orders.filter(o => current.role === "owner" ? own().some(x => String(x.id) === String(o.listingId)) : String(o.tenantId) === String(current.id));
}

async function syncAll() {
    try {
        let [resKamar, resOrder, resChat] = await Promise.all([
            fetch("backend/get_kamar.php"),
            fetch("backend/pemesanan.php?aksi=get"),
            fetch("backend/chat.php?aksi=get")
        ]);
        listings = await resKamar.json();
        orders = await resOrder.json();
        let chatData = await resChat.json();
        users = chatData.users;
        messages = chatData.messages;
        save();
    } catch (e) {
        console.error("Gagal sinkronisasi:", e);
    }
}

async function start() {
    streets.forEach(s => $("#street").insertAdjacentHTML("beforeend", `<option>${s}</option>`));
    ["query", "street", "gender"].forEach(id => $("#" + id).addEventListener(id === "query" ? "input" : "change", showPublic));
    $("#login").onclick = () => auth("login");
    $("#register").onclick = () => auth("register");
    $("#close").onclick = () => $("#modal").classList.add("hidden");
    $("#authForm").onsubmit = authSubmit;
    $("#authSwitch").onclick = e => { if (e.target.dataset.mode) auth(e.target.dataset.mode); };
    $("#explore").onclick = () => $("#search").scrollIntoView();
    $("#detailClose").onclick = () => $("#detail").classList.add("hidden");

    await syncAll();

    if (current && users.some(u => String(u.id) === String(current.id))) {
        dashboard();
    } else {
        showPublic();
    }
}

function showPublic() {
    let q = $("#query").value.toLowerCase(),
        s = $("#street").value,
        g = $("#gender").value;
    let arr = listings.filter(x => x.active && (!q || (x.name + " " + x.street).toLowerCase().includes(q)) && (!s || x.street === s) && (!g || x.gender === g));
    $("#publicList").innerHTML = arr.length ? arr.map(card).join("") : `<div class="empty">Belum ada kamar yang ditambahkan.<br>Daftar sebagai pemilik kos untuk mulai menambahkan kamar.</div>`;
    $$("[data-open]").forEach(b => b.onclick = () => detail(b.dataset.open));
}

function card(x) {
    let img = x.photo ? `<img src="${x.photo}" alt="Foto kamar ${esc(x.name)}">` : `<div class="placeholder">⌂</div>`;
    let chips = String(x.benefits || "").split(",").slice(0, 2).map(a => `<span class="chip">${esc(a.trim())}</span>`).join("");
    return `<article class="card">${img}<div class="cardcontent"><h3>${esc(x.name)}</h3><div class="muted">⌖ ${esc(x.street)} · ${esc(x.gender)}</div><div class="chips"><span class="chip">${esc(x.type)}</span>${chips}</div><div class="cardbottom"><b>${cash(x.price)} <small>/ bln</small></b><button data-open="${x.id}">Lihat kamar ↗</button></div></div></article>`;
}

function auth(m) {
    mode = m;
    $("#modal").classList.remove("hidden");
    $("#authTitle").textContent = m === "login" ? "Masuk ke Kostopia" : "Buat akun Kostopia";
    $("#authText").textContent = m === "login" ? "Masuk untuk melanjutkan." : "Daftar sebagai pemilik atau penyewa.";
    $("#nameField").classList.toggle("hidden", m !== "register");
    $("#authSubmit").textContent = m === "login" ? "Masuk" : "Daftar";
    $("#authSwitch").innerHTML = m === "login" ? 'Belum punya akun? <button type="button" data-mode="register">Daftar</button>' : 'Sudah punya akun? <button type="button" data-mode="login">Masuk</button>';
    $("#authError").textContent = "";
}

async function authSubmit(e) {
    e.preventDefault();
    let isRegister = !$("#nameField").classList.contains("hidden");
    let email = $("#email").value.trim().toLowerCase(),
        pass = $("#password").value;

    let formData = new FormData();
    formData.append("email", email);
    formData.append("password", pass);

    if (isRegister) {
        let name = $("#name").value.trim();
        if (!name) { $("#authError").textContent = "Nama wajib diisi."; return; }
        let roleDb = $("#role").value === "owner" ? "pemilik" : "penyewa";
        formData.append("nama", name);
        formData.append("role", roleDb);
        formData.append("no_hp", "-");

        let res = await fetch("backend/register.php", { method: "POST", body: formData });
        let data = await res.json();
        if (data.status === "success") {
            toast("Pendaftaran berhasil! Silakan masuk.");
            await syncAll();
            auth("login");
        } else {
            $("#authError").textContent = data.pesan;
        }
    } else {
        let res = await fetch("backend/login.php", { method: "POST", body: formData });
        let data = await res.json();
        if (data.status === "success") {
            current = data.user;
            await syncAll();
            save();
            $("#modal").classList.add("hidden");
            tab = "home";
            dashboard();
            toast("Berhasil masuk!");
        } else {
            $("#authError").textContent = data.pesan;
        }
    }
}


function dashboard() {
    $("#public").classList.add("hidden");
    $("#top").classList.add("hidden");
    $("#app").classList.remove("hidden");
    let owner = current.role === "owner";
    let menuList = owner ? [["home", "Ringkasan"], ["rooms", "Kelola kamar"], ["orders", "Pesanan & pembayaran"], ["tenants", "Data penyewa"], ["chat", "Chat"]] : [["home", "Ringkasan"], ["browse", "Cari kamar"], ["orders", "Pesanan saya"], ["chat", "Chat"]];
    let tabsHtml = menuList.map(([k, v]) => {
        let badge = (k === "chat" && unread()) ? ` <span class="unread">${unread()}</span>` : "";
        return `<button class="tab ${tab === k ? "active" : ""}" data-tab="${k}">${v}${badge}</button>`;
    }).join("");

    $("#app").innerHTML = `<div class="apphead"><div><small>${owner ? "DASHBOARD PEMILIK" : "DASHBOARD PENYEWA"}</small><h1>Halo, ${esc(current.name.split(" ")[0])}.</h1><p class="muted">${owner ? "Kelola kamar, pesanan, dan penyewa." : "Cari kamar, ajukan pesanan, dan pantau statusmu."}</p></div><button class="action" id="logout">Keluar</button></div><div class="tabs">${tabsHtml}</div><div id="content"></div>`;

    $("#logout").onclick = () => {
        current = null;
        save();
        $("#app").classList.add("hidden");
        $("#top").classList.remove("hidden");
        $("#public").classList.remove("hidden");
        showPublic();
    };
    $$("[data-tab]").forEach(b => b.onclick = () => {
        tab = b.dataset.tab;
        dashboard();
    });
    renderTab();
}

function unread() {
    return messages.filter(m => String(m.to) === String(current.id) && !m.read).length;
}

function renderTab() {
    let c = $("#content"),
        o = current.role === "owner",
        os = myorders();
    if (tab === "home") {
        c.innerHTML = `<div class="stats"><div class="stat"><small>${o ? "Kamar terdaftar" : "Pesanan aktif"}</small><b>${o ? own().length : os.filter(x => x.status !== "Dibatalkan").length}</b></div><div class="stat"><small>${o ? "Pesanan masuk" : "Pembayaran lunas"}</small><b>${o ? os.length : os.filter(x => x.payment === "Lunas").length}</b></div><div class="stat"><small>Menunggu verifikasi</small><b>${os.filter(x => x.payment === "Menunggu verifikasi").length}</b></div></div><section class="panel"><h2>${o ? "Pesanan terbaru" : "Status pesananmu"}</h2>${ordersTable(os)}</section>${!o ? '<button class="primary" id="toBrowse">Cari kamar ↗</button>' : ""}`;
        $("#toBrowse")?.addEventListener("click", () => {
            tab = "browse";
            dashboard();
        });
    } else if (tab === "rooms") {
        rooms(c);
    } else if (tab === "orders") {
        c.innerHTML = `<section class="panel"><h2>${o ? "Pesanan & pembayaran" : "Pesanan saya"}</h2>${ordersTable(os)}</section>`;
    } else if (tab === "tenants") {
        c.innerHTML = `<section class="panel"><h2>Data penyewa</h2>${tenantTable()}</section>`;
    } else if (tab === "browse") {
        let streetOpts = streets.map(s => `<option>${s}</option>`).join("");
        c.innerHTML = `<section class="panel"><h2>Kamar tersedia</h2><div class="filters"><input id="bq" placeholder="Cari nama kos/alamat"><select id="bs"><option value="">Semua jalan</option>${streetOpts}</select><select id="bg"><option value="">Semua jenis</option><option>Putri</option><option>Putra</option><option>Campuran</option></select></div><div id="bgrid" class="grid"></div></section>`;
        let update = () => {
            let a = listings.filter(x => x.active && (!$("#bq").value || x.name.toLowerCase().includes($("#bq").value.toLowerCase()) || x.street.includes($("#bq").value)) && (!$("#bs").value || x.street === $("#bs").value) && (!$("#bg").value || x.gender === $("#bg").value));
            $("#bgrid").innerHTML = a.length ? a.map(card).join("") : '<div class="empty">Belum ada kamar yang tersedia.</div>';
            $$("[data-open]").forEach(b => b.onclick = () => detail(b.dataset.open));
        };
        ["bq", "bs", "bg"].forEach(id => $("#" + id).addEventListener(id === "bq" ? "input" : "change", update));
        update();
    } else if (tab === "chat") {
        chat(c);
    }
}

function rooms(c) {
    let a = own();
    let streetOpts = streets.map(s => `<option>${s}</option>`).join("");
    let rowsHtml = a.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.street)}</td><td>${cash(x.price)}</td><td>${x.rooms}</td><td><button class="action" data-edit="${x.id}">Ubah</button> <button class="action" data-del="${x.id}">Hapus</button></td></tr>`).join("");
    let tableHtml = a.length ? `<div class="tablewrap"><table><tr><th>Nama</th><th>Alamat</th><th>Harga</th><th>Tersedia</th><th>Aksi</th></tr>${rowsHtml}</table></div>` : '<div class="empty">Kamu belum menambahkan kamar kos.</div>';

    c.innerHTML = `<section class="panel"><h2>Tambah kamar kos</h2><form id="roomForm"><div class="formgrid"><label>Nama kos<input name="name" required></label><label>Alamat<select name="street">${streetOpts}</select></label><label>Jenis kos<select name="gender"><option>Putri</option><option>Putra</option><option>Campuran</option></select></label><label>Tipe kamar<select name="type"><option>Standard</option><option>Deluxe</option><option>AC</option></select></label><label>Harga per bulan<input name="price" type="number" min="1" required></label><label>Jumlah kamar tersedia<input name="rooms" type="number" min="1" value="1" required></label><label>Benefit / fasilitas<input name="benefits" placeholder="Wi-Fi, AC, dapur" required></label><label>Foto kamar (JPG/PNG)<input name="photo" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png"></label></div><label style="display:block;margin:12px 0">Deskripsi<textarea name="description" rows="2" style="width:100%;padding:10px"></textarea></label><button class="primary">Simpan kamar</button></form></section><section class="panel"><h2>Kamar milikmu</h2>${tableHtml}</section>`;

    $("#roomForm").onsubmit = async e => {
        e.preventDefault();
        let f = new FormData(e.target);
        let file = f.get("photo");
        if (file && file.size) {
            if (!["image/jpeg", "image/png"].includes(file.type)) { toast("Foto harus JPG atau PNG."); return; }
            if (file.size > 3 * 1024 * 1024) { toast("Ukuran foto maksimal 3 MB."); return; }
        }
        f.append("ownerId", current.id);

        try {
            let res = await fetch("backend/tambah_kamar.php", { method: "POST", body: f });
            let data = await res.json();
            if (data.status === "success") {
                await syncAll();
                dashboard();
                toast(data.pesan);
            } else {
                toast(data.pesan);
            }
        } catch (err) {
            toast("Gagal menyimpan kamar ke server.");
        }
    };

    $$("[data-del]").forEach(b => b.onclick = () => {
        if (confirm("Hapus kamar ini?")) {
            listings = listings.filter(x => String(x.id) !== String(b.dataset.del));
            save();
            dashboard();
        }
    });
    $$("[data-edit]").forEach(b => b.onclick = () => edit(b.dataset.edit));
}

function edit(id) {
    let x = listings.find(x => String(x.id) === String(id));
    let price = prompt("Harga per bulan", x.price);
    if (price === null) return;
    let rooms = prompt("Jumlah kamar tersedia", x.rooms);
    if (rooms === null) return;
    let benefits = prompt("Benefit/fasilitas", x.benefits);
    if (benefits === null) return;
    x.price = +price;
    x.rooms = +rooms;
    x.benefits = benefits;
    save();
    dashboard();
    toast("Data kamar diperbarui");
}


function ordersTable(a) {
    if (!a.length) return '<div class="empty">Belum ada pesanan.</div>';
    let rows = a.map(o => {
        let x = listings.find(item => String(item.id) === String(o.listingId));
        let aksiBtn = "";
        if (current.role === "owner") {
            let btnVer = o.payment === "Menunggu verifikasi" ? `<button class="action" data-ver="${o.id}">Verifikasi</button>` : "";
            let btnCan = o.status !== "Dibatalkan" ? `<button class="action" data-cancel="${o.id}">Tolak</button>` : "";
            aksiBtn = `<td>${btnVer} ${btnCan}</td>`;
        }
        return `<tr><td>${esc(x?.name || "Kos dihapus")}</td><td>${esc(o.tenantName || person(o.tenantId))}</td><td>${o.months} bulan</td><td>${cash(o.total)}</td><td><span class="badge">${esc(o.status)}</span></td><td><span class="badge">${esc(o.payment)}</span></td>${aksiBtn}</tr>`;
    }).join("");

    let thAksi = current.role === "owner" ? "<th>Aksi</th>" : "";
    return `<div class="tablewrap"><table><tr><th>Kos</th><th>Penyewa</th><th>Durasi</th><th>Total</th><th>Status</th><th>Pembayaran</th>${thAksi}</tr>${rows}</table></div>`;
}

function tenantTable() {
    let a = myorders();
    if (!a.length) return '<div class="empty">Belum ada penyewa.</div>';
    let rows = a.map(o => {
        let namaKos = listings.find(x => String(x.id) === String(o.listingId))?.name || "";
        return `<tr><td>${esc(o.tenantName || person(o.tenantId))}</td><td>${esc(namaKos)}</td><td>${o.months} bulan</td><td>${o.status}</td><td>${o.payment}</td></tr>`;
    }).join("");
    return `<div class="tablewrap"><table><tr><th>Penyewa</th><th>Kos</th><th>Durasi</th><th>Status</th><th>Pembayaran</th></tr>${rows}</table></div>`;
}

function detail(id) {
    let x = listings.find(x => String(x.id) === String(id));
    if (!x) return;
    $("#detail").classList.remove("hidden");
    let imgHtml = x.photo ? `<img class="detailphoto" src="${x.photo}" alt="Foto kamar">` : `<div class="detailphoto" style="display:grid;place-items:center;font-size:70px">⌂</div>`;
    let btnHtml = current?.role === "tenant" ? `<button type="button" id="book">Ajukan pesanan</button><button type="button" class="secondary" id="chatOwner">Chat pemilik</button>` : current?.role === "owner" ? '<button type="button" class="secondary" id="closeDetail">Tutup</button>' : '<button type="button" id="needLogin">Masuk untuk memesan</button>';

    $("#detailBody").innerHTML = `${imgHtml}<small>${esc(x.gender)} · ${esc(x.street)}, Medan</small><h2>${esc(x.name)}</h2><b>${cash(x.price)} / bulan</b><p>${esc(x.description || "")}</p><p><b>Tipe kamar:</b> ${esc(x.type)} &nbsp; <b>Kamar tersedia:</b> ${x.rooms}</p><p><b>Fasilitas:</b> ${esc(x.benefits)}</p><p><b>Pemilik:</b> ${esc(x.owner)}</p><div class="detail-actions">${btnHtml}</div>`;

    if ($("#closeDetail")) $("#closeDetail").onclick = () => $("#detail").classList.add("hidden");
    if ($("#needLogin")) $("#needLogin").onclick = () => { $("#detail").classList.add("hidden"); auth("login"); };
    if ($("#book")) $("#book").onclick = () => book(x);
    if ($("#chatOwner")) $("#chatOwner").onclick = () => {
        if (!x.ownerId) { toast("Pemilik kos tidak ditemukan."); return; }
        $("#detail").classList.add("hidden");
        chatWith = String(x.ownerId);
        tab = "chat";
        dashboard();
    };
}

 function book(x) {
    $("#detail").classList.add("hidden");
    $("#bookModal").classList.remove("hidden");
    $("#bookKosName").textContent = x.name;
    $("#bookMonths").value = "1";
    $("#bookMethod").value = "TRANSFER";

    let hitungTotal = () => {
        let bln = +$("#bookMonths").value;
        $("#bookTotal").textContent = cash(x.price * bln);
    };
    hitungTotal();

    $("#bookMonths").onchange = hitungTotal;
    $("#bookMethod").onchange = () => {
        let m = $("#bookMethod").value;
        $("#payInfo").innerHTML = m === "TRANSFER"
            ? "<b>Transfer Bank:</b> BCA 1234567890 a.n. Kostopia Medan"
            : "<b>Scan QRIS:</b> Mendukung semua E-Wallet & M-Banking (Otomatis terverifikasi pemilik)";
    };

    $("#bookClose").onclick = () => $("#bookModal").classList.add("hidden");

    $("#bookForm").onsubmit = async e => {
        e.preventDefault();
        let months = +$("#bookMonths").value;
        let method = $("#bookMethod").value;

        let f = new FormData();
        f.append("aksi", "buat");
        f.append("listingId", x.id);
        f.append("tenantId", current.id);
        f.append("months", months);
        f.append("total", x.price * months);
        f.append("method", method);

        try {
            let res = await fetch("backend/pemesanan.php", { method: "POST", body: f });
            let data = await res.json();
            if (data.status === "success") {
                await syncAll();
                $("#bookModal").classList.add("hidden");
                tab = "orders";
                dashboard();
                toast(data.pesan);
            } else {
                toast(data.pesan);
            }
        } catch (err) {
            toast("Gagal terhubung ke server.");
        }
    };
}


function chat(c) {
    let contacts = users.filter(u => String(u.id) !== String(current.id) && (current.role === "owner" ? u.role === "tenant" : u.role === "owner"));
    if (!chatWith && contacts.length) chatWith = String(contacts[0].id);

    let contactsHtml = contacts.length ? contacts.map(u => {
        let countUnread = messages.filter(m => String(m.to) === String(current.id) && String(m.from) === String(u.id) && !m.read).length;
        let badge = countUnread ? `<span class="unread">${countUnread}</span>` : "";
        return `<button class="contact ${String(u.id) === String(chatWith) ? "active" : ""}" data-contact="${u.id}">${esc(u.name)}${badge}</button>`;
    }).join("") : '<p class="muted">Belum ada akun lawan chat.</p>';

    c.innerHTML = `<section class="panel"><h2>Pesan dan notifikasi</h2><div class="chatlayout"><div class="contacts">${contactsHtml}</div><div><div class="chatbox" id="chatbox"></div><form class="send" id="send"><input id="msg" placeholder="Tulis pesan..." required><button>Kirim</button></form></div></div></section>`;

    function draw() {
        let ms = messages.filter(m => (String(m.from) === String(current.id) && String(m.to) === String(chatWith)) || (String(m.to) === String(current.id) && String(m.from) === String(chatWith)));
        ms.forEach(m => { if (String(m.to) === String(current.id)) m.read = true; });
        let bubbles = ms.map(m => `<div class="bubble ${String(m.from) === String(current.id) ? "mine" : ""}">${esc(m.text)}<div class="muted">${new Date(m.time).toLocaleString("id-ID")}</div></div>`).join("");
        $("#chatbox").innerHTML = bubbles || '<div class="muted">Belum ada pesan. Mulai percakapan di sini.</div>';
        $("#chatbox").scrollTop = $("#chatbox").scrollHeight;
        save();
    }

    $$("[data-contact]").forEach(b => b.onclick = () => {
        chatWith = String(b.dataset.contact);
        dashboard();
    });

    $("#send").onsubmit = async e => {
        e.preventDefault();
        if (!chatWith) { toast("Pilih kontak terlebih dahulu."); return; }
        let f = new FormData();
        f.append("aksi", "kirim");
        f.append("from", current.id);
        f.append("to", chatWith);
        f.append("role", current.role);
        f.append("text", $("#msg").value);

        await fetch("backend/chat.php", { method: "POST", body: f });
        await syncAll();
        $("#msg").value = "";
        draw();
        dashboard();
    };
    draw();
}

document.addEventListener("click", async e => {
    let b = e.target.closest("[data-ver]");
    if (b) {
        let f = new FormData();
        f.append("aksi", "verifikasi");
        f.append("id", b.dataset.ver);
        await fetch("backend/pemesanan.php", { method: "POST", body: f });
        await syncAll();
        dashboard();
        toast("Pembayaran diverifikasi");
    }
    let d = e.target.closest("[data-cancel]");
    if (d) {
        let f = new FormData();
        f.append("aksi", "tolak");
        f.append("id", d.dataset.cancel);
        await fetch("backend/pemesanan.php", { method: "POST", body: f });
        await syncAll();
        dashboard();
        toast("Pesanan ditolak");
    }
});

start();
