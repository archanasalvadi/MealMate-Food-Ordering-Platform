<?php
require_once __DIR__ . '/config/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['status' => 'error', 'message' => 'Method not allowed'], 405);
}

$email = strtolower(trim($_POST['email'] ?? ''));
$password = $_POST['password'] ?? '';

if ($email === '' || $password === '') {
    jsonResponse(['status' => 'error', 'message' => 'Please enter both email and password.'], 400);
}

$conn = getDbConnection();

$stmt = $conn->prepare('SELECT id, restaurant_name, owner_name, email, password FROM restaurants WHERE email = ? LIMIT 1');
$stmt->bind_param('s', $email);
$stmt->execute();
$result = $stmt->get_result();
$restaurant = $result->fetch_assoc();

$stmt->close();
$conn->close();

if (!$restaurant || !password_verify($password, $restaurant['password'])) {
    jsonResponse(['status' => 'error', 'message' => 'Invalid email or password.'], 401);
}

session_regenerate_id(true);
// Clear any customer session to avoid mixed role state
unset($_SESSION['user_id'], $_SESSION['name'], $_SESSION['customer_email']);

$_SESSION['restaurant_id'] = (int)$restaurant['id'];
$_SESSION['restaurant_name'] = $restaurant['restaurant_name'];
$_SESSION['restaurant_email'] = $restaurant['email'];

jsonResponse([
    'status' => 'success',
    'message' => 'Login successful! Welcome, ' . $restaurant['restaurant_name'] . '.',
    'restaurant_name' => $restaurant['restaurant_name'],
    'restaurant_email' => $restaurant['email']
]);
