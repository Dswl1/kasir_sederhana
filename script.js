// ─── DATA ───────────────────────────────────────────────
let MENU = [];
let cart = [];

async function loadMenu() {
  try {
    const res = await fetch('/api/menu');
    MENU = await res.json();
  } catch (e) {
    console.error('Gagal memuat menu:', e);
  }
}

// ─── KASIR ─────────────────────────────────────────────
function initKasir() {
  const itemsList = document.getElementById("itemsList");
  const cartBox = document.getElementById("cartBox");
  const totalText = document.getElementById("totalText");
  if (!itemsList || !cartBox) return;

  let currentFilter = "All";

  function renderItems() {
    itemsList.innerHTML = "";
    MENU.filter(item => currentFilter === "All" || item.category === currentFilter)
      .forEach(item => {
        const inCart = cart.find(c => c.id === item.id);
        const qty = inCart ? inCart.qty : "";
        const row = document.createElement("div");
        row.className = "flex items-center justify-between border rounded-xl p-3 hover:bg-green-50 transition";
        row.innerHTML = `
          <div>
            <div class="font-medium text-gray-800">${item.name}</div>
            <div class="text-xs text-gray-500">Rp ${item.price.toLocaleString()}</div>
          </div>
          <div class="flex items-center gap-3">
            <button class="w-9 h-9 rounded-full bg-red-100 hover:bg-red-200 text-red-600 font-bold"
              onclick="changeQty(${item.id}, -1)">−</button>
            <input type="text" id="qty-${item.id}" value="${qty}"
              class="w-10 text-center border rounded-md text-gray-800 font-semibold focus:ring-2 focus:ring-sky-400 outline-none"
              onchange="manualQty(${item.id}, this.value)">
            <button class="w-9 h-9 rounded-full bg-green-100 hover:bg-green-200 text-green-600 font-bold"
              onclick="changeQty(${item.id}, 1)">＋</button>
          </div>`;
        itemsList.appendChild(row);
      });
  }

  window.changeQty = function (id, delta) {
    const menuItem = MENU.find(m => m.id === id);
    const idx = cart.findIndex(c => c.id === id);
    if (idx === -1 && delta > 0) {
      cart.push({ ...menuItem, qty: 1 });
    } else if (idx !== -1) {
      cart[idx].qty += delta;
      if (cart[idx].qty <= 0) cart.splice(idx, 1);
    }
    renderCart();
    renderItems();
  };

  window.manualQty = function (id, val) {
    const num = parseInt(val);
    const menuItem = MENU.find(m => m.id === id);
    const idx = cart.findIndex(c => c.id === id);
    if (!num || num <= 0) {
      if (idx !== -1) cart.splice(idx, 1);
    } else {
      if (idx === -1) cart.push({ ...menuItem, qty: num });
      else cart[idx].qty = num;
    }
    renderCart();
  };

  function renderCart() {
    cartBox.innerHTML = "";
    let total = 0;
    if (cart.length === 0) {
      cartBox.innerHTML = `<div class="text-center text-gray-400 py-8">Belum ada item</div>`;
    } else {
      cart.forEach(item => {
        const line = document.createElement("div");
        line.className = "flex justify-between items-center border-b pb-1";
        line.innerHTML = `
          <div>${item.name} <span class="text-xs text-gray-500">x${item.qty}</span></div>
          <div class="font-medium text-gray-800">Rp ${(item.price * item.qty).toLocaleString()}</div>`;
        cartBox.appendChild(line);
        total += item.price * item.qty;
      });
    }
    totalText.textContent = `Rp ${total.toLocaleString()}`;
  }

  function getCustomerName() {
    const input = document.getElementById("customerName");
    return input ? input.value.trim() || "Umum" : "Umum";
  }

  async function saveTransaction(method) {
    const pelanggan = getCustomerName();
    const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
    const items = cart.map(i => ({
      name: i.name, qty: i.qty, price: i.price, category: i.category
    }));

    // Enqueue ke antrian pesanan dulu
    const queueRes = await fetch('/api/queue/enqueue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pelanggan, items, total })
    });
    const queueData = await queueRes.json();

    // Simpan transaksi dengan queue_number
    const trx = {
      tanggal: new Date().toLocaleString("id-ID"),
      pelanggan,
      items,
      total,
      metode: method,
      queue_number: queueData.queue_number
    };
    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trx)
    });
    const data = await res.json();

    refreshQueue();
    initQueueStatus();
    return data;
  }

  async function bayar(method) {
    if (cart.length === 0)
      return Swal.fire({ icon: "warning", title: "Keranjang kosong!" });

    const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

    if (method === "QRIS") {
      const qr = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=KasirOnico-${total}`;
      const { isConfirmed } = await Swal.fire({
        title: "Scan QRIS",
        html: `<b>Total: Rp ${total.toLocaleString()}</b><br><img src="${qr}" class='mx-auto mt-3 rounded shadow'/>`,
        showCancelButton: true,
        confirmButtonText: "Sudah Bayar",
        cancelButtonText: "Batal"
      });
      if (!isConfirmed) return;
    }

    await saveTransaction(method);
    await Swal.fire({
      icon: "success",
      title: "Pembayaran Berhasil!",
      timer: 1500,
      showConfirmButton: false
    });
    cart = [];
    renderItems();
    renderCart();
  }

  document.getElementById("btnTunai").onclick = () => bayar("Tunai");
  document.getElementById("btnQris").onclick = () => bayar("QRIS");

  // ─── Filter ───
  const allBtn = document.getElementById("btnAll");
  const foodBtn = document.getElementById("btnFood");
  const drinkBtn = document.getElementById("btnDrink");
  const packageBtn = document.getElementById("btnPackage");

  function setActive(btn) {
    [allBtn, foodBtn, drinkBtn, packageBtn].forEach(b => b.classList.remove("ring-2", "ring-sky-400"));
    if (btn) btn.classList.add("ring-2", "ring-sky-400");
  }

  allBtn.onclick = () => { currentFilter = "All"; setActive(allBtn); renderItems(); };
  foodBtn.onclick = () => { currentFilter = "Food"; setActive(foodBtn); renderItems(); };
  drinkBtn.onclick = () => { currentFilter = "Drink"; setActive(drinkBtn); renderItems(); };
  packageBtn.onclick = () => { currentFilter = "package"; setActive(packageBtn); renderItems(); };

  setActive(allBtn);
  renderItems();
  renderCart();
}

// ─── QUEUE ──────────────────────────────────────────────
async function refreshQueue() {
  const queueBox = document.getElementById("queueBox");
  if (!queueBox) return;
  try {
    const res = await fetch('/api/queue');
    const queue = await res.json();
    if (queue.length === 0) {
      queueBox.innerHTML = `<span class="text-gray-400">Antrian kosong</span>`;
    } else {
      queueBox.innerHTML = queue.map((o, i) =>
        `<div class="flex justify-between ${i === 0 ? 'font-semibold text-purple-800' : ''}">
          <span>#${o.queue_number} — ${o.pelanggan}</span>
          <span class="${o.status === 'diproses' ? 'text-blue-600' : ''}">${o.status === 'diproses' ? 'Diproses' : 'Rp ' + (o.total || 0).toLocaleString()}</span>
        </div>`
      ).join("");
    }
  } catch (e) {
    queueBox.innerHTML = `<span class="text-red-400">Gagal memuat antrian</span>`;
  }
}

async function processQueue() {
  // Cari antrian pertama yang masih menunggu
  const qRes = await fetch('/api/queue');
  const queue = await qRes.json();
  const menunggu = queue.find(o => o.status === 'menunggu');
  if (!menunggu) {
    return Swal.fire({ icon: "warning", title: "Tidak ada antrian yang menunggu" });
  }

  const res = await fetch('/api/queue/dequeue', { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    Swal.fire({
      icon: "success",
      title: `Memproses pesanan #${data.queue_number}`,
      text: `${data.pelanggan} — Rp ${(data.total || 0).toLocaleString()}`,
      timer: 2000,
      showConfirmButton: false
    });
    refreshQueue();
  } else {
    Swal.fire({ icon: "warning", title: data.error || "Antrian kosong" });
  }
}

