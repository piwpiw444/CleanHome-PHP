(function loadExportLibraries() {
    [
        "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js",
        "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js",
        "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
    ].forEach((src) => {
        if (!document.querySelector(`script[src="${src}"]`)) {
            const s = document.createElement("script");
            s.src = src;
            s.defer = true;
            document.head.appendChild(s);
        }
    });
})();

window.CleanHomePortal = {
    esc(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    },

    rupiah(n) {
        return new Intl.NumberFormat("id-ID", {
            style: "currency",
            currency: "IDR",
            maximumFractionDigits: 0,
        }).format(Number(n || 0));
    },

    async api(url, body) {
        const res = await fetch(
            url,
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
    },

    initShell(onSwitchTab) {
        const layout = document.querySelector(".dash-layout");
        const header = document.querySelector(".dash-header");
        const sidebar = document.querySelector(".sidebar");

        if (layout && header && sidebar) {
            // 1. Pasang backdrop gelap di luar sidebar
            let backdrop = document.querySelector(".sidebar-backdrop");
            if (!backdrop) {
                backdrop = document.createElement("div");
                backdrop.className = "sidebar-backdrop";
                layout.appendChild(backdrop);
            }

            // 2. Pasang tombol garis (≡) di kiri atas header
            const firstHeaderChild = header.firstElementChild;
            if (firstHeaderChild && !document.getElementById("drawer-open-btn")) {
                const wrap = document.createElement("div");
                wrap.className = "header-left-wrap";

                const openBtn = document.createElement("button");
                openBtn.type = "button";
                openBtn.id = "drawer-open-btn";
                openBtn.className = "drawer-open-btn";
                openBtn.title = "Buka Menu Sidebar";
                openBtn.setAttribute("aria-label", "Buka Menu Sidebar");
                openBtn.innerHTML = `
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
                        <line x1="3" y1="7" x2="21" y2="7" />
                        <line x1="3" y1="12" x2="21" y2="12" />
                        <line x1="3" y1="17" x2="21" y2="17" />
                    </svg>
                `;

                header.insertBefore(wrap, firstHeaderChild);
                wrap.appendChild(openBtn);
                wrap.appendChild(firstHeaderChild);

                openBtn.onclick = () => layout.classList.add("sidebar-open");
            }

            // 3. Tombol X tutup di kanan atas sidebar
            const closeBtn = document.getElementById("sidebar-toggle");
            if (closeBtn) {
                closeBtn.innerHTML = "&#10005;";
                closeBtn.title = "Tutup Sidebar";
                closeBtn.onclick = () => layout.classList.remove("sidebar-open");
            }

            backdrop.onclick = () => layout.classList.remove("sidebar-open");
            document.addEventListener("keydown", (e) => {
                if (e.key === "Escape") layout.classList.remove("sidebar-open");
            });

            // Tutup drawer otomatis saat salah satu menu tab diklik
            sidebar.querySelectorAll(".sidebar-menu a[data-tab]").forEach((link) => {
                link.addEventListener("click", () => {
                    layout.classList.remove("sidebar-open");
                });
            });
        }

        // Konfirmasi Logout wajib
        const logoutBtn = document.getElementById("logout");
        if (logoutBtn) {
            logoutBtn.onclick = () => {
                const modal = document.createElement("div");
                modal.className = "modal-overlay";
                modal.innerHTML = `
                    <div class="box" style="max-width:400px;text-align:center;">
                        <h2 style="margin-bottom:10px;">Konfirmasi Keluar</h2>
                        <p class="muted" style="margin-bottom:22px;">Apakah Anda yakin ingin keluar dari akun?</p>
                        <div style="display:flex;gap:12px;">
                            <button type="button" id="btn-cancel-out" class="btn outline" style="flex:1;">Batal</button>
                            <button type="button" id="btn-confirm-out" class="btn" style="flex:1;background:#E05252;">Ya, Logout</button>
                        </div>
                    </div>
                `;
                document.body.appendChild(modal);
                modal.querySelector("#btn-cancel-out").onclick = () => modal.remove();
                modal.querySelector("#btn-confirm-out").onclick = async () => {
                    await this.api("api/auth.php?action=logout", {}).catch(() => {});
                    location.href = "index.html";
                };
            };
        }

        // Lonceng Notifikasi Kanan Atas
        const bellBtn = document.getElementById("bell-btn");
        const dropdown = document.getElementById("notif-dropdown");
        if (bellBtn && dropdown) {
            bellBtn.onclick = (e) => {
                e.stopPropagation();
                dropdown.classList.toggle("hidden");
            };
            document.addEventListener("click", (e) => {
                if (!dropdown.contains(e.target) && !bellBtn.contains(e.target)) {
                    dropdown.classList.add("hidden");
                }
            });
        }

        const markAllBtn = document.getElementById("mark-all-read");
        if (markAllBtn) {
            markAllBtn.onclick = async () => {
                await this.api("api/portal.php", { action: "read_notif", id: 0 });
                await this.refreshNotifications(onSwitchTab);
            };
        }

        this.refreshNotifications(onSwitchTab);
    },

    async refreshNotifications(onSwitchTab) {
        try {
            const { notifications = [] } = await this.api("api/portal.php?action=notifications");
            const unread = notifications.filter((n) => Number(n.is_read) === 0).length;

            const pill = document.getElementById("bell-count");
            if (pill) {
                pill.textContent = unread;
                pill.classList.toggle("hidden", unread === 0);
            }

            const renderList = (elId) => {
                const el = document.getElementById(elId);
                if (!el) return;
                if (!notifications.length) {
                    el.innerHTML = `<p class="muted" style="font-size:0.88rem;">Belum ada notifikasi.</p>`;
                    return;
                }
                el.innerHTML = notifications
                    .map(
                        (n) => `
                        <div class="notif-row" data-nid="${n.id}" data-tab="${this.esc(n.link_tab || "dashboard")}"
                             style="padding:11px 14px;border-radius:16px;margin-bottom:8px;cursor:pointer;background:${Number(n.is_read) ? "var(--bg)" : "#E3F2E6"};border-left:4px solid ${Number(n.is_read) ? "#9EB0A2" : "#385E42"};">
                            <div style="display:flex;justify-content:space-between;gap:8px;">
                                <strong style="font-size:0.86rem;">${this.esc(n.judul)}</strong>
                                <small class="muted" style="font-size:0.74rem;">${this.esc(String(n.created_at || "").slice(0, 16))}</small>
                            </div>
                            <p class="muted" style="font-size:0.82rem;margin-top:4px;">${this.esc(n.pesan)}</p>
                        </div>
                    `
                    )
                    .join("");

                el.querySelectorAll(".notif-row").forEach((row) => {
                    row.onclick = async () => {
                        await this.api("api/portal.php", { action: "read_notif", id: Number(row.dataset.nid) });
                        document.getElementById("notif-dropdown")?.classList.add("hidden");
                        await this.refreshNotifications(onSwitchTab);
                        if (onSwitchTab && row.dataset.tab) onSwitchTab(row.dataset.tab);
                    };
                });
            };

            renderList("notif-dropdown-list");
            renderList("notif-page-list");
        } catch (err) {
            console.warn(err);
        }
    },

    exportExcel(filename, sheetName, headers, rows, summaryRows = []) {
        if (!window.XLSX) {
            alert("Komponen Excel sedang dimuat, silakan klik sekali lagi.");
            return;
        }
        const aoa = [headers, ...rows];
        if (summaryRows.length) {
            aoa.push([]);
            summaryRows.forEach((s) => aoa.push(s));
        }
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws["!cols"] = headers.map((h) => ({ wch: Math.max(18, String(h).length + 5) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
        XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
    },

    exportPDF({ filename, title, period, headers, rows, summary = [] }) {
        if (!window.jspdf) {
            alert("Komponen PDF sedang dimuat, silakan klik sekali lagi.");
            return;
        }
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
        const printedAt = new Date().toLocaleString("id-ID");

        doc.setFillColor(56, 94, 66);
        doc.rect(0, 0, 297, 24, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(15);
        doc.text("CleanHome — Layanan Kebersihan", 14, 11);
        doc.setFontSize(10);
        doc.text(title, 14, 18);

        doc.setTextColor(30, 46, 34);
        doc.setFontSize(9.5);
        doc.text(`Periode: ${period}`, 14, 31);
        doc.text(`Dicetak: ${printedAt}`, 225, 31);

        doc.autoTable({
            startY: 36,
            head: [headers],
            body: rows,
            theme: "grid",
            headStyles: { fillColor: [56, 94, 66], textColor: 255, fontStyle: "bold" },
            styles: { fontSize: 8.5, cellPadding: 3 },
            didDrawPage: () => {
                const total = doc.internal.getNumberOfPages();
                doc.setFontSize(8);
                doc.setTextColor(100);
                doc.text(`Halaman ${doc.internal.getCurrentPageInfo().pageNumber} dari ${total}`, 255, 203);
            },
        });

        if (summary.length) {
            let y = (doc.lastAutoTable?.finalY || 45) + 8;
            doc.setFontSize(10);
            doc.setTextColor(30, 46, 34);
            summary.forEach(([k, v]) => {
                doc.text(`${k}: ${v}`, 14, y);
                y += 6;
            });
        }

        doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
    },

    async openInvoiceById(bookingId) {
        const { invoice: o } = await this.api(`api/portal.php?action=invoice&id=${bookingId}`);
        const invNo = o.invoice_no || `INV-${o.order_id}`;
        const total = Number(o.total_harga || 0);
        const statusBayar = ["settlement", "capture", "paid", "success"].includes(
            (o.payment_status || "").toLowerCase()
        )
            ? "LUNAS"
            : (o.payment_status || "PENDING").toUpperCase();

        const modal = document.createElement("div");
        modal.className = "modal-overlay";
        modal.innerHTML = `
            <div class="invoice-sheet" id="print-area">
                <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #385E42;padding-bottom:14px;margin-bottom:18px;">
                    <div>
                        <h2 style="color:#385E42;margin:0;">CleanHome</h2>
                        <small class="muted">Invoice Resmi Pemesanan Layanan</small>
                    </div>
                    <div style="text-align:right;">
                        <strong>${this.esc(invNo)}</strong><br>
                        <small>Order ID: ${this.esc(o.order_id)}</small><br>
                        <small>Tanggal: ${this.esc(String(o.created_at || o.tanggal).slice(0, 10))}</small>
                    </div>
                </div>

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px;font-size:0.9rem;">
                    <div>
                        <strong>Pelanggan:</strong><br>
                        ${this.esc(o.nama_pelanggan)}<br>
                        No. HP: ${this.esc(o.nomor_hp)}<br>
                        Alamat: ${this.esc(o.alamat)}
                    </div>
                    <div style="text-align:right;">
                        <strong>Pelaksanaan:</strong><br>
                        Jadwal: ${this.esc(o.tanggal)} (${this.esc(String(o.waktu || "").slice(0, 5))})<br>
                        Mitra: <b>${this.esc(o.nama_mitra || "Menunggu penugasan")}</b><br>
                        Metode: ${this.esc(o.payment_method || "-")}
                    </div>
                </div>

                <table class="data-table" style="margin-bottom:16px;">
                    <thead>
                        <tr><th>Nama Layanan</th><th>Catatan</th><th>Total Harga</th><th>Status Pembayaran</th></tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td>${this.esc(o.nama_layanan)}</td>
                            <td>${this.esc(o.catatan || "-")}</td>
                            <td><b>${this.rupiah(total)}</b></td>
                            <td><b>${this.esc(statusBayar)}</b></td>
                        </tr>
                    </tbody>
                </table>

                <div class="no-print" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px;">
                    <button type="button" id="inv-print" class="btn">Cetak Invoice</button>
                    <button type="button" id="inv-pdf" class="btn outline">Download PDF</button>
                    <button type="button" id="inv-xlsx" class="btn outline">Download Excel (.xlsx)</button>
                    <button type="button" id="inv-close" class="btn outline" style="margin-left:auto;">Tutup</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        modal.querySelector("#inv-close").onclick = () => modal.remove();
        modal.querySelector("#inv-print").onclick = () => window.print();

        modal.querySelector("#inv-pdf").onclick = () => {
            this.exportPDF({
                filename: `${invNo}.pdf`,
                title: `INVOICE PEMBAYARAN — ${invNo}`,
                period: `Jadwal: ${o.tanggal} ${String(o.waktu || "").slice(0, 5)}`,
                headers: ["No. Invoice", "Order ID", "Pelanggan", "No. HP", "Layanan", "Mitra", "Metode", "Total", "Status"],
                rows: [[
                    invNo,
                    o.order_id,
                    o.nama_pelanggan,
                    o.nomor_hp,
                    o.nama_layanan,
                    o.nama_mitra || "Belum ditugaskan",
                    o.payment_method || "-",
                    this.rupiah(total),
                    statusBayar,
                ]],
                summary: [["Total Pembayaran", this.rupiah(total)]],
            });
        };

        modal.querySelector("#inv-xlsx").onclick = () => {
            this.exportExcel(
                `${invNo}.xlsx`,
                "Invoice",
                ["Nomor Invoice", "Order ID", "Tanggal", "Pelanggan", "No HP", "Alamat", "Layanan", "Waktu", "Mitra", "Metode Bayar", "Total Harga", "Status Pembayaran"],
                [[
                    invNo,
                    o.order_id,
                    o.tanggal,
                    o.nama_pelanggan,
                    o.nomor_hp,
                    o.alamat,
                    o.nama_layanan,
                    String(o.waktu || "").slice(0, 5),
                    o.nama_mitra || "Belum ditugaskan",
                    o.payment_method || "-",
                    total,
                    statusBayar,
                ]]
            );
        };
    },
};