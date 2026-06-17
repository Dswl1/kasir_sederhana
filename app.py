"""
APLIKASI KASIR ONICO — In-Memory Version
=========================================
Tidak menggunakan database SQLite.
Semua data disimpan di memori (dictionary & list).

Struktur Data yang Diimplementasikan:
  1. STACK (LIFO — Last In, First Out)
     Digunakan untuk menyimpan riwayat transaksi.
     Memungkinkan undo (membatalkan) transaksi terakhir.
     Operasi: push (saat transaksi baru), pop (saat undo), peek.

  2. QUEUE (FIFO — First In, First Out)
     Digunakan untuk antrian pesanan pelanggan.
     Memastikan pesanan diproses sesuai urutan masuk.
     Operasi: enqueue (tambah pesanan), dequeue (proses pesanan), peek.
"""

import os
from collections import deque
from flask import Flask, jsonify, request, send_from_directory, abort

app = Flask(__name__)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# ======================== DATA STORE ===========================
# Menggunakan list of dictionary — tanpa database

menu = [
    {"id": 1, "name": "Onigiri Ayam", "price": 8000, "category": "Food"},
    {"id": 2, "name": "Onigiri Ikan", "price": 8000, "category": "Food"},
    {"id": 3, "name": "Onigiri Sosis Bakso", "price": 7000, "category": "Food"},
    {"id": 4, "name": "Es Kelapa", "price": 5000, "category": "Drink"},
    {"id": 5, "name": "Paket Jomblo", "price": 15000, "category": "package"},
    {"id": 6, "name": "Paket Couple", "price": 15000, "category": "package"},
]

transactions = []   # daftar semua transaksi
next_id = 1         # auto-increment ID transaksi

# ======================== STACK (LIFO) =========================
# Stack untuk riwayat transaksi — memungkinkan UNDO.
# Setiap transaksi baru di-push ke stack.
# Operasi undo akan mem-pop transaksi terakhir dari stack.
transaction_stack = []


# ======================== QUEUE (FIFO) =========================
# Queue untuk antrian pesanan — memproses secara FIFO.
# Pesanan baru di-enqueue (masuk antrian).
# Proses pesanan akan me-dequeue (mengeluarkan) antrian terdepan.
order_queue = deque()
order_queue_counter = 0


# ======================== API ENDPOINTS ========================

@app.route('/api/menu')
def get_menu():
    """Mengembalikan seluruh daftar menu dalam bentuk JSON."""
    return jsonify(menu)


@app.route('/api/transactions', methods=['GET'])
def get_transactions():
    """Mengembalikan seluruh transaksi yang tersimpan."""
    return jsonify(transactions)


@app.route('/api/transactions', methods=['POST'])
def create_transaction():
    """
    Menyimpan transaksi baru ke dalam list transactions.
    Transaksi juga di-push ke dalam STACK untuk keperluan undo.
    """
    global next_id
    data = request.get_json()
    trx = {
        "id": next_id,
        "tanggal": data['tanggal'],
        "pelanggan": data.get('pelanggan', 'Umum'),
        "total": data['total'],
        "metode": data['metode'],
        "items": data['items'],
        "queue_number": data.get('queue_number'),
    }
    transactions.append(trx)
    transaction_stack.append(trx)   # push ke stack (LIFO)
    next_id += 1
    return jsonify({"id": trx["id"]}), 201


@app.route('/api/transactions', methods=['DELETE'])
def clear_transactions():
    """Menghapus semua transaksi, mengosongkan stack, queue, dan reset counter."""
    global next_id, order_queue_counter, order_queue
    transactions.clear()
    transaction_stack.clear()
    order_queue.clear()
    next_id = 1
    order_queue_counter = 0
    return jsonify({'message': 'ok'})


@app.route('/api/transactions/<int:trx_id>')
def get_transaction(trx_id):
    """Mengembalikan detail satu transaksi berdasarkan ID."""
    for trx in transactions:
        if trx['id'] == trx_id:
            return jsonify(trx)
    return jsonify({'error': 'not found'}), 404


# ==================== STACK OPERATIONS =========================

