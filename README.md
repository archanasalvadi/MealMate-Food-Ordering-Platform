# 🍕 MEALMATE — Online Food Ordering & Restaurant Management Web App

A full-stack food ordering and restaurant partner management web application built with **PHP 8**, **MySQL**, **JavaScript (ES6+)**, **HTML5**, and **CSS3**.

All menu items are dynamically published and managed by authenticated restaurant partners in MySQL—no hardcoded dishes—and customers authenticate before adding items to their cart and placing orders.

---

## ✨ Key Features

### Customer Experience
- **Live Restaurant Menu**: Browse dishes published by registered partner restaurants with instant category filtering (Pizza, Burgers, Noodles, Biryani, Chinese, Desserts, Healthy, Drinks) and keyword search (`fetch_food_items.php`).
- **Authenticated Ordering & Cart**: Customers sign up and log in (`signup.php`, `login.php`) to add items to a `localStorage`-persisted slide-over shopping cart with quantity controls (`+` / `−`).
- **Server-Verified Checkout**: Orders are validated on the backend (`save_order.php`) against authoritative MySQL dish prices inside a database transaction, grouped per restaurant with Cash on Delivery or Online Payment selection.
- **Order Tracking**: View placed orders and live fulfillment statuses (`Pending` → `Preparing` → `Out for Delivery` → `Delivered`) in **My Orders**.

### Restaurant Partner Portal
- **Separate Partner Authentication**: Dedicated restaurant registration and session-secured login (`res_signup.php`, `res_login.php`).
- **Dynamic Menu Management**: Authenticated restaurants publish new dishes (`add_food_item.php`), view **Our Published Menu Items** (`fetch_my_items.php`), and remove items with one click (`delete_food_item.php`).
- **Incoming Order Management**: View customer orders placed at your restaurant and update fulfillment statuses in real time (`update_order_status.php`).

---

## 🏗️ Architecture

```mermaid
flowchart LR
  Browser["Browser (index.html + pizza.js + pizza2.css)"]
  PHP["PHP 8 Session & REST APIs (*.php)"]
  DB[("MySQL Database (Miniproject)")]

  Browser -- "Fetch API (JSON + Session Cookies)" --> PHP
  PHP -- "MySQLi Prepared Statements & Transactions" --> DB
```

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES6+) |
| **Backend** | PHP 8.1+ (Session Auth, MySQLi Prepared Statements, JSON APIs) |
| **Database** | MySQL 8.0+ / MariaDB (`database/schema.sql`) |

---

## 📁 Project Structure

```text
miniproject2/
├── index.html               # Main application UI (Menu, Cart, Customer & Restaurant Portals)
├── pizza2.css               # Responsive styles, dashboard panels, cart drawer, modals
├── pizza.js                 # Auth state sync, live DB menu, cart, checkout, order management
├── config/
│   └── db.php               # .env loader, MySQLi connection, JSON & auth guards
├── database/
│   └── schema.sql           # MySQL tables (customers, restaurants, food_items, orders)
├── signup.php               # Customer registration endpoint
├── login.php                # Customer login endpoint (email or phone)
├── res_signup.php           # Restaurant partner registration endpoint
├── res_login.php            # Restaurant partner login endpoint
├── auth_status.php          # Current session role & profile endpoint
├── logout.php               # Session logout endpoint
├── add_food_item.php        # Authenticated restaurant menu item creation
├── delete_food_item.php     # Authenticated restaurant menu item deletion
├── fetch_food_items.php     # Live menu listing with category & search query filtering
├── fetch_my_items.php       # Authenticated restaurant menu listing
├── save_order.php           # Authenticated checkout with server-side price verification
├── fetch_orders.php         # Role-scoped order retrieval (customer or restaurant)
├── update_order_status.php  # Authenticated restaurant order status updates
├── .env.example             # Environment variable template
├── .gitignore               # Excludes .env, logs, and OS/editor files
└── README.md                # Project documentation
```

---

## 🚀 Local Setup Guide

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/mealmate.git
cd mealmate
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Update `.env` with your local MySQL credentials:
```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASS=your_mysql_password
DB_NAME=Miniproject
```

### 3. Import the Database Schema
```bash
mysql -u root -p < database/schema.sql
```

### 4. Run the Application
```bash
php -S localhost:8080
```
Open **`http://localhost:8080`** in your browser:
1. Click **🍽️ Restaurant Portal** → register/login as a restaurant and add dishes via **➕ Add Food Item**.
2. Logout, click **Sign Up / Sign In** as a customer, add dishes to your cart, and place an order!

---

## 🔒 Security Highlights
- Credentials externalized via `.env` (`.env` excluded via `.gitignore`).
- Passwords hashed with `password_hash()` and verified with `password_verify()`.
- SQL injection prevented using `mysqli` prepared statements across all queries.
- Role-based PHP session authorization (`requireCustomerAuth`, `requireRestaurantAuth`) with `session_regenerate_id(true)`.
- Server-side price lookup and transaction-wrapped order creation in `save_order.php`.
- Client-side HTML escaping (`escapeHtml`) to prevent XSS.
