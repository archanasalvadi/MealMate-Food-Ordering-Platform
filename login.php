<?php
require_once __DIR__ . '/config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['status' => 'error', 'message' => 'Method not allowed'], 405);
}

$phone = trim($_POST['phone'] ?? '');
$email = strtolower(trim($_POST['email'] ?? ''));
$password = $_POST['password'] ?? '';

if (($email === '' && $phone === '') || $password === '') {
    jsonResponse(['status' => 'error', 'message' => 'Please enter your email or phone number and password.'], 400);
}

$conn = getDbConnection();

$stmt = $conn->prepare('SELECT id, name, email, phone, address, password FROM customers WHERE email = ? OR phone = ? LIMIT 1');
$stmt->bind_param('ss', $email, $phone);
$stmt->execute();
$result = $stmt->get_result();
$user = $result->fetch_assoc();

$stmt->close();
$conn->close();

if (!$user || !password_verify($password, $user['password'])) {
    jsonResponse(['status' => 'error', 'message' => 'Invalid credentials. Please check your email/phone and password.'], 401);
}

session_regenerate_id(true);
// Clear any restaurant session to avoid mixed role state
unset($_SESSION['restaurant_id'], $_SESSION['restaurant_name'], $_SESSION['restaurant_email']);

$_SESSION['user_id'] = (int)$user['id'];
$_SESSION['name'] = $user['name'];
$_SESSION['customer_email'] = $user['email'];

jsonResponse([
    'status' => 'success',
    'message' => 'Welcome back, ' . $user['name'] . '!',
    'user' => [
        'id' => (int)$user['id'],
        'name' => $user['name'],
        'email' => $user['email'],
        'phone' => $user['phone'],
        'address' => $user['address']
    ]
]);
