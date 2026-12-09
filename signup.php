<?php
require_once __DIR__ . '/config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['status' => 'error', 'message' => 'Method not allowed'], 405);
}

$name = trim($_POST['name'] ?? '');
$phone = trim($_POST['phone'] ?? '');
$address = trim($_POST['address'] ?? '');
$email = strtolower(trim($_POST['email'] ?? ''));
$password = $_POST['password'] ?? '';
$confirm = $_POST['confirm'] ?? '';

if ($name === '' || $phone === '' || $address === '' || $email === '' || $password === '' || $confirm === '') {
    jsonResponse(['status' => 'error', 'message' => 'Please fill in all required fields.'], 400);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['status' => 'error', 'message' => 'Please enter a valid email address.'], 400);
}

if (strlen($password) < 6) {
    jsonResponse(['status' => 'error', 'message' => 'Password must be at least 6 characters long.'], 400);
}

if ($password !== $confirm) {
    jsonResponse(['status' => 'error', 'message' => 'Passwords do not match.'], 400);
}

$conn = getDbConnection();

$check = $conn->prepare('SELECT id FROM customers WHERE email = ? OR phone = ? LIMIT 1');
$check->bind_param('ss', $email, $phone);
$check->execute();
$check->store_result();

if ($check->num_rows > 0) {
    $check->close();
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'Email or phone number is already registered.'], 409);
}
$check->close();

$hashedPassword = password_hash($password, PASSWORD_DEFAULT);

$stmt = $conn->prepare('INSERT INTO customers (name, phone, address, email, password) VALUES (?, ?, ?, ?, ?)');
$stmt->bind_param('sssss', $name, $phone, $address, $email, $hashedPassword);

if ($stmt->execute()) {
    $newId = $stmt->insert_id;
    $stmt->close();
    $conn->close();
    jsonResponse([
        'status' => 'success',
        'message' => 'Account created! You can now sign in.',
        'user_id' => $newId
    ], 201);
}

$err = $stmt->error;
$stmt->close();
$conn->close();
error_log('Customer signup failed: ' . $err);
jsonResponse(['status' => 'error', 'message' => 'Unable to complete signup right now.'], 500);