// ─── STACK / UNDO ───────────────────────────────────────
async function undoTransaction() {
  const result = await Swal.fire({
    title: 'Batalkan transaksi terakhir?',
    text: 'Transaksi akan dihapus dari laporan.',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Ya, undo',
    cancelButtonText: 'Batal',
  });
  if (!result.isConfirmed) return;

  const res = await fetch('/api/transactions/undo', { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    Swal.fire({
      icon: "success",
      title: "Transaksi di-undo",
      html: `${data.transaction.pelanggan} — Rp ${(data.transaction.total || 0).toLocaleString()}`,
      timer: 2000,
      showConfirmButton: false
    });
  } else {
    Swal.fire({ icon: "warning", title: data.error || "Gagal undo" });
  }
}

// ─── DOKUMENTASI ────────────────────────────────────────
function showDocumentation() {
  Swal.fire({
    title: "Dokumentasi",
    width: 700,
    html: `
      <div class="text-left text-sm space-y-4">

        <div class="bg-blue-50 border-l-4 border-blue-500 p-3 rounded">
          <h3 class="font-bold text-blue-700 mb-1">Data Disimpan di Memori</h3>
          <p>Aplikasi ini tidak menggunakan database. Semua data disimpan dalam
          <b>dictionary</b> dan <b>list</b> di memori (RAM).
          Data akan hilang saat server dimatikan.</p>
        </div>

        <div class="bg-purple-50 border-l-4 border-purple-500 p-3 rounded">
          <h3 class="font-bold text-purple-700 mb-1">Queue (FIFO — First In, First Out)</h3>
          <p><b>Queue</b> digunakan untuk <b>antrian pesanan</b>. Prinsip FIFO berarti
          pesanan yang <i>pertama masuk</i> akan <i>pertama diproses</i>.</p>
          <ul class="list-disc ml-5 mt-1 text-gray-700">
            <li><b>Enqueue</b> → menambah pesanan ke belakang antrian (saat bayar)</li>
            <li><b>Dequeue</b> → mengeluarkan pesanan terdepan untuk diproses</li>
            <li><b>Peek</b> → melihat pesanan terdepan tanpa menghapusnya</li>
          </ul>
          <p class="mt-1 text-gray-600">Tombol <b>"Proses Antrian"</b> melakukan dequeue.</p>
        </div>

        <div class="bg-red-50 border-l-4 border-red-500 p-3 rounded">
          <h3 class="font-bold text-red-700 mb-1">Stack (LIFO — Last In, First Out)</h3>
          <p><b>Stack</b> digunakan untuk <b>riwayat transaksi (undo)</b>. Prinsip LIFO
          berarti transaksi yang <i>terakhir masuk</i> akan <i>pertama dikeluarkan</i>.</p>
          <ul class="list-disc ml-5 mt-1 text-gray-700">
            <li><b>Push</b> → menambah transaksi ke puncak stack (saat bayar)</li>
            <li><b>Pop</b> → mengeluarkan transaksi teratas (undo)</li>
            <li><b>Peek</b> → melihat transaksi teratas tanpa menghapusnya</li>
          </ul>
          <p class="mt-1 text-gray-600">Tombol <b>"Undo Transaksi"</b> melakukan pop dari stack.</p>
        </div>

        <div class="bg-green-50 border-l-4 border-green-500 p-3 rounded">
          <h3 class="font-bold text-green-700 mb-1">Fitur Nama Pelanggan</h3>
          <p>Setiap order menyertakan <b>nama pelanggan</b> yang diisi di
          bagian atas panel keranjang. Jika dikosongkan, akan tercatat sebagai
          <b>"Umum"</b>. Nama pelanggan ditampilkan di laporan transaksi.</p>
        </div>

      </div>
    `,
    confirmButtonText: "Tutup",
    confirmButtonColor: "#6b7280",
  });
}

// ─── QUEUE STATUS DI LAPORAN ───────────────────────────
async function initQueueStatus() {
  const queueBox = document.getElementById("queueStatusBox");
  if (!queueBox) return;

  try {
    const res = await fetch('/api/queue');
    const queue = await res.json();

    if (queue.length === 0) {
      queueBox.innerHTML = `<div class="text-gray-400 text-center py-4">Belum ada antrian</div>`;
      return;
    }

    queueBox.innerHTML = queue.map(o => {
      let badge, btn;
      if (o.status === 'menunggu') {
        badge = `<span class="text-yellow-600 bg-yellow-100 px-2 py-0.5 rounded-full text-xs font-medium">Menunggu</span>`;
        btn = ``;
      } else {
        badge = `<span class="text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full text-xs font-medium">Diproses</span>`;
        btn = `<button onclick="markAsSelesai(${o.queue_number})" class="text-xs bg-green-500 hover:bg-green-600 text-white px-2 py-1 rounded">Selesai</button>`;
      }
      return `<div class="flex items-center justify-between border rounded-lg p-2">
        <div>
          <span class="font-semibold text-gray-700">#${o.queue_number}</span>
          <span class="text-gray-600">— ${o.pelanggan}</span>
          <div class="text-xs text-gray-500">Rp ${(o.total || 0).toLocaleString()}</div>
        </div>
        <div class="flex items-center gap-2">
          ${badge}
          ${btn}
        </div>
      </div>`;
    }).join("");
  } catch (e) {
    queueBox.innerHTML = `<span class="text-red-400">Gagal memuat antrian</span>`;
  }
}

window.markAsSelesai = async function (queueNumber) {
  const res = await fetch(`/api/queue/selesai/${queueNumber}`, { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    Swal.fire({
      icon: "success",
      title: `Pesanan #${queueNumber} selesai!`,
      timer: 1500,
      showConfirmButton: false
    });
    initQueueStatus();
  } else {
    Swal.fire({ icon: "warning", title: data.error || "Gagal" });
  }
};

// ─── REPORT ─────────────────────────────────────────────
async function initReport() {
  const reportBox = document.getElementById("reportBox");
  if (!reportBox) return;

  let data;
  try {
    const res = await fetch('/api/transactions');
    data = await res.json();
  } catch (e) {
    data = [];
  }

  if (data.length === 0) {
    reportBox.innerHTML = `<div class="text-center text-gray-400 py-8">Belum ada transaksi</div>`;
    return;
  }

  let totalKeseluruhan = 0;
  let totalUnit = 0;
  let summary = { Food: {}, Drink: {}, package: {} };

  data.forEach(trx => {
    totalKeseluruhan += trx.total;
    trx.items.forEach(it => {
      totalUnit += it.qty;
      if (!summary[it.category]) summary[it.category] = {};
      if (!summary[it.category][it.name]) summary[it.category][it.name] = 0;
      summary[it.category][it.name] += it.qty;
    });
  });

  reportBox.innerHTML = data
    .map(trx => `
      <div class="border rounded-xl p-4 mb-4 bg-white shadow">
        <div class="flex justify-between items-start">
          <div>
            <div class="font-semibold text-sky-700 mb-1">${trx.tanggal}</div>
            <div class="text-sm text-gray-500">Pelanggan: <b>${trx.pelanggan || 'Umum'}</b></div>
            <div class="text-sm text-gray-600 mb-2">${trx.metode}</div>
          </div>
        </div>
        <ul class="text-sm text-gray-800 list-disc ml-5 mb-2">
          ${trx.items.map(i => `<li>${i.name} x${i.qty} — Rp ${(i.price * i.qty).toLocaleString()}</li>`).join("")}
        </ul>
        <div class="font-semibold text-green-600">Total: Rp ${trx.total.toLocaleString()}</div>
        <button onclick="downloadPDF(${trx.id})" class="mt-2 text-xs bg-sky-500 text-white px-3 py-1 rounded hover:bg-sky-600">Download PDF</button>
      </div>`)
    .join("");

  const recap = document.getElementById("recapBox");
  if (recap) {
    const catNames = Object.keys(summary);
    recap.innerHTML = `
      <h3 class="text-lg font-semibold mb-2 text-gray-800">Rekap Penjualan</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${catNames.map(cat => `
          <div class="bg-white rounded-xl p-3 shadow">
            <h4 class="font-semibold text-gray-600 mb-2">${cat}</h4>
            <ul class="text-sm text-gray-700 space-y-1">
              ${Object.entries(summary[cat])
                .map(([name, qty]) => `<li>${name}: <b>${qty}</b></li>`)
                .join("")}
            </ul>
          </div>`).join("")}
      </div>
      <div class="mt-4 font-semibold text-green-700">Total Unit Terjual: ${totalUnit}</div>
      <div class="text-lg font-bold text-green-600">Total Keseluruhan: Rp ${totalKeseluruhan.toLocaleString()}</div>`;
  }

  const clearBtn = document.getElementById("clearReport");
  if (clearBtn) {
    clearBtn.onclick = async () => {
      const result = await Swal.fire({
        title: 'Hapus semua laporan?',
        text: 'Data transaksi tidak bisa dikembalikan setelah dihapus!',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Ya, hapus',
        cancelButtonText: 'Batal',
      });
      if (result.isConfirmed) {
        await fetch('/api/transactions', { method: 'DELETE' });
        Swal.fire({ icon: 'success', title: 'Semua laporan telah dihapus', timer: 1500, showConfirmButton: false });
        location.reload();
      }
    };
  }
}

// ─── DOWNLOAD PDF ───────────────────────────────────────
window.downloadPDF = async function (id) {
  try {
    const res = await fetch(`/api/transactions/${id}`);
    const trx = await res.json();
    if (!trx) return;

    const win = window.open("", "_blank");
    win.document.write(`
      <html><head><title>Struk ${trx.id}</title></head><body>
      <h2>Kasir Onico</h2>
      <p>${trx.tanggal}</p>
      <p>Pelanggan: ${trx.pelanggan || 'Umum'}</p>
      <p>Metode: ${trx.metode}</p>
      <ul>
        ${trx.items.map(i => `<li>${i.name} x${i.qty} — Rp ${(i.price * i.qty).toLocaleString()}</li>`).join("")}
      </ul>
      <h3>Total: Rp ${trx.total.toLocaleString()}</h3>
      <script>window.print()<\/script>
      </body></html>
    `);
  } catch (e) {
    console.error('Gagal download PDF:', e);
  }
};

// ─── ON LOAD ────────────────────────────────────────────
window.onload = async function () {
  await loadMenu();
  initKasir();
  initReport();
  refreshQueue();
  initQueueStatus();

  // Queue process button
  const btnProcess = document.getElementById("btnProcessQueue");
  if (btnProcess) btnProcess.onclick = processQueue;

  // Undo button
  const btnUndo = document.getElementById("btnUndo");
  if (btnUndo) btnUndo.onclick = undoTransaction;

  // Documentation button
  const btnDoc = document.getElementById("btnDoc");
  if (btnDoc) btnDoc.onclick = showDocumentation;
};

// ─── DOWNLOAD REKAP PDF ─────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  const recapBtn = document.getElementById("downloadRecap");
  if (!recapBtn) return;

  recapBtn.addEventListener("click", async () => {
    let reports;
    try {
      const res = await fetch('/api/transactions');
      reports = await res.json();
    } catch (e) {
      reports = [];
    }

    if (reports.length === 0) {
      Swal.fire("Kosong", "Belum ada laporan untuk diunduh!", "info");
      return;
    }

    let totalAll = 0;
    const categorySummary = {};

    reports.forEach((r) => {
      r.items.forEach((item) => {
        totalAll += item.price * item.qty;
        const cat = item.category;
        if (!categorySummary[cat]) categorySummary[cat] = {};
        if (!categorySummary[cat][item.name]) categorySummary[cat][item.name] = 0;
        categorySummary[cat][item.name] += item.qty;
      });
    });

    let content = `Rekap Penjualan Kasir Onico\n\n`;
    content += `Tanggal: ${new Date().toLocaleDateString("id-ID")}\n\n`;

    for (const cat in categorySummary) {
      content += `Kategori: ${cat}\n`;
      for (const item in categorySummary[cat]) {
        content += `- ${item}: ${categorySummary[cat][item]} unit\n`;
      }
      content += `\n`;
    }

    content += `===========================\n`;
    content += `Total Pendapatan: Rp ${totalAll.toLocaleString("id-ID")}\n`;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    doc.setFont("helvetica", "bold");
    doc.text("Rekap Penjualan Kasir Onico", 20, 20);
    doc.setFont("helvetica", "normal");

    let y = 30;
    content.split("\n").forEach((line) => {
      doc.text(line, 20, y);
      y += 8;
    });

    doc.save(`Rekap_Penjualan_${Date.now()}.pdf`);
  });
});
