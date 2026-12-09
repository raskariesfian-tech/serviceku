(() => {
    "use strict";

    const LEGACY_STORAGE_KEY = "servisku.records.v1";
    const ACCOUNTS_STORAGE_KEY = "servisku.local.accounts.v1";
    const SERVICES_STORAGE_PREFIX = "servisku.local.services.v1.";
    const SESSION_STORAGE_KEY = "servisku.local.session.v1";
    const PASSWORD_HASH_ITERATIONS = 310000;
    const SOON_DAYS = 30;
    const dateFormatter = new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });

    const authView = document.getElementById("authView");
    const appShell = document.getElementById("appShell");
    const authForm = document.getElementById("authForm");
    const authEmail = document.getElementById("authEmail");
    const authPassword = document.getElementById("authPassword");
    const authSubmit = document.getElementById("authSubmit");
    const authMessage = document.getElementById("authMessage");
    const authSwitch = document.getElementById("authSwitch");
    const profileMenu = document.getElementById("profileMenu");
    const profileMenuButton = document.getElementById("profileMenuButton");
    const profileMenuItems = document.getElementById("profileMenuItems");
    const servicesPage = document.getElementById("servicesPage");
    const profilePage = document.getElementById("profilePage");
    const profilePasswordForm = document.getElementById("profilePasswordForm");
    const profilePasswordMessage = document.getElementById("profilePasswordMessage");
    const rows = document.getElementById("serviceRows");
    const dialog = document.getElementById("serviceDialog");
    const serviceForm = document.getElementById("serviceForm");
    const searchInput = document.getElementById("searchInput");
    const statusFilter = document.getElementById("statusFilter");
    const emptyState = document.getElementById("emptyState");
    const footer = document.getElementById("listFooter");
    const toast = document.getElementById("toast");

    let currentUser = null;
    let services = [];
    let editingId = null;
    let authMode = "login";
    let toastTimer;

    function showAuthMessage(message, type = "") {
        authMessage.textContent = message;
        authMessage.className = `auth-message${type ? ` ${type}` : ""}`;
        authMessage.hidden = !message;
    }

    function showToast(message) {
        toast.textContent = message;
        toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
    }

    function isValidDate(value) {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const date = new Date(`${value}T00:00:00`);
        return !Number.isNaN(date.getTime()) && toDateInputValue(date) === value;
    }

    function parseDate(value) {
        const [year, month, day] = value.split("-").map(Number);
        return new Date(year, month - 1, day);
    }

    function toDateInputValue(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function addMonths(dateValue, months) {
        const date = parseDate(dateValue);
        const originalDay = date.getDate();
        date.setDate(1);
        date.setMonth(date.getMonth() + months);
        const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
        date.setDate(Math.min(originalDay, lastDay));
        return toDateInputValue(date);
    }

    function dayDifference(from, to) {
        return Math.round((parseDate(to) - parseDate(from)) / 86400000);
    }

    function getWarrantyStatus(service) {
        const endDate = addMonths(service.serviceDate, Number(service.warrantyMonths));
        const daysRemaining = dayDifference(toDateInputValue(new Date()), endDate);
        if (daysRemaining < 0) return { key: "expired", label: "Berakhir", endDate };
        if (daysRemaining <= SOON_DAYS) return { key: "soon", label: "Segera berakhir", endDate };
        return { key: "active", label: "Aktif", endDate };
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (char) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[char]);
    }

    function displayDate(value) {
        return dateFormatter.format(parseDate(value));
    }

    function wrapCanvasText(context, value, maxWidth) {
        const lines = [];
        String(value).split(/\r?\n/).forEach((paragraph) => {
            const words = paragraph.trim().split(/\s+/).filter(Boolean);
            if (!words.length) {
                lines.push("");
                return;
            }

            let line = "";
            words.forEach((word) => {
                let chunks = [word];
                if (context.measureText(word).width > maxWidth) {
                    chunks = [];
                    let chunk = "";
                    Array.from(word).forEach((character) => {
                        if (chunk && context.measureText(chunk + character).width > maxWidth) {
                            chunks.push(chunk);
                            chunk = character;
                        } else {
                            chunk += character;
                        }
                    });
                    if (chunk) chunks.push(chunk);
                }

                chunks.forEach((chunk) => {
                    const candidate = line ? `${line} ${chunk}` : chunk;
                    if (line && context.measureText(candidate).width > maxWidth) {
                        lines.push(line);
                        line = chunk;
                    } else {
                        line = candidate;
                    }
                });
            });
            if (line) lines.push(line);
        });
        return lines.length ? lines : [""];
    }

    function warrantyReceiptCanvas(service) {
        const status = getWarrantyStatus(service);
        const receiptNumber = String(service.id).replace(/[^a-zA-Z0-9-]/g, "").slice(-8).toUpperCase();
        const details = [
            ["Pelanggan", service.customer],
            ["Nomor telepon", service.phone],
            ["Perangkat", service.device],
            ["Jenis servis", service.serviceType],
            ["Tanggal servis", displayDate(service.serviceDate)],
            ["Masa garansi", `${service.warrantyMonths} bulan`],
            ["Garansi berlaku sampai", displayDate(status.endDate)],
            ["Status garansi saat nota dibuat", status.label]
        ].filter(([, value]) => value);
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Browser ini tidak mendukung pembuatan gambar nota.");

        const width = 680;
        const padding = 44;
        const contentWidth = width - padding * 2;
        context.font = "600 17px Arial";
        const detailLines = details.map(([label, value]) => ({
            label,
            value,
            lines: wrapCanvasText(context, value, contentWidth)
        }));
        const noteLines = service.notes
            ? wrapCanvasText(context, service.notes, contentWidth)
            : [];
        const detailsHeight = detailLines.reduce((height, detail) =>
            height + 38 + detail.lines.length * 22, 0
        );
        const notesHeight = noteLines.length ? 52 + noteLines.length * 22 : 0;
        const height = 270 + detailsHeight + notesHeight;
        const scale = 2;
        canvas.width = width * scale;
        canvas.height = height * scale;
        context.scale(scale, scale);

        context.fillStyle = "#f4f6fb";
        context.fillRect(0, 0, width, height);
        context.fillStyle = "#ffffff";
        context.fillRect(16, 16, width - 32, height - 32);
        context.strokeStyle = "#e3e7ef";
        context.strokeRect(16.5, 16.5, width - 33, height - 33);

        context.fillStyle = "#4263eb";
        context.font = "700 13px Arial";
        context.fillText("SERVISKU", padding, 57);
        context.fillStyle = "#172033";
        context.font = "700 28px Arial";
        context.fillText("NOTA GARANSI", padding, 94);
        context.fillStyle = "#68748a";
        context.font = "12px Arial";
        context.textAlign = "right";
        context.fillText(`No. nota: SG-${receiptNumber || "SERVIS"}`, width - padding, 58);
        context.fillText(`Dibuat ${displayDate(toDateInputValue(new Date()))}`, width - padding, 78);
        context.textAlign = "left";
        context.strokeStyle = "#4263eb";
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(padding, 119);
        context.lineTo(width - padding, 119);
        context.stroke();

        let y = 151;
        detailLines.forEach((detail) => {
            context.fillStyle = "#788196";
            context.font = "12px Arial";
            context.fillText(detail.label, padding, y);
            y += 23;
            context.fillStyle = detail.label.startsWith("Status garansi")
                ? status.key === "active" ? "#17865b" : status.key === "soon" ? "#a76b08" : "#c34444"
                : "#172033";
            context.font = "600 17px Arial";
            detail.lines.forEach((line) => {
                context.fillText(line, padding, y);
                y += 22;
            });
            y += 15;
            context.strokeStyle = "#edf0f5";
            context.lineWidth = 1;
            context.beginPath();
            context.moveTo(padding, y - 6);
            context.lineTo(width - padding, y - 6);
            context.stroke();
        });

        if (noteLines.length) {
            context.fillStyle = "#788196";
            context.font = "12px Arial";
            context.fillText("CATATAN SERVIS", padding, y + 3);
            y += 25;
            context.fillStyle = "#172033";
            context.font = "15px Arial";
            noteLines.forEach((line) => {
                context.fillText(line, padding, y);
                y += 22;
            });
            y += 12;
        }

        context.strokeStyle = "#edf0f5";
        context.beginPath();
        context.moveTo(padding, y + 5);
        context.lineTo(width - padding, y + 5);
        context.stroke();
        context.fillStyle = "#788196";
        context.font = "11px Arial";
        context.fillText(
            "Nota ini dibuat dari data servis di ServisKu. Ketentuan garansi mengikuti kesepakatan layanan.",
            padding,
            y + 27
        );
        context.fillText("Simpan gambar ini sebagai bukti informasi servis dan garansi.", padding, y + 45);
        return canvas;
    }

    async function downloadWarrantyReceipt(service) {
        let url;
        try {
            const canvas = warrantyReceiptCanvas(service);
            const blob = await new Promise((resolve, reject) => {
                canvas.toBlob((result) => {
                    if (!result) {
                        reject(new Error("Browser gagal membuat gambar PNG."));
                        return;
                    }
                    resolve(result);
                }, "image/png");
            });
            url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            const serviceId = String(service.id).replace(/[^a-zA-Z0-9-]/g, "").slice(-8) || "servis";
            link.href = url;
            link.download = `nota-garansi-${service.serviceDate}-${serviceId}.png`;
            document.body.append(link);
            link.click();
            link.remove();
            showToast("Nota garansi berhasil diunduh dalam format PNG.");
        } catch (error) {
            console.error("Gagal membuat nota garansi.", error);
            showToast(`Nota gagal diunduh: ${error.message || "coba lagi."}`);
        } finally {
            if (url) window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    }

    function createId() {
        const webCrypto = globalThis.crypto;
        if (webCrypto?.randomUUID) return webCrypto.randomUUID();
        if (!webCrypto?.getRandomValues) throw new Error("Browser ini tidak mendukung penyimpanan akun lokal.");
        const values = webCrypto.getRandomValues(new Uint8Array(16));
        return Array.from(values, (value) => value.toString(16).padStart(2, "0")).join("");
    }

    function readJson(key, fallback) {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        try {
            return JSON.parse(raw);
        } catch {
            throw new Error(`Data lokal "${key}" rusak atau tidak terbaca. Jangan hapus data browser sebelum membuat cadangan.`);
        }
    }

    function writeJson(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            console.error(`Gagal menyimpan data lokal "${key}".`, error);
            throw new Error("Penyimpanan browser penuh atau tidak tersedia. Data belum berhasil disimpan.");
        }
    }

    function loadAccounts() {
        const accounts = readJson(ACCOUNTS_STORAGE_KEY, []);
        if (!Array.isArray(accounts)) {
            throw new Error("Daftar akun lokal tidak valid. Data tidak diubah.");
        }
        return accounts;
    }

    function storageKeyForServices(userId) {
        return `${SERVICES_STORAGE_PREFIX}${userId}`;
    }

    function normalizeServiceRecords(records) {
        if (!Array.isArray(records)) throw new Error("Format data servis di perangkat tidak valid.");
        return records.map((service, index) => {
            if (!service || typeof service !== "object" ||
                typeof service.customer !== "string" ||
                typeof service.device !== "string" ||
                typeof service.serviceType !== "string" ||
                !isValidDate(service.serviceDate) ||
                !Number.isInteger(Number(service.warrantyMonths)) ||
                Number(service.warrantyMonths) < 1 ||
                Number(service.warrantyMonths) > 36) {
                throw new Error(`Data servis nomor ${index + 1} tidak valid. Data yang ada tidak diubah.`);
            }
            return {
                id: String(service.id || createId()),
                customer: service.customer.trim(),
                phone: String(service.phone || "").trim(),
                device: service.device.trim(),
                serviceType: service.serviceType.trim(),
                serviceDate: service.serviceDate,
                warrantyMonths: Number(service.warrantyMonths),
                notes: String(service.notes || "").trim()
            };
        });
    }

    function loadServices(userId) {
        return normalizeServiceRecords(readJson(storageKeyForServices(userId), []));
    }

    function saveServices(userId, records) {
        writeJson(storageKeyForServices(userId), records);
    }

    function bytesToBase64(bytes) {
        let binary = "";
        bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
        return btoa(binary);
    }

    function base64ToBytes(value) {
        return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
    }

    async function hashPassword(password, salt) {
        const webCrypto = globalThis.crypto;
        if (!webCrypto?.subtle || !webCrypto.getRandomValues) {
            throw new Error("Perlindungan kata sandi memerlukan browser modern dan koneksi HTTPS atau localhost.");
        }
        const passwordSalt = salt || webCrypto.getRandomValues(new Uint8Array(16));
        const key = await webCrypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
        const bits = await webCrypto.subtle.deriveBits({
            name: "PBKDF2",
            salt: passwordSalt,
            iterations: PASSWORD_HASH_ITERATIONS,
            hash: "SHA-256"
        }, key, 256);
        return { salt: bytesToBase64(passwordSalt), hash: bytesToBase64(new Uint8Array(bits)) };
    }

    function matchingHash(left, right) {
        if (left.length !== right.length) return false;
        let difference = 0;
        for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
        return difference === 0;
    }

    async function verifyAccountPassword(account, password, accounts) {
        if (account.passwordSalt && account.passwordHash && !globalThis.crypto?.subtle) {
            throw new Error("Browser ini tidak mendukung pemeriksaan kata sandi lokal. Coba buka aplikasi melalui HTTPS atau localhost.");
        }
        if (account.passwordSalt && account.passwordHash && globalThis.crypto?.subtle) {
            const salt = base64ToBytes(account.passwordSalt);
            const result = await hashPassword(password, salt);
            return matchingHash(base64ToBytes(account.passwordHash), base64ToBytes(result.hash));
        }

        if (typeof account.password === "string" && account.password === password) {
            const result = await hashPassword(password);
            const upgradedAccount = { ...account, passwordSalt: result.salt, passwordHash: result.hash };
            delete upgradedAccount.password;
            writeJson(ACCOUNTS_STORAGE_KEY, accounts.map((item) =>
                item.id === account.id ? upgradedAccount : item
            ));
            delete account.password;
            Object.assign(account, upgradedAccount);
            return true;
        }

        return false;
    }

    function publicAccount(account) {
        return { id: String(account.id), email: String(account.email) };
    }

    function icon(name) {
        const icons = {
            edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>',
            delete: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18m-2 0-.9 14H5.9L5 6m4 0V4h6v2m-5 4v6m4-6v6"/></svg>',
            download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/></svg>'
        };
        return icons[name];
    }

    function render() {
        const query = searchInput.value.trim().toLocaleLowerCase("id-ID");
        const filter = statusFilter.value;
        const counts = { total: services.length, active: 0, soon: 0, expired: 0 };

        services.forEach((service) => {
            counts[getWarrantyStatus(service).key] += 1;
        });
        document.getElementById("totalCount").textContent = counts.total;
        document.getElementById("activeCount").textContent = counts.active;
        document.getElementById("soonCount").textContent = counts.soon;
        document.getElementById("expiredCount").textContent = counts.expired;

        const filtered = services
            .map((service) => ({ service, status: getWarrantyStatus(service) }))
            .filter(({ service, status }) => {
                const searchable = `${service.customer} ${service.device} ${service.serviceType} ${service.phone || ""}`.toLocaleLowerCase("id-ID");
                return (!query || searchable.includes(query)) && (filter === "all" || status.key === filter);
            })
            .sort((a, b) => b.service.serviceDate.localeCompare(a.service.serviceDate));

        rows.innerHTML = filtered.map(({ service, status }) => `
            <tr>
                <td><span class="customer">${escapeHtml(service.customer)}</span>${service.phone ? `<span class="subtext">${escapeHtml(service.phone)}</span>` : ""}</td>
                <td><span class="customer">${escapeHtml(service.device)}</span><span class="subtext">${escapeHtml(service.serviceType)}</span></td>
                <td>${displayDate(service.serviceDate)}</td>
                <td>${Number(service.warrantyMonths)} bulan</td>
                <td><span class="warranty-date">${displayDate(status.endDate)}</span></td>
                <td><span class="badge ${status.key}">${status.label}</span></td>
                <td><div class="actions">
                    <button class="icon-btn" type="button" data-action="edit" data-id="${escapeHtml(service.id)}" aria-label="Edit data ${escapeHtml(service.customer)}" title="Edit">${icon("edit")}</button>
                    <button class="icon-btn download" type="button" data-action="download" data-id="${escapeHtml(service.id)}" aria-label="Unduh nota garansi ${escapeHtml(service.customer)}" title="Unduh nota garansi">${icon("download")}</button>
                    <button class="icon-btn delete" type="button" data-action="delete" data-id="${escapeHtml(service.id)}" aria-label="Hapus data ${escapeHtml(service.customer)}" title="Hapus">${icon("delete")}</button>
                </div></td>
            </tr>
        `).join("");

        const hasRows = filtered.length > 0;
        emptyState.hidden = hasRows;
        rows.closest("table").hidden = !hasRows;
        footer.hidden = !services.length;
        if (!services.length) {
            document.getElementById("emptyTitle").textContent = "Belum ada data servis";
            document.getElementById("emptyMessage").textContent = "Mulai dengan mencatat servis pertama Anda.";
            document.getElementById("emptyAddButton").hidden = false;
        } else if (!hasRows) {
            document.getElementById("emptyTitle").textContent = "Data tidak ditemukan";
            document.getElementById("emptyMessage").textContent = "Coba ubah kata pencarian atau filter status.";
            document.getElementById("emptyAddButton").hidden = true;
        }
        footer.textContent = `Menampilkan ${filtered.length} dari ${services.length} servis`;
    }

    function setStorageMode() {
        const badge = document.getElementById("storageModeBadge");
        badge.textContent = "Tersimpan di perangkat";
        badge.hidden = false;
    }

    function showPage(page) {
        const isProfile = page === "profile";
        servicesPage.hidden = isProfile;
        profilePage.hidden = !isProfile;
        document.getElementById("pageBreadcrumb").textContent = isProfile ? "Profil" : "Data Servis";

        const servicesNav = document.getElementById("servicesNav");
        const profileNav = document.getElementById("profileNav");
        servicesNav.classList.toggle("active", !isProfile);
        profileNav.classList.toggle("active", isProfile);
        if (isProfile) {
            servicesNav.removeAttribute("aria-current");
            profileNav.setAttribute("aria-current", "page");
        } else {
            profileNav.removeAttribute("aria-current");
            servicesNav.setAttribute("aria-current", "page");
        }
    }

    function openProfile() {
        if (!currentUser) return;
        closeProfileMenu();
        document.getElementById("profileEmail").textContent = currentUser.email;
        profilePasswordForm.reset();
        hidePasswordInputs(profilePasswordForm);
        profilePasswordMessage.hidden = true;
        showPage("profile");
    }

    function closeProfileMenu(returnFocus = false) {
        profileMenuItems.hidden = true;
        profileMenuButton.setAttribute("aria-expanded", "false");
        if (returnFocus) profileMenuButton.focus();
    }

    function showPasswordMessage(message, type = "") {
        profilePasswordMessage.textContent = message;
        profilePasswordMessage.className = `auth-message${type ? ` ${type}` : ""}`;
        profilePasswordMessage.hidden = !message;
    }

    async function changePassword(event) {
        event.preventDefault();
        if (!profilePasswordForm.reportValidity()) return;

        const submitButton = document.getElementById("changePasswordButton");
        if (submitButton.disabled) return;
        const formData = new FormData(profilePasswordForm);
        const currentPassword = String(formData.get("currentPassword"));
        const newPassword = String(formData.get("newPassword"));
        const confirmPassword = String(formData.get("confirmPassword"));
        if (newPassword.length < 12) {
            showPasswordMessage("Kata sandi baru harus terdiri dari minimal 12 karakter.", "error");
            return;
        }
        if (newPassword !== confirmPassword) {
            showPasswordMessage("Konfirmasi kata sandi baru tidak sama.", "error");
            return;
        }

        submitButton.disabled = true;
        showPasswordMessage("");
        try {
            const accounts = loadAccounts();
            const account = accounts.find((item) => String(item.id) === currentUser?.id);
            if (!account) throw new Error("Akun lokal tidak ditemukan.");
            if (!(await verifyAccountPassword(account, currentPassword, accounts))) {
                showPasswordMessage("Kata sandi saat ini tidak sesuai.", "error");
                return;
            }

            const passwordData = await hashPassword(newPassword);
            const updatedAccount = {
                ...account,
                passwordSalt: passwordData.salt,
                passwordHash: passwordData.hash
            };
            delete updatedAccount.password;
            writeJson(ACCOUNTS_STORAGE_KEY, accounts.map((item) =>
                String(item.id) === currentUser.id ? updatedAccount : item
            ));
            profilePasswordForm.reset();
            hidePasswordInputs(profilePasswordForm);
            showPasswordMessage("Kata sandi berhasil diperbarui di perangkat ini.", "success");
        } catch (error) {
            console.error("Gagal mengganti kata sandi lokal.", error);
            showPasswordMessage(error.message || "Kata sandi gagal diperbarui.", "error");
        } finally {
            submitButton.disabled = false;
        }
    }

    function importLegacyServices() {
        const storedRecords = readJson(LEGACY_STORAGE_KEY, null);
        if (storedRecords === null) return;
        const legacyServices = normalizeServiceRecords(storedRecords);
        if (!legacyServices.length) return;
        const shouldImport = window.confirm(
            `Ditemukan ${legacyServices.length} data servis lama di perangkat ini. Pindahkan ke akun ini?`
        );
        if (!shouldImport) return;

        const existingIds = new Set(services.map((service) => service.id));
        const imported = [];
        legacyServices.forEach((service) => {
            const id = `legacy-${service.id}`;
            if (existingIds.has(id)) return;
            existingIds.add(id);
            imported.push({ ...service, id });
        });
        const nextServices = [...services, ...imported];
        saveServices(currentUser.id, nextServices);
        services = nextServices;
        try {
            localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch (error) {
            console.error("Data lama sudah disalin, tetapi penanda data lama gagal dihapus.", error);
            showToast("Data lama sudah dipindahkan. Salinan lama masih ada di browser.");
        }
    }

    function activateUser(user) {
        if (!user) {
            currentUser = null;
            services = [];
            closeProfileMenu();
            appShell.hidden = true;
            authView.hidden = false;
            rows.innerHTML = "";
            showAuthMessage("");
            showPage("services");
            return;
        }

        services = loadServices(user.id);
        currentUser = publicAccount(user);
        try {
            importLegacyServices();
            localStorage.setItem(SESSION_STORAGE_KEY, currentUser.id);
            render();
        } catch (error) {
            currentUser = null;
            services = [];
            throw error;
        }
        document.getElementById("accountEmail").textContent = currentUser.email;
        document.getElementById("profileEmail").textContent = currentUser.email;
        document.getElementById("welcomeMessage").textContent = `Selamat datang, ${currentUser.email}!`;
        authView.hidden = true;
        appShell.hidden = false;
        showPage("services");
    }

    function authErrorMessage(error) {
        return error.message || "Permintaan tidak berhasil. Silakan coba lagi.";
    }

    function setAuthBusy(isBusy) {
        authSubmit.disabled = isBusy;
        authSubmit.textContent = isBusy
            ? "Memproses..."
            : authMode === "login" ? "Masuk" : "Buat akun";
    }

    function hidePasswordInputs(container) {
        container.querySelectorAll("[data-password-toggle]").forEach((button) => {
            const input = document.getElementById(button.dataset.passwordToggle);
            input.type = "password";
            button.textContent = "Lihat";
            button.setAttribute("aria-label", "Tampilkan kata sandi");
            button.setAttribute("aria-pressed", "false");
        });
    }

    function updateAuthMode() {
        const isLogin = authMode === "login";
        document.getElementById("authTitle").textContent = isLogin ? "Masuk ke akun" : "Buat akun baru";
        document.getElementById("authSubtitle").textContent = isLogin
            ? "Masuk untuk membuka data servis yang tersimpan di perangkat ini."
            : "Buat akun lokal untuk memisahkan data servis di perangkat ini.";
        authPassword.autocomplete = isLogin ? "current-password" : "new-password";
        authPassword.minLength = isLogin ? 1 : 12;
        authSwitch.querySelector("#authSwitchText").textContent = isLogin
            ? "Belum punya akun?"
            : "Sudah punya akun?";
        document.getElementById("toggleAuthMode").textContent = isLogin ? "Daftar" : "Masuk";
        hidePasswordInputs(authForm);
        setAuthBusy(false);
        showAuthMessage("");
    }

    async function handleAuthSubmit(event) {
        event.preventDefault();
        if (authSubmit.disabled) return;

        const email = authEmail.value.trim();
        const password = authPassword.value;
        if (authMode === "signup" && password.length < 12) {
            showAuthMessage("Kata sandi akun baru harus terdiri dari minimal 12 karakter.", "error");
            return;
        }

        showAuthMessage("");
        setAuthBusy(true);
        try {
            const accounts = loadAccounts();
            const account = accounts.find((item) =>
                String(item.email || "").trim().toLocaleLowerCase("id-ID") === email.toLocaleLowerCase("id-ID")
            );

            if (authMode === "signup") {
                if (account) throw new Error("Email ini sudah terdaftar di perangkat ini. Silakan masuk.");
                const passwordData = await hashPassword(password);
                const newAccount = {
                    id: createId(),
                    email,
                    passwordSalt: passwordData.salt,
                    passwordHash: passwordData.hash
                };
                writeJson(ACCOUNTS_STORAGE_KEY, [...accounts, newAccount]);
                authPassword.value = "";
                activateUser(newAccount);
                showToast("Akun lokal berhasil dibuat.");
            } else {
                if (!account || !(await verifyAccountPassword(account, password, accounts))) {
                    showAuthMessage("Email atau kata sandi tidak sesuai.", "error");
                    return;
                }
                authPassword.value = "";
                activateUser(account);
            }
        } catch (error) {
            console.error("Autentikasi lokal gagal.", error);
            showAuthMessage(authErrorMessage(error), "error");
        } finally {
            setAuthBusy(false);
        }
    }

    function resetServiceForm() {
        serviceForm.reset();
        document.getElementById("serviceDate").value = toDateInputValue(new Date());
        document.getElementById("warrantyMonths").value = "3";
        editingId = null;
        document.getElementById("dialogTitle").textContent = "Tambah data servis";
        serviceForm.querySelector('[type="submit"]').textContent = "Simpan data servis";
    }

    function openNewService() {
        resetServiceForm();
        dialog.showModal();
        document.getElementById("customerName").focus();
    }

    function saveService(event) {
        event.preventDefault();
        if (!serviceForm.reportValidity()) return;

        const submitButton = serviceForm.querySelector('[type="submit"]');
        if (submitButton.disabled) return;
        const data = new FormData(serviceForm);
        const serviceDate = String(data.get("serviceDate"));
        const warrantyMonths = Number(data.get("warrantyMonths"));
        if (!isValidDate(serviceDate) || !Number.isInteger(warrantyMonths) || warrantyMonths < 1 || warrantyMonths > 36) {
            showToast("Tanggal servis atau masa garansi tidak valid.");
            return;
        }

        const service = {
            customer: String(data.get("customer")).trim(),
            phone: String(data.get("phone")).trim(),
            device: String(data.get("device")).trim(),
            serviceType: String(data.get("serviceType")).trim(),
            serviceDate,
            warrantyMonths,
            notes: String(data.get("notes")).trim()
        };
        if (!service.customer || !service.device || !service.serviceType) {
            showToast("Lengkapi nama pelanggan, perangkat, dan jenis servis.");
            return;
        }

        const wasEditing = Boolean(editingId);
        submitButton.disabled = true;
        try {
            if (!currentUser) throw new Error("Silakan masuk ke akun lokal Anda terlebih dahulu.");
            const savedService = { ...service, id: editingId || createId() };
            const nextServices = wasEditing
                ? services.map((item) => item.id === editingId ? savedService : item)
                : [...services, savedService];
            saveServices(currentUser.id, nextServices);
            services = nextServices;
            dialog.close();
            resetServiceForm();
            render();
            showToast(wasEditing ? "Data servis berhasil diperbarui di perangkat ini." : "Data servis berhasil disimpan di perangkat ini.");
        } catch (error) {
            console.error("Gagal menyimpan data servis di perangkat.", error);
            showToast(`Data gagal disimpan: ${error.message || "periksa penyimpanan browser."}`);
        } finally {
            submitButton.disabled = false;
        }
    }

    function deleteService(service) {
        if (!window.confirm(`Hapus data servis untuk ${service.customer}?`)) return;
        try {
            if (!currentUser) throw new Error("Silakan masuk ke akun lokal Anda terlebih dahulu.");
            const nextServices = services.filter((item) => item.id !== service.id);
            saveServices(currentUser.id, nextServices);
            services = nextServices;
            render();
            showToast("Data servis berhasil dihapus dari perangkat ini.");
        } catch (error) {
            console.error("Gagal menghapus data servis dari perangkat.", error);
            showToast(`Data gagal dihapus: ${error.message || "periksa penyimpanan browser."}`);
        }
    }

    function logout() {
        const button = document.getElementById("logoutButton");
        button.disabled = true;
        try {
            localStorage.removeItem(SESSION_STORAGE_KEY);
            activateUser(null);
            authMode = "login";
            updateAuthMode();
            authPassword.value = "";
            authEmail.focus();
        } catch (error) {
            console.error("Gagal menghapus sesi lokal.", error);
            activateUser(null);
            showToast("Anda sudah keluar, tetapi sesi otomatis mungkin masih tersimpan di browser.");
        } finally {
            button.disabled = false;
        }
    }

    function bindEvents() {
        authForm.addEventListener("submit", handleAuthSubmit);
        authSwitch.addEventListener("click", (event) => {
            if (event.target.closest("#toggleAuthMode")) {
                authMode = authMode === "login" ? "signup" : "login";
                updateAuthMode();
            }
        });
        document.getElementById("addButton").addEventListener("click", openNewService);
        document.getElementById("emptyAddButton").addEventListener("click", openNewService);
        document.getElementById("closeDialog").addEventListener("click", () => dialog.close());
        document.getElementById("cancelDialog").addEventListener("click", () => dialog.close());
        profileMenuButton.addEventListener("click", () => {
            const shouldOpen = profileMenuItems.hidden;
            profileMenuItems.hidden = !shouldOpen;
            profileMenuButton.setAttribute("aria-expanded", String(shouldOpen));
        });
        document.getElementById("profileMenuProfile").addEventListener("click", openProfile);
        document.getElementById("logoutButton").addEventListener("click", () => {
            closeProfileMenu();
            logout();
        });
        document.addEventListener("click", (event) => {
            if (!profileMenu.contains(event.target)) closeProfileMenu();
        });
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !profileMenuItems.hidden) closeProfileMenu(true);
        });
        document.getElementById("servicesNav").addEventListener("click", () => showPage("services"));
        document.getElementById("profileNav").addEventListener("click", openProfile);
        profilePasswordForm.addEventListener("submit", changePassword);
        document.querySelectorAll("[data-password-toggle]").forEach((button) => {
            button.addEventListener("click", () => {
                const input = document.getElementById(button.dataset.passwordToggle);
                const show = input.type === "password";
                input.type = show ? "text" : "password";
                button.textContent = show ? "Sembunyikan" : "Lihat";
                button.setAttribute("aria-label", `${show ? "Sembunyikan" : "Tampilkan"} kata sandi`);
                button.setAttribute("aria-pressed", String(show));
            });
        });
        searchInput.addEventListener("input", render);
        statusFilter.addEventListener("change", render);
        serviceForm.addEventListener("submit", saveService);
        rows.addEventListener("click", (event) => {
            const button = event.target.closest("button[data-action]");
            if (!button) return;
            const service = services.find((item) => item.id === button.dataset.id);
            if (!service) return;

            if (button.dataset.action === "edit") {
                editingId = service.id;
                document.getElementById("dialogTitle").textContent = "Edit data servis";
                serviceForm.querySelector('[type="submit"]').textContent = "Simpan perubahan";
                document.getElementById("customerName").value = service.customer;
                document.getElementById("phone").value = service.phone || "";
                document.getElementById("device").value = service.device;
                document.getElementById("serviceType").value = service.serviceType;
                document.getElementById("serviceDate").value = service.serviceDate;
                document.getElementById("warrantyMonths").value = String(service.warrantyMonths);
                document.getElementById("notes").value = service.notes || "";
                dialog.showModal();
                document.getElementById("customerName").focus();
            } else if (button.dataset.action === "download") {
                downloadWarrantyReceipt(service);
            } else if (button.dataset.action === "delete") {
                deleteService(service);
            }
        });
        dialog.addEventListener("close", resetServiceForm);
    }

    function initialize() {
        bindEvents();
        updateAuthMode();
        document.getElementById("todayLabel").textContent = new Intl.DateTimeFormat("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        }).format(new Date());

        try {
            setStorageMode();
            const accounts = loadAccounts();
            const sessionId = localStorage.getItem(SESSION_STORAGE_KEY);
            const account = accounts.find((item) => String(item.id) === sessionId);
            if (account) {
                authEmail.value = account.email;
                activateUser(account);
            } else if (sessionId) {
                localStorage.removeItem(SESSION_STORAGE_KEY);
            }
        } catch (error) {
            console.error("Penyimpanan lokal tidak dapat dibaca.", error);
            showAuthMessage(error.message || "Penyimpanan browser tidak tersedia.", "error");
        }
    }

    initialize();
})();
