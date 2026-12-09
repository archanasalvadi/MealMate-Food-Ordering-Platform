<?php
require_once __DIR__ . '/config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['status' => 'error', 'message' => 'Method not allowed'], 405);
}

$restaurant_name = trim($_POST['restaurant_name'] ?? '');
$owner_name = trim($_POST['owner_name'] ?? '');
$phone = trim($_POST['phone'] ?? '');
$address = trim($_POST['address'] ?? '');
$email = strtolower(trim($_POST['email'] ?? ''));
$password = $_POST['password'] ?? '';

if ($restaurant_name === '' || $owner_name === '' || $phone === '' || $address === '' || $email === '' || $password === '') {
    jsonResponse(['status' => 'error', 'message' => 'Please fill in all required fields.'], 400);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    jsonResponse(['status' => 'error', 'message' => 'Please enter a valid email address.'], 400);
}

if (strlen($password) < 6) {
    jsonResponse(['status' => 'error', 'message' => 'Password must be at least 6 characters long.'], 400);
}

$conn = getDbConnection();

$check = $conn->prepare('SELECT id FROM restaurants WHERE email = ? LIMIT 1');
$check->bind_param('s', $email);
$check->execute();
$check->store_result();

if ($check->num_rows > 0) {
    $check->close();
    $conn->close();
    jsonResponse(['status' => 'error', 'message' => 'A restaurant with this email already exists.'], 409);
}
$check->close();

$hashed_password = password_hash($password, PASSWORD_DEFAULT);

$stmt = $conn->prepare('INSERT INTO restaurants (restaurant_name, owner_name, phone, address, email, password) VALUES (?, ?, ?, ?, ?, ?)');
$stmt->bind_param('ssssss', $restaurant_name, $owner_name, $phone, $address, $email, $hashed_password);

if ($stmt->execute()) {
    $newId = $stmt->insert_id;
    $stmt->close();
    $conn->close();
    jsonResponse([
        'status' => 'success',
        'message' => 'Restaurant registered successfully! You can now sign in.',
        'restaurant_id' => $newId
    ], 201);
}

$err = $stmt->error;
$stmt->close();
$conn->close();
error_log('Restaurant signup failed: ' . $err);
jsonResponse(['status' => 'error', 'message' => 'Signup failed. Please try again.'], 500);