@app.route('/api/stack/peek')
def peek_stack():
    """
    STACK — Peek: melihat transaksi terakhir tanpa menghapusnya.
    Berguna untuk mengecek transaksi apa yang baru saja dilakukan.
    """
    if not transaction_stack:
        return jsonify({'error': 'Stack kosong'}), 400
    return jsonify(transaction_stack[-1])


@app.route('/api/stack')
def get_stack():
    """STACK — Mengembalikan seluruh isi stack transaksi."""
    return jsonify(transaction_stack)


@app.route('/api/transactions/undo', methods=['POST'])
def undo_transaction():
    """
    STACK — Undo (pop): membatalkan transaksi terakhir.
    Mengeluarkan (pop) elemen teratas dari stack (LIFO)
    dan menghapusnya dari daftar transactions.
    """
    if not transaction_stack:
        return jsonify({'error': 'Tidak ada transaksi untuk di-undo'}), 400

    last_trx = transaction_stack.pop()  # pop dari stack (LIFO)

    # Hapus dari daftar transaksi
    for i, trx in enumerate(transactions):
        if trx['id'] == last_trx['id']:
            transactions.pop(i)
            break

    # Hapus juga dari antrian queue jika ada
    queue_number = last_trx.get('queue_number')
    if queue_number:
        for order in list(order_queue):
            if order['queue_number'] == queue_number:
                order_queue.remove(order)
                break

    return jsonify({
        'message': 'Transaksi berhasil di-undo',
        'transaction': last_trx,
    })


# ==================== QUEUE OPERATIONS =========================

@app.route('/api/queue')
def get_queue():
    """QUEUE — Melihat seluruh isi antrian."""
    return jsonify(list(order_queue))


@app.route('/api/queue/peek')
def peek_queue():
    """
    QUEUE — Peek: melihat pesanan paling depan tanpa menghapusnya.
    Berguna untuk mengetahui pesanan siapa yang akan diproses
    selanjutnya tanpa mengubah antrian.
    """
    if not order_queue:
        return jsonify({'error': 'Antrian kosong'}), 400
    return jsonify(order_queue[0])


@app.route('/api/queue/enqueue', methods=['POST'])
def enqueue_order():
    """
    QUEUE — Enqueue: menambahkan pesanan baru ke dalam antrian.
    Pesanan baru masuk ke posisi paling belakang (FIFO).
    """
    global order_queue_counter
    data = request.get_json()
    order_queue_counter += 1
    order = {
        "queue_number": order_queue_counter,
        "pelanggan": data.get('pelanggan', 'Umum'),
        "items": data.get('items', []),
        "total": data.get('total', 0),
        "status": "menunggu",
    }
    order_queue.append(order)   # enqueue — masuk antrian
    return jsonify(order), 201


@app.route('/api/queue/dequeue', methods=['POST'])
def dequeue_order():
    """
    QUEUE — Dequeue: memproses pesanan pertama yang menunggu.
    Mencari antrian dengan status 'menunggu' pertama kali ditemukan
    dan mengubah statusnya menjadi 'diproses'.
    """
    for order in order_queue:
        if order['status'] == 'menunggu':
            order['status'] = 'diproses'
            return jsonify(order)
    return jsonify({'error': 'Tidak ada antrian yang menunggu'}), 400


@app.route('/api/queue/selesai/<int:queue_number>', methods=['POST'])
def complete_order(queue_number):
    """
    Menandai pesanan dalam antrian sebagai 'selesai' dan
    menghapusnya dari antrian. Hanya bisa dilakukan jika
    status saat ini 'diproses'.
    """
    for order in order_queue:
        if order['queue_number'] == queue_number:
            if order['status'] != 'diproses':
                return jsonify({'error': 'Pesanan harus dalam status diproses terlebih dahulu'}), 400
            order_queue.remove(order)
            return jsonify({'message': 'Pesanan selesai', 'order': order})
    return jsonify({'error': 'Pesanan tidak ditemukan'}), 404


# ==================== FRONTEND STATIC FILES ====================

@app.route('/')
def index():
    return send_from_directory(BASE_DIR, 'index.html')


@app.route('/<path:filename>')
def serve_static(filename):
    if filename in ('index.html', 'report.html', 'script.js'):
        return send_from_directory(BASE_DIR, filename)
    abort(404)


# ==================== MAIN =====================================

if __name__ == '__main__':
    app.run(debug=True, port=5000)
