const $ = (id) => document.getElementById(id);
const page = document.body.dataset.page;

async function api(path, body) {
    const res = await fetch(
        "api/" + path,
        body
            ? {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(body),
              }
            : undefined
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Terjadi kesalahan.");
    return data;
}

const SERVICES = [
    { name: "Pembersihan Rumah", price: 150000 },
    { name: "Pembersihan Kos", price: 75000 },
    { name: "Pembersihan Apartemen", price: 125000 },
    { name: "Kebersihan Sehari-hari", price: 100000 },
];

const rupiah = (n) =>
    new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
    }).format(Number(n || 0));

const esc = (str) =>
    String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

const showMsg = (el, text, ok = false) => {
    if (!el) return;
    el.textContent = text;
    el.className = "alert " + (ok ? "ok" : "err");
    el.classList.toggle("hidden", !text);
};

const NAMA_BULAN = [
    "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

function fillDateSelects(dayId, monthId, yearId) {
    const nowYear = new Date().getFullYear();
    const dEl = $(dayId);
    const mEl = $(monthId);
    const yEl = $(yearId);

    if (dEl) {
        let opts = '<option value="semua">Semua Tanggal</option>';
        for (let d = 1; d <= 31; d++) opts += `<option value="${d}">Tanggal ${d}</option>`;
        dEl.innerHTML = opts;
    }
    if (mEl) {
        let opts = '<option value="semua">Semua Bulan</option>';
        for (let m = 1; m <= 12; m++) opts += `<option value="${m}">${NAMA_BULAN[m]}</option>`;
        mEl.innerHTML = opts;
    }
    if (yEl) {
        let opts = '<option value="semua">Semua Tahun</option>';
        for (let y = nowYear + 2; y >= 2020; y--) opts += `<option value="${y}">Tahun ${y}</option>`;
        yEl.innerHTML = opts;
    }
}

// Fitur tanda mata (lihat / tutup sandi)
const EYE_OPEN = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_CLOSED = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

function setupPasswordToggles() {
    document.querySelectorAll("[data-toggle-pass]").forEach((btn) => {
        const input = $(btn.dataset.togglePass);
        if (!input) return;
        btn.innerHTML = EYE_CLOSED;
        btn.title = "Lihat sandi";
        btn.onclick = () => {
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            btn.innerHTML = show ? EYE_OPEN : EYE_CLOSED;
            btn.title = show ? "Sembunyikan sandi" : "Lihat sandi";
        };
    });
}
setupPasswordToggles();

// Redirect berdasarkan role (sesuai ketentuan: admin -> dashboard.html, mitra -> mitra.html, pelanggan -> pesanan.html)
function redirectByRole(user) {
    if (!user) return location.replace("login.html");
    if (user.role === "admin") return location.replace("dashboard.html");
    if (user.role === "mitra") return location.replace("mitra.html");
    return location.replace("pesanan.html");
}

async function initNavAuth() {
    const loading = $("auth-loading");
    const guest = $("auth-guest");
    const authUser = $("auth-user");

    try {
        const { user } = await api("auth.php?action=me");
        if (loading) loading.classList.add("hidden");

        if (user) {
            if (guest) guest.classList.add("hidden");
            if (authUser) authUser.classList.remove("hidden");

            const namaDepan = (user.nama || "").trim().split(/\s+/)[0];
            if ($("hello")) $("hello").textContent = "Halo, " + namaDepan;

            const dashBtn = authUser?.querySelector("a.btn");
            if (dashBtn) {
                if (user.role === "admin") {
                    dashBtn.href = "dashboard.html";
                    dashBtn.textContent = "Panel Admin";
                } else if (user.role === "mitra") {
                    dashBtn.href = "mitra.html";
                    dashBtn.textContent = "Panel Mitra";
                } else {
                    dashBtn.href = "pesanan.html";
                    dashBtn.textContent = "Pesanan Saya";
                }
            }
        } else {
            if (authUser) authUser.classList.add("hidden");
            if (guest) guest.classList.remove("hidden");
        }

        if ($("logout")) {
            $("logout").onclick = async () => {
                await api("auth.php?action=logout", {});
                location.href = "index.html";
            };
        }

        return user;
    } catch {
        if (loading) loading.classList.add("hidden");
        if (authUser) authUser.classList.add("hidden");
        if (guest) guest.classList.remove("hidden");
        return null;
    }
}

async function initLogin() {
    const { user } = await api("auth.php?action=me").catch(() => ({ user: null }));
    if (user) return redirectByRole(user);

    const roleParam = new URLSearchParams(location.search).get("role");
    const regLink = document.querySelector('a[href="register.html"]');
    if (roleParam && regLink) {
        regLink.href = `register.html?role=${encodeURIComponent(roleParam)}`;
    }

    $("form").onsubmit = async (e) => {
        e.preventDefault();
        const btn = $("submit");
        const msg = $("msg");

        btn.disabled = true;
        btn.textContent = "Sedang Masuk...";
        showMsg(msg, "");

        try {
            const res = await api("auth.php?action=login", {
                email: $("email").value,
                password: $("password").value,
            });
            redirectByRole(res.user);
        } catch (err) {
            showMsg(msg, err.message);
            btn.disabled = false;
            btn.textContent = "Masuk";
        }
    };
}

async function initRegister() {
    const { user } = await api("auth.php?action=me").catch(() => ({ user: null }));
    if (user) return redirectByRole(user);

    const roleParam = new URLSearchParams(location.search).get("role");
    if (roleParam && $("role") && ["pelanggan", "mitra"].includes(roleParam)) {
        $("role").value = roleParam;
    }

    $("form").onsubmit = async (e) => {
        e.preventDefault();
        const btn = $("submit");
        const msg = $("msg");

        const pass = $("password").value;
        const confirmPass = $("confirm-password") ? $("confirm-password").value : pass;

        if (pass !== confirmPass) {
            showMsg(msg, "Konfirmasi password tidak cocok! Pastikan kedua password sama.");
            $("confirm-password")?.focus();
            return;
        }

        btn.disabled = true;
        btn.textContent = "Mendaftar...";
        showMsg(msg, "");

        try {
            const nama = `${$("first").value.trim()} ${$("last").value.trim()}`.trim();
            const r = await api("auth.php?action=register", {
                nama,
                email: $("email").value,
                nomor_hp: $("phone").value,
                password: pass,
                role: $("role") ? $("role").value : "pelanggan",
            });
            $("form").reset();
            showMsg(msg, (r.message || "Pembuatan akun berhasil!") + " Mengalihkan ke login...", true);
            setTimeout(() => location.replace("login.html"), 1500);
        } catch (err) {
            showMsg(msg, err.message);
            btn.disabled = false;
            btn.textContent = "Daftar";
        }
    };
}

async function initForgot() {
    $("form").onsubmit = async (e) => {
        e.preventDefault();
        const btn = $("submit");
        const msg = $("msg");

        const pass = $("password").value;
        const confirmPass = $("confirm-password").value;

        if (pass !== confirmPass) {
            showMsg(msg, "Konfirmasi password baru tidak cocok!");
            $("confirm-password").focus();
            return;
        }

        btn.disabled = true;
        btn.textContent = "Memproses...";
        showMsg(msg, "");

        try {
            const r = await api("auth.php?action=reset_password", {
                email: $("email").value,
                nomor_hp: $("phone").value,
                password: pass,
            });
            $("form").reset();
            showMsg(msg, r.message + " Mengalihkan ke login...", true);
            setTimeout(() => location.replace("login.html"), 1600);
        } catch (err) {
            showMsg(msg, err.message);
            btn.disabled = false;
            btn.textContent = "Simpan Password Baru";
        }
    };
}

async function initBooking() {
    const { user } = await api("auth.php?action=me").catch(() => ({ user: null }));
    if (!user) {
        alert("Silakan login atau daftar akun terlebih dahulu sebelum melakukan pemesanan.");
        return (location.href = "login.html");
    }

    if ($("name") && !$("name").value) $("name").value = user.nama || "";
    if ($("phone") && !$("phone").value) $("phone").value = user.nomor_hp || "";
    if ($("address") && !$("address").value && user.alamat) $("address").value = user.alamat;

    const sel = $("service");
    sel.innerHTML =
        '<option value="">Pilih layanan kebersihan</option>' +
        SERVICES.map((s) => `<option>${s.name}</option>`).join("");

    $("date").min = new Date().toLocaleDateString("en-CA");

    const layanan = new URLSearchParams(location.search).get("layanan");
    if (SERVICES.some((s) => s.name === layanan)) {
        sel.value = layanan;
        sel.disabled = true;
        $("locked").classList.remove("hidden");
    }

    const update = () => {
        const s = SERVICES.find((x) => x.name === sel.value);
        $("sum-service").textContent = s ? s.name : "-";
        $("sum-total").textContent = s ? rupiah(s.price) : "-";
    };

    sel.onchange = update;
    update();

    $("form").onsubmit = async (e) => {
        e.preventDefault();
        const btn = $("submit");
        const msg = $("msg");

        btn.disabled = true;
        btn.textContent = "Menyiapkan Pembayaran...";
        showMsg(msg, "");

        try {
            const r = await api("payment.php", {
                name: $("name").value,
                phone: $("phone").value,
                service: sel.value,
                address: $("address").value,
                date: $("date").value,
                time: $("time").value,
                notes: $("notes").value,
            });
            location.href = r.redirect_url;
        } catch (err) {
            if (/login/i.test(err.message)) return (location.href = "login.html");
            showMsg(msg, err.message);
            btn.disabled = false;
            btn.textContent = "Bayar Sekarang";
        }
    };
}

// ================= DASHBOARD ADMIN =================
async function initDashboard() {
    const { user } = await api("auth.php?action=me").catch(() => ({ user: null }));
    if (!user) return (location.href = "login.html");
    if (user.role === "mitra") return (location.href = "mitra.html");
    if (user.role === "pelanggan") return (location.href = "pesanan.html");

    $("nama").textContent = user.nama;
    if ($("username-sub")) $("username-sub").textContent = user.nama;

    const tabLinks = document.querySelectorAll("#admin-sidebar-menu a[data-tab]");
    const switchAdminTab = (tab) => {
        const valid = ["ringkasan", "pelanggan", "mitra", "laporan", "notifikasi"];
        const target = valid.includes(tab) ? tab : "ringkasan";

        tabLinks.forEach((a) => a.classList.toggle("active", a.dataset.tab === target));
        valid.forEach((k) => {
            $("adm-sec-" + k)?.classList.toggle("hidden", k !== target);
        });

        if (target === "pelanggan") loadProfiles("pelanggan");
        if (target === "mitra") loadProfiles("mitra");
        if (target === "laporan") loadAdminReport();
        if (target === "notifikasi") window.CleanHomePortal?.refreshNotifications(switchAdminTab);
    };

    tabLinks.forEach((a) => {
        a.addEventListener("click", (e) => {
            e.preventDefault();
            switchAdminTab(a.dataset.tab);
        });
    });

    if ($("adm-read-all")) {
        $("adm-read-all").onclick = async () => {
            await api("portal.php", { action: "read_notif", id: 0 });
            window.CleanHomePortal?.refreshNotifications(switchAdminTab);
        };
    }

    window.CleanHomePortal?.initShell(switchAdminTab);

    // Filter Ringkasan Dashboard
    const now = new Date();
    const currentYear = now.getFullYear();
    const selPeriod = $("filter-period");
    const selMonth = $("filter-month");
    const selYear = $("filter-year");

    if (selYear) {
        let yearOpts = '<option value="semua">Semua Tahun</option>';
        for (let y = currentYear + 2; y >= 2020; y--) {
            yearOpts += `<option value="${y}" ${y === currentYear ? "selected" : ""}>Tahun ${y}</option>`;
        }
        selYear.innerHTML = yearOpts;
    }
    if (selMonth) selMonth.value = String(now.getMonth() + 1);

    let ordersChart = null;
    let topChart = null;

    const loadStats = async () => {
        const period = selPeriod ? selPeriod.value : "bulanan";
        if (selMonth) selMonth.style.display = period === "harian" ? "inline-block" : "none";
        if (selYear) selYear.style.display = period === "semua" || period === "tahunan" ? "none" : "inline-block";

        const year = period === "semua" || period === "tahunan" ? "semua" : (selYear ? selYear.value : currentYear);
        const month = period === "harian" && selMonth ? selMonth.value : "semua";

        const qs = new URLSearchParams({ year, month }).toString();
        const data = await api(`stats.php?${qs}`);

        const {
            statuses = [],
            revenue = { kotor: 0, gaji_mitra: 0, bersih: 0 },
            top_services = [],
            trends = [],
        } = data;

        if ($("period-label")) {
            if (period === "harian") {
                $("period-label").textContent = `Menampilkan rekap harian — ${NAMA_BULAN[Number(month)]} ${year}`;
            } else if (period === "bulanan") {
                $("period-label").textContent = `Menampilkan rekap bulanan — Tahun ${year}`;
            } else if (period === "tahunan") {
                $("period-label").textContent = "Menampilkan rekap seluruh tahun";
            } else {
                $("period-label").textContent = "Menampilkan seluruh waktu";
            }
        }

        const count = (list) =>
            statuses.filter((s) => list.includes((s || "pending").toLowerCase())).length;

        const ok = count(["settlement", "capture", "paid", "success"]);
        const bad = count(["failed", "deny", "expire", "cancel"]);

        $("total").textContent = statuses.length;
        $("berhasil").textContent = ok;
        $("gagal").textContent = bad;
        $("pending").textContent = statuses.length - ok - bad;

        if ($("rev-kotor")) $("rev-kotor").textContent = rupiah(revenue.kotor || 0);
        if ($("rev-mitra")) $("rev-mitra").textContent = rupiah(revenue.gaji_mitra || 0);
        if ($("rev-bersih")) $("rev-bersih").textContent = rupiah(revenue.bersih || 0);

        const ctxOrders = $("chart-orders");
        if (ctxOrders && window.Chart) {
            if (ordersChart) ordersChart.destroy();
            const labels = trends.length ? trends.map((t) => String(t.label)) : ["Belum ada data"];
            const orderValues = trends.length ? trends.map((t) => Number(t.jumlah)) : [0];
            const omzetValues = trends.length ? trends.map((t) => Number(t.omzet || 0)) : [0];

            ordersChart = new Chart(ctxOrders, {
                type: "bar",
                data: {
                    labels,
                    datasets: [
                        {
                            label: "Jumlah Pesanan",
                            data: orderValues,
                            backgroundColor: "#3A6444",
                            borderRadius: 8,
                            yAxisID: "y",
                        },
                        {
                            label: "Omzet Kotor (Rp)",
                            data: omzetValues,
                            type: "line",
                            borderColor: "#D97706",
                            backgroundColor: "#D97706",
                            borderWidth: 2.5,
                            tension: 0.3,
                            yAxisID: "y1",
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    interaction: { mode: "index", intersect: false },
                    scales: {
                        y: { type: "linear", position: "left", beginAtZero: true, ticks: { precision: 0 } },
                        y1: {
                            type: "linear",
                            position: "right",
                            beginAtZero: true,
                            grid: { drawOnChartArea: false },
                            ticks: { callback: (v) => "Rp " + Number(v).toLocaleString("id-ID") },
                        },
                    },
                },
            });
        }

        const ctxTop = $("chart-top");
        if (ctxTop && window.Chart) {
            if (topChart) topChart.destroy();
            const hasTop = top_services.length > 0;
            topChart = new Chart(ctxTop, {
                type: "doughnut",
                data: {
                    labels: hasTop ? top_services.map((s) => s.nama_layanan) : ["Belum ada pesanan"],
                    datasets: [
                        {
                            data: hasTop ? top_services.map((s) => Number(s.total_pesanan)) : [1],
                            backgroundColor: hasTop ? ["#3A6444", "#5F8D6A", "#95BFA0", "#C7E0C2"] : ["#E2E8F0"],
                            borderWidth: 2,
                            borderColor: "#FFFFFF",
                        },
                    ],
                },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } },
            });
        }

        const topList = $("top-list");
        if (topList) {
            topList.innerHTML = !top_services.length
                ? `<p class="muted">Belum ada data transaksi sesuai filter waktu yang dipilih.</p>`
                : top_services
                      .map(
                          (s, idx) => `
                          <div class="sum-row">
                              <span><b>#${idx + 1} ${esc(s.nama_layanan)}</b></span>
                              <span>${s.total_pesanan} pesanan · <b>${rupiah(s.total_pendapatan || 0)}</b></span>
                          </div>
                      `
                      )
                      .join("");
        }
    };

    if (selPeriod) selPeriod.onchange = loadStats;
    if (selMonth) selMonth.onchange = loadStats;
    if (selYear) selYear.onchange = loadStats;

    // Manajemen Pelanggan & Mitra
    const loadProfiles = async (targetRole) => {
        const { profiles = [] } = await api(`portal.php?action=profiles_list&target_role=${targetRole}`);
        if (targetRole === "pelanggan" && $("adm-pelanggan-tbody")) {
            $("adm-pelanggan-tbody").innerHTML = profiles.length
                ? profiles
                      .map(
                          (p) => `
                          <tr>
                              <td><b>${esc(p.nama)}</b></td>
                              <td>${esc(p.email)}</td>
                              <td>${esc(p.nomor_hp || "-")}</td>
                              <td>${p.jumlah_pesanan}</td>
                              <td><b>${rupiah(p.total_transaksi)}</b></td>
                              <td><span class="tag ${p.status_akun === "aktif" ? "berhasil" : "gagal"}">${esc(p.status_akun)}</span></td>
                          </tr>
                      `
                      )
                      .join("")
                : `<tr><td colspan="6" class="muted">Belum ada data pelanggan.</td></tr>`;
        }

        if (targetRole === "mitra" && $("adm-mitra-tbody")) {
            $("adm-mitra-tbody").innerHTML = profiles.length
                ? profiles
                      .map((p) => {
                          const nextStatus = p.status_akun === "aktif" ? "nonaktif" : "aktif";
                          const estimasiMitra = Math.round(Number(p.total_transaksi || 0) * 0.8);
                          return `
                              <tr>
                                  <td><b>${esc(p.nama)}</b></td>
                                  <td>${esc(p.email)}</td>
                                  <td>${esc(p.nomor_hp || "-")}</td>
                                  <td>${p.jumlah_pesanan}</td>
                                  <td><b>${rupiah(estimasiMitra)}</b></td>
                                  <td><span class="tag ${p.status_akun === "aktif" ? "berhasil" : "gagal"}">${esc(p.status_akun)}</span></td>
                                  <td>
                                      <button type="button" class="btn outline btn-toggle-mitra" data-id="${p.id}" data-next="${nextStatus}" style="padding:6px 12px;font-size:0.8rem;">
                                          ${p.status_akun === "aktif" ? "Nonaktifkan" : "Aktifkan"}
                                      </button>
                                  </td>
                              </tr>
                          `;
                      })
                      .join("")
                : `<tr><td colspan="7" class="muted">Belum ada data mitra.</td></tr>`;

            document.querySelectorAll(".btn-toggle-mitra").forEach((btn) => {
                btn.onclick = async () => {
                    await api("portal.php", {
                        action: "toggle_profile_status",
                        id: Number(btn.dataset.id),
                        status_akun: btn.dataset.next,
                    });
                    loadProfiles("mitra");
                };
            });
        }
    };

    // Laporan & Keuangan Admin
    fillDateSelects("adm-rep-day", "adm-rep-month", "adm-rep-year");
    let currentAdminReport = { title: "Laporan Pesanan", period: "Semua Waktu", headers: [], rows: [], summary: [] };

    const loadAdminReport = async () => {
        const type = $("adm-rep-type")?.value || "pesanan";
        const day = $("adm-rep-day")?.value || "semua";
        const month = $("adm-rep-month")?.value || "semua";
        const year = $("adm-rep-year")?.value || "semua";
        const status = $("adm-rep-status")?.value || "semua";

        const qs = new URLSearchParams({ action: "report", type, day, month, year, status }).toString();
        const { rows = [] } = await api(`portal.php?${qs}`);

        const periodText = [
            day !== "semua" ? `Tgl ${day}` : "",
            month !== "semua" ? NAMA_BULAN[Number(month)] : "",
            year !== "semua" ? `Tahun ${year}` : "Semua Tahun",
        ]
            .filter(Boolean)
            .join(" ");

        const thead = $("adm-rep-thead");
        const tbody = $("adm-rep-tbody");
        const sumBox = $("adm-rep-summary");
        if (!thead || !tbody) return;

        let title = "Laporan Sistem CleanHome";
        let headers = [];
        let exportRows = [];
        let summary = [];

        if (type === "pesanan") {
            title = "Laporan Pesanan CleanHome";
            headers = ["Order ID", "Pelanggan", "Layanan", "Mitra", "Tanggal & Waktu", "Status Kerja", "Total Harga"];
            exportRows = rows.map((r) => [
                r.order_id,
                r.nama_pelanggan,
                r.nama_layanan,
                r.nama_mitra || "Belum ditugaskan",
                `${r.tanggal} ${String(r.waktu || "").slice(0, 5)}`,
                (r.work_status || "menunggu").toUpperCase(),
                rupiah(r.total_harga),
            ]);
            summary = [["Total Pesanan", `${rows.length} transaksi`]];
        } else if (type === "pembayaran") {
            title = "Laporan Pembayaran CleanHome";
            headers = ["No. Invoice", "Order ID", "Pelanggan", "Metode Bayar", "Status Bayar", "Total Harga", "Tanggal Dibuat"];
            exportRows = rows.map((r) => [
                r.invoice_no || "-",
                r.order_id,
                r.nama_pelanggan,
                r.payment_method || "-",
                (r.payment_status || "pending").toUpperCase(),
                rupiah(r.total_harga),
                String(r.created_at || r.tanggal).slice(0, 16),
            ]);
            summary = [["Total Data Pembayaran", `${rows.length} transaksi`]];
        } else if (type === "keuangan") {
            title = "Laporan Keuangan CleanHome (80% Mitra / 20% Platform)";
            headers = ["No. Invoice", "Pelanggan", "Layanan", "Status Bayar", "Pendapatan Kotor", "Alokasi Mitra (80%)", "Bagian CleanHome (20%)"];
            const paidRows = rows.filter((r) =>
                ["settlement", "capture", "paid", "success"].includes((r.payment_status || "").toLowerCase())
            );
            const kotor = paidRows.reduce((s, r) => s + Number(r.total_harga || 0), 0);
            const mitra80 = paidRows.reduce((s, r) => s + Number(r.alokasi_mitra || 0), 0);
            const bersih20 = paidRows.reduce((s, r) => s + Number(r.bagian_cleanhome || 0), 0);

            exportRows = rows.map((r) => [
                r.invoice_no || r.order_id,
                r.nama_pelanggan,
                r.nama_layanan,
                (r.payment_status || "pending").toUpperCase(),
                rupiah(r.total_harga),
                rupiah(r.alokasi_mitra),
                rupiah(r.bagian_cleanhome),
            ]);
            summary = [
                ["Transaksi Berhasil", `${paidRows.length} transaksi`],
                ["Total Pendapatan Kotor", rupiah(kotor)],
                ["Total Alokasi Mitra (80%)", rupiah(mitra80)],
                ["Total Bagian CleanHome (20%)", rupiah(bersih20)],
            ];
        } else if (type === "mitra") {
            title = "Laporan Kinerja & Penghasilan Mitra";
            headers = ["Nama Mitra", "Tugas Masuk", "Tugas Selesai", "Total Penghasilan (80%)", "Status Akun"];
            exportRows = rows.map((r) => [
                r.nama_mitra,
                r.tugas_masuk,
                r.tugas_selesai,
                rupiah(r.total_penghasilan),
                (r.status_akun || "aktif").toUpperCase(),
            ]);
            summary = [["Total Mitra", `${rows.length} mitra`]];
        } else {
            title = "Laporan Data Pelanggan CleanHome";
            headers = ["Nama Pelanggan", "Jumlah Pesanan", "Total Transaksi Lunas", "Riwayat Layanan"];
            exportRows = rows.map((r) => [
                r.nama_pelanggan,
                r.jumlah_pesanan,
                rupiah(r.total_transaksi),
                r.riwayat_pemesanan || "-",
            ]);
            summary = [["Total Pelanggan", `${rows.length} pelanggan`]];
        }

        if (sumBox) {
            sumBox.innerHTML = summary
                .map(([k, v]) => `<div class="card" style="padding:18px;"><p class="muted">${esc(k)}</p><h3 style="margin-top:6px;">${esc(v)}</h3></div>`)
                .join("");
        }

        thead.innerHTML = `<tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>`;
        tbody.innerHTML = exportRows.length
            ? exportRows.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")
            : `<tr><td colspan="${headers.length}" class="muted">Tidak ada data sesuai filter yang dipilih.</td></tr>`;

        currentAdminReport = { title, period: periodText, headers, rows: exportRows, summary };
    };

    ["adm-rep-type", "adm-rep-day", "adm-rep-month", "adm-rep-year", "adm-rep-status"].forEach((id) => {
        if ($(id)) $(id).onchange = loadAdminReport;
    });

    if ($("adm-btn-pdf")) {
        $("adm-btn-pdf").onclick = () => {
            window.CleanHomePortal?.exportPDF({
                filename: `Laporan_Admin_CleanHome_${Date.now()}.pdf`,
                ...currentAdminReport,
            });
        };
    }
    if ($("adm-btn-xlsx")) {
        $("adm-btn-xlsx").onclick = () => {
            window.CleanHomePortal?.exportExcel(
                `Laporan_Admin_CleanHome_${Date.now()}.xlsx`,
                "Laporan Admin",
                currentAdminReport.headers,
                currentAdminReport.rows,
                currentAdminReport.summary
            );
        };
    }
    if ($("adm-btn-print")) {
        $("adm-btn-print").onclick = () => window.print();
    }

    await loadStats();
}

// ================= PANEL MITRA =================
async function initMitra() {
    const { user } = await api("auth.php?action=me").catch(() => ({ user: null }));
    if (!user) return (location.href = "login.html");
    if (user.role !== "mitra") return redirectByRole(user);

    let profileData = {
        nama: user.nama || "Mitra",
        email: user.email || "-",
        nomor_hp: user.nomor_hp || "",
        alamat: user.alamat || "",
        foto: user.foto || "",
    };

    const syncProfileHeader = () => {
        if ($("nama")) $("nama").textContent = profileData.nama;
        if ($("username-sub")) $("username-sub").textContent = profileData.nama;
        if ($("prof-email-display")) $("prof-email-display").textContent = profileData.email;
        if ($("avatar-box")) {
            if (profileData.foto && profileData.foto.trim()) {
                $("avatar-box").innerHTML = `<img src="${esc(profileData.foto.trim())}" alt="Foto Profil">`;
            } else {
                const initial = (profileData.nama || "M").trim().charAt(0).toUpperCase();
                $("avatar-box").textContent = initial || "M";
            }
        }
    };

    syncProfileHeader();

    let { orders = [] } = await api("orders.php").catch(() => ({ orders: [] }));
    let { reviews = [], tickets = [] } = await api("portal.php?action=mitra_extras").catch(() => ({
        reviews: [],
        tickets: [],
    }));

    let filter = "semua";
    let calMode = "mingguan";
    let weekOffset = 0;

    const isPaid = (o) =>
        ["settlement", "capture", "paid", "success"].includes((o.payment_status || "").toLowerCase());

    const updateStats = () => {
        $("m-total").textContent = orders.length;
        $("m-menunggu").textContent = orders.filter((o) => o.work_status === "menunggu").length;
        $("m-diproses").textContent = orders.filter((o) => o.work_status === "diproses").length;
        $("m-selesai").textContent = orders.filter((o) => o.work_status === "selesai").length;

        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const revBulan = orders
            .filter((o) => isPaid(o) && String(o.tanggal || "").startsWith(ym))
            .reduce((sum, o) => sum + Math.round(Number(o.total_harga || 0) * 0.8), 0);

        if ($("dash-rev-bulan")) $("dash-rev-bulan").textContent = rupiah(revBulan);

        const avg = reviews.length
            ? (reviews.reduce((s, r) => s + Number(r.bintang || 5), 0) / reviews.length).toFixed(1)
            : "5.0";
        if ($("dash-rating-avg")) $("dash-rating-avg").textContent = `${avg} ★`;
    };

    const WORK_LABEL = {
        menunggu: { t: "Menunggu", k: "pending" },
        diproses: { t: "Sedang Dikerjakan", k: "berhasil" },
        selesai: { t: "Selesai", k: "berhasil" },
    };

    const PIN_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;

    const render = () => {
        updateStats();
        const rows = orders.filter((o) => filter === "semua" || o.work_status === filter);
        $("empty").classList.toggle("hidden", rows.length > 0);
        $("list").innerHTML = "";

        rows.forEach((o) => {
            const st = WORK_LABEL[o.work_status] || WORK_LABEL.menunggu;
            const el = document.createElement("div");
            el.className = "order";
            el.innerHTML =
                `<div><b>${esc(o.nama_layanan)}</b>` +
                `<p class="muted">${esc(o.nama_pelanggan)} · ${esc(o.tanggal)} (${esc(String(o.waktu || "").slice(0, 5))})</p>` +
                `<p class="muted" style="font-size:0.85rem">${PIN_SVG}${esc(o.alamat || "-")}</p></div>` +
                `<div style="text-align:right"><span class="tag ${st.k}">${st.t}</span></div>`;

            el.onclick = () => showDetail(o);
            $("list").appendChild(el);
        });
    };

    const showDetail = (o) => {
        const box = $("detail");
        box.innerHTML = `
            <h2>Detail Tugas Kebersihan</h2>
            <div class="sum-row"><span>Order ID</span><span>${esc(o.order_id)}</span></div>
            <div class="sum-row"><span>Layanan</span><span>${esc(o.nama_layanan)}</span></div>
            <div class="sum-row"><span>Pelanggan</span><span>${esc(o.nama_pelanggan)}</span></div>
            <div class="sum-row"><span>No. HP</span><span>${esc(o.nomor_hp || "-")}</span></div>
            <div class="sum-row"><span>Alamat</span><span style="text-align:right">${esc(o.alamat || "-")}</span></div>
            <div class="sum-row"><span>Jadwal</span><span>${esc(o.tanggal)} ${esc(String(o.waktu || "").slice(0, 5))}</span></div>
            <div class="sum-row"><span>Catatan</span><span>${esc(o.catatan || "-")}</span></div>
            <div class="field mt">
                <label for="w-status">Update Status Pekerjaan</label>
                <select id="w-status">
                    <option value="menunggu" ${o.work_status === "menunggu" ? "selected" : ""}>Menunggu</option>
                    <option value="diproses" ${o.work_status === "diproses" ? "selected" : ""}>Sedang Dikerjakan</option>
                    <option value="selesai" ${o.work_status === "selesai" ? "selected" : ""}>Selesai</option>
                </select>
            </div>
            <div class="field">
                <label for="w-before">URL Foto Sebelum Pengerjaan (opsional)</label>
                <input type="text" id="w-before" value="${esc(o.foto_sebelum || "")}" placeholder="https://...">
            </div>
            <div class="field">
                <label for="w-after">URL Foto Sesudah Pengerjaan (opsional)</label>
                <input type="text" id="w-after" value="${esc(o.foto_sesudah || "")}" placeholder="https://...">
            </div>
            <div class="field">
                <label for="w-notes">Keterangan Hasil Pekerjaan</label>
                <input type="text" id="w-notes" value="${esc(o.keterangan_kerja || "")}" placeholder="Catatan penyelesaian tugas">
            </div>
            <button id="save-work" class="btn block mt">Simpan Status &amp; Bukti Kerja</button>
            <button id="close-modal" class="btn outline block mt">Tutup</button>
        `;

        $("save-work").onclick = async () => {
            const newStatus = $("w-status").value;
            const beforeVal = $("w-before").value;
            const afterVal = $("w-after").value;
            const notesVal = $("w-notes").value;

            await api("orders.php", { action: "update_work", id: o.id, work_status: newStatus });
            await api("portal.php", {
                action: "save_work_proof",
                id: o.id,
                work_status: newStatus,
                foto_sebelum: beforeVal,
                foto_sesudah: afterVal,
                keterangan_kerja: notesVal,
            }).catch(() => {});

            o.work_status = newStatus;
            o.foto_sebelum = beforeVal;
            o.foto_sesudah = afterVal;
            o.keterangan_kerja = notesVal;

            $("modal").classList.add("hidden");
            render();
            window.CleanHomePortal?.refreshNotifications(switchTab);
            if (!$("section-kalender")?.classList.contains("hidden")) renderCalendar();
            if (!$("section-pendapatan")?.classList.contains("hidden")) renderEarnings();
        };

        $("close-modal").onclick = () => $("modal").classList.add("hidden");
        $("modal").classList.remove("hidden");
    };

    if ($("filters")) {
        $("filters").onclick = (e) => {
            if (!e.target.dataset.f) return;
            filter = e.target.dataset.f;
            document.querySelectorAll("#filters .chip").forEach((c) => c.classList.toggle("active", c === e.target));
            render();
        };
    }

    // --- KALENDER KERJA ---
    const HARI_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const toDateKey = (d) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    const renderCalendar = () => {
        const wrap = $("calendar-view");
        if (!wrap) return;

        const base = new Date();
        base.setDate(base.getDate() + weekOffset * (calMode === "mingguan" ? 7 : 1));

        let days = [];
        if (calMode === "harian") {
            days = [new Date(base)];
            wrap.style.gridTemplateColumns = "1fr";
            if ($("cal-range-label")) $("cal-range-label").textContent = `Jadwal Harian — ${toDateKey(base)}`;
        } else {
            const startOfWeek = new Date(base);
            const dayOfWeek = startOfWeek.getDay();
            const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
            startOfWeek.setDate(startOfWeek.getDate() + diffToMonday);

            for (let i = 0; i < 7; i++) {
                const d = new Date(startOfWeek);
                d.setDate(startOfWeek.getDate() + i);
                days.push(d);
            }
            wrap.style.gridTemplateColumns = "";
            if ($("cal-range-label")) {
                $("cal-range-label").textContent = `Jadwal Mingguan — ${toDateKey(days[0])} s/d ${toDateKey(days[6])}`;
            }
        }

        wrap.innerHTML = days
            .map((d) => {
                const key = toDateKey(d);
                const dayOrders = orders.filter((o) => String(o.tanggal || "").slice(0, 10) === key);
                return `
                    <div class="cal-day">
                        <div class="cal-day-head">
                            <span>${HARI_ID[d.getDay()]}</span>
                            <span>${d.getDate()}/${d.getMonth() + 1}</span>
                        </div>
                        ${
                            dayOrders.length
                                ? dayOrders
                                      .map(
                                          (o) => `
                                          <div class="cal-job">
                                              <b>${esc(String(o.waktu || "").slice(0, 5))}</b> · ${esc(o.nama_layanan)}<br>
                                              <span class="muted">${esc(o.nama_pelanggan)}</span>
                                          </div>
                                      `
                                      )
                                      .join("")
                                : `<p class="muted" style="font-size:0.78rem;margin-top:8px;">Tidak ada tugas</p>`
                        }
                    </div>
                `;
            })
            .join("");
    };

    if ($("btn-cal-week")) {
        $("btn-cal-week").onclick = () => {
            calMode = "mingguan";
            $("btn-cal-week").classList.add("active");
            $("btn-cal-day")?.classList.remove("active");
            renderCalendar();
        };
    }
    if ($("btn-cal-day")) {
        $("btn-cal-day").onclick = () => {
            calMode = "harian";
            $("btn-cal-day").classList.add("active");
            $("btn-cal-week")?.classList.remove("active");
            renderCalendar();
        };
    }
    if ($("btn-prev-week")) {
        $("btn-prev-week").onclick = () => {
            weekOffset -= 1;
            renderCalendar();
        };
    }
    if ($("btn-next-week")) {
        $("btn-next-week").onclick = () => {
            weekOffset += 1;
            renderCalendar();
        };
    }

    // --- PENDAPATAN SAYA ---
    const renderEarnings = () => {
        const paidOrders = orders.filter(isPaid);
        const totalEarn = paidOrders.reduce((s, o) => s + Math.round(Number(o.total_harga || 0) * 0.8), 0);

        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const monthEarn = paidOrders
            .filter((o) => String(o.tanggal || "").startsWith(ym))
            .reduce((s, o) => s + Math.round(Number(o.total_harga || 0) * 0.8), 0);

        if ($("rev-total")) $("rev-total").textContent = rupiah(totalEarn);
        if ($("rev-month")) $("rev-month").textContent = rupiah(monthEarn);
        if ($("rev-count")) $("rev-count").textContent = String(paidOrders.length);

        const hist = $("payout-history");
        if (!hist) return;

        if (!paidOrders.length) {
            hist.innerHTML = `<p class="muted">Belum ada transaksi berstatus lunas pada penugasan Anda.</p>`;
            return;
        }

        hist.innerHTML = paidOrders
            .map((o) => {
                const bagianMitra = Math.round(Number(o.total_harga || 0) * 0.8);
                return `
                    <div class="sum-row">
                        <div>
                            <b>${esc(o.nama_layanan)}</b> · <span class="muted">${esc(o.invoice_no || o.order_id)}</span><br>
                            <small class="muted">Tanggal: ${esc(o.tanggal || "-")} · Pelanggan: ${esc(o.nama_pelanggan)} · Kerja: ${esc(o.work_status)}</small>
                        </div>
                        <div style="text-align:right;">
                            <b>${rupiah(bagianMitra)}</b><br>
                            <span class="tag berhasil">Lunas</span>
                        </div>
                    </div>
                `;
            })
            .join("");
    };

    // --- LAPORAN PEKERJAAN & PENGHASILAN MITRA ---
    fillDateSelects("m-rep-day", "m-rep-month", "m-rep-year");
    let currentMitraReport = { title: "Laporan Pekerjaan & Penghasilan Mitra", period: "Semua Waktu", headers: [], rows: [], summary: [] };

    const loadMitraReport = async () => {
        const day = $("m-rep-day")?.value || "semua";
        const month = $("m-rep-month")?.value || "semua";
        const year = $("m-rep-year")?.value || "semua";
        const status = $("m-rep-status")?.value || "semua";

        const qs = new URLSearchParams({ action: "report", day, month, year, status }).toString();
        const { rows = [] } = await api(`portal.php?${qs}`);

        const periodText = [
            day !== "semua" ? `Tgl ${day}` : "",
            month !== "semua" ? NAMA_BULAN[Number(month)] : "",
            year !== "semua" ? `Tahun ${year}` : "Semua Tahun",
        ]
            .filter(Boolean)
            .join(" ");

        const selesaiCount = rows.filter((r) => r.work_status === "selesai").length;
        const totalEarn = rows.reduce((s, r) => s + Number(r.penghasilan_mitra || 0), 0);

        const summary = [
            ["Nama Mitra", profileData.nama],
            ["Total Tugas", `${rows.length} tugas`],
            ["Tugas Selesai", `${selesaiCount} tugas`],
            ["Total Alokasi Penghasilan (80%)", rupiah(totalEarn)],
        ];

        if ($("m-rep-summary")) {
            $("m-rep-summary").innerHTML = summary
                .slice(1)
                .map(([k, v]) => `<div class="mitra-stat-card"><p class="muted">${esc(k)}</p><h2>${esc(v)}</h2></div>`)
                .join("");
        }

        const headers = ["Order ID", "Pelanggan", "Layanan", "Alamat Lokasi", "Tanggal & Waktu", "Status Kerja", "Status Bayar", "Alokasi Mitra (80%)"];
        const exportRows = rows.map((r) => [
            r.order_id,
            r.nama_pelanggan,
            r.nama_layanan,
            r.alamat || "-",
            `${r.tanggal} ${String(r.waktu || "").slice(0, 5)}`,
            (r.work_status || "menunggu").toUpperCase(),
            (r.payment_status || "pending").toUpperCase(),
            rupiah(r.penghasilan_mitra || 0),
        ]);

        if ($("m-rep-tbody")) {
            $("m-rep-tbody").innerHTML = exportRows.length
                ? exportRows.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")
                : `<tr><td colspan="8" class="muted">Belum ada data pekerjaan pada filter ini.</td></tr>`;
        }

        currentMitraReport = {
            title: `Laporan Pekerjaan & Penghasilan — ${profileData.nama}`,
            period: periodText,
            headers,
            rows: exportRows,
            summary,
        };
    };

    ["m-rep-day", "m-rep-month", "m-rep-year", "m-rep-status"].forEach((id) => {
        if ($(id)) $(id).onchange = loadMitraReport;
    });

    if ($("m-btn-pdf")) {
        $("m-btn-pdf").onclick = () => {
            window.CleanHomePortal?.exportPDF({
                filename: `Laporan_Mitra_${Date.now()}.pdf`,
                ...currentMitraReport,
            });
        };
    }
    if ($("m-btn-xlsx")) {
        $("m-btn-xlsx").onclick = () => {
            window.CleanHomePortal?.exportExcel(
                `Laporan_Mitra_${Date.now()}.xlsx`,
                "Laporan Mitra",
                currentMitraReport.headers,
                currentMitraReport.rows,
                currentMitraReport.summary
            );
        };
    }
    if ($("m-btn-print")) {
        $("m-btn-print").onclick = () => window.print();
    }

    // --- RATING DAN ULASAN (DATABASE) ---
    const renderReviews = () => {
        const listEl = $("reviews-list");
        if (!listEl) return;

        const avg = reviews.length
            ? (reviews.reduce((s, r) => s + Number(r.bintang || 5), 0) / reviews.length).toFixed(1)
            : "5.0";

        if ($("rating-summary")) {
            $("rating-summary").textContent = `${avg} ★ (${reviews.length} ulasan)`;
        }

        if (!reviews.length) {
            listEl.innerHTML = `<p class="muted">Belum ada ulasan dari pelanggan di database.</p>`;
            return;
        }

        listEl.innerHTML = reviews
            .map((r) => {
                const stars = "★".repeat(Math.max(1, Math.min(5, Number(r.bintang || 5))));
                return `
                    <div class="review-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                            <div><b>${esc(r.nama_pelanggan)}</b> <span class="muted">· ${esc(r.nama_layanan)}</span></div>
                            <span class="stars">${stars}</span>
                        </div>
                        <p style="margin-top:8px;">"${esc(r.komentar || "-")}"</p>
                        <small class="muted">${esc(String(r.created_at || "").slice(0, 10))}</small>
                    </div>
                `;
            })
            .join("");
    };

    if ($("btn-read-all-notif")) {
        $("btn-read-all-notif").onclick = async () => {
            await api("portal.php", { action: "read_notif", id: 0 });
            window.CleanHomePortal?.refreshNotifications(switchTab);
        };
    }

    // --- PROFIL SAYA (DATABASE) ---
    const fillProfile = () => {
        if ($("prof-nama")) $("prof-nama").value = profileData.nama || "";
        if ($("prof-hp")) $("prof-hp").value = profileData.nomor_hp || "";
        if ($("prof-foto")) $("prof-foto").value = profileData.foto || "";
        if ($("prof-alamat")) $("prof-alamat").value = profileData.alamat || "";
        syncProfileHeader();
    };

    if ($("profile-form")) {
        $("profile-form").onsubmit = async (e) => {
            e.preventDefault();
            profileData = {
                ...profileData,
                nama: ($("prof-nama")?.value || "").trim(),
                nomor_hp: ($("prof-hp")?.value || "").trim(),
                foto: ($("prof-foto")?.value || "").trim(),
                alamat: ($("prof-alamat")?.value || "").trim(),
            };
            await api("portal.php", { action: "update_profile", ...profileData });
            syncProfileHeader();
            showMsg($("profile-msg"), "Profil mitra berhasil diperbarui di database.", true);
        };
    }

    // --- BANTUAN DAN PENGADUAN (DATABASE) ---
    const renderTickets = () => {
        const tList = $("tickets-list");
        if (!tList) return;

        if (!tickets.length) {
            tList.innerHTML = `<p class="muted">Belum ada pengaduan yang dikirim.</p>`;
            return;
        }

        tList.innerHTML = tickets
            .map(
                (t) => `
                <div class="ticket-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                        <b>${esc(t.kategori)} ${t.order_ref ? `(${esc(t.order_ref)})` : ""}</b>
                        <span class="tag pending">${esc(t.status)}</span>
                    </div>
                    <p style="margin-top:8px;">${esc(t.pesan)}</p>
                    <small class="muted">${esc(String(t.created_at || "").slice(0, 16))}</small>
                </div>
            `
            )
            .join("");
    };

    if ($("help-form")) {
        $("help-form").onsubmit = async (e) => {
            e.preventDefault();
            const kategori = $("help-kategori")?.value || "Kendala Saat Bekerja";
            const orderRef = ($("help-order")?.value || "").trim();
            const pesan = ($("help-pesan")?.value || "").trim();
            if (!pesan) return;

            await api("portal.php", {
                action: "submit_ticket",
                kategori,
                order_ref: orderRef,
                pesan,
            });
            const extras = await api("portal.php?action=mitra_extras");
            tickets = extras.tickets || [];
            $("help-form").reset();
            showMsg($("help-msg"), "Pengaduan berhasil dikirim ke Admin.", true);
            renderTickets();
        };
    }

    // --- NAVIGASI MENU SIDEBAR MITRA ---
    const tabLinks = document.querySelectorAll("#mitra-sidebar-menu a[data-tab]");
    const switchTab = (tab) => {
        tabLinks.forEach((a) => a.classList.toggle("active", a.dataset.tab === tab));

        if (tab === "dashboard") {
            $("section-dashboard")?.classList.remove("hidden");
            $("section-tugas")?.classList.remove("hidden");
            ["kalender", "pendapatan", "laporan", "ulasan", "notifikasi", "profil", "bantuan"].forEach((k) => {
                $("section-" + k)?.classList.add("hidden");
            });
        } else {
            $("section-dashboard")?.classList.add("hidden");
            ["tugas", "kalender", "pendapatan", "laporan", "ulasan", "notifikasi", "profil", "bantuan"].forEach((k) => {
                $("section-" + k)?.classList.toggle("hidden", k !== tab);
            });
        }

        if (tab === "kalender") renderCalendar();
        if (tab === "pendapatan") renderEarnings();
        if (tab === "laporan") loadMitraReport();
        if (tab === "ulasan") renderReviews();
        if (tab === "notifikasi") window.CleanHomePortal?.refreshNotifications(switchTab);
        if (tab === "profil") fillProfile();
        if (tab === "bantuan") renderTickets();
    };

    tabLinks.forEach((a) => {
        a.addEventListener("click", (e) => {
            e.preventDefault();
            switchTab(a.dataset.tab);
        });
    });

    window.CleanHomePortal?.initShell(switchTab);
    render();
}

// ================= DAFTAR PESANAN (ADMIN & PELANGGAN) =================
const STATUS = (v) => {
    v = (v || "pending").toLowerCase();
    if (["settlement", "capture", "paid", "success"].includes(v)) {
        return { k: "berhasil", t: "Berhasil" };
    }
    if (["failed", "deny", "expire", "cancel"].includes(v)) {
        return { k: "gagal", t: "Gagal" };
    }
    return { k: "pending", t: "Menunggu" };
};

async function initOrders() {
    let user, orders, mitras = [];
    try {
        ({ user } = await api("auth.php?action=me"));
        if (!user) return (location.href = "login.html");
        if (user.role === "mitra") return (location.href = "mitra.html");
        ({ orders } = await api("orders.php"));
        if (user.role === "admin") {
            ({ mitras } = await api("auth.php?action=mitras"));
        }
    } catch {
        return (location.href = "login.html");
    }

    if ($("username-sub")) $("username-sub").textContent = user.nama;
    if ($("role-label")) {
        $("role-label").textContent = user.role === "admin" ? "Login sebagai Admin:" : "Pelanggan:";
    }

    // Jika Admin membuka pesanan.html, sesuaikan menu sidebar ke menu Admin
    if (user.role === "admin" && $("orders-sidebar-menu")) {
        $("orders-sidebar-menu").innerHTML = `
            <a href="dashboard.html"><span>📊</span><span class="menu-label">Ringkasan Dashboard</span></a>
            <a href="#riwayat" data-tab="riwayat" class="active"><span>📋</span><span class="menu-label">Daftar Pesanan &amp; Mitra</span></a>
            <a href="booking.html"><span>➕</span><span class="menu-label">Buat Pesanan Baru</span></a>
            <a href="#invoice" data-tab="invoice"><span>🧾</span><span class="menu-label">Data Invoice &amp; Transaksi</span></a>
            <a href="#laporan" data-tab="laporan"><span>📑</span><span class="menu-label">Laporan Pesanan</span></a>
            <a href="#notifikasi" data-tab="notifikasi"><span>🔔</span><span class="menu-label">Notifikasi</span></a>
            <a href="index.html"><span>🏠</span><span class="menu-label">Kembali ke Beranda</span></a>
        `;
        if ($("page-eyebrow")) $("page-eyebrow").textContent = "PANEL OPERASIONAL ADMIN";
        if ($("page-title")) $("page-title").textContent = "Daftar Pesanan & Penugasan Mitra";
        if ($("page-subtitle")) $("page-subtitle").textContent = "Kelola penugasan mitra, verifikasi invoice, dan pantau status pembayaran.";
    } else {
        if ($("page-eyebrow")) $("page-eyebrow").textContent = "DASHBOARD PELANGGAN";
        if ($("page-title")) $("page-title").textContent = `Halo, ${user.nama}`;
        if ($("page-subtitle")) $("page-subtitle").textContent = "Kelola riwayat pesanan layanan, lihat invoice otomatis, dan unduh laporan transaksi.";
    }

    const tabLinks = document.querySelectorAll("#orders-sidebar-menu a[data-tab]");
    const switchOrderTab = (tab) => {
        const valid = ["riwayat", "invoice", "laporan", "notifikasi", "profil"];
        const target = valid.includes(tab) ? tab : "riwayat";
        tabLinks.forEach((a) => a.classList.toggle("active", a.dataset.tab === target));
        valid.forEach((k) => {
            $("sec-" + k)?.classList.toggle("hidden", k !== target);
        });

        if (target === "invoice") renderInvoiceTable();
        if (target === "laporan") loadOrdersReport();
        if (target === "notifikasi") window.CleanHomePortal?.refreshNotifications(switchOrderTab);
        if (target === "profil") {
            if ($("op-nama")) $("op-nama").value = user.nama || "";
            if ($("op-hp")) $("op-hp").value = user.nomor_hp || "";
            if ($("op-email")) $("op-email").value = user.email || "";
            if ($("op-alamat")) $("op-alamat").value = user.alamat || "";
        }
    };

    tabLinks.forEach((a) => {
        a.addEventListener("click", (e) => {
            e.preventDefault();
            switchOrderTab(a.dataset.tab);
        });
    });

    if ($("btn-page-read-all")) {
        $("btn-page-read-all").onclick = async () => {
            await api("portal.php", { action: "read_notif", id: 0 });
            window.CleanHomePortal?.refreshNotifications(switchOrderTab);
        };
    }

    if ($("orders-prof-form")) {
        $("orders-prof-form").onsubmit = async (e) => {
            e.preventDefault();
            const payload = {
                action: "update_profile",
                nama: $("op-nama").value.trim(),
                nomor_hp: $("op-hp").value.trim(),
                alamat: $("op-alamat").value.trim(),
            };
            const res = await api("portal.php", payload);
            user = res.user || user;
            if ($("username-sub")) $("username-sub").textContent = user.nama;
            showMsg($("prof-msg"), "Profil berhasil diperbarui di database.", true);
        };
    }

    window.CleanHomePortal?.initShell(switchOrderTab);

    let filter = "semua";

    const updateOrderSummaryCards = () => {
        if ($("o-stat-total")) $("o-stat-total").textContent = orders.length;
        if ($("o-stat-paid")) {
            $("o-stat-paid").textContent = orders.filter((o) => STATUS(o.payment_status).k === "berhasil").length;
        }
        if ($("o-stat-pending")) {
            $("o-stat-pending").textContent = orders.filter((o) => STATUS(o.payment_status).k === "pending").length;
        }
        if ($("o-stat-done")) {
            $("o-stat-done").textContent = orders.filter((o) => o.work_status === "selesai").length;
        }
    };

    const render = () => {
        updateOrderSummaryCards();
        const rows = orders.filter(
            (o) => filter === "semua" || STATUS(o.payment_status).k === filter
        );
        $("empty").classList.toggle("hidden", rows.length > 0);
        $("list").innerHTML = "";

        rows.forEach((o) => {
            const st = STATUS(o.payment_status);
            const mitraInfo = o.nama_mitra ? ` · Mitra: ${o.nama_mitra}` : " · Belum ada mitra";
            const el = document.createElement("div");
            el.className = "order";
            el.innerHTML =
                `<div><b>${esc(o.nama_layanan)}</b>` +
                `<p class="muted">${esc(o.invoice_no || o.order_id)} · ${esc(o.tanggal)}${esc(mitraInfo)}</p></div>` +
                `<div style="text-align:right"><b class="amt">${rupiah(o.total_harga)}</b><br>` +
                `<span class="tag ${st.k}">${st.t}</span></div>`;

            el.onclick = () => showDetail(o);
            $("list").appendChild(el);
        });
    };

    const showDetail = (o) => {
        const box = $("detail");
        box.innerHTML = "<h2>Detail Pesanan</h2>";

        [
            ["Invoice", o.invoice_no],
            ["Order ID", o.order_id],
            ["Layanan", o.nama_layanan],
            ["Nama", o.nama_pelanggan],
            ["No. HP", o.nomor_hp],
            ["Alamat", o.alamat],
            ["Jadwal", `${o.tanggal} ${String(o.waktu).slice(0, 5)}`],
            ["Catatan", o.catatan || "-"],
            ["Mitra Bertugas", o.nama_mitra || "Belum ditugaskan"],
            ["Status Kerja", (o.work_status || "menunggu").toUpperCase()],
            ["Total", rupiah(o.total_harga)],
            ["Pembayaran", STATUS(o.payment_status).t],
        ].forEach(([k, v]) => {
            const r = document.createElement("div");
            r.className = "sum-row";
            r.innerHTML = `<span>${esc(k)}</span><span style="text-align:right">${esc(v ?? "-")}</span>`;
            box.appendChild(r);
        });

        // Tombol Lihat Invoice (Lihat, Cetak, Download PDF, Download Excel)
        const invBtn = document.createElement("button");
        invBtn.type = "button";
        invBtn.className = "btn block mt";
        invBtn.textContent = "Lihat Invoice / Cetak / PDF / Excel";
        invBtn.onclick = () => {
            $("modal").classList.add("hidden");
            window.CleanHomePortal?.openInvoiceById(o.id);
        };
        box.appendChild(invBtn);

        // Khusus Admin: Dropdown untuk menugaskan Mitra
        if (user.role === "admin") {
            const wrap = document.createElement("div");
            wrap.className = "field mt";
            wrap.innerHTML = `
                <label for="assign-mitra">Tugaskan Mitra Kebersihan</label>
                <select id="assign-mitra">
                    <option value="">-- Pilih Mitra --</option>
                    ${mitras.map((m) => `<option value="${m.id}" ${Number(o.mitra_id) === Number(m.id) ? "selected" : ""}>${esc(m.nama)} (${esc(m.nomor_hp)})</option>`).join("")}
                </select>
            `;
            box.appendChild(wrap);

            const saveBtn = document.createElement("button");
            saveBtn.className = "btn block mt";
            saveBtn.textContent = "Simpan Penugasan Mitra";
            saveBtn.onclick = async () => {
                const mitraId = $("assign-mitra").value;
                await api("orders.php", { action: "assign_mitra", id: o.id, mitra_id: mitraId });
                const selectedMitra = mitras.find((m) => String(m.id) === String(mitraId));
                o.mitra_id = mitraId || null;
                o.nama_mitra = selectedMitra ? selectedMitra.nama : null;
                $("modal").classList.add("hidden");
                render();
            };
            box.appendChild(saveBtn);
        }

        const c = document.createElement("button");
        c.className = "btn outline block mt";
        c.textContent = "Tutup";
        c.onclick = () => $("modal").classList.add("hidden");

        box.appendChild(c);
        $("modal").classList.remove("hidden");
    };

    const renderInvoiceTable = () => {
        const tbody = $("invoice-tbody");
        if (!tbody) return;
        tbody.innerHTML = orders.length
            ? orders
                  .map((o) => {
                      const st = STATUS(o.payment_status);
                      return `
                          <tr>
                              <td><b>${esc(o.invoice_no || "-")}</b></td>
                              <td>${esc(o.order_id)}</td>
                              <td>${esc(o.nama_layanan)}</td>
                              <td>${esc(o.tanggal)} (${esc(String(o.waktu || "").slice(0, 5))})</td>
                              <td><b>${rupiah(o.total_harga)}</b></td>
                              <td><span class="tag ${st.k}">${st.t}</span></td>
                              <td>
                                  <button type="button" class="btn btn-open-inv" data-id="${o.id}" style="padding:6px 12px;font-size:0.8rem;">
                                      Buka Invoice
                                  </button>
                              </td>
                          </tr>
                      `;
                  })
                  .join("")
            : `<tr><td colspan="7" class="muted">Belum ada invoice tercatat.</td></tr>`;

        tbody.querySelectorAll(".btn-open-inv").forEach((btn) => {
            btn.onclick = () => window.CleanHomePortal?.openInvoiceById(Number(btn.dataset.id));
        });
    };

    // Laporan Pelanggan / Pesanan
    fillDateSelects("rep-day", "rep-month", "rep-year");
    let currentOrdersReport = { title: "Laporan Transaksi", period: "Semua Waktu", headers: [], rows: [], summary: [] };

    const loadOrdersReport = async () => {
        const day = $("rep-day")?.value || "semua";
        const month = $("rep-month")?.value || "semua";
        const year = $("rep-year")?.value || "semua";
        const status = $("rep-status")?.value || "semua";

        const qs = new URLSearchParams({ action: "report", type: "pesanan", day, month, year, status }).toString();
        const { rows = [] } = await api(`portal.php?${qs}`);

        const periodText = [
            day !== "semua" ? `Tgl ${day}` : "",
            month !== "semua" ? NAMA_BULAN[Number(month)] : "",
            year !== "semua" ? `Tahun ${year}` : "Semua Tahun",
        ]
            .filter(Boolean)
            .join(" ");

        const lunasRows = rows.filter((r) => STATUS(r.payment_status).k === "berhasil");
        const totalNominal = lunasRows.reduce((s, r) => s + Number(r.total_harga || 0), 0);

        const summary = [
            ["Nama Akun", user.nama],
            ["Jumlah Pesanan", `${rows.length} pesanan`],
            ["Pesanan Lunas", `${lunasRows.length} pesanan`],
            ["Total Nominal Lunas", rupiah(totalNominal)],
        ];

        if ($("rep-summary")) {
            $("rep-summary").innerHTML = summary
                .slice(1)
                .map(([k, v]) => `<div class="card" style="padding:18px;"><p class="muted">${esc(k)}</p><h3 style="margin-top:6px;">${esc(v)}</h3></div>`)
                .join("");
        }

        const headers = ["No. Invoice", "Order ID", "Layanan", "Tanggal & Waktu", "Mitra", "Total Harga", "Pembayaran", "Status Kerja"];
        const exportRows = rows.map((r) => [
            r.invoice_no || "-",
            r.order_id,
            r.nama_layanan,
            `${r.tanggal} ${String(r.waktu || "").slice(0, 5)}`,
            r.nama_mitra || "Belum ditugaskan",
            rupiah(r.total_harga),
            STATUS(r.payment_status).t,
            (r.work_status || "menunggu").toUpperCase(),
        ]);

        if ($("rep-tbody")) {
            $("rep-tbody").innerHTML = exportRows.length
                ? exportRows.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")
                : `<tr><td colspan="8" class="muted">Belum ada data pada filter yang dipilih.</td></tr>`;
        }

        currentOrdersReport = {
            title: `Laporan Transaksi — ${user.nama}`,
            period: periodText,
            headers,
            rows: exportRows,
            summary,
        };
    };

    ["rep-day", "rep-month", "rep-year", "rep-status"].forEach((id) => {
        if ($(id)) $(id).onchange = loadOrdersReport;
    });

    if ($("btn-rep-pdf")) {
        $("btn-rep-pdf").onclick = () => {
            window.CleanHomePortal?.exportPDF({
                filename: `Laporan_CleanHome_${Date.now()}.pdf`,
                ...currentOrdersReport,
            });
        };
    }
    if ($("btn-rep-xlsx")) {
        $("btn-rep-xlsx").onclick = () => {
            window.CleanHomePortal?.exportExcel(
                `Laporan_CleanHome_${Date.now()}.xlsx`,
                "Laporan",
                currentOrdersReport.headers,
                currentOrdersReport.rows,
                currentOrdersReport.summary
            );
        };
    }
    if ($("btn-rep-print")) {
        $("btn-rep-print").onclick = () => window.print();
    }

    $("filters").onclick = (e) => {
        if (!e.target.dataset.f) return;
        filter = e.target.dataset.f;
        document
            .querySelectorAll("#filters .chip")
            .forEach((c) => c.classList.toggle("active", c === e.target));
        render();
    };

    render();
}

if ($("auth-user") || $("auth-guest")) {
    initNavAuth();
}

({
    orders: initOrders,
    login: initLogin,
    register: initRegister,
    forgot: initForgot,
    booking: initBooking,
    dashboard: initDashboard,
    mitra: initMitra,
})[page]?.();